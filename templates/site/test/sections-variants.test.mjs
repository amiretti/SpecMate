// Rules (US-23 S3, S4, S6; ADR-0035; US-24 S2, S3, S4): every variant of src/sections/, built on five briefs, keeps the contract of src/sections/README.md: with its data it renders its section with the id of its type
// and every confirmed datum; without it, nothing (no section, heading or link); an unconfirmed datum never shows; and a
// location without a confirmed address shows the service area as "Zona de atención", with no address nor "Cómo llegar".
// A team or gallery photo is a <picture> of the published AVIF and WebP (never the client's file), with its alt, width
// and height, each file at most 250 KB (ADR-0030); a testimonial's author shows as "Marta G.", never the full surname.
// The k-th variant of each type is built together (one build per brief and k), in a copy of the template outside the
// worktree, so the run never touches dist/ nor the shared .astro/ state. SECTION_VARIANT_TYPES="hero,about" limits it
// to some types (for a writer working on them alone).
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { contactLinks } from '../src/lib/contact.ts';
import { DEFAULT_COMPOSITION, SECTION_IDS } from '../src/lib/sections.ts';
import { addressText, directionsUrl, hoursText } from '../src/lib/site.ts';
import { CONTENT } from './fixtures/sites/content.mjs';
import { HIDDEN } from './fixtures/sites/people.mjs';
import { apart } from './lib/apart.mjs';
import { buildSite, fixtureData, readPages, siteOf, VARIANTS, writeFixturePhotos } from './lib/build.mjs';
import { tags, visibleText } from './lib/html.mjs';
import { srcDir } from './lib/paths.mjs';
import { listFiles } from './lib/scan.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const TYPES = DEFAULT_COMPOSITION.map((key) => key.split('/')[0]);
const only = process.env.SECTION_VARIANT_TYPES?.split(',').map((t) => t.trim());
const types = TYPES.filter((type) => !only || only.includes(type));
const variantsOf = (type) =>
  readdirSync(path.join(srcDir, 'sections', type))
    .filter((f) => f.endsWith('.astro'))
    .map((f) => f.replace(/\.astro$/, ''))
    .sort();
const VARIANTS_BY_TYPE = Object.fromEntries(types.map((type) => [type, variantsOf(type)]));
const rounds = Math.max(...Object.values(VARIANTS_BY_TYPE).map((list) => list.length));
/** Round k: the k-th variant of each type that has one, in page order. */
const round = (k) =>
  apart(types.flatMap((type) => (VARIANTS_BY_TYPE[type][k] ? [`${type}/${VARIANTS_BY_TYPE[type][k]}`] : [])));

/** The header label of each type of US-24 (S4). */
const NAV_LABEL = { team: 'Equipo', gallery: 'Galería', prices: 'Precios', testimonials: 'Testimonios' };
/** The cap of ADR-0030 for every published image, as dist-assets measures it. */
const MAX_IMAGE_BYTES = 250 * 1000;

const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const mainOf = (html) => html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
const sectionById = (html, id) =>
  mainOf(html).match(new RegExp(`<section\\b[^>]*\\bid="${id}"[\\s\\S]*?</section>`))?.[0];
/** Every <section> of main with its id, its aria-labelledby and the heading it points to. */
const sectionsOf = (html) =>
  [...mainOf(html).matchAll(/<section\b([^>]*)>/g)].map((m) => ({
    id: m[1].match(/\bid="([^"]+)"/)?.[1],
    labelledby: m[1].match(/\baria-labelledby="([^"]+)"/)?.[1],
  }));

describe('every section variant keeps the contract of a variant (S3, S4, S6)', { concurrency: false }, () => {
  let copy;
  const built = {}; // `${brief}:${k}` -> html of the home page
  const briefs = {};
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    briefs.full = (await fixtureData('section')).data;
    briefs.people = (await fixtureData('people')).data;
    briefs.small = (await fixtureData('small')).data;
    briefs.content = (await fixtureData('content')).data;
    briefs.area = VARIANTS.area.data;
    for (const [brief, data] of Object.entries(briefs)) {
      for (let k = 0; k < rounds; k += 1) {
        const out = path.join(copy, `out-${brief}-${k}`);
        const result = buildSite({ data, out, site: copy, composition: round(k) });
        assert.equal(result.status, 0, `${brief}, round ${k} (${round(k)}): ${result.output}`);
        built[`${brief}:${k}`] = (await readPages(out)).find((p) => p.rel === 'index.html').html;
      }
    }
  });
  after(async () => {
    if (copy) await removeCopy(copy);
  });

  for (const type of types) {
    for (const [k, variant] of VARIANTS_BY_TYPE[type].entries()) {
      const key = `${type}/${variant}`;
      describe(key, () => {
        it('with its data: its section, the id of its type, a heading that labels it, and every confirmed datum', () => {
          const html = built[`full:${k}`];
          const site = siteOf(briefs.full, copy);
          for (const section of sectionsOf(html)) {
            assert.ok(section.labelledby, `a section without aria-labelledby in round ${k}`);
            assert.match(html, new RegExp(`\\bid="${section.labelledby}"`), `heading #${section.labelledby}`);
          }
          const text = visibleText(html);
          if (type === 'hero') {
            assert.equal((html.match(/<h1\b/g) ?? []).length, 1, 'one h1');
            assert.match(html, new RegExp(`<h1\\b[^>]*\\bid="${SECTION_IDS.hero}"`));
            assert.ok(text.includes(site.name) && text.includes(site.tagline));
            assert.ok(
              tags(html, 'img').some((img) => img.alt === site.image.alt),
              'the photo with its alt',
            );
            return;
          }
          if (type === 'services') {
            for (const free of site.sections) {
              const section = sectionById(html, free.id) ?? '';
              assert.ok(section, `#${free.id}`);
              assert.ok(section.includes(escapeHtml(free.title)));
              for (const piece of 'body' in free ? [free.body] : free.items)
                assert.ok(section.includes(escapeHtml(piece)), piece);
            }
            return;
          }
          const section = sectionById(html, SECTION_IDS[type]) ?? '';
          assert.ok(section, `#${SECTION_IDS[type]}`);
          const expected = {
            about: [site.about],
            hours: site.hours.flatMap((h) => [h.label, hoursText(h)]),
            location: [addressText(site.address), ...site.areaServed, 'Ubicación', 'Cómo llegar'],
            contact: site.profiles.map((url) => url.replace(/^https:\/\//, '')),
            faq: site.faq.flatMap((item) => [item.question, item.answer]),
            team: site.team.flatMap((m) => [m.name, m.role, ...(m.bio ? [m.bio] : [])]),
            gallery: site.gallery.flatMap((g) => (g.caption ? [g.caption] : [])),
            prices: site.prices.flatMap((p) => [p.concept, p.price, ...(p.detail ? [p.detail] : [])]),
            testimonials: site.testimonials.flatMap((t) => [t.text, t.author, ...(t.context ? [t.context] : [])]),
          }[type];
          // A part of a text may be set apart in the same line of text (the "desde" of a price, US-27 T007).
          const read = section.replace(/<\/?(?:span|strong)\b[^>]*>/g, '');
          for (const piece of expected)
            assert.ok(read.includes(escapeHtml(piece)), `"${piece}" in #${SECTION_IDS[type]}`);
          const hrefs = tags(section, 'a').map((a) => a.href);
          if (type === 'location') assert.ok(hrefs.includes(directionsUrl(site)), '"Cómo llegar" to the directions');
          if (type === 'contact') {
            for (const link of contactLinks(site)) assert.ok(hrefs.includes(link.href), link.href);
          }
          if (NAV_LABEL[type]) {
            const nav = html.match(/<nav\b[\s\S]*?<\/nav>/)?.[0] ?? '';
            assert.match(
              nav,
              new RegExp(`href="/#${SECTION_IDS[type]}"[^>]*>\\s*${NAV_LABEL[type]}\\s*<`),
              'header link',
            );
          }
          if (type === 'testimonials') assert.equal(section.includes('Gómez'), false, 'never the full surname');
          if (type === 'team' || type === 'gallery') {
            // team/Letras is for a team that is missing a photo: letters for everybody, so nobody looks missing (US-27 T016).
            const people = key === 'team/Letras' ? [] : site.team;
            const photos = type === 'team' ? people.flatMap((m) => (m.photo ? [m.photo] : [])) : site.gallery;
            const imgs = tags(section, 'img');
            assert.equal(imgs.length, photos.length, 'one image per confirmed photo, none for a member without one');
            for (const photo of photos) {
              const img = imgs.find((i) => i.alt === photo.alt);
              assert.ok(img, `the image with alt "${photo.alt}"`);
              assert.match(img.src, /^\/photos\/photo\.[0-9a-f]{8}\.webp$/, 'the published WebP, not the client file');
              assert.ok(Number(img.width) > 0 && Number(img.height) > 0, 'width and height');
            }
            const avif = tags(section, 'source').filter((source) => source.type === 'image/avif');
            assert.equal(avif.length, photos.length, 'an AVIF source per photo');
            assert.doesNotMatch(section, /src\/assets|taller-sauce/, 'no client file path');
          }
        });

        if (type === 'team' || type === 'gallery') {
          it('every published photo weighs at most 250 KB (ADR-0030)', async () => {
            const files = (await listFiles(path.join(copy, `out-full-${k}`))).filter((f) =>
              f.split(path.sep).includes('photos'),
            );
            assert.ok(files.length > 0, 'photos were published');
            for (const file of files) assert.ok((await stat(file)).size <= MAX_IMAGE_BYTES, file);
          });
        }

        if (['services', 'hours', 'location', 'faq', 'team', 'gallery', 'prices', 'testimonials'].includes(type)) {
          it('without its data: no section, heading nor header link', () => {
            const html = built[`small:${k}`];
            const id = type === 'services' ? undefined : SECTION_IDS[type];
            if (id) {
              assert.equal(sectionById(html, id), undefined);
              assert.doesNotMatch(html, new RegExp(`#${id}"|id="titulo-${id}"`));
            }
            const titles = {
              hours: /Horarios/,
              location: /Ubicación|Zona de atención|Cómo llegar/,
              faq: /Preguntas frecuentes/,
              team: /Equipo/,
              gallery: /Galería/,
              prices: /Precios/,
              testimonials: /Testimonios/,
            };
            if (titles[type]) assert.doesNotMatch(visibleText(html), titles[type]);
            if (type === 'services')
              assert.deepEqual(siteOf(briefs.small).sections, [], 'the small brief has no free sections');
          });
        }

        it('an unconfirmed datum never shows', () => {
          const html = built[`content:${k}`];
          const { unconfirmed } = CONTENT;
          for (const piece of [
            unconfirmed.hours.label,
            unconfirmed.profile,
            unconfirmed.section.title,
            unconfirmed.section.body,
          ]) {
            assert.equal(html.includes(piece), false, `"${piece}"`);
          }
          const people = built[`people:${k}`];
          for (const piece of HIDDEN) assert.equal(people.includes(piece), false, `"${piece}"`);
          assert.equal(people.includes('García López'), false, 'never the full surname');
        });

        if (type === 'location') {
          it('without a confirmed address: "Zona de atención" with the area, no address nor "Cómo llegar" (ADR-0035)', () => {
            const html = built[`area:${k}`];
            const section = sectionById(html, SECTION_IDS.location) ?? '';
            assert.match(section, /Zona de atención/);
            assert.doesNotMatch(section, /Ubicación|<address\b|Cómo llegar/);
            for (const zone of siteOf(briefs.area).areaServed) assert.ok(section.includes(escapeHtml(zone)), zone);
          });
        }
      });
    }
  }
});
