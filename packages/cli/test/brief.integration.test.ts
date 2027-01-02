// Rules (US-19 FR-008 to FR-011 · AC-2, AC-3, AC-7, AC-8, AC-9, AC-10; plan decisions 2, 3 and 5): `specmate brief <slug>`
// run as a real process. The brief is built from steps only when everything required is confirmed; otherwise nothing
// is written and every gap is named. The logo copies must still hash as recorded. The result passes the site's own
// parseRelevamiento (copied from the template, as specmate new does), carries a source and confirmedBy per datum, and
// never holds the references, the category, the action, the tone or the catalog sections. US-25 (FR-007, AC-7): what
// steps.content has confirmed is published with its provenance, and what is only found is not. Clients are invented.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { type FakeFile, type Fixture, makeFixture, SLUG, specmate } from './lib/client-fixture.ts';

const TEMPLATE_SITE = fileURLToPath(new URL('../../../templates/site/src/lib/site.ts', import.meta.url));
const { parseRelevamiento } = (await import(pathToFileURL(TEMPLATE_SITE).href)) as {
  parseRelevamiento: (input: unknown, options: { root: string }) => Record<string, unknown>;
};
const BY = 'Harvi, fixture, 2026-12-01';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
const IMAGE = { alt: 'Ilustración inventada de la vidriera' };

const ok = (value: unknown, source = 'Harvi') => ({
  state: 'confirmed',
  value,
  source,
  confirmedBy: BY,
  delegated: false,
});
const profile = (category: string) => ({
  version: 1,
  fields: {
    'business.category': ok(category, 'textos/a.txt'),
    'business.differentiator': ok('Atención sin turno', 'textos/a.txt'),
    'business.audience': ok('Vecinos del barrio', 'textos/a.txt'),
    'goal.action': ok('whatsapp', 'table'),
    'tone.choice': ok('close', 'table'),
  },
});
const business = (extra: Record<string, unknown> = {}) => ({
  version: 1,
  fields: {
    name: ok('Peluquería Inventada'),
    tagline: ok('Cortes cerca tuyo'),
    about: ok('Una peluquería de barrio inventada para los tests.'),
    whatsapp: ok({ display: '+54 351 555-0100', e164: '+543515550100' }),
    hours: ok([{ label: 'Semana', days: ['Monday', 'Tuesday'], opens: '09:00', closes: '18:00' }]),
    profiles: ok(['https://social.example/inventada']),
    ...extra,
  },
});
const ALL = {
  profile: profile('peluqueria'),
  business: business(),
  logo: { version: 1, resolution: 'wordmark', text: 'Peluquería Inventada', confirmedBy: BY },
  domain: { version: 1, kind: 'workers', confirmedBy: BY },
  sections: { version: 1, category: 'peluqueria', sections: [] },
  references: {
    version: 1,
    items: [{ url: 'https://lindo.example/', opinion: 'like', state: 'confirmed', confirmedBy: BY }],
  },
};

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});

/** A site with the template's validator and a brief that, like the one `specmate new` writes, carries an image. */
async function setup(steps: Record<string, unknown>, files: Record<string, FakeFile> = {}) {
  fx = await makeFixture(files, steps);
  await mkdir(path.join(fx.site, 'src', 'lib'), { recursive: true });
  await copyFile(TEMPLATE_SITE, path.join(fx.site, 'src', 'lib', 'site.ts'));
  const json = await fx.json();
  json.brief = { exampleNotice: 'Ejemplo inventado', image: IMAGE };
  await writeFile(path.join(fx.site, 'relevamiento.json'), `${JSON.stringify(json, null, 2)}\n`);
  return fx;
}
const brief = (args: string[] = [], subdomain = 'cuenta-inventada') =>
  specmate(['brief', SLUG, ...args], fx.sites, undefined, { SPECMATE_WORKERS_SUBDOMAIN: subdomain });

describe('gaps: nothing is written and each one is named (FR-008, AC-2)', () => {
  it('with no step done, --check and brief exit 1 listing the gaps, and the file is unchanged', async () => {
    await setup({});
    const before = await fx.raw();
    for (const args of [['--check'], []]) {
      const res = brief(args);
      expect(res.status).toBe(1);
      for (const gap of ['business.category', 'logo', 'name', 'a contact channel', 'domain'])
        expect(res.err + res.out).toContain(gap);
    }
    expect(await fx.raw()).toBe(before);
  });

  it('one unconfirmed datum is enough to stop it (SC-002)', async () => {
    await setup({
      ...ALL,
      business: business({ email: { state: 'found', value: 'hola@inventada.example', source: 'Harvi' } }),
    });
    const before = await fx.raw();
    const res = brief();
    expect(res.status).toBe(1);
    expect(res.err + res.out).toContain('email (to confirm)');
    expect(await fx.raw()).toBe(before);
  });

  it('the image of the example brief is not copied: without a confirmed cover the site has none (T015)', async () => {
    await setup(ALL);
    expect(brief().status).toBe(0);
    expect((await fx.json()).brief).not.toHaveProperty('image');
  });

  it('a relevamiento from before the cover still builds: its imageAlt is dropped (T015)', async () => {
    await setup({ ...ALL, business: business({ imageAlt: ok('Vidriera inventada') }) });
    const res = brief();
    expect(res.err).toBe('');
    expect((await fx.json()).brief).not.toHaveProperty('image');
  });

  it('without the Workers subdomain the site URL is a gap (AC-10)', async () => {
    await setup(ALL);
    const res = brief([], '');
    expect(res.status).toBe(1);
    expect(res.err + res.out).toContain('SPECMATE_WORKERS_SUBDOMAIN');
  });
});

describe('the brief, with everything confirmed (FR-009, FR-010, AC-3, AC-10)', () => {
  it('passes the site validator, carries provenance, and leaves out what is not published', async () => {
    await setup({
      ...ALL,
      profile: profile('psicologia'),
      business: business({ 'credential:license-number': ok('MP 0000') }),
    });
    const res = brief();
    expect(res.status).toBe(0);
    const json = await fx.json();
    const site = parseRelevamiento(json, { root: fx.site });
    expect(site.url).toBe('https://cliente-inventado.cuenta-inventada.workers.dev');
    expect(site.name).toBe('Peluquería Inventada');
    expect(site.credentials).toEqual([{ label: 'Matrícula profesional', value: 'MP 0000' }]);
    expect(site.contact).toEqual({ whatsapp: { display: '+54 351 555-0100', e164: '+543515550100' } });
    const written = json.brief as Record<string, unknown>;
    expect(written.name).toEqual({ text: 'Peluquería Inventada', source: 'Harvi', confirmedBy: BY });
    expect(written.exampleNotice).toBeUndefined();
    const text = JSON.stringify(written);
    // Of steps 2 to 4 only the differentiator and the action are published (US-27 FR-002, FR-003, over D1-B).
    expect(written.differentiator).toEqual({ text: 'Atención sin turno', source: 'textos/a.txt', confirmedBy: BY });
    expect(written.action).toEqual({ value: 'whatsapp', source: 'tabla de rubros', confirmedBy: BY });
    // Neither the category, the audience, the tone nor the references are.
    for (const absent of ['lindo.example', 'psicologia', 'Vecinos del barrio', '"close"'])
      expect(text, absent).not.toContain(absent);
    expect(written).not.toHaveProperty('sections');
    expect(json.steps.references).toEqual(ALL.references);
    expect(brief(['--check']).status).toBe(0);
  });

  it('a credential of a category no longer confirmed is not published (security review B1)', async () => {
    await setup({ ...ALL, business: business({ 'credential:license-number': ok('MP 0000') }) });
    expect(brief().status).toBe(0);
    expect(JSON.stringify((await fx.json()).brief)).not.toContain('MP 0000');
  });

  it('an own domain gives its origin', async () => {
    await setup({
      ...ALL,
      domain: { version: 1, kind: 'own', origin: 'https://inventada.example', dns: 'client', confirmedBy: BY },
    });
    expect(brief([], '').status).toBe(0);
    expect(((await fx.json()).brief as { site: { url: string } }).site.url).toBe('https://inventada.example');
  });
});

describe('the logo copies must still hash as recorded (FR-009, AC-7)', () => {
  it('a logo file passes; once its copy changes, the brief is not written and the file is named', async () => {
    await setup({ ...ALL, logo: undefined }, { 'logos/logo.svg': { kind: 'logo', content: SVG } });
    const pick = fx.run(['logo', SLUG, 'file', '1', '--alt', 'Logo inventado', ...fx.clients()]);
    expect(pick.status).toBe(0);
    expect(brief().status).toBe(0);
    expect(((await fx.json()).brief as { logo: unknown }).logo).toMatchObject({
      light: 'src/assets/brand/logo-claro.svg',
    });
    const copy = path.join(fx.site, 'src', 'assets', 'brand', 'logo-claro.svg');
    await writeFile(copy, `${SVG}\n<!-- changed -->`);
    const before = await fx.raw();
    const res = brief();
    expect(res.status).toBe(1);
    expect(res.err).toContain('src/assets/brand/logo-claro.svg');
    expect(await fx.raw()).toBe(before);
    expect(await readFile(copy, 'utf8')).toContain('changed');
  });
});

const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const JPG_SHA = createHash('sha256').update(JPG).digest('hex');
const copyOf = (use: 'team' | 'gallery' | 'cover') => `src/assets/photos/${use}-${JPG_SHA.slice(0, 8)}.jpg`;
const FROM = { source: 'textos/info.txt', confirmedBy: BY };
const QUOTE = 'una cita inventada del archivo';

/** An item of steps.content, confirmed unless `found`. */
const item = (value: unknown, found = false) => ({
  value,
  source: FROM.source,
  quote: QUOTE,
  state: found ? 'found' : 'confirmed',
  ...(found ? {} : { confirmedBy: BY }),
});
const photoOf = (use: 'team' | 'gallery' | 'cover', found = false) => ({
  file: 'fotos/Nombre del cliente.jpg',
  sha256: JPG_SHA,
  alt: 'Foto inventada',
  ...(found ? {} : { copiedTo: copyOf(use) }),
});
const galleryItem = (found = false) => {
  const { quote: _, ...rest } = item({ caption: 'El local' }, found);
  return { ...rest, source: 'fotos/Nombre del cliente.jpg', photo: photoOf('gallery', found) };
};

describe('the confirmed content is published, with its provenance (US-25 FR-007, AC-7)', () => {
  const writeComposition = (sections: unknown) =>
    writeFile(path.join(fx.site, 'composition.json'), JSON.stringify({ $schemaVersion: 1, sections }));

  /** A site whose photo copies are in place, as `specmate content confirm` leaves them. */
  async function withContent(content: Record<string, unknown>) {
    await setup({ ...ALL, content: { version: 1, ...content } });
    if ('custom' in content)
      await writeComposition([{ key: 'a-medida/Carta', reason: 'no la tiene la biblioteca', custom: true }]);
    await mkdir(path.join(fx.site, 'src', 'assets', 'photos'), { recursive: true });
    for (const use of ['team', 'gallery', 'cover'] as const) await writeFile(path.join(fx.site, copyOf(use)), JPG);
  }

  it.each<[string, (found: boolean) => unknown, unknown]>([
    [
      'sections',
      (found) => [item({ title: 'Servicios', items: ['Corte', 'Color'] }, found)],
      [{ id: 'servicios', title: 'Servicios', items: ['Corte', 'Color'], ...FROM }],
    ],
    [
      'team',
      (found) => [{ ...item({ name: 'Ana', role: 'Estilista', bio: 'Bio' }, found), photo: photoOf('team', found) }],
      [
        {
          name: 'Ana',
          role: 'Estilista',
          bio: 'Bio',
          photo: { file: copyOf('team'), alt: 'Foto inventada' },
          source: 'textos/info.txt, fotos/Nombre del cliente.jpg',
          confirmedBy: BY,
        },
      ],
    ],
    [
      'prices',
      (found) => [item({ concept: 'Corte', price: '$ 100', detail: 'Con lavado' }, found)],
      [{ concept: 'Corte', price: '$ 100', detail: 'Con lavado', ...FROM }],
    ],
    [
      'testimonials',
      (found) => [item({ text: 'Muy bueno', author: { given: 'Marta', family: 'Gómez' }, context: 'Vecina' }, found)],
      [{ text: 'Muy bueno', author: { given: 'Marta', family: 'Gómez' }, context: 'Vecina', ...FROM }],
    ],
    [
      'gallery',
      (found) => [galleryItem(found)],
      [
        {
          file: copyOf('gallery'),
          alt: 'Foto inventada',
          caption: 'El local',
          source: 'fotos/Nombre del cliente.jpg',
          confirmedBy: BY,
        },
      ],
    ],
    [
      'custom',
      (found) => ({ Carta: item({ title: 'Carta', text: 'Lo del día' }, found) }),
      { Carta: { title: 'Carta', text: 'Lo del día', ...FROM } },
    ],
  ])('%s: confirmed it is in the brief; only found it is not', async (key, content, expected) => {
    await withContent({ [key]: content(false) });
    const res = brief();
    expect(res.err).toBe('');
    expect(res.status).toBe(0);
    const json = await fx.json();
    expect((json.brief as Record<string, unknown>)[key]).toEqual(expected);
    // The site publishes it: its own schema reads a non-empty value.
    const site = parseRelevamiento(json, { root: fx.site });
    expect(Object.keys(site[key] as object)).toHaveLength(1);
    expect(brief(['--check']).status).toBe(0);
    await fx.cleanup();

    await withContent({ [key]: content(true) });
    expect(brief().status).toBe(0);
    expect((await fx.json()).brief).not.toHaveProperty(key);
  });

  it('a-medida content whose section is not in composition.json is a gap: the build would fail (T009)', async () => {
    await setup({ ...ALL, content: { version: 1, custom: { Carta: item({ title: 'Carta', text: 'Lo del día' }) } } });
    const before = await fx.raw();
    for (const args of [['--check'], []]) {
      const res = brief(args);
      expect(res.status).toBe(1);
      expect(res.err + res.out).toContain('custom.Carta');
      expect(res.err + res.out).toContain('a-medida/Carta');
    }
    expect(await fx.raw()).toBe(before);
  });

  it.each([
    ['not json', 'is not JSON'],
    ['{ "$schemaVersion": 1 }', 'has no list of sections'],
  ])('a composition.json that cannot be read (%s) fails naming it', async (text, problem) => {
    await setup({ ...ALL, content: { version: 1, custom: { Carta: item({ title: 'Carta', text: 'Lo del día' }) } } });
    await writeFile(path.join(fx.site, 'composition.json'), text);
    const res = brief();
    expect(res.status).toBe(1);
    expect(res.err).toContain('composition.json');
    expect(res.err).toContain(problem);
  });

  it('content confirmed after the brief turns --check to 1 until the brief is built again', async () => {
    await setup(ALL);
    expect(brief().status).toBe(0);
    const json = await fx.json();
    json.steps.content = { version: 1, prices: [item({ concept: 'Corte', price: '$ 100' })] };
    await writeFile(path.join(fx.site, 'relevamiento.json'), JSON.stringify(json));
    expect(brief(['--check']).status).toBe(1);
    expect(brief().status).toBe(0);
    expect(brief(['--check']).status).toBe(0);
  });

  it('a steps.content edited by hand into something invalid stops the brief, naming the field', async () => {
    await withContent({ team: [{ ...item({ name: 'Ana', role: 'Estilista' }), confirmedBy: undefined }] });
    const before = await fx.raw();
    const res = brief();
    expect(res.status).toBe(1);
    expect(res.err).toContain('steps.content.team[0].confirmedBy');
    expect(await fx.raw()).toBe(before);
  });

  it('the cover: confirmed it is the image of the brief; only found the site has none (T015)', async () => {
    const cover = (found = false) => [{ ...galleryItem(found), value: {}, photo: photoOf('cover', found) }];
    await withContent({ cover: cover() });
    const res = brief();
    expect(res.err).toBe('');
    const json = await fx.json();
    expect((json.brief as Record<string, unknown>).image).toEqual({
      file: copyOf('cover'),
      alt: 'Foto inventada',
      source: 'fotos/Nombre del cliente.jpg',
      confirmedBy: BY,
    });
    expect(parseRelevamiento(json, { root: fx.site }).image).toEqual({ file: copyOf('cover'), alt: 'Foto inventada' });
    expect(brief(['--check']).status).toBe(0);
    await fx.cleanup();

    await withContent({ cover: cover(true) });
    expect(brief().status).toBe(0);
    expect((await fx.json()).brief).not.toHaveProperty('image');
  });

  it.each(['team', 'gallery', 'cover'] as const)(
    'a %s photo copy replaced after it was confirmed stops the brief',
    async (use) => {
      await withContent({
        team: [{ ...item({ name: 'Ana', role: 'Estilista' }), photo: photoOf('team') }],
        gallery: [galleryItem()],
        cover: [{ ...galleryItem(), value: {}, photo: photoOf('cover') }],
      });
      expect(brief().status).toBe(0);
      await writeFile(path.join(fx.site, copyOf(use)), Uint8Array.from([...JPG, 9]));
      const before = await fx.raw();
      for (const args of [['--check'], []]) {
        const res = brief(args);
        expect(res.status).toBe(1);
        expect(res.err).toContain(`${copyOf(use)} is not the photo recorded in steps.content`);
      }
      expect(await fx.raw()).toBe(before);
    },
  );

  it('a photo copy that is gone stops the brief, naming it', async () => {
    await setup({ ...ALL, content: { version: 1, gallery: [galleryItem()] } });
    const before = await fx.raw();
    const res = brief();
    expect(res.status).toBe(1);
    expect(res.err).toContain(copyOf('gallery'));
    expect(await fx.raw()).toBe(before);
  });

  it('without steps.content the brief is the one of before (US-19)', async () => {
    await setup(ALL);
    expect(brief().status).toBe(0);
    const from = { source: 'Harvi', confirmedBy: BY };
    expect((await fx.json()).brief).toEqual({
      site: {
        url: 'https://cliente-inventado.cuenta-inventada.workers.dev',
        source: 'steps.domain: Workers URL',
        confirmedBy: BY,
      },
      name: { text: 'Peluquería Inventada', ...from },
      tagline: { text: 'Cortes cerca tuyo', ...from },
      about: { text: 'Una peluquería de barrio inventada para los tests.', ...from },
      differentiator: { text: 'Atención sin turno', source: 'textos/a.txt', confirmedBy: BY },
      action: { value: 'whatsapp', source: 'tabla de rubros', confirmedBy: BY },
      contact: { whatsapp: { display: '+54 351 555-0100', e164: '+543515550100', ...from } },
      hours: [{ label: 'Semana', days: ['Monday', 'Tuesday'], opens: '09:00', closes: '18:00', ...from }],
      profiles: [{ url: 'https://social.example/inventada', ...from }],
      allowedOrigins: [],
    });
  });
});

describe('an author whose name would be published whole (#114)', () => {
  const quoteOf = (author: Record<string, string>, extra: Record<string, unknown> = {}) => ({
    state: 'confirmed',
    value: { text: 'Muy buena atención, siempre.', author },
    source: 'textos/opiniones.txt',
    quote: 'Muy buena atención, siempre.',
    confirmedBy: BY,
    ...extra,
  });
  const withAuthors = (...testimonials: unknown[]) => setup({ ...ALL, content: { version: 1, testimonials } });

  it('is said each time, and does not stop the brief', async () => {
    await withAuthors(quoteOf({ given: 'Marta', family: 'Gómez' }), quoteOf({ given: 'Lucía Prueba' }));
    for (const args of [[], ['--check']]) {
      const res = brief(args);
      expect(res.err).toBe('');
      expect(res.status).toBe(0);
      expect(res.out.match(/^Notice: .*$/gm)).toEqual([
        'Notice: testimonials2: "Lucía Prueba" is published whole: if it holds the family name, remove it with specmate content and propose it again with the family name apart',
      ]);
    }
  });

  it('is not said of a single name, of one with its family name, nor of a testimonial still to confirm', async () => {
    await withAuthors(
      quoteOf({ given: 'Marta' }),
      quoteOf({ given: 'Ana María', family: 'Gómez' }),
      quoteOf({ given: 'Lucía Prueba' }, { state: 'found', confirmedBy: undefined }),
    );
    const res = brief();
    expect(res.status).toBe(0);
    expect(res.out).not.toContain('Notice');
  });
});

describe('the coordinates and the map (US-27 T014, ADR-0043)', () => {
  const PLACE = { latitude: -20.5, longitude: 10.25 };
  const MAP =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 800" aria-hidden="true"><path class="minor" d="M0,300l1600 0"/></svg>';
  const placed = business({
    address: ok({ street: 'Calle Inventada 1', locality: 'Córdoba', country: 'AR' }),
    geo: ok(PLACE),
  });
  const step = {
    version: 1,
    state: 'confirmed',
    file: 'src/assets/map/ubicacion.svg',
    sha256: createHash('sha256').update(MAP).digest('hex'),
    ...PLACE,
    fetchedAt: '2026-12-31T10:00:00.000Z',
    confirmedBy: BY,
  };
  const file = () => path.join(fx.site, 'src', 'assets', 'map', 'ubicacion.svg');
  async function withMap(map: unknown) {
    await setup({ ...ALL, business: placed, map });
    await mkdir(path.dirname(file()), { recursive: true });
    await writeFile(file(), MAP);
  }
  const refused = async (...problems: string[]) => {
    const before = await fx.raw();
    for (const args of [['--check'], []]) {
      const res = brief(args);
      expect(res.status).toBe(1);
      for (const problem of problems) expect(res.err + res.out).toContain(problem);
    }
    expect(await fx.raw()).toBe(before);
  };

  it('confirmed coordinates are published, and the site reads them', async () => {
    await setup({ ...ALL, business: placed });
    expect(brief().err).toBe('');
    const json = await fx.json();
    expect((json.brief as Record<string, unknown>).geo).toEqual({ ...PLACE, source: 'Harvi', confirmedBy: BY });
    expect(json.brief).not.toHaveProperty('map');
    expect(parseRelevamiento(json, { root: fx.site }).geo).toEqual(PLACE);
  });

  it('an address without its map does not stop the brief, and is said each time; with the map it is not', async () => {
    await setup({ ...ALL, business: placed });
    for (const args of [[], ['--check']]) {
      const res = brief(args);
      expect(res.status).toBe(0);
      expect(res.out).toContain('Notice: the location has no map: run specmate map');
    }
    await fx.cleanup();
    await withMap(step);
    expect(brief().out).not.toContain('Notice');
  });

  it('a confirmed map is published with its source, and the site reads it', async () => {
    await withMap(step);
    expect(brief().err).toBe('');
    const json = await fx.json();
    expect((json.brief as Record<string, unknown>).map).toEqual({
      file: 'src/assets/map/ubicacion.svg',
      sha256: step.sha256,
      source: 'OpenStreetMap',
      confirmedBy: BY,
    });
    expect(parseRelevamiento(json, { root: fx.site }).map).toEqual({
      file: 'src/assets/map/ubicacion.svg',
      sha256: step.sha256,
    });
    expect(brief(['--check']).status).toBe(0);
  });

  it('a map drawn again after the brief is not published with the confirmation of the earlier one', async () => {
    await withMap(step);
    expect(brief().err).toBe('');
    await writeFile(file(), MAP.replace('<svg ', '<svg  '));
    const { map } = (await fx.json()).brief as { map: { sha256: string } };
    expect(map.sha256).not.toBe(
      createHash('sha256')
        .update(await readFile(file()))
        .digest('hex'),
    );
    expect(brief(['--check']).status).toBe(1);
  });

  it('a map to confirm, or drawn for other coordinates, is a gap with its name', async () => {
    const { confirmedBy: _, ...found } = step;
    await withMap({ ...found, state: 'found' });
    await refused('map (to confirm');
    await fx.cleanup();
    await withMap({ ...step, longitude: 11 });
    await refused('map (it was drawn for other coordinates: run specmate map');
  });

  it('a map file changed or gone since it was drawn stops the brief', async () => {
    await withMap(step);
    await writeFile(file(), `${MAP}<!-- changed -->`);
    await refused('src/assets/map/ubicacion.svg is not the map recorded in steps.map');
    await rm(file());
    await refused('src/assets/map/ubicacion.svg is not the map recorded in steps.map');
  });
});

describe('changing a datum after the brief (AC-9)', () => {
  it('turns --check back to 1 until it is confirmed again', async () => {
    await setup(ALL);
    expect(brief().status).toBe(0);
    expect(fx.run(['data', SLUG, 'set', 'name', 'Otro Nombre']).status).toBe(0);
    const res = brief(['--check']);
    expect(res.status).toBe(1);
    expect(res.err + res.out).toContain('name (to confirm)');
  });
});
