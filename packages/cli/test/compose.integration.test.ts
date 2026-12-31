// Rules (US-25 FR-001 to FR-003, FR-010; AC-1 to AC-3; contracts/cli.md; T004): `specmate compose <slug>` run as a
// real process over a site with the template's validator and section library. It needs the brief ready (built in
// memory from the steps, never written here); the base is the table, the agent's proposal arrives on stdin and is
// validated whole, Harvi confirms, sets, orders and removes, and only `confirm` writes composition.json at the root of
// the site. An adjustment changes no other file than composition.json and relevamiento.json. Clients are invented.
import { spawnSync } from 'node:child_process';
import { copyFile, cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { type FakeFile, type Fixture, makeFixture, SLUG, specmate } from './lib/client-fixture.ts';

const TEMPLATE = fileURLToPath(new URL('../../../templates/site/', import.meta.url));
const BY = 'Harvi, fixture, 2026-12-13';
const ok = (value: unknown, source = 'Harvi') => ({
  state: 'confirmed',
  value,
  source,
  confirmedBy: BY,
  delegated: false,
});
const section = (type: string) => ({ type, missing: [], files: [], confirmedBy: BY, delegated: false });
const TYPES = ['hero', 'about', 'gallery', 'hours', 'location', 'contact'];

const steps = (action = 'book') => ({
  profile: {
    version: 1,
    fields: {
      'business.category': ok('restaurante', 'textos/a.txt'),
      'business.differentiator': ok('Pastas caseras', 'textos/a.txt'),
      'business.audience': ok('Familias del barrio', 'textos/a.txt'),
      'goal.action': ok(action, 'table'),
      'tone.choice': ok('close', 'table'),
    },
  },
  business: {
    version: 1,
    fields: {
      name: ok('Cantina Inventada'),
      tagline: ok('Pastas de la casa'),
      about: ok('Una cantina inventada para los tests.'),
      whatsapp: ok({ display: '+54 351 555-0100', e164: '+543515550100' }),
      hours: ok([{ label: 'Semana', days: ['Monday', 'Tuesday'], opens: '12:00', closes: '23:00' }]),
      areaServed: ok('Centro'),
    },
  },
  logo: { version: 1, resolution: 'wordmark', text: 'Cantina Inventada', confirmedBy: BY },
  domain: { version: 1, kind: 'workers', confirmedBy: BY },
  sections: { version: 1, category: 'restaurante', sections: TYPES.map(section) },
});

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});

/** A site with the template's schema, its section helpers and its variants, as `specmate new` leaves it. */
async function setup(given: Record<string, unknown> = steps(), files: Record<string, FakeFile> = {}) {
  fx = await makeFixture(files, given);
  await mkdir(path.join(fx.site, 'src', 'lib'), { recursive: true });
  for (const file of ['site.ts', 'sections.ts'])
    await copyFile(path.join(TEMPLATE, 'src', 'lib', file), path.join(fx.site, 'src', 'lib', file));
  await cp(path.join(TEMPLATE, 'src', 'sections'), path.join(fx.site, 'src', 'sections'), { recursive: true });
  return fx;
}
const compose = (args: string[] = [], input?: string) =>
  specmate(['compose', SLUG, ...args], fx.sites, input, { SPECMATE_WORKERS_SUBDOMAIN: 'cuenta-inventada' });

it('a section with content confirmed enters the composition; only found, it stays missing (US-25 FR-007)', async () => {
  const item = {
    value: { concept: 'Ravioles', price: '$ 100' },
    source: 'textos/a.txt',
    quote: 'ravioles de la casa',
    state: 'found',
  };
  const given = {
    ...steps(),
    sections: { version: 1, category: 'restaurante', sections: ['hero', 'prices'].map(section) },
  };
  await setup({ ...given, content: { version: 1, prices: [item] } });
  expect(compose().out).toMatch(/Missing .*: prices/);
  await fx.cleanup();
  await setup({ ...given, content: { version: 1, prices: [{ ...item, state: 'confirmed', confirmedBy: BY }] } });
  const res = compose();
  expect(res.out).toContain('prices/Tarjetas · los precios a la vista, para comparar');
  expect(res.out).not.toContain('Missing');
});

const compositionJson = async () => JSON.parse(await readFile(path.join(fx.site, 'composition.json'), 'utf8'));
const exists = (file: string) =>
  stat(file).then(
    () => true,
    () => false,
  );

describe('the composition shown: the table, with a reason per section (FR-001, AC-1)', () => {
  it('lists the base in order with its reasons and the sections without data as missing, writing nothing', async () => {
    await setup();
    const before = await fx.raw();
    const res = compose();
    expect(res.status, res.err).toBe(0);
    expect(res.out).toContain('hero/Centrada · objetivo: turno');
    expect(res.out).toContain('about/Clasica · variante base');
    expect(res.out.indexOf('hero/Centrada')).toBeLessThan(res.out.indexOf('contact/Clasica'));
    expect(res.out).toMatch(/[Mm]issing.*gallery/);
    expect(await fx.raw()).toBe(before);
    expect(await exists(path.join(fx.site, 'composition.json'))).toBe(false);
  });

  it('with the brief not ready it fails naming what is missing, writing nothing', async () => {
    const { logo: _, ...rest } = steps();
    await setup(rest);
    const before = await fx.raw();
    const res = compose();
    expect(res.status).toBe(1);
    expect(res.err).toContain('logo');
    expect(await fx.raw()).toBe(before);
  });
});

describe('the agent proposes, Harvi confirms (FR-001 option C, FR-010, AC-1, AC-2)', () => {
  const change = (variant: string, type = 'hours') =>
    JSON.stringify({ changes: [{ type, variant, reason: 'horario largo: una franja se lee de un vistazo' }] });

  it('confirm names the drawing of the confirmed trade when the site has it (US-27)', async () => {
    await setup();
    const drawings = path.join(fx.site, 'src', 'assets', 'drawings');
    await mkdir(drawings, { recursive: true });
    await writeFile(path.join(drawings, 'ferreteria.svg'), '<svg/>');
    expect(compose(['confirm', 'all']).status).toBe(0);
    expect(await compositionJson()).not.toHaveProperty('drawing');
    await writeFile(path.join(drawings, 'restaurante.svg'), '<svg/>');
    expect(compose(['confirm', 'all']).status).toBe(0);
    expect((await compositionJson()).drawing).toBe('restaurante');
  });

  it('a valid proposal stays found; confirm writes composition.json with the base and the change', async () => {
    await setup();
    const proposed = compose(['propose'], change('Franja'));
    expect(proposed.status, proposed.err).toBe(0);
    expect((await fx.step('composition')).changes).toEqual([
      { type: 'hours', variant: 'Franja', reason: 'horario largo: una franja se lee de un vistazo', state: 'found' },
    ]);
    expect(await exists(path.join(fx.site, 'composition.json'))).toBe(false);
    const confirmed = compose(['confirm', 'all']);
    expect(confirmed.status, confirmed.err).toBe(0);
    expect(await compositionJson()).toEqual({
      $schemaVersion: 1,
      sections: [
        { key: 'hero/Centrada', reason: 'objetivo: turno' },
        { key: 'about/Clasica', reason: 'variante base' },
        { key: 'hours/Franja', reason: 'horario largo: una franja se lee de un vistazo' },
        { key: 'location/Clasica', reason: 'variante base' },
        { key: 'contact/Clasica', reason: 'variante base' },
      ],
    });
  });

  it('two sections in a row that move with the scroll are not confirmed: it names them (US-27 FR-007)', async () => {
    await setup();
    await copyFile(path.join(TEMPLATE, 'src', 'lib', 'rhythm.ts'), path.join(fx.site, 'src', 'lib', 'rhythm.ts'));
    expect(compose(['confirm', 'all']).status).toBe(0);
    const before = await compositionJson();
    await writeFile(
      path.join(fx.site, 'src', 'lib', 'rhythm.ts'),
      "export const scrolls = (keys) => { throw new Error(keys[1] + ' and ' + keys[2] + ' both move'); };",
    );
    const res = compose(['confirm', 'all']);
    expect(res.status).toBe(1);
    expect(res.err).toContain('about/Clasica and hours/Clasica both move');
    expect(await compositionJson()).toEqual(before);
    await writeFile(path.join(fx.site, 'src', 'lib', 'rhythm.ts'), 'export const RHYTHM = {};');
    expect(compose(['confirm', 'all']).status).toBe(0);
  });

  it('confirm with nothing proposed writes the base', async () => {
    await setup();
    expect(compose(['confirm']).status).toBe(0);
    expect((await compositionJson()).sections[0]).toEqual({ key: 'hero/Centrada', reason: 'objetivo: turno' });
  });

  for (const [label, input, message] of [
    ['a variant without a file', change('NoExiste'), 'changes[0].variant "NoExiste" has no file'],
    [
      'a section without confirmed data',
      change('Cinta', 'gallery'),
      'changes[0].type "gallery" is not in the composition',
    ],
    ['a type of no section', change('Clasica', 'servicios'), 'changes[0].type "servicios"'],
    ['text that is not JSON', '{ nope', 'not valid JSON'],
  ] as const)
    it(`${label} is rejected naming it, and nothing is written (AC-2)`, async () => {
      await setup();
      const before = await fx.raw();
      const res = compose(['propose'], input);
      expect(res.status).toBe(1);
      expect(res.err).toContain(message);
      expect(await fx.raw()).toBe(before);
      expect(await exists(path.join(fx.site, 'composition.json'))).toBe(false);
    });

  it('usage errors exit 2', async () => {
    await setup();
    expect(compose(['set', 'hours']).status).toBe(2);
    expect(compose(['nope']).status).toBe(2);
    expect(compose(['confirm', 'a', 'b']).status).toBe(2);
    expect(compose(['propose', 'x']).status).toBe(2);
  });
});

describe('an adjustment changes only the composition (ADR-0032 point 5, AC-3)', () => {
  it('set, order and remove, then confirm: only composition.json and relevamiento.json change', async () => {
    await setup();
    expect(compose(['confirm']).status).toBe(0);
    const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.site, encoding: 'utf8' });
    git('init', '-q');
    git('add', '-A');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'base');
    for (const args of [
      ['set', 'hours', 'Tarjetas'],
      ['remove', 'about'],
      ['order', 'hero,contact,hours,location'],
      ['confirm'],
    ]) {
      const res = compose(args);
      expect(res.status, `${args.join(' ')}: ${res.err}`).toBe(0);
    }
    expect((await compositionJson()).sections.map((s: { key: string }) => s.key)).toEqual([
      'hero/Centrada',
      'contact/Clasica',
      'hours/Tarjetas',
      'location/Clasica',
    ]);
    const changed = git('status', '--porcelain')
      .stdout.split('\n')
      .filter(Boolean)
      .map((line) => line.slice(3));
    expect(changed.sort()).toEqual(['composition.json', 'relevamiento.json']);
  });

  it('confirm is all or nothing: when composition.json cannot be written, the step is not saved either', async () => {
    await setup();
    expect(
      compose(['propose'], JSON.stringify({ changes: [{ type: 'hours', variant: 'Franja', reason: 'r' }] })).status,
    ).toBe(0);
    await mkdir(path.join(fx.site, 'composition.json'));
    const before = await fx.raw();
    const res = compose(['confirm']);
    expect(res.status).toBe(1);
    expect(res.err).toContain('composition.json is not a regular file');
    expect(await fx.raw()).toBe(before);
    expect((await fx.step('composition')).changes[0].state).toBe('found');
  });

  it('a composition.json that is a link is not written through', async () => {
    await setup();
    const target = path.join(fx.work, 'outside.json');
    await writeFile(target, '{}');
    const { symlink } = await import('node:fs/promises');
    try {
      await symlink(target, path.join(fx.site, 'composition.json'), 'file');
    } catch {
      return; // no symlink privilege on this machine
    }
    const res = compose(['confirm']);
    expect(res.status).toBe(1);
    expect(res.err).toContain('composition.json');
    expect(await readFile(target, 'utf8')).toBe('{}');
  });
});

describe('confirm, one type or all (contracts/cli.md)', () => {
  const change = (type: string, variant: string) => JSON.stringify({ changes: [{ type, variant, reason: 'r' }] });

  it('confirm <type> confirms only that type; with nothing pending for it, it fails naming it and writes nothing', async () => {
    await setup();
    expect(compose(['propose'], change('hours', 'Franja')).status).toBe(0);
    const before = await fx.raw();
    const none = compose(['confirm', 'location']);
    expect(none.status).toBe(1);
    expect(none.err).toContain('no proposed change for "location"');
    expect(await fx.raw()).toBe(before);
    expect(await exists(path.join(fx.site, 'composition.json'))).toBe(false);
    const res = compose(['confirm', 'hours']);
    expect(res.status, res.err).toBe(0);
    expect((await compositionJson()).sections.map((s: { key: string }) => s.key)).toContain('hours/Franja');
  });

  it('a variant of the table missing from the site library fails naming it, and nothing is written', async () => {
    await setup();
    const { rm } = await import('node:fs/promises');
    await rm(path.join(fx.site, 'src', 'sections', 'hero', 'Centrada.astro'));
    const before = await fx.raw();
    const res = compose(['confirm']);
    expect(res.status).toBe(1);
    expect(res.err).toContain('"hero/Centrada" has no file src/sections/hero/Centrada.astro');
    expect(await fx.raw()).toBe(before);
    expect(await exists(path.join(fx.site, 'composition.json'))).toBe(false);
  });

  it.skipIf(process.platform !== 'win32')(
    'when the step cannot be saved after composition.json was replaced, the message says so',
    async () => {
      await setup();
      const { chmod } = await import('node:fs/promises');
      const file = path.join(fx.site, 'relevamiento.json');
      await chmod(file, 0o444);
      try {
        const res = compose(['confirm']);
        expect(res.status).toBe(1);
        expect(res.err).toContain('composition.json was written, but steps.composition could not be saved');
        expect(res.err).toContain('run specmate compose confirm again');
      } finally {
        await chmod(file, 0o644);
      }
    },
  );
});

describe('what compose says and needs', () => {
  it('a site without a section library fails naming it', async () => {
    await setup();
    const { rm } = await import('node:fs/promises');
    await rm(path.join(fx.site, 'src', 'sections'), { recursive: true });
    const res = compose();
    expect(res.status).toBe(1);
    expect(res.err).toContain('has no section library');
    expect(res.err).toContain(path.join('src', 'sections'));
  });

  it('when the sections changed, showing announces what the next change drops, and the next change does it', async () => {
    await setup();
    expect(compose(['remove', 'about']).status).toBe(0);
    const json = await fx.json();
    (json.steps.sections as { sections: { type: string }[] }).sections = TYPES.filter((t) => t !== 'location').map(
      section,
    );
    await writeFile(path.join(fx.site, 'relevamiento.json'), `${JSON.stringify(json, null, 2)}\n`);
    const before = await fx.raw();
    const shown = compose();
    expect(shown.status, shown.err).toBe(0);
    expect(shown.out).toContain('the next change drops the saved order');
    expect(shown.out).not.toContain('were dropped');
    expect(await fx.raw()).toBe(before);
    const changed = compose(['set', 'hours', 'Franja']);
    expect(changed.status, changed.err).toBe(0);
    expect(changed.out).toContain('were dropped');
    expect((await fx.step('composition')).order).toBeUndefined();
    expect(compose().out).not.toContain('the next change drops');
  });
});

describe('an a-medida section, end to end (US-25 FR-008, AC-8; T009)', () => {
  const CARTA = path.join(TEMPLATE, 'test', 'fixtures', 'sections', 'a-medida', 'Carta.astro');
  const TEXT = 'Vinos por copa: Malbec y Torrontés de la zona.';
  const env = { SPECMATE_WORKERS_SUBDOMAIN: 'cuenta-inventada' };
  const run = (args: string[], input?: string) => specmate(args, fx.sites, input, env);
  const content = JSON.stringify({
    custom: {
      Carta: {
        value: { title: 'Vinos por copa', items: ['Malbec', 'Torrontés'] },
        source: 'textos/vinos.txt',
        quote: 'Malbec y Torrontés de la zona',
      },
    },
  });
  const proposal = JSON.stringify({
    changes: [{ type: 'a-medida', variant: 'Carta', reason: 'carta de vinos: no la tiene la biblioteca' }],
  });

  async function withCarta() {
    await setup(steps(), { 'textos/vinos.txt': { kind: 'text', content: TEXT } });
    await mkdir(path.join(fx.site, 'src', 'sections', 'a-medida'), { recursive: true });
    await copyFile(CARTA, path.join(fx.site, 'src', 'sections', 'a-medida', 'Carta.astro'));
  }

  it('is proposed, gets its content, and is written marked custom; the template accepts both files', async () => {
    await withCarta();
    const early = run(['content', SLUG, 'propose', ...fx.clients()], content);
    expect(early.status).toBe(1);
    expect(early.err).toContain('proposal.custom.Carta: the composition has no a-medida section "Carta"');

    const proposed = compose(['propose'], proposal);
    expect(proposed.status, proposed.err).toBe(0);
    expect(proposed.out).toContain('a-medida/Carta · carta de vinos: no la tiene la biblioteca · a medida · se cotiza');

    const empty = compose(['confirm']);
    expect(empty.status).toBe(1);
    expect(empty.err).toContain('"a-medida/Carta" has no confirmed content');
    expect(await exists(path.join(fx.site, 'composition.json'))).toBe(false);

    expect(run(['content', SLUG, 'propose', ...fx.clients()], content).err).toBe('');
    expect(run(['content', SLUG, 'confirm', 'custom1']).err).toBe('');
    const confirmed = compose(['confirm']);
    expect(confirmed.status, confirmed.err).toBe(0);
    expect(confirmed.out).toMatch(/\d\. a-medida\/Carta · .* · a medida · se cotiza/);
    const written = await compositionJson();
    expect(written.sections.at(-1)).toEqual({
      key: 'a-medida/Carta',
      reason: 'carta de vinos: no la tiene la biblioteca',
      custom: true,
    });
    const built = run(['brief', SLUG]);
    expect(built.status, built.err + built.out).toBe(0);

    const lib = (file: string) => import(pathToFileURL(path.join(TEMPLATE, 'src', 'lib', file)).href);
    const { parseRelevamiento } = await lib('site.ts');
    const { parseComposition, checkCustomContent } = await lib('sections.ts');
    const site = parseRelevamiento(await fx.json(), { root: fx.site });
    expect(site.custom).toEqual({ Carta: { title: 'Vinos por copa', items: ['Malbec', 'Torrontés'] } });
    expect(() => checkCustomContent(site, parseComposition(written))).not.toThrow();
  });

  it('Harvi sets it, orders it by its key and removes it; its content left behind is a gap of the brief', async () => {
    await withCarta();
    expect(compose(['set', 'a-medida', 'Carta']).err).toBe('');
    run(['content', SLUG, 'propose', ...fx.clients()], content);
    run(['content', SLUG, 'confirm', 'custom']);
    // Set and with content, but composition.json, what the build reads, does not have it yet.
    const early = run(['brief', SLUG]);
    expect(early.status).toBe(1);
    expect(early.err + early.out).toContain('a-medida/Carta is not in composition.json');
    expect(compose(['order', 'hero,a-medida/Carta,about,hours,location,contact']).err).toBe('');
    expect(compose(['confirm']).err).toBe('');
    expect((await compositionJson()).sections[1].key).toBe('a-medida/Carta');
    expect(run(['brief', SLUG]).status).toBe(0);
    expect(compose(['remove', 'a-medida/Carta']).err).toBe('');
    expect(compose(['confirm']).err).toBe('');
    expect(run(['brief', SLUG, '--check']).status).toBe(1);
    expect(run(['content', SLUG, 'remove', 'custom1']).err).toBe('');
    expect(run(['brief', SLUG]).status).toBe(0);
    expect((await fx.json()).brief).not.toHaveProperty('custom');
  });
});
