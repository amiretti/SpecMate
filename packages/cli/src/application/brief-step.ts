// Use case of `specmate brief` (US-19 FR-008 to FR-011): build the brief from the steps, check that the logo copies are
// still the files recorded in steps.logo, validate the whole relevamiento with the site's own schema, and only then
// write it. `check` writes nothing: it tells whether the relevamiento is ready for the options, that is, nothing is
// pending and the saved brief is exactly the one the steps give now (AC-1, AC-9).
import { type BriefInputs, briefGaps, buildBrief } from '../domain/brief.ts';
import { parseBusinessStep } from '../domain/business-data.ts';
import { parseProfileStep } from '../domain/business-profile.ts';
import { parseContentStep } from '../domain/content.ts';
import { SpecmateError } from '../domain/errors.ts';
import { LOGO_MAX_BYTES, type LogoStep, parseLogoStep } from '../domain/logo.ts';
import { parseDomainStep, siteUrlOf } from '../domain/site-domain.ts';
import { parseSlug } from '../domain/slug.ts';
import { type InventoryDeps, resolveSite } from './inventory-client-folder.ts';
import type { SiteBrief } from './ports.ts';

export interface BriefDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  siteBrief: SiteBrief;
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
  written: boolean;
  file: string;
}

/** Each logo copy must hash as steps.logo recorded it: a changed or missing copy stops the brief (FR-009, AC-7). */
async function checkLogoCopies(siteDir: string, logo: LogoStep | undefined, deps: BriefDeps): Promise<void> {
  if (logo?.resolution !== 'file') return;
  for (const copy of [logo.light, ...(logo.dark ? [logo.dark] : [])]) {
    let hash: string | undefined;
    try {
      hash = await deps.folder.sha256(siteDir, copy.copiedTo, LOGO_MAX_BYTES);
    } catch {
      hash = undefined;
    }
    if (hash !== copy.sha256)
      throw new SpecmateError(
        `${copy.copiedTo} is not the logo recorded in steps.logo (changed or missing): run specmate logo again`,
      );
  }
}

/** What the brief is built from, read from the steps of `site` (also used by `specmate compose`, US-25). */
export async function briefInputs(
  site: string,
  slug: string,
  subdomain: string | undefined,
  deps: Pick<BriefDeps, 'relevamiento'>,
): Promise<BriefInputs> {
  const read = (name: 'profile' | 'business' | 'logo' | 'domain' | 'content') => deps.relevamiento.readStep(site, name);
  const [profile, business, logo, domain, content] = await Promise.all([
    read('profile').then(parseProfileStep),
    read('business').then(parseBusinessStep),
    read('logo').then(parseLogoStep),
    read('domain').then(parseDomainStep),
    read('content').then(parseContentStep),
  ]);
  return { profile, business, logo, domain, content, siteUrl: siteUrlOf(domain, parseSlug(slug), subdomain) };
}

export async function siteBrief(request: BriefRequest, deps: BriefDeps): Promise<BriefResult> {
  parseSlug(request.slug);
  const site = await resolveSite(request.siteDir, deps, 'brief');
  const file = deps.relevamiento.file(site);
  const [inputs, saved] = await Promise.all([
    briefInputs(site, request.slug, request.subdomain, deps),
    deps.relevamiento.readBrief(site),
  ]);
  const gaps = briefGaps(inputs);
  if (gaps.length > 0) return { ready: false, gaps, written: false, file };
  await checkLogoCopies(site, inputs.logo, deps);
  const brief = buildBrief(inputs);
  await deps.siteBrief.validate(site, { $schemaVersion: 1, brief });
  if (request.check) {
    const current = JSON.stringify(saved) === JSON.stringify(brief);
    return {
      ready: current,
      gaps: current ? [] : ['the saved brief is not the one the steps give: run specmate brief'],
      written: false,
      file,
    };
  }
  await deps.relevamiento.writeBrief(site, brief);
  return { ready: true, gaps: [], written: true, file };
}
