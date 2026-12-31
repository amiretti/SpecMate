// Rules (US-27 T017; Harvi, 2026-12-31): prices are compared, so Precios Tarjetas stays still with every price in sight. Up
// to 4 are columns with the numbers on one line and one column lit, the first or the one under the pointer; 5 or more are
// a list. A number that grows never covers the word beside it ("desde") nor leaves its place, and reads as confirmed.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import workshop from './fixtures/sites/workshop.mjs';
import { buildSite, root } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const price = ([concept, amount, detail]) => ({
  concept,
  price: amount,
  ...(detail ? { detail } : {}),
  source: 'precios.txt',
  confirmedBy: 'Harvi',
});
const THREE = [
  ['Diagnóstico por computadora', '$ 25.000', 'Se descuenta si hacés la reparación.'],
  ['Cambio de aceite y filtro', 'desde $ 48.000'],
  ['Pastillas de freno delanteras', 'desde $ 62.000'],
];
const PRICES = {
  one: THREE.slice(1, 2),
  two: THREE.slice(0, 2),
  three: THREE,
  four: [...THREE, ['Motor completo', 'desde $ 1.250.000', 'Con mano de obra.']],
  words: [...THREE.slice(1), ['Chapa y pintura', 'a convenir según el trabajo']],
  seven: [
    ...THREE,
    ['Motor completo', 'desde $ 1.250.000', 'Con mano de obra.'],
    ['Alineación y balanceo de las cuatro ruedas', 'desde $ 38.000', 'Cuatro ruedas.'],
    ['Chapa y pintura', 'a convenir según el trabajo'],
    ['Revisión antes de viajar', '$ 18.000'],
  ],
};

describe('Precios Tarjetas (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  const servers = {};
  before(async () => {
    copy = await templateCopy();
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    for (const [name, prices] of Object.entries(PRICES)) {
      const file = structuredClone(workshop);
      file.brief.prices = prices.map(price);
      const data = path.join(copy, `${name}.relevamiento.json`);
      await writeFile(data, JSON.stringify(file));
      const out = path.join(copy, `out-${name}`);
      const built = buildSite({
        data,
        out,
        site: copy,
        composition: ['hero/Banda', 'prices/Tarjetas', 'contact/Clasica'],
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

  async function open(name, width, use) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
    try {
      await page.goto(`${servers[name].url}/`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      return await use(page);
    } finally {
      await page.close();
    }
  }
  /** What is painted of each price: its text, its boxes and whether its column is lit. */
  const seen = (page) =>
    page.$$eval('#precios li', (all) => {
      const box = (node) => {
        if (!node) return undefined;
        const range = document.createRange();
        range.selectNodeContents(node);
        const { left, right, top, bottom, height } = range.getBoundingClientRect();
        return { left, right, top, bottom, height };
      };
      const { left, right } = document.querySelector('#precios ul').getBoundingClientRect();
      const light = getComputedStyle(document.querySelector('#precios ul'), '::before');
      return all.map((li) => ({
        text: li.querySelector('.price').textContent.replace(/\s+/g, ' ').trim(),
        name: box(li.querySelector('h3')),
        from: box(li.querySelector('.from')),
        amount: box(li.querySelector('.amount')),
        detail: box(li.querySelector('.detail')),
        item: li.getBoundingClientRect().toJSON(),
        color: getComputedStyle(li).color,
        list: { left, right },
        light: light.translate,
      }));
    });
  const apart = (a, b) =>
    !a || !b || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;

  for (const name of Object.keys(PRICES))
    for (const width of [320, 768, 1280])
      it(`${name}, ${width} px: under the pointer no price covers a word beside it or leaves its place`, () =>
        open(name, width, async (page) => {
          for (const i of PRICES[name].keys()) {
            await page.hover(`#precios li:nth-child(${i + 1})`);
            const p = (await seen(page))[i];
            assert.equal(p.text, PRICES[name][i][1], 'reads as confirmed');
            for (const [one, other] of [
              ['amount', 'from'],
              ['amount', 'name'],
              ['amount', 'detail'],
              ['from', 'name'],
            ])
              assert.ok(apart(p[one], p[other]), `${one} over ${other}: ${JSON.stringify(p)}`);
            assert.ok(p.amount.right <= p.item.right + 1 && p.amount.left >= p.item.left - 1, JSON.stringify(p));
          }
          assert.ok(
            (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <=
              0,
          );
        }));

  it('up to 4 are columns with the numbers on one line; the light is on the first and goes to the one under the pointer', () =>
    open('four', 1280, async (page) => {
      await page.mouse.move(0, 0);
      const still = await seen(page);
      assert.equal(new Set(still.map((p) => Math.round(p.item.top))).size, 1);
      assert.equal(new Set(still.map((p) => Math.round(p.amount.bottom))).size <= 2, true, 'one line');
      assert.deepEqual(
        still.map((p) => p.color === still[0].color),
        [true, false, false, false],
      );
      await page.hover('#precios li:nth-child(3)');
      const lit = await seen(page);
      assert.deepEqual(
        lit.map((p) => p.color === still[0].color),
        [false, false, true, false],
      );
      assert.notEqual(lit[0].light, still[0].light);
      assert.ok(lit[2].amount.height > still[2].amount.height * 1.1, 'and its number grows');
    }));

  it('5 or more are a list, one under the other, with the prices against the same edge', () =>
    open('seven', 1280, async (page) => {
      await page.mouse.move(0, 0);
      const all = await seen(page);
      assert.equal(new Set(all.map((p) => Math.round(p.item.top))).size, 7);
      for (const p of all) assert.ok(Math.abs(p.amount.right - p.list.right) <= 3, JSON.stringify(p));
    }));
});
