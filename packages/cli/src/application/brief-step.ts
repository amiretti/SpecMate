// Use case of `specmate brief` (US-19 FR-008 to FR-011): build the brief from the steps, check that the logo and photo
// copies are still the files recorded in steps.logo and steps.content, validate the whole relevamiento with the site's own schema, and only then
// write it. `check` writes nothing: it tells whether the relevamiento is ready for the options, that is, nothing is
// pending and the saved brief is exactly the one the steps give now (AC-1, AC-9).
import { type BriefInputs, briefGaps, buildBrief, customGaps, customWithContent } from '../domain/brief.ts';
import { parseBusinessStep } from '../domain/business-data.ts';
import { parseProfileStep } from '../domain/business-profile.ts';
import { authorNotices, type ContentStep, PHOTO_MAX_BYTES, parseContentStep } from '../domain/content.ts';
import { SpecmateError } from '../domain/errors.ts';
import { LOGO_MAX_BYTES, type LogoStep, parseLogoStep } from '../domain/logo.ts';
import { mapNotice, parseMapStep } from '../domain/map.ts';
import { parseDomainStep, siteUrlOf } from '../domain/site-domain.ts';
import { parseSlug } from '../domain/slug.ts';
import { type InventoryDeps, resolveSite } from './inventory-client-folder.ts';
import { checkMapFile } from './map-step.ts';
import type { SiteBrief, SiteComposition } from './ports.ts';

export interface BriefDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  siteBrief: SiteBrief;
  siteComposition: SiteComposition;
}

export interface BriefRequest {
  siteDir: string;
  slug: string;
  /** The account's Workers subdomain (SPECMATE_WORKERS_SUBDOMAIN), if set. */
  subdomain: string | undefined;
  /** Only tell whether it is ready; write nothing. */
  check: boolean;
}

export interface BriefResult {
  /** Ready for the options: nothing pending and the saved brief is the one the steps give. */
  ready: boolean;
  gaps: string[];
  /** What does not stop the brief and should not be forgotten. */
  notices: string[];
  written: boolean;
  file: string;
}

/** Whether the copy in the site still hashes as its step recorded it; a missing or unreadable one does not. */
async function isRecorded(siteDir: string, file: string, sha256: string, maxBytes: number, deps: BriefDeps) {
  try {
    return (await deps.folder.sha256(siteDir, file, maxBytes)) === sha256;
  } catch {
    return false;
  }
}

/** Each logo copy must hash as steps.logo recorded it: a changed or missing copy stops the brief (FR-009, AC-7). */
async function checkLogoCopies(siteDir: string, logo: LogoStep | undefined, deps: BriefDeps): Promise<void> {
  if (logo?.resolution !== 'file') return;
  for (const copy of [logo.light, ...(logo.dark ? [logo.dark] : [])])
    if (!(await isRecorded(siteDir, copy.copiedTo, copy.sha256, LOGO_MAX_BYTES, deps)))
      throw new SpecmateError(
        `${copy.copiedTo} is not the logo recorded in steps.logo (changed or missing): run specmate logo again`,
      );
}

/** The same for each confirmed photo: what is published is the file Harvi confirmed (US-25 FR-006, FR-007). */
async function checkPhotoCopies(siteDir: string, content: ContentStep, deps: BriefDeps): Promise<void> {
  for (const { photo } of [...content.cover, ...content.team, ...content.gallery])
    if (photo?.copiedTo && !(await isRecorded(siteDir, photo.copiedTo, photo.sha256, PHOTO_MAX_BYTES, deps)))
      throw new SpecmateError(
        `${photo.copiedTo} is not the photo recorded in steps.content (changed or missing): remove the item with specmate content, propose it and confirm it again`,
      );
}

/** What the brief is built from, read from the steps of `site` (also used by `specmate compose`, US-25). */
export async function briefInputs(
  site: string,
  slug: string,
  subdomain: string | undefined,
  deps: Pick<BriefDeps, 'relevamiento'>,
): Promise<BriefInputs> {
  const read = (name: 'profile' | 'business' | 'logo' | 'domain' | 'content' | 'map') =>
    deps.relevamiento.readStep(site, name);
  const [profile, business, logo, domain, content, map] = await Promise.all([
    read('profile').then(parseProfileStep),
    read('business').then(parseBusinessStep),
    read('logo').then(parseLogoStep),
    read('domain').then(parseDomainStep),
    read('content').then(parseContentStep),
    read('map').then(parseMapStep),
  ]);
  return { profile, business, logo, domain, content, map, siteUrl: siteUrlOf(domain, parseSlug(slug), subdomain) };
}

export async function siteBrief(request: BriefRequest, deps: BriefDeps): Promise<BriefResult> {
  parseSlug(request.slug);
  const site = await resolveSite(request.siteDir, deps, 'brief');
  const file = deps.relevamiento.file(site);
  const [inputs, saved] = await Promise.all([
    briefInputs(site, request.slug, request.subdomain, deps),
    deps.relevamiento.readBrief(site),
  ]);
  // The file and not the step: the build reads the file, and only `compose confirm` writes it.
  const written = customWithContent(inputs.content).length > 0 ? await deps.siteComposition.customSections(site) : [];
  const gaps = [...briefGaps(inputs), ...customGaps(inputs.content, written)];
  const notice = mapNotice(inputs.map, inputs.business);
  const notices = [...(notice === undefined ? [] : [notice]), ...authorNotices(inputs.content)];
  if (gaps.length > 0) return { ready: false, gaps, notices, written: false, file };
  await checkLogoCopies(site, inputs.logo, deps);
  await checkPhotoCopies(site, inputs.content, deps);
  if (inputs.map) await checkMapFile(site, inputs.map, deps);
  const brief = buildBrief(inputs);
  await deps.siteBrief.validate(site, { $schemaVersion: 1, brief });
  if (request.check) {
    const current = JSON.stringify(saved) === JSON.stringify(brief);
    return {
      ready: current,
      gaps: current ? [] : ['the saved brief is not the one the steps give: run specmate brief'],
      notices,
      written: false,
      file,
    };
  }
  await deps.relevamiento.writeBrief(site, brief);
  return { ready: true, gaps: [], notices, written: true, file };
}
