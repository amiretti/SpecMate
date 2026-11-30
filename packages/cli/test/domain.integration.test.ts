// Rules (US-19 FR-006 · AC-10, AC-11, D2-A; plan "Comandos"): `specmate domain <slug>` run as a real process. It shows
// step 12 and the resulting site URL, records an own domain with who runs its DNS or the Workers URL, and a bad origin
// fails naming the field without changing a byte. No deploy, no network. Clients are invented.
import { afterEach, describe, expect, it } from 'vitest';
import { type Fixture, makeFixture, SLUG, specmate } from './lib/client-fixture.ts';

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});
const domain = (args: string[], env: Record<string, string | undefined> = {}) =>
  specmate(['domain', SLUG, ...args], fx.sites, undefined, { SPECMATE_WORKERS_SUBDOMAIN: '', ...env });

describe('specmate domain', () => {
  it('without step 12 shows it as missing and writes nothing', async () => {
    fx = await makeFixture({});
    const before = await fx.raw();
    const res = domain([]);
    expect(res.status).toBe(0);
    expect(res.out).toContain('missing: domain');
    expect(await fx.raw()).toBe(before);
  });

  it('workers: shows the URL from the slug and the subdomain, without any deploy (AC-10)', async () => {
    fx = await makeFixture({});
    const res = domain(['workers'], { SPECMATE_WORKERS_SUBDOMAIN: 'cuenta-inventada' });
    expect(res.status).toBe(0);
    expect(res.out).toContain('Site URL: https://cliente-inventado.cuenta-inventada.workers.dev');
    expect(await fx.step('domain')).toMatchObject({ version: 1, kind: 'workers' });
  });

  it('workers without the variable: saved, and the URL is pending with how to set it', async () => {
    fx = await makeFixture({});
    const res = domain(['workers']);
    expect(res.status).toBe(0);
    expect(res.out).toContain('Pending: the Workers subdomain of the account: set SPECMATE_WORKERS_SUBDOMAIN');
  });

  it('own: records the origin and who runs the DNS (AC-11)', async () => {
    fx = await makeFixture({});
    const res = domain(['own', 'https://inventada.example', '--dns', 'client']);
    expect(res.status).toBe(0);
    expect(res.out).toContain('Site URL: https://inventada.example');
    expect(await fx.step('domain')).toMatchObject({ kind: 'own', origin: 'https://inventada.example', dns: 'client' });
  });

  it.each([
    [['own', 'https://inventada.example/inicio', '--dns', 'client'], 'origin'],
    [['own', 'http://inventada.example', '--dns', 'client'], 'origin'],
    [['own', 'https://inventada.example', '--dns', 'nadie'], 'dns'],
  ])('%j fails naming %s and changes nothing', async (args, name) => {
    fx = await makeFixture({});
    const before = await fx.raw();
    const res = domain(args);
    expect(res.status).toBe(1);
    expect(res.err).toContain(name);
    expect(await fx.raw()).toBe(before);
  });

  it('own without --dns is a usage error', async () => {
    fx = await makeFixture({});
    expect(domain(['own', 'https://inventada.example']).status).toBe(2);
  });
});
