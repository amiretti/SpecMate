// Rules (US-19 FR-006 · AC-10, AC-11, D2-A): step 12, the domain. An own domain is an https origin only, with who runs
// its DNS; without one, the site URL is the Workers one, derived from the client's slug and the account's subdomain,
// known before any deploy and without a network call. Values are invented.
import { describe, expect, it } from 'vitest';
import { SpecmateError } from '../src/domain/errors.ts';
import { ownDomain, parseDomainStep, siteUrlOf, workersDomain } from '../src/domain/site-domain.ts';

const BY = 'Harvi, specmate domain own, 2026-12-01';

describe('own domain (AC-11)', () => {
  it('keeps the https origin and who runs the DNS', () => {
    expect(ownDomain('https://Peluqueria-Inventada.example/', 'client', BY)).toEqual({
      version: 1,
      kind: 'own',
      origin: 'https://peluqueria-inventada.example',
      dns: 'client',
      confirmedBy: BY,
    });
  });

  it.each([
    ['http://inventada.example', 'origin'],
    ['https://inventada.example/inicio', 'origin'],
    ['https://inventada.example/?a=1', 'origin'],
    ['https://user:pass@inventada.example', 'origin'],
    ['https://*.inventada.example', 'origin'],
    ['https://localhost', 'origin'],
    ['https://127.0.0.1', 'origin'],
    ['no es una url', 'origin'],
  ])('%s fails naming the field', (origin, name) => {
    expect(() => ownDomain(origin, 'client', BY)).toThrow(SpecmateError);
    expect(() => ownDomain(origin, 'client', BY)).toThrow(name);
  });

  it('who runs the DNS is one of client, harvi or third-party', () => {
    expect(() => ownDomain('https://inventada.example', 'nadie', BY)).toThrow('dns');
  });
});

describe('Workers URL (AC-10)', () => {
  it('derives https://<slug>.<subdomain>.workers.dev', () => {
    expect(siteUrlOf(workersDomain(BY), 'cliente-inventado', 'cuenta-inventada')).toEqual({
      url: 'https://cliente-inventado.cuenta-inventada.workers.dev',
    });
  });

  it('without the subdomain the URL is a gap that says how to load it', () => {
    expect(siteUrlOf(workersDomain(BY), 'cliente-inventado', undefined)).toEqual({
      gap: 'the Workers subdomain of the account: set SPECMATE_WORKERS_SUBDOMAIN once (setx on Windows)',
    });
  });

  it('a subdomain that is not one DNS label fails naming the variable', () => {
    expect(() => siteUrlOf(workersDomain(BY), 'cliente-inventado', 'otra.cuenta')).toThrow(
      'SPECMATE_WORKERS_SUBDOMAIN',
    );
  });

  it('an own domain ignores the subdomain', () => {
    expect(siteUrlOf(ownDomain('https://inventada.example', 'harvi', BY), 'x', undefined)).toEqual({
      url: 'https://inventada.example',
    });
  });

  it('without step 12 the URL is a gap', () => {
    expect(siteUrlOf(undefined, 'cliente-inventado', 'cuenta-inventada')).toEqual({ gap: 'domain' });
  });
});

describe('steps.domain as saved', () => {
  it('round-trips both kinds and reads an absent step as undefined', () => {
    for (const step of [ownDomain('https://inventada.example', 'third-party', BY), workersDomain(BY)])
      expect(parseDomainStep(JSON.parse(JSON.stringify(step)))).toEqual(step);
    expect(parseDomainStep(undefined)).toBeUndefined();
  });

  it.each([
    [{ version: 1, kind: 'other', confirmedBy: BY }, 'steps.domain.kind'],
    [{ version: 1, kind: 'workers' }, 'steps.domain.confirmedBy'],
    [{ version: 1, kind: 'own', origin: 'http://x.example', dns: 'client', confirmedBy: BY }, 'origin'],
    [{ version: 1, kind: 'workers', confirmedBy: BY, extra: 1 }, 'steps.domain.extra'],
  ])('a hand-edited step with another shape fails naming the field', (saved, name) => {
    expect(() => parseDomainStep(saved)).toThrow(name);
  });
});
