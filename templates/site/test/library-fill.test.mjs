// Rules (US-27 FR-008, AC-12; T010), in Chromium: a section looks finished with one item, and with any number of them no
// item is left alone in a row made for several: every row reaches both edges of the section, on a phone and on a wide
// screen, and nothing goes sideways. It covers the variants that lay their items out in rows; the ones that move with the
// scroll have their own tests, and are looked at here still (reduced motion).
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import section from './fixtures/sites/section.mjs';
import { buildSite, root, writeFixturePhotos } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const VARIANTS = [
  'about/Columnas',
  'about/Tarjeta',
  'faq/Acordeon',
  'faq/Clasica',
  'gallery/Clasica',
  'gallery/Mosaico',
  'hours/Franja',
  'hours/Tarjetas',
  'prices/Carta',
  'prices/Clasica',
  'services/Tarjetas',
  'team/Circulos',
  'team/Clasica',
  'testimonials/Clasica',
  'testimonials/Tarjetas',
];
const COUNTS = [1, 4, 5];
const LISTS = ['faq', 'gallery', 'hours', 'prices', 'team', 'testimonials'];
const { brief } = section;
const times = (list, n) => Array.from({ length: n }, (_, i) => structuredClone(list[i % list.length]));
const siteOf = (n) => {
  const file = structuredClone(section);
  for (const key of LISTS) file.brief[key] = times(brief[key], n);
  file.brief.gallery.forEach((photo, i) => {
    photo.alt = `Foto ${i + 1}`;
  });
  const list = brief.sections.find((free) => 'items' in free);
  file.brief.sections = [{ ...list, items: Array.from({ length: n }, (_, i) => `Servicio ${i + 1}`) }];
  return file;
};

describe('no section of the library is left with a gap (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  const servers = {};
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    browser = await chromium.launch();
    for (const n of COUNTS) {
      const data = path.join(copy, `${n}.relevamiento.json`);
      await writeFile(data, JSON.stringify(siteOf(n)));
      // A page has one variant per type: the variants go in as many pages as the most a type has.
      for (const k of [0, 1]) {
        const seen = {};
        const composition = VARIANTS.filter((key) => {
          const type = key.split('/')[0];
          seen[type] = (seen[type] ?? -1) + 1;
          return seen[type] === k;
        });
        const out = path.join(copy, `out-${n}-${k}`);
        const built = buildSite({ data, out, site: copy, composition: ['hero/Banda', ...composition] });
        assert.equal(built.status, 0, built.output);
        const server = await serve(out);
        for (const [i, key] of composition.entries()) servers[`${key} ${n}`] = { server, at: i + 1 };
      }
    }
  });
  after(async () => {
    await browser?.close();
    for (const { server } of Object.values(servers)) await Promise.resolve(server.close()).catch(() => {});
    if (copy) await removeCopy(copy);
  });

  for (const key of VARIANTS)
    it(`${key}: every row reaches both edges, with ${COUNTS.join(', ')} items`, async () => {
      for (const n of COUNTS)
        for (const width of [360, 1280]) {
          const { server, at } = servers[`${key} ${n}`];
          const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
          try {
            await page.goto(`${server.url}/`, { waitUntil: 'load' });
            await page.evaluate(() => document.fonts.ready);
            const seen = await page.evaluate((i) => {
              const box = document.querySelectorAll('main > [data-ground]')[i];
              const list = box.querySelector('ul, ol, dl, .list');
              const space = (list ?? box.querySelector('.container')).getBoundingClientRect();
              const items = list ? [...list.children] : [...box.querySelectorAll('.container > *')];
              // The items that share a height share a row, however tall each one is.
              const rows = [];
              for (const { left, right, top, bottom, width: w } of items.map((node) => node.getBoundingClientRect())) {
                if (w === 0) continue;
                const row = rows.find((r) => top < r.bottom - 2 && bottom > r.top + 2);
                if (!row) rows.push({ left, right, top, bottom });
                else
                  Object.assign(row, {
                    left: Math.min(row.left, left),
                    right: Math.max(row.right, right),
                    top: Math.min(row.top, top),
                    bottom: Math.max(row.bottom, bottom),
                  });
              }
              const style = getComputedStyle(list ?? box.querySelector('.container'));
              return {
                rows: rows.map((r) => [
                  Math.round(r.left - space.left - Number.parseFloat(style.paddingLeft)),
                  Math.round(space.right - Number.parseFloat(style.paddingRight) - r.right),
                ]),
                sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              };
            }, at);
            assert.ok(seen.rows.length > 0, 'there are items');
            for (const [left, right] of seen.rows)
              assert.ok(
                Math.abs(left) <= 2 && Math.abs(right) <= 2,
                `${n} items, ${width} px: ${JSON.stringify(seen.rows)}`,
              );
            assert.ok(seen.sideways <= 0);
          } finally {
            await page.close();
          }
        }
    });
});
