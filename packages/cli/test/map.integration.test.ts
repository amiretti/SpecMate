// Rules (US-27 T014, ADR-0043; data-model.md, "CLI"): `specmate map <slug> [confirm | remove]` over a real site folder.
// It needs the address and the coordinates confirmed, draws and records the map as found, Harvi confirms it, and any
// failure leaves everything as it was. The command runs in process with a fake source of streets, so no test can reach
// the network; what never asks for streets also runs as a real process. The client is invented (constitution XII).
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { SiteMap, StreetSource } from '../src/application/ports.ts';
import { type CliDeps, main } from '../src/cli/main.ts';
import { SpecmateError } from '../src/domain/errors.ts';
import { checkUrl } from '../src/domain/map.ts';
import { nodeClientFolder } from '../src/infrastructure/node-client-folder.ts';
import { nodeRelevamientoStore } from '../src/infrastructure/node-relevamiento-store.ts';
import { nodeSiteMap } from '../src/infrastructure/node-site-map.ts';
import { overpassStreetMapWith } from '../src/infrastructure/overpass-street-map.ts';
import { type Fixture, makeFixture, SLUG } from './lib/client-fixture.ts';
import { contractProblems } from './lib/map-contract.ts';
import { answer, PLACE, street, TOWN } from './lib/map-fixture.ts';

const BY = 'Harvi, fixture, 2026-12-31';
const sure = (value: unknown) => ({ state: 'confirmed', value, source: 'Harvi', confirmedBy: BY, delegated: false });
const ADDRESS = { street: 'Calle Secreta 1234', locality: 'Localidad Reservada', country: 'AR' };
const FIELDS = { name: sure('Taller Confidencial'), address: sure(ADDRESS), geo: sure(PLACE) };

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});
const setup = async (fields: Record<string, unknown> = FIELDS) => {
  fx = await makeFixture({}, { business: { version: 1, fields } });
};
const mapDir = () => path.join(fx.site, 'src', 'assets', 'map');
const mapFile = () => path.join(mapDir(), 'ubicacion.svg');
const source = (text: string) => {
  const asked: string[] = [];
  const street: StreetSource = {
    async ask(query) {
      asked.push(query);
      return text;
    },
  };
  return { asked, street };
};

async function run(args: string[], streetMap: StreetSource = source(TOWN).street, change: Partial<CliDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const status = await main(
    ['map', SLUG, ...args],
    { cwd: fx.sites, env: {}, out: (l) => out.push(l), err: (l) => err.push(l), stdin: async () => '' },
    {
      folder: nodeClientFolder,
      relevamiento: nodeRelevamientoStore,
      siteMap: nodeSiteMap,
      streetMap,
      now: () => new Date('2026-12-31T10:00:00.000Z'),
      specmateRoot: async () => fx.clientsRoot,
      ...change,
    } as unknown as CliDeps,
  );
  return { status, out: out.join('\n'), err: err.join('\n') };
}

describe('specmate map', () => {
  it('draws the map, saves it as found and says what is left to do', async () => {
    await setup();
    const res = await run([]);
    expect(res.err).toBe('');
    expect(res.status).toBe(0);
    const svg = await readFile(mapFile(), 'utf8');
    expect(contractProblems(svg)).toEqual([]);
    expect(await fx.step('map')).toEqual({
      version: 1,
      state: 'found',
      file: 'src/assets/map/ubicacion.svg',
      sha256: createHash('sha256').update(svg).digest('hex'),
      ...PLACE,
      fetchedAt: '2026-12-31T10:00:00.000Z',
    });
    expect(await fx.step('other')).toEqual({ keep: true });
    expect(res.out).toContain(mapFile());
    expect(res.out).toContain('Av. Inventada, Calle Imaginaria, Pasaje Ficticio');
    expect(res.out).toContain(`To confirm: open ${checkUrl(PLACE)} and see that the mark is on the business`);
    expect(res.out).toContain('specmate map confirm');
  });

  it('nothing of the client travels: only the query with its box', async () => {
    await setup();
    let request = '';
    const adapter = overpassStreetMapWith(async (init) => {
      request = JSON.stringify([init, String(init.body), [...new Headers(init.headers)]]);
      return new Response(TOWN);
    });
    expect((await run([], adapter)).status).toBe(0);
    expect(decodeURIComponent(request.replaceAll('+', ' '))).toContain('[bbox:');
    for (const secret of [SLUG, 'inventado', 'Confidencial', 'Secreta', '1234', 'Reservada', 'Harvi', fx.sites])
      expect(decodeURIComponent(request.replaceAll('+', ' ')).toLowerCase()).not.toContain(secret.toLowerCase());
  });

  it('run again it replaces the map, and a confirmed one goes back to found', async () => {
    await setup();
    await run([]);
    expect((await run(['confirm'])).status).toBe(0);
    const before = await readFile(mapFile(), 'utf8');
    const other = answer([
      street(
        'residential',
        [
          [0, 300],
          [1600, 300],
        ],
        'Otra Calle',
      ),
    ]);
    expect((await run([], source(other).street)).status).toBe(0);
    expect(await readFile(mapFile(), 'utf8')).not.toBe(before);
    const step = await fx.step('map');
    expect(step.state).toBe('found');
    expect(step).not.toHaveProperty('confirmedBy');
    expect(await readdir(mapDir())).toEqual(['ubicacion.svg']);
  });

  it('a street name cannot write to the terminal nor to the file as code', async () => {
    await setup();
    const evil = answer([
      street(
        'primary',
        [
          [0, 300],
          [1600, 300],
        ],
        '<script>x</script>',
      ),
      street(
        'secondary',
        [
          [0, 650],
          [1600, 650],
        ],
        'Rojo \u001b[31mx',
      ),
    ]);
    const res = await run([], source(evil).street);
    expect(res.out).toContain('<script>x</script>');
    expect(res.out + res.err).not.toContain('\u001b');
    expect(await readFile(mapFile(), 'utf8')).not.toContain('<script');
  });

  const { address, geo, name } = FIELDS;
  it.each<[string, Record<string, unknown>, string[]]>([
    ['without coordinates', { name, address }, ['geo (missing)']],
    ['without address', { name, geo }, ['address (missing)']],
    [
      'with both only found',
      { address: { state: 'found', value: ADDRESS }, geo: { state: 'found', value: PLACE } },
      ['address (to confirm)', 'geo (to confirm)'],
    ],
  ])('%s it asks for nothing and writes nothing', async (_, fields, missing) => {
    await setup(fields);
    const before = await fx.raw();
    const { asked, street } = source(TOWN);
    const res = await run([], street);
    expect(res.status).toBe(1);
    for (const gap of missing) expect(res.err).toContain(gap);
    expect(asked).toEqual([]);
    expect(await fx.raw()).toBe(before);
    expect(await readdir(fx.site)).toEqual(['relevamiento.json']);
  });

  it.each<[string, StreetSource]>([
    ['the source fails', { ask: () => Promise.reject(new SpecmateError('the street service is busy')) }],
    ['the answer is not JSON', source('<html>').street],
    ['there are no streets', source(answer([])).street],
  ])('%s: a clear error, and the earlier map and step stay', async (_, streetMap) => {
    await setup();
    await run([]);
    await run(['confirm']);
    const [raw, svg] = [await fx.raw(), await readFile(mapFile(), 'utf8')];
    const res = await run([], streetMap);
    expect(res.status).toBe(1);
    expect(res.err).toMatch(/^specmate map: /);
    expect(res.err).not.toContain('unexpected error');
    expect(await fx.raw()).toBe(raw);
    expect(await readFile(mapFile(), 'utf8')).toBe(svg);
  });

  it('a link in the way is refused and nothing is recorded', async () => {
    await setup();
    const outside = path.join(fx.work, 'afuera');
    await mkdir(outside);
    await mkdir(path.dirname(mapDir()), { recursive: true });
    await symlink(outside, mapDir(), 'junction');
    const before = await fx.raw();
    const res = await run([]);
    expect(res.status).toBe(1);
    expect(res.err).toContain('link');
    expect(await readdir(outside)).toEqual([]);
    expect(await fx.raw()).toBe(before);
  });
});

describe('a failure of the disk leaves no half map', () => {
  const failing = (what: 'write' | 'commit' | 'commit and restore') => {
    let writes = 0;
    const siteMap: SiteMap = {
      ...nodeSiteMap,
      async stage(site, svg) {
        const staged = await nodeSiteMap.stage(site, svg);
        return what === 'write' ? staged : { ...staged, commit: () => Promise.reject(new Error('EPERM')) };
      },
    };
    const relevamiento = {
      ...nodeRelevamientoStore,
      async writeStep(site: string, name: 'map', value: unknown) {
        writes += 1;
        if (what === 'write' || (what === 'commit and restore' && writes === 2)) throw new Error('disk full');
        await nodeRelevamientoStore.writeStep(site, name, value);
      },
    };
    return { siteMap, relevamiento } as Partial<CliDeps>;
  };

  it.each(['write', 'commit'] as const)('%s: the step and the folder are as before', async (what) => {
    await setup();
    const before = await fx.json();
    const res = await run([], undefined, failing(what));
    expect(res.status).toBe(1);
    expect(await fx.json()).toEqual(before);
    expect(await readdir(mapDir())).toEqual([]);
  });

  it('if the step cannot be put back it says so', async () => {
    await setup();
    const res = await run([], undefined, failing('commit and restore'));
    expect(res.status).toBe(1);
    expect(res.err).toContain('could not be restored');
    expect(await readdir(mapDir())).toEqual([]);
  });
});

describe('specmate map confirm', () => {
  it('is of Harvi, and says to build the brief', async () => {
    await setup();
    await run([]);
    const res = await run(['confirm']);
    expect(res.status).toBe(0);
    expect(await fx.step('map')).toMatchObject({
      state: 'confirmed',
      confirmedBy: 'Harvi, specmate map confirm, 2026-12-31',
    });
    expect(res.out).toContain('specmate brief');
  });

  it('without a map it fails', async () => {
    await setup();
    const res = await run(['confirm']);
    expect(res.status).toBe(1);
    expect(res.err).toContain('there is no map');
  });

  it('a map of other coordinates, or whose file is another or is gone, is not confirmed', async () => {
    await setup();
    await run([]);
    const step = await fx.step('map');
    const json = await fx.json();
    await writeFile(
      path.join(fx.site, 'relevamiento.json'),
      JSON.stringify({ ...json, steps: { ...json.steps, map: { ...step, latitude: 1 } } }),
    );
    expect((await run(['confirm'])).err).toContain('other coordinates');
    await writeFile(path.join(fx.site, 'relevamiento.json'), JSON.stringify(json));
    await writeFile(mapFile(), '<svg/>');
    expect((await run(['confirm'])).err).toContain('is not the map recorded in steps.map');
    expect((await run(['remove'])).status).toBe(0);
    await writeFile(path.join(fx.site, 'relevamiento.json'), JSON.stringify(json));
    expect((await run(['confirm'])).err).toContain('is not the map recorded in steps.map');
    expect((await fx.step('map')).state).toBe('found');
  });
});

describe('specmate map remove', () => {
  it('deletes the file and the step, and keeps the rest', async () => {
    await setup();
    await run([]);
    const res = await run(['remove']);
    expect(res.status).toBe(0);
    expect(res.out).toContain('Removed');
    expect((await fx.json()).steps).not.toHaveProperty('map');
    expect((await fx.json()).steps).toHaveProperty('business');
    expect(await readdir(mapDir())).toEqual([]);
    const again = await run(['remove']);
    expect(again.status).toBe(1);
    expect(again.err).toContain('there is no map');
  });

  it('works with a step edited by hand into something invalid, and with the file already gone', async () => {
    fx = await makeFixture({}, { map: { version: 9 } });
    expect((await run(['remove'])).status).toBe(0);
    expect((await fx.json()).steps).not.toHaveProperty('map');
  });
});

describe('as a real process, where no streets are asked for', () => {
  it('data set geo: found, confirmed, and to confirm again once changed', async () => {
    await setup({});
    const data = (...args: string[]) => fx.run(['data', SLUG, ...args]);
    const res = data('set', 'geo', '-20.5', '-10.25');
    expect(res.err).toBe('');
    expect(res.out).toContain('found: geo = -20.5, -10.25 (Harvi)');
    expect((await fx.step('business')).fields.geo).toEqual({
      state: 'found',
      value: { latitude: -20.5, longitude: -10.25 },
      source: 'Harvi',
    });
    expect(data('confirm', 'geo').status).toBe(0);
    expect((await fx.step('business')).fields.geo.state).toBe('confirmed');
    data('set', 'geo', '-20.6', '-10.25');
    expect((await fx.step('business')).fields.geo.state).toBe('found');
    expect(data('confirm', 'all').status).toBe(0);
    expect((await fx.step('business')).fields.geo.state).toBe('confirmed');
  });

  it.each([
    [['-20,5', '-10,25'], 1, 'geo: latitude'],
    [['-91', '0'], 1, 'geo: latitude'],
    [['0', '181'], 1, 'geo: longitude'],
    [['-20.5'], 2, 'set geo takes <latitude> <longitude>'],
    [['1', '2', '3'], 2, 'set geo takes <latitude> <longitude>'],
  ])('data set geo %j exits %i naming it, and changes nothing', async (args, status, message) => {
    await setup({});
    const before = await fx.raw();
    const res = fx.run(['data', SLUG, 'set', 'geo', ...args]);
    expect(res.status).toBe(status);
    expect(res.err).toContain(message);
    expect(await fx.raw()).toBe(before);
  });

  it('map without confirmed coordinates, confirm without a map and wrong usage', async () => {
    await setup({});
    expect(fx.run(['map', SLUG])).toMatchObject({ status: 1, err: expect.stringContaining('geo (missing)') });
    expect(fx.run(['map', SLUG, 'confirm']).status).toBe(1);
    for (const args of [['otro'], ['confirm', 'x'], ['--clients', 'x'], ['--check']])
      expect(fx.run(['map', SLUG, ...args]).status).toBe(2);
    expect(fx.run(['map']).status).toBe(2);
    expect(fx.run(['--help']).out).toContain('specmate map <slug> [confirm | remove]');
  });
});
