// Rules (US-27 FR-008, AC-12), in Chromium: every variant of the library, of the 11 types, with one confirmed item: no
// column of a grid is left empty, nothing goes sideways, and the section shows its item, on a phone and on a wide screen.
// The scenes are looked at as they are and with reduced motion.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import { DEFAULT_COMPOSITION } from '../src/lib/sections.ts';
import section from './fixtures/sites/section.mjs';
import { apart } from './lib/apart.mjs';
import { buildSite, root, writeFixturePhotos } from './lib/build.mjs';
import { srcDir } from './lib/paths.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const TYPES = DEFAULT_COMPOSITION.map((key) => key.split('/')[0]);
const BY_TYPE = TYPES.map((type) =>
  readdirSync(path.join(srcDir, 'sections', type))
    .filter((file) => file.endsWith('.astro'))
    .map((file) => `${type}/${file.replace('.astro', '')}`),
);
const ROUNDS = Array.from({ length: Math.max(...BY_TYPE.map((list) => list.length)) }, (_, k) =>
  apart(BY_TYPE.flatMap((list, i) => (list[k] ? [list[k]] : TYPES[i] === 'hero' ? [list[0]] : []))),
);
const one = structuredClone(section);
for (const key of ['faq', 'gallery', 'hours', 'prices', 'team', 'testimonials'])
  one.brief[key] = one.brief[key].slice(0, 1);
const list = one.brief.sections.find((free) => 'items' in free);
one.brief.sections = [{ ...list, items: list.items.slice(0, 1) }];
one.brief.contact = { phone: one.brief.contact.phone };
delete one.brief.profiles;
delete one.brief.areaServed;
delete one.brief.image;

describe('every variant with one item (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  const servers = [];
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    const data = path.join(copy, 'one.relevamiento.json');
    await writeFile(data, JSON.stringify(one));
    for (const [k, composition] of ROUNDS.entries()) {
      const out = path.join(copy, `out-${k}`);
      const built = buildSite({ data, out, site: copy, composition });
      assert.equal(built.status, 0, built.output);
      servers.push(await serve(out));
    }
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    for (const server of servers) await server.close();
    if (copy) await removeCopy(copy);
  });

  it('covers the 11 types and every variant', () => {
    assert.equal(TYPES.length, 11);
    assert.deepEqual([...new Set(ROUNDS.flat())].sort(), BY_TYPE.flat().sort());
  });

  for (const [k, composition] of ROUNDS.entries())
    for (const width of [360, 1280])
      for (const reducedMotion of ['reduce', 'no-preference'])
        it(`${composition.join(', ')} at ${width} px, motion ${reducedMotion}: no empty column`, async () => {
          const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion });
          try {
            await page.goto(`${servers[k].url}/`, { waitUntil: 'load' });
            await page.evaluate(() => document.fonts.ready);
            const seen = await page.evaluate(() => {
              const empty = [];
              const sections = [...document.querySelectorAll('main > [data-ground]')];
              for (const box of sections)
                for (const grid of box.querySelectorAll('*')) {
                  const style = getComputedStyle(grid);
                  if (style.display !== 'grid') continue;
                  const tracks = style.gridTemplateColumns.split(' ').map(Number.parseFloat).filter(Number.isFinite);
                  if (tracks.length < 2) continue;
                  let left = grid.getBoundingClientRect().left + Number.parseFloat(style.paddingLeft);
                  const items = [...grid.children]
                    .map((node) => node.getBoundingClientRect())
                    .filter((r) => r.width > 0);
                  for (const track of tracks) {
                    const middle = left + track / 2;
                    // A column that collapsed (auto-fit) is not a column.
                    if (track > 1 && !items.some((r) => r.left <= middle && r.right >= middle))
                      empty.push(`${box.querySelector('section')?.id} .${grid.className}`);
                    left += track + (Number.parseFloat(style.columnGap) || 0);
                  }
                }
              return {
                empty,
                blank: sections.filter((box) => !box.textContent.trim()).length,
                sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              };
            });
            assert.deepEqual(seen, { empty: [], blank: 0, sideways: 0 });
          } finally {
            await page.close();
          }
        });
});
