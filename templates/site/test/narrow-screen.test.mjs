// Rules (US-25 T011, found by looking at the three invented sites on a phone; WCAG 2.2 SC 1.4.10): on a phone no
// section variant makes the page scroll sideways (320 and 360 px), and a phone number or a price is read whole, on one
// line, never cut between digits. A "desde" may go over its number (US-27, prices/Tarjetas): the element then reads as
// the confirmed price, whole, and the number is the part that stays on one line. The brief is the invented one of verify:section with its three
// channels, and prices with thousands. The k-th variant of each type is built together, in a copy of the template.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import { DEFAULT_COMPOSITION } from '../src/lib/sections.ts';
import { apart } from './lib/apart.mjs';
import { buildSite, writeFixture, writeFixturePhotos } from './lib/build.mjs';
import { srcDir } from './lib/paths.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const TYPES = DEFAULT_COMPOSITION.map((key) => key.split('/')[0]);
const variantsOf = (type) =>
  readdirSync(path.join(srcDir, 'sections', type))
    .filter((f) => f.endsWith('.astro'))
    .map((f) => `${type}/${f.replace(/\.astro$/, '')}`)
    .sort();
const BY_TYPE = TYPES.map(variantsOf);
const ROUNDS = Array.from({ length: Math.max(...BY_TYPE.map((list) => list.length)) }, (_, k) =>
  apart(BY_TYPE.flatMap((list) => (list[k] ? [list[k]] : []))),
);
const PRICES = ['$ 18.500', 'desde $ 148.000', '$ 9.200'];
const CONCEPTS = ['Vacío a la leña con papas', 'Provoleta con tomates asados', 'Flan'];

describe('every section variant on a phone (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  let numbers;
  const servers = [];
  before(async () => {
    copy = await templateCopy();
    const data = await writeFixture('section', path.join(copy, 'section.relevamiento.json'));
    await writeFixturePhotos('section', copy);
    const relevamiento = JSON.parse(await readFile(data, 'utf8'));
    const { brief } = relevamiento;
    numbers = [brief.contact.phone.display, brief.contact.whatsapp.display];
    brief.prices = PRICES.map((price, i) => ({ ...brief.prices[0], concept: CONCEPTS[i], price }));
    await writeFile(data, JSON.stringify(relevamiento));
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
    await Promise.all(servers.map((server) => server.close()));
    if (copy) await removeCopy(copy);
  });

  const measure = async (k, width, wholes) => {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    try {
      await page.goto(`${servers[k].url}/`, { waitUntil: 'load' });
      return await page.evaluate((texts) => {
        const root = document.documentElement;
        const plain = (text) => text.replaceAll('\u00a0', ' ').replaceAll('\u2011', '-');
        const seen = [];
        const cut = [];
        const pieces = texts.map((text) => [text, text]);
        for (const from of document.querySelectorAll('main .price .from')) {
          const text = plain(from.parentElement.textContent).trim();
          if (!texts.includes(text)) continue;
          seen.push(text);
          pieces.push([text.slice(from.textContent.length + 1), text]);
        }
        const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          for (const [text, whole] of pieces) {
            const at = plain(node.data).indexOf(text);
            if (at < 0) continue;
            seen.push(whole);
            const range = document.createRange();
            range.setStart(node, at);
            range.setEnd(node, at + text.length);
            const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
            if (lines.size > 1)
              cut.push(`${node.parentElement.closest('section').id}: "${text}" in ${lines.size} lines`);
          }
        }
        return { sideways: root.scrollWidth - root.clientWidth, seen, cut };
      }, wholes);
    } finally {
      await page.close();
    }
  };

  for (const [k, composition] of ROUNDS.entries()) {
    for (const width of [320, 360])
      it(`${composition.join(', ')} at ${width} px: no sideways scroll`, async () => {
        const { sideways } = await measure(k, width, []);
        assert.equal(sideways, 0, `the page is ${sideways} px wider than the screen`);
      });
    it(`${composition.join(', ')} at 360 px: the phone numbers and the prices are whole`, async () => {
      const wholes = [...numbers, ...PRICES];
      const { seen, cut } = await measure(k, 360, wholes);
      const expected = [
        ...(composition.some((key) => key.startsWith('contact/')) ? numbers : []),
        ...(composition.some((key) => key.startsWith('prices/')) ? PRICES : []),
      ];
      for (const text of expected) assert.ok(seen.includes(text), `${text} is on the page`);
      assert.deepEqual(cut, []);
    });
  }
});
