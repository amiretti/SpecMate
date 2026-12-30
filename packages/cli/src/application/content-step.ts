// Use cases of `specmate content` (US-25 FR-004 to FR-006, FR-010; ADR-0041; contracts/cli.md): show the content and the
// photos of the inventory, take the proposal an agent made (stdin, validated whole, every quote checked against its file
// before anything is saved), and record what Harvi confirms or removes. A confirmed photo is copied to the site like the
// logo: every file is read and checked first, the copies are staged, the step is saved, and only then they are put in
// place; if that last part fails the old step is put back, so the same confirm can be run again. The client folder is
// only read, only when a quote or a photo needs it, and no model is called.
import { customSections, parseCompositionStep } from '../domain/composition.ts';
import {
  type ContentStep,
  confirmContent,
  contentSources,
  inventoryPhotos,
  mergeContent,
  PHOTO_MAX_BYTES,
  PHOTOS_DIR,
  type PhotoEntry,
  parseContentProposal,
  parseContentStep,
  parseTarget,
  pendingTargets,
  photoFileProblem,
  removeContent,
  requireCustomSections,
  verifyQuotes,
} from '../domain/content.ts';
import { SpecmateError } from '../domain/errors.ts';
import { fileEntry } from '../domain/inventory.ts';
import { type InventoryDeps, resolveClientAndSite, resolveSite } from './inventory-client-folder.ts';
import type { SitePhotos } from './ports.ts';

export interface ContentDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  now: () => Date;
  photos: SitePhotos;
}

export type ContentRequest = {
  siteDir: string;
  /** The clients root and folder: needed to check quotes and to copy photos; checked as the other commands check them. */
  client?: { clientsRoot: string; clientDir: string };
} & (
  | { action: 'show' }
  | { action: 'propose'; proposalText: string }
  /** `all`, `<destination>` or `<destination><n>`, as the show command numbers them. */
  | { action: 'confirm'; target: string }
  | { action: 'remove'; target: string }
);

export interface ContentResult {
  step: ContentStep;
  /** The photos of the inventory, in the order `propose` numbers them. */
  photos: PhotoEntry[];
  /** What is still found, by the target that confirms it. */
  pending: string[];
  notices: string[];
  /** relevamiento.json that holds steps.content. */
  file: string;
  saved: boolean;
  /** Copies put in the site by this run, relative to it. */
  copied: string[];
  /** The copy this run deleted, relative to the site. */
  removed?: string;
}

/** The text of a client file is read whole only up to this size (the same as `profile propose`). */
const QUOTE_FILE_BYTES = 1_000_000;
const decoder = new TextDecoder('utf-8', { fatal: false });

const asMessage = (error: unknown, fallback: string) => (error instanceof SpecmateError ? error.message : fallback);

/** Reads each file a quote names, once: its text, or why it could not be read. */
async function readSources(
  sources: readonly string[],
  clientDir: string,
  deps: ContentDeps,
): Promise<Map<string, { text: string } | { problem: string }>> {
  const texts = new Map<string, { text: string } | { problem: string }>();
  for (const source of new Set(sources)) {
    try {
      const { bytes } = await deps.folder.readFile(clientDir, source, QUOTE_FILE_BYTES);
      texts.set(source, { text: decoder.decode(bytes) });
    } catch (error) {
      texts.set(source, { problem: asMessage(error, `${source} could not be read`) });
    }
  }
  return texts;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new SpecmateError(`the proposal is not valid JSON: ${(error as Error).message}`);
  }
}

export async function content(request: ContentRequest, deps: ContentDeps): Promise<ContentResult> {
  const site = await resolveSite(request.siteDir, deps, 'content');
  const file = deps.relevamiento.file(site);
  const [inventory, saved] = await Promise.all([
    deps.relevamiento.readStep(site, 'inventory'),
    deps.relevamiento.readStep(site, 'content').then(parseContentStep),
  ]);
  const photos = inventoryPhotos(inventory);
  const clientDir = async () => {
    if (request.client === undefined)
      throw new SpecmateError(`content ${request.action} reads the client folder: pass --clients <dir>`);
    return (await resolveClientAndSite({ ...request.client, siteDir: request.siteDir }, deps, 'content')).clientDir;
  };
  const needInventory = () => {
    if (inventory === undefined) throw new SpecmateError(`no inventory in ${file}: run specmate inventory first`);
  };
  const result = (step: ContentStep, extra: Partial<ContentResult> = {}): ContentResult => ({
    step,
    photos,
    pending: pendingTargets(step),
    notices: [],
    file,
    saved: true,
    copied: [],
    ...extra,
  });
  const by = `Harvi, specmate content ${request.action}, ${deps.now().toISOString().slice(0, 10)}`;

  switch (request.action) {
    case 'show':
      return result(saved, { saved: false });

    case 'propose': {
      const dir = await clientDir();
      needInventory();
      const proposal = parseContentProposal(parseJson(request.proposalText), contentSources(inventory), photos);
      if (proposal.custom)
        requireCustomSections(
          proposal,
          customSections(parseCompositionStep(await deps.relevamiento.readStep(site, 'composition'))),
        );
      const texts = await readSources(
        proposal.checks.map((check) => check.source),
        dir,
        deps,
      );
      verifyQuotes(proposal.checks, texts);
      const merged = mergeContent(saved, proposal);
      await deps.relevamiento.writeStep(site, 'content', merged.step);
      return result(merged.step, { notices: [...proposal.notices, ...merged.notices] });
    }

    case 'confirm': {
      const { step, copies } = confirmContent(saved, parseTarget(request.target, saved, false), by);
      // Every photo is read and checked before the first copy is written (as the logo, US-18).
      const files: { name: string; bytes: Uint8Array }[] = [];
      const dir = copies.length > 0 ? await clientDir() : '';
      if (copies.length > 0) needInventory();
      for (const copy of copies) {
        const fail = (problem: string) => new SpecmateError(`${copy.at}: ${copy.file} ${problem}`);
        if (!fileEntry(inventory, 'photo', copy.file))
          throw fail('is no longer a photo of the inventory: run specmate content propose again');
        let read: { bytes: Uint8Array; sha256: string };
        try {
          read = await deps.folder.readFile(dir, copy.file, PHOTO_MAX_BYTES);
        } catch (error) {
          throw new SpecmateError(`${copy.at}: ${asMessage(error, `${copy.file} could not be read`)}`);
        }
        if (read.sha256 !== copy.sha256)
          throw fail('changed since the inventory: run specmate inventory and propose it again');
        const problem = photoFileProblem(copy.file, read.bytes);
        if (problem) throw fail(problem);
        files.push({ name: copy.name, bytes: read.bytes });
      }
      // Stage, record, then put in place: a failure before the renames leaves the old files and the old step (M2).
      const staged = files.length > 0 ? await deps.photos.stage(site, files) : undefined;
      try {
        await deps.relevamiento.writeStep(site, 'content', step);
      } catch (error) {
        await staged?.discard();
        throw error;
      }
      try {
        await staged?.commit();
      } catch (error) {
        // A copy already renamed stays: its name is its content, so the next confirm writes the same file again.
        const problem = `the photos could not be put in place (${(error as Error).message})`;
        await staged?.discard().catch(() => undefined);
        try {
          await deps.relevamiento.writeStep(site, 'content', saved);
        } catch {
          const items = copies.map(({ at }) => at).join(', ');
          throw new SpecmateError(`${problem} and ${file} could not be restored: remove ${items} and propose it again`);
        }
        throw new SpecmateError(`${problem}: nothing was confirmed; free the file and run the same confirm again`);
      }
      return result(step, { copied: [...new Set(files.map(({ name }) => [PHOTOS_DIR, name].join('/')))] });
    }

    case 'remove': {
      const { step, orphan } = removeContent(saved, parseTarget(request.target, saved, true));
      await deps.relevamiento.writeStep(site, 'content', step);
      if (orphan === undefined) return result(step);
      const copy = [PHOTOS_DIR, orphan].join('/');
      try {
        await deps.photos.remove(site, orphan);
      } catch (error) {
        // The step no longer names the copy, so the build does not publish it; it is only left on disk.
        return result(step, {
          notices: [`${copy} could not be deleted (${(error as Error).message}): delete it by hand`],
        });
      }
      return result(step, { removed: copy });
    }
  }
}
