// Use cases of `specmate domain` (US-19, step 12): show the domain and the site URL it gives, and record an own domain
// or the Workers URL. Choosing is Harvi's action, so it is saved confirmed (FR-006). No network.
import { type DomainStep, ownDomain, parseDomainStep, siteUrlOf, workersDomain } from '../domain/site-domain.ts';
import { parseSlug } from '../domain/slug.ts';
import { type InventoryDeps, resolveSite } from './inventory-client-folder.ts';

export interface DomainDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  now: () => Date;
}

export interface DomainRequest {
  siteDir: string;
  slug: string;
  /** The account's Workers subdomain (SPECMATE_WORKERS_SUBDOMAIN), if set. */
  subdomain: string | undefined;
  change?: { kind: 'own'; origin: string; dns: string } | { kind: 'workers' };
}

export interface DomainResult {
  step: DomainStep | undefined;
  site: { url: string } | { gap: string };
  file: string;
  saved: boolean;
}

export async function domainStep(request: DomainRequest, deps: DomainDeps): Promise<DomainResult> {
  const slug = parseSlug(request.slug);
  const site = await resolveSite(request.siteDir, deps, 'domain');
  let step = parseDomainStep(await deps.relevamiento.readStep(site, 'domain'));
  const { change } = request;
  if (change) {
    const by = `Harvi, specmate domain ${change.kind}, ${deps.now().toISOString().slice(0, 10)}`;
    step = change.kind === 'own' ? ownDomain(change.origin, change.dns, by) : workersDomain(by);
  }
  const url = siteUrlOf(step, slug, request.subdomain);
  if (change) await deps.relevamiento.writeStep(site, 'domain', step);
  return { step, site: url, file: deps.relevamiento.file(site), saved: change !== undefined };
}
