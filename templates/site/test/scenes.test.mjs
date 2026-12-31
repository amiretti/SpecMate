// Rules (US-27 T017): Servicios Iluminada lights each line as it is read, and a line still dim reads too (AA); on paper and
// with reduced motion all are lit. Galería Escena makes the first photo grow until it fills the stage under the header;
// the photos after the fifth, and all of them when nothing moves, are in a grid, so none is ever out of the page.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import section from './fixtures/sites/section.mjs';
import workshop from './fixtures/sites/workshop.mjs';
import { buildSite, root, writeFixturePhotos } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const photos = (n) =>
  Array.from({ length: n }, (_, i) => ({
    ...section.brief.gallery[i % section.brief.gallery.length],
    alt: `Foto ${i + 1}`,
  }));
const SITES = { seven: photos(7), three: photos(3), two: photos(2) };

describe('Servicios Iluminada y Galería Escena (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  const servers = {};
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    for (const [name, gallery] of Object.entries({ ...SITES, after: photos(3) })) {
      const file = structuredClone(workshop);
      file.brief.gallery = gallery;
      const data = path.join(copy, `${name}.relevamiento.json`);
      await writeFile(data, JSON.stringify(file));
      const out = path.join(copy, `out-${name}`);
      const built = buildSite({
        data,
        out,
        site: copy,
        composition:
          name === 'after'
            ? ['hero/Banda', 'hours/Franja', 'gallery/Escena', 'prices/Carta', 'contact/Clasica']
            : ['hero/Banda', 'services/Iluminada', 'about/Clasica', 'gallery/Escena', 'contact/Clasica'],
      });
      assert.equal(built.status, 0, built.output);
      servers[name] = await serve(out);
    }
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    for (const server of Object.values(servers)) await server.close();
    if (copy) await removeCopy(copy);
  });

  async function open(name, { width = 1280, height = 800, ...options } = {}, use) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: 'no-preference',
      ...options,
    });
    try {
      const page = await context.newPage();
      await page.goto(`${servers[name].url}/`, { waitUntil: 'load' });
      await page.evaluate(async () => {
        document.documentElement.style.scrollBehavior = 'auto';
        await document.fonts.ready;
      });
      return await use(page);
    } finally {
      await context.close();
    }
  }
  /** Where the light of each line is, from 0 (dim) to 1 (lit), with its center at a height of the window. */
  const lights = (page, place) =>
    page.$$eval(
      '#servicios .line',
      async (all, at) => {
        const seen = [];
        for (const line of all) {
          const box = line.getBoundingClientRect();
          scrollTo(0, scrollY + box.top + box.height / 2 - innerHeight * at);
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          seen.push(1 - Number.parseFloat(getComputedStyle(line).backgroundPositionX) / 100);
        }
        return seen;
      },
      place,
    );

  it('each service is dim as it comes in and lit once it is read, on a phone and on a wide screen', async () => {
    for (const width of [360, 1280])
      await open('seven', { width }, async (page) => {
        for (const light of await lights(page, 0.92)) assert.ok(light < 0.1, `${light}`);
        for (const light of await lights(page, 0.4)) assert.ok(light > 0.9, `${light}`);
        assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
      });
  });

  it('with reduced motion, and on paper, every line has its own color', async () => {
    const colors = (page) =>
      page.$$eval('#servicios .line', (all) =>
        all.map((line) => [
          getComputedStyle(line).color === getComputedStyle(line.closest('ul')).color,
          getComputedStyle(line).backgroundImage,
        ]),
      );
    const still = [[true, 'none']];
    await open('seven', { reducedMotion: 'reduce' }, async (page) =>
      assert.deepEqual([...new Set((await colors(page)).map(String))], still.map(String)),
    );
    await open('seven', {}, async (page) => {
      await page.emulateMedia({ media: 'print' });
      assert.deepEqual([...new Set((await colors(page)).map(String))], still.map(String));
    });
  });

  for (const [width, height] of [
    [1280, 800],
    [360, 740],
    [360, 600],
  ])
    it(`${width}x${height}: the first photo grows until it is the stage, under the header`, () =>
      open('three', { width, height }, async (page) => {
        const at = (part) =>
          page.evaluate(async (p) => {
            const box = document.querySelector('#galeria .track').getBoundingClientRect();
            const header = document.querySelector('header').getBoundingClientRect().bottom;
            scrollTo(0, scrollY + box.top - header + p * (box.height - innerHeight + header));
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const stage = document.querySelector('#galeria .stage').getBoundingClientRect();
            const spots = [
              [2, stage.top + 2],
              [innerWidth - 2, stage.bottom - 60],
            ];
            const first = document.querySelector('#galeria li');
            return {
              held: Math.abs(stage.top - header) <= 1,
              corners: spots.filter(([x, y]) => first.contains(document.elementFromPoint(x, y))).length,
              middle: first.contains(document.elementFromPoint(innerWidth / 2, (stage.top + stage.bottom) / 2)),
              cut: [...document.querySelectorAll('#galeria .track figcaption')].filter((n) => {
                const range = document.createRange();
                range.selectNodeContents(n);
                const { left, right } = range.getBoundingClientRect();
                return left < 0 || right > innerWidth;
              }).length,
              title: (() => {
                const h2 = document.querySelector('#galeria h2').getBoundingClientRect();
                return document.elementFromPoint(h2.left + 4, (h2.top + h2.bottom) / 2)?.tagName;
              })(),
              sideways: document.documentElement.scrollWidth - innerWidth,
            };
          }, part);
        const [start, end] = [await at(0.02), await at(0.95)];
        assert.deepEqual([start.held, start.corners, start.middle, start.cut], [true, 0, true, 0]);
        assert.equal(start.title, 'H2', 'no photo over the title');
        assert.deepEqual([end.held, end.corners, end.middle], [true, 2, true]);
        assert.ok(start.sideways <= 0 && end.sideways <= 0);
      }));

  it('no photo is lost: the ones after the fifth are in a grid below, and all of them when nothing moves', async () => {
    const grid = (page) =>
      page.$$eval('#galeria img', (all) => ({
        photos: all.map((img) => img.alt),
        still: all.filter((img) => getComputedStyle(img.closest('li')).position === 'static').map((img) => img.alt),
      }));
    const names = (n) => Array.from({ length: n }, (_, i) => `Foto ${i + 1}`);
    assert.deepEqual(await open('seven', {}, grid), { photos: names(7), still: names(7).slice(5) });
    assert.deepEqual(await open('seven', { reducedMotion: 'reduce' }, grid), { photos: names(7), still: names(7) });
    assert.deepEqual(await open('two', {}, grid), { photos: names(2), still: names(2) });
  });

  it('the title after a scene on the same ground keeps its space from it', () =>
    open('after', {}, async (page) => {
      const { grounds, space } = await page.evaluate(() => ({
        grounds: ['#galeria', '#precios'].map(
          (id) => document.querySelector(id).closest('[data-ground]').dataset.ground,
        ),
        space:
          document.querySelector('#precios h2').getBoundingClientRect().top -
          document.querySelector('#galeria').getBoundingClientRect().bottom,
      }));
      assert.deepEqual(grounds, ['base', 'base']);
      assert.ok(space >= 40, `${space}`);
    }));

  it('axe finds nothing in either', () =>
    open('seven', {}, async (page) => {
      const { violations } = await new AxeBuilder({ page }).include('#servicios').include('#galeria').analyze();
      assert.deepEqual(
        violations.map((v) => v.id),
        [],
      );
    }));
});
