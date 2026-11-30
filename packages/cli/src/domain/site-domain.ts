// Step 12 of the relevamiento: the domain (US-19, ADR-0031 step 12, ADR-0040 point 4, D2-A). An own domain is kept as
// an https origin with who runs its DNS (nothing is done on the DNS). Without one, the site URL is the Workers one:
// the Worker is named after the client's slug (ADR-0040) and lives on the account's subdomain, which Harvi loads once
// in SPECMATE_WORKERS_SUBDOMAIN. So the URL is known before the first deploy, with no credentials and no network.
import { SpecmateError } from './errors.ts';

export class InvalidDomainError extends SpecmateError {}

export const DNS_MANAGERS = ['client', 'harvi', 'third-party'] as const;
export type DnsManager = (typeof DNS_MANAGERS)[number];

export const WORKERS_SUBDOMAIN_ENV = 'SPECMATE_WORKERS_SUBDOMAIN';

export type DomainStep =
  | { version: 1; kind: 'own'; origin: string; dns: DnsManager; confirmedBy: string }
  | { version: 1; kind: 'workers'; confirmedBy: string };

// The hostname rule of the brief schema (templates/site/src/lib/site.ts), stricter here (security review B2): exact
// labels, no wildcard, at least two labels (no "localhost") and not an IPv4 address.
const HOSTNAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const IPV4 = /^\d+(\.\d+){3}$/;
// One DNS label, as a slug (src/domain/slug.ts).
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An own origin: https, no path, query, fragment or credentials, one exact host. Fails naming `origin`. */
export function parseOrigin(value: unknown): string {
  const fail = (problem: string) => new InvalidDomainError(`origin: ${problem}`);
  if (typeof value !== 'string') throw fail('must be text');
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw fail(`must be an https origin like https://example.com, got ${JSON.stringify(value)}`);
  }
  if (url.protocol !== 'https:') throw fail(`must use https, got ${JSON.stringify(value)}`);
  if (url.username || url.password) throw fail('must not carry credentials');
  if (url.search || url.hash || url.pathname !== '/')
    throw fail(`must be the origin only, without a path, query or fragment (got ${JSON.stringify(value)})`);
  if (!HOSTNAME.test(url.hostname) || IPV4.test(url.hostname))
    throw fail(`must name one exact host, got ${JSON.stringify(url.hostname)}`);
  return url.origin;
}

const isDns = (value: unknown): value is DnsManager => (DNS_MANAGERS as readonly unknown[]).includes(value);

export function ownDomain(origin: string, dns: string, by: string): DomainStep {
  const parsed = parseOrigin(origin);
  if (!isDns(dns))
    throw new InvalidDomainError(`dns: must be one of ${DNS_MANAGERS.join(', ')}, got ${JSON.stringify(dns)}`);
  return { version: 1, kind: 'own', origin: parsed, dns, confirmedBy: by };
}

export const workersDomain = (by: string): DomainStep => ({ version: 1, kind: 'workers', confirmedBy: by });

/** The site URL of step 12, or what is missing to know it. `subdomain` is the account's Workers subdomain, if set. */
export function siteUrlOf(
  step: DomainStep | undefined,
  slug: string,
  subdomain: string | undefined,
): { url: string } | { gap: string } {
  if (!step) return { gap: 'domain' };
  if (step.kind === 'own') return { url: step.origin };
  const given = subdomain?.trim();
  if (!given)
    return { gap: `the Workers subdomain of the account: set ${WORKERS_SUBDOMAIN_ENV} once (setx on Windows)` };
  if (!LABEL.test(given))
    throw new InvalidDomainError(
      `${WORKERS_SUBDOMAIN_ENV}: must be one DNS label (lowercase letters, digits and hyphens), got ${JSON.stringify(given)}`,
    );
  const url = new URL('https://workers.dev');
  url.hostname = [slug, given, 'workers.dev'].join('.');
  return { url: url.origin };
}

/** Reads `steps.domain` as saved; an absent step is undefined. Fails naming the field that has another shape. */
export function parseDomainStep(saved: unknown): DomainStep | undefined {
  if (saved === undefined) return undefined;
  const fail = (at: string, problem: string) => new InvalidDomainError(`steps.domain${at} ${problem}`);
  if (!isRecord(saved)) throw fail('', 'must be an object');
  if (saved.version !== 1) throw fail('.version', 'must be 1');
  const allowed =
    saved.kind === 'own' ? ['version', 'kind', 'origin', 'dns', 'confirmedBy'] : ['version', 'kind', 'confirmedBy'];
  for (const key of Object.keys(saved)) if (!allowed.includes(key)) throw fail(`.${key}`, 'is not a known key');
  if (saved.kind !== 'own' && saved.kind !== 'workers') throw fail('.kind', 'must be "own" or "workers"');
  if (typeof saved.confirmedBy !== 'string' || saved.confirmedBy === '') throw fail('.confirmedBy', 'must be text');
  if (saved.kind === 'workers') return workersDomain(saved.confirmedBy);
  try {
    return ownDomain(saved.origin as string, saved.dns as string, saved.confirmedBy);
  } catch (error) {
    if (error instanceof InvalidDomainError) throw fail(`.${error.message.split(':')[0]}`, error.message);
    throw error;
  }
}
