// Rules (US-23 S4, S5; spec 014 D1; US-24 S4, S5): index.astro writes no section by hand and renders only the
// composition; without SITE_COMPOSITION it is the default one, the Clasica variant of each type. The ids belong to the
// type, not to the variant, so a type appears once per composition. Hours and location are two sections: hours with
// confirmed hours, location with a confirmed address or service area; team, gallery, prices and testimonials with at
// least one confirmed item. The header links each section the page has, in page order.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_COMPOSITION, loadComposition, navLinks, parseComposition } from '../src/lib/sections.ts';
import { FIXTURES, fixtureData, readPages, relevamientoOf, siteOf, VARIANTS } from './lib/build.mjs';
import { srcDir } from './lib/paths.mjs';

const TARGETS = { ...VARIANTS, ...FIXTURES };
const home = async (out) => (await readPages(out)).find((p) => p.rel === 'index.html').html;
const mainOf = (html) => html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
const sectionIds = (html) =>
  [...mainOf(html).matchAll(/<section\b([^>]*)>/g)].map((m) => m[1].match(/\bid="([^"]+)"/)?.[1] ?? null);
const navHrefs = (html) =>
  [...(html.match(/<nav\b[\s\S]*?<\/nav>/)?.[0] ?? '').matchAll(/<ul class="bar[^"]*"[^>]*>([\s\S]*?)<\/ul>/g)].flatMap(
    (m) => [...m[1].matchAll(/href="([^"]+)"/g)].map((h) => h[1]),
  );
const section = (html, id) => mainOf(html).match(new RegExp(`<section\\b[^>]*id="${id}"[\\s\\S]*?</section>`))?.[0];

describe('the default composition (S4)', () => {
  it('is the Clasica variant of every type, in page order (US-24 S5)', () => {
    assert.deepEqual(DEFAULT_COMPOSITION, [
      'hero/Clasica',
      'about/Clasica',
      'team/Clasica',
      'services/Clasica',
      'prices/Clasica',
      'gallery/Clasica',
      'testimonials/Clasica',
      'hours/Clasica',
      'location/Clasica',
      'contact/Clasica',
      'faq/Clasica',
    ]);
  });

  it('is what the build uses without a composition file', () => {
    assert.deepEqual(loadComposition(''), parseComposition(DEFAULT_COMPOSITION));
  });

  it('a type twice in a composition fails naming it: its ids would repeat', () => {
    assert.throws(() => parseComposition(['about/Clasica', 'hero/Clasica', 'about/Otra']), {
      message: 'composition[2]: "about/Otra" repeats the type "about" (one variant per type)',
    });
  });

  it('each type has at least three variants (S1)', () => {
    for (const key of DEFAULT_COMPOSITION) {
      const type = key.split('/')[0];
      const variants = readdirSync(path.join(srcDir, 'sections', type)).filter((f) => f.endsWith('.astro'));
      assert.ok(variants.length >= 3, `${type}: ${variants.join(', ')}`);
    }
  });

  it('index.astro writes no section by hand', async () => {
    const source = await readFile(path.join(srcDir, 'pages', 'index.astro'), 'utf8');
    assert.doesNotMatch(source, /<section\b/);
  });
});

describe('sections, ids and header links follow the confirmed data (S4, S5)', () => {
  for (const [name, target] of Object.entries(TARGETS)) {
    it(`${name}: one section per type with data, with the id of its type, and a header link to each`, async () => {
      const site = siteOf(target.data);
      const html = await home(target.out);
      const expected = [
        null,
        'nosotros',
        ...(site.team.length > 0 ? ['equipo'] : []),
        ...site.sections.map((s) => s.id),
        ...(site.prices.length > 0 ? ['precios'] : []),
        ...(site.gallery.length > 0 ? ['galeria'] : []),
        ...(site.testimonials.length > 0 ? ['testimonios'] : []),
        ...(site.hours.length > 0 ? ['horarios'] : []),
        ...(site.address || site.areaServed.length > 0 ? ['ubicacion'] : []),
        'contacto',
        ...(site.faq.length > 0 ? ['preguntas'] : []),
      ];
      assert.deepEqual(sectionIds(html), expected);
      const links = navLinks(
        site,
        parseComposition(DEFAULT_COMPOSITION).map((e) => e.type),
      ).map((l) => l.href);
      // "Servicios" links to the first free section of the brief (US-27 FR-010); the others have no link of their own.
      assert.deepEqual(
        links,
        expected
          .filter((id) =>
            [
              site.sections[0]?.id,
              'nosotros',
              'equipo',
              'precios',
              'galeria',
              'testimonios',
              'horarios',
              'ubicacion',
              'contacto',
              'preguntas',
            ].includes(id),
          )
          .map((id) => `/#${id}`),
      );
      assert.deepEqual(navHrefs(html), links);
    });
  }

  // US-24 S4 (#112): the four types of US-22 show with one confirmed item and link from the header; with none, neither.
  it('team, prices and testimonials with a confirmed item: a header link each, labelled; no gallery without one (US-24 S4)', async () => {
    const all = parseComposition(DEFAULT_COMPOSITION).map((e) => e.type);
    const people = siteOf((await fixtureData('people')).data);
    assert.deepEqual(
      navLinks(people, all).filter((l) => ['/#equipo', '/#precios', '/#galeria', '/#testimonios'].includes(l.href)),
      [
        { href: '/#equipo', label: 'Equipo' },
        { href: '/#precios', label: 'Precios' },
        { href: '/#testimonios', label: 'Testimonios' },
      ],
    );
    const small = siteOf((await fixtureData('small')).data);
    assert.deepEqual(
      navLinks(small, all).filter((l) => /equipo|precios|galeria|testimonios/.test(l.href)),
      [],
    );
  });

  it('hours and address are two sections: the address and "Cómo llegar" only in the location one (S5)', async () => {
    const html = await home(VARIANTS.address.out);
    const hours = section(html, 'horarios') ?? '';
    const location = section(html, 'ubicacion') ?? '';
    assert.match(hours, /<h2\b[^>]*>Horarios<\/h2>/);
    assert.doesNotMatch(hours, /<address|Cómo llegar/);
    assert.match(location, /<h2\b[^>]*>Ubicación<\/h2>/);
    assert.match(location, /<address\b/);
    assert.match(location, /Cómo llegar/);
  });

  it('with a service area and no address, the section is "Zona de atención": the area only, no address nor "Cómo llegar" (ADR-0035, L6)', async () => {
    const { brief } = relevamientoOf(VARIANTS.area);
    assert.equal(brief.address, undefined, 'the area example has no address');
    const html = await home(VARIANTS.area.out);
    const location = section(html, 'ubicacion') ?? '';
    assert.match(location, /<h2\b[^>]*>Zona de atención<\/h2>/);
    assert.doesNotMatch(location, /Ubicación|<h3\b/);
    for (const zone of brief.areaServed) assert.ok(location.includes(zone.name), zone.name);
    assert.doesNotMatch(location, /<address|Cómo llegar/);
    const site = siteOf(VARIANTS.area.data);
    assert.deepEqual(navLinks(site, ['location']), [{ href: '/#ubicacion', label: 'Zona de atención' }]);
    assert.doesNotMatch(html.match(/<nav\b[\s\S]*?<\/nav>/)?.[0] ?? '', /Ubicación/);
  });

  it('with an address, the section is "Ubicación" and the header says so', async () => {
    const site = siteOf(VARIANTS.address.data);
    assert.deepEqual(navLinks(site, ['location']), [{ href: '/#ubicacion', label: 'Ubicación' }]);
  });
});
