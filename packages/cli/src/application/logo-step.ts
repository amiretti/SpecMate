// Use cases of `specmate logo` (US-18, ADR-0031 step 7): show where the logo stands, and record the one resolution Harvi
// chooses: a logo file of the inventory copied to the site, a wordmark text, or "se cotiza aparte". The folder of the
// client is only read, every check runs before anything is written, and no model is called.
import { choose } from '../domain/choice.ts';
import { SpecmateError } from '../domain/errors.ts';
import { fileEntry, filesOfKind } from '../domain/inventory.ts';
import {
  brandName,
  checkedAlt,
  copiedTo,
  isLogoResolved,
  LOGO_MAX_BYTES,
  type LogoFile,
  type LogoRole,
  type LogoStep,
  logoFileProblem,
  logoFileStep,
  parseLogoStep,
  quoteStep,
  wordmarkStep,
} from '../domain/logo.ts';
import { type InventoryDeps, resolveClientAndSite, resolveSite } from './inventory-client-folder.ts';
import type { SiteBrand } from './ports.ts';

export interface LogoDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  now: () => Date;
  brand: SiteBrand;
}

export interface LogoResult {
  /** The saved resolution, or undefined while step 7 is pending. */
  step: LogoStep | undefined;
  resolved: boolean;
  /** Files of class logo of the inventory Harvi may choose from. */
  candidates: string[];
  /** relevamiento.json that holds steps.logo. */
  file: string;
  /** Whether this run wrote steps.logo. */
  saved: boolean;
}

export interface LogoShowRequest {
  siteDir: string;
  /** When given, the clients root and folder are checked as the other commands check them. */
  client?: { clientsRoot: string; clientDir: string };
}

async function inventoryOf(siteDir: string, deps: LogoDeps): Promise<unknown> {
  const inventory = await deps.relevamiento.readStep(siteDir, 'inventory');
  if (inventory === undefined)
    throw new SpecmateError(`no inventory in ${deps.relevamiento.file(siteDir)}: run specmate inventory first`);
  return inventory;
}

async function result(siteDir: string, deps: LogoDeps, saved: boolean): Promise<LogoResult> {
  const step = parseLogoStep(await deps.relevamiento.readStep(siteDir, 'logo'));
  const inventory = await deps.relevamiento.readStep(siteDir, 'inventory');
  const candidates = inventory === undefined ? [] : filesOfKind(inventory, 'logo');
  return { step, resolved: isLogoResolved(step), candidates, file: deps.relevamiento.file(siteDir), saved };
}

export async function showLogo(request: LogoShowRequest, deps: LogoDeps): Promise<LogoResult> {
  const siteDir = request.client
    ? (await resolveClientAndSite({ ...request.client, siteDir: request.siteDir }, deps, 'logo')).siteDir
    : await resolveSite(request.siteDir, deps, 'logo');
  return result(siteDir, deps, false);
}

const today = (deps: LogoDeps) => deps.now().toISOString().slice(0, 10);
const by = (deps: LogoDeps, action: string) => `Harvi, specmate logo ${action}, ${today(deps)}`;

/** Harvi's wordmark: the text, confirmed. Nothing is drawn. */
export async function setWordmark(request: { siteDir: string; text: string }, deps: LogoDeps): Promise<LogoResult> {
  const siteDir = await resolveSite(request.siteDir, deps, 'logo');
  await deps.relevamiento.writeStep(siteDir, 'logo', wordmarkStep(request.text, by(deps, 'wordmark')));
  return result(siteDir, deps, true);
}

/** "Se cotiza aparte": the decision, confirmed. No amount is computed. */
export async function setQuote(request: { siteDir: string }, deps: LogoDeps): Promise<LogoResult> {
  const siteDir = await resolveSite(request.siteDir, deps, 'logo');
  await deps.relevamiento.writeStep(siteDir, 'logo', quoteStep(by(deps, 'quote')));
  return result(siteDir, deps, true);
}

export interface LogoFileRequest {
  clientsRoot: string;
  clientDir: string;
  siteDir: string;
  /** The number, as `specmate logo <slug>` prints it, of a logo file of the inventory (never its path: M1). */
  light: string;
  /** The number of another one, for dark backgrounds. */
  dark?: string;
  alt: string;
}

/** Reads one file of the inventory and checks it whole; nothing is written here. */
async function prepared(
  role: LogoRole,
  number: string,
  inventory: unknown,
  clientDir: string,
  deps: LogoDeps,
): Promise<{ logo: LogoFile; name: string; bytes: Uint8Array }> {
  const fail = (problem: string) => new SpecmateError(`${role}: ${problem}`);
  const candidates = filesOfKind(inventory, 'logo');
  const file = candidates[choose(role, number, candidates.length)] as string;
  const entry = fileEntry(inventory, 'logo', file);
  if (!entry) throw fail(`${JSON.stringify(file)} is not a logo file of the inventory`);
  let read: { bytes: Uint8Array; sha256: string };
  try {
    read = await deps.folder.readFile(clientDir, file, LOGO_MAX_BYTES);
  } catch (error) {
    throw fail(error instanceof SpecmateError ? error.message : `${file} could not be read`);
  }
  if (entry.sha256 === undefined) throw fail(`${file} has no hash in the inventory: run specmate inventory`);
  if (read.sha256 !== entry.sha256) throw fail('the file changed since the inventory: run specmate inventory');
  const problem = logoFileProblem(file, read.bytes);
  if (problem) throw fail(`${file} ${problem}`);
  const name = brandName(role, file);
  return { logo: { source: file, sha256: read.sha256, copiedTo: copiedTo(name) }, name, bytes: read.bytes };
}

/** Copies the chosen logo file(s) to the site and confirms them. Every file is checked before the first is written. */
export async function setLogoFile(request: LogoFileRequest, deps: LogoDeps): Promise<LogoResult> {
  const { clientDir, siteDir } = await resolveClientAndSite(request, deps, 'logo');
  const inventory = await inventoryOf(siteDir, deps);
  const light = await prepared('light', request.light, inventory, clientDir, deps);
  const dark =
    request.dark === undefined ? undefined : await prepared('dark', request.dark, inventory, clientDir, deps);
  const alt = checkedAlt(request.alt);
  // Stage, record, then put in place: a failure before the renames leaves the old files and the old step (M2).
  const copies = [light, dark].filter((copy) => copy !== undefined);
  const staged = await deps.brand.stage(
    siteDir,
    copies.map(({ name, bytes }) => ({ name, bytes })),
  );
  try {
    await deps.relevamiento.writeStep(siteDir, 'logo', logoFileStep(light.logo, dark?.logo, alt, by(deps, 'file')));
  } catch (error) {
    await staged.discard();
    throw error;
  }
  await staged.commit();
  return result(siteDir, deps, true);
}
