// Rules (US-27 T017; Harvi, 2026-12-31): two ways to read the testimonials one at a time. Apilados piles them up while the
// page scrolls, for 2 to 6 short ones: each is read whole before the next one covers it. Carrusel is a strip for the
// finger, the keyboard and, where the browser has them, two buttons; without those, a scrollbar stays in sight. With one
// testimonial, a long one, a low screen or reduced motion nothing covers anything, and no text depends on opacity.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, firefox } from 'playwright';
import workshop from './fixtures/sites/workshop.mjs';
import { buildSite, root } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const quote = (text, name, context) => ({
  text,
  author: { given: name.split(' ')[0], family: name.split(' ')[1] },
  ...(context ? { context } : {}),
  source: 'opiniones.txt',
  confirmedBy: 'Harvi',
});
const FOUR = [
  quote(
    'Me pasaron el presupuesto por escrito y pagué exactamente eso.',
    'Pedro Sosa',
    'dueño de una flota de reparto',
  ),
  quote('Me mostraron la pieza gastada antes de cambiarla.', 'Lucía Mena', 'clienta del barrio'),
  quote('Lo dejé a la mañana y a la tarde estaba andando.', 'Ramón Vega', 'taxista'),
  quote('Encontraron la falla que nadie encontraba.', 'Inés Cano'),
];
const LONG = quote(
  'Llevé el auto por un ruido que ya habían mirado en otros dos talleres. '.repeat(5).trim(),
  'Sofía Ríos',
);
/** The longest that piles up, with where they come from. */
const FULL = Array.from({ length: 3 }, (_, i) =>
  quote(
    'Me explicaron qué tenía el auto, me pasaron el presupuesto por escrito y lo tuve listo el mismo día que habían dicho, sin sorpresas ni vueltas de más.'.slice(
      0,
      150,
    ),
    ['Pedro Sosa', 'Lucía Mena', 'Ramón Vega'][i],
    'dueño de una flota de reparto',
  ),
);
const QUOTES = { four: FOUR, full: FULL, one: FOUR.slice(0, 1), long: [...FOUR.slice(0, 2), LONG] };

describe('Testimonios Apilados y Carrusel', { concurrency: false }, () => {
  let copy;
  let browser;
  const servers = {};
  before(async () => {
    copy = await templateCopy();
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    for (const variant of ['Apilados', 'Carrusel'])
      for (const [name, testimonials] of Object.entries(QUOTES)) {
        const file = structuredClone(workshop);
        file.brief.testimonials = testimonials;
        const key = `${variant}-${name}`;
        const data = path.join(copy, `${key}.relevamiento.json`);
        await writeFile(data, JSON.stringify(file));
        const out = path.join(copy, `out-${key}`);
        const built = buildSite({
          data,
          out,
          site: copy,
          composition: ['hero/Banda', 'services/Lateral', `testimonials/${variant}`, 'contact/Clasica'],
        });
        assert.equal(built.status, 0, built.output);
        servers[key] = await serve(out);
      }
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    for (const server of Object.values(servers)) await server.close();
    if (copy) await removeCopy(copy);
  });

  async function open(
    key,
    { width = 1280, height = 800, reducedMotion = 'no-preference', engine = browser } = {},
    use,
  ) {
    const context = await engine.newContext({ viewport: { width, height }, reducedMotion });
    try {
      const page = await context.newPage();
      await page.goto(`${servers[key].url}/`, { waitUntil: 'load' });
      await page.evaluate(async () => {
        document.documentElement.style.scrollBehavior = 'auto';
        await document.fonts.ready;
      });
      return await use(page);
    } finally {
      await context.close();
    }
  }

  /** Scrolls through the section and says which testimonials are, at some point, whole on the screen with nothing over them. */
  const readWhole = (page) =>
    page.evaluate(async () => {
      const box = document.querySelector('#testimonios').getBoundingClientRect();
      const items = [...document.querySelectorAll('#testimonios li')];
      const read = new Set();
      let covered = false;
      const header = document.querySelector('header').getBoundingClientRect().bottom;
      for (let y = scrollY + box.top - innerHeight; y < scrollY + box.bottom + box.height; y += 40) {
        scrollTo(0, y);
        await new Promise(requestAnimationFrame);
        for (const [i, item] of items.entries()) {
          const corners = [...item.querySelectorAll('blockquote p, .author, .context')].flatMap((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            const r = range.getBoundingClientRect();
            return [
              [r.left + 2, r.top + 2],
              [r.right - 2, r.bottom - 2],
            ];
          });
          if (!corners.every(([, y]) => y > header && y < innerHeight)) continue;
          if (corners.every(([x, y]) => item.contains(document.elementFromPoint(x, y)))) read.add(i);
          else covered = true;
        }
      }
      return { read: [...read].sort(), covered };
    });

  for (const [width, height] of [
    [1280, 800],
    [360, 740],
  ])
    it(`Apilados, ${width}x${height}: each one is read whole, and then the next covers it`, () =>
      open('Apilados-four', { width, height }, async (page) => {
        const seen = await readWhole(page);
        assert.deepEqual(seen.read, [0, 1, 2, 3]);
        assert.ok(seen.covered, 'they pile up');
        assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
      }));

  for (const [width, height] of [
    [360, 600],
    [1280, 650],
  ])
    it(`Apilados, ${width}x${height}: the longest that pile up are read whole too`, () =>
      open('Apilados-full', { width, height }, async (page) => {
        assert.deepEqual((await readWhole(page)).read, [0, 1, 2]);
      }));

  for (const [key, options, why] of [
    ['Apilados-one', {}, 'one alone'],
    ['Apilados-long', {}, 'a long one'],
    ['Apilados-four', { reducedMotion: 'reduce' }, 'reduced motion'],
    ['Apilados-four', { width: 740, height: 360 }, 'a low screen'],
  ])
    it(`Apilados, ${why}: nothing covers anything`, () =>
      open(key, options, async (page) => {
        const seen = await page.$$eval('#testimonios li', (all) => all.map((li) => getComputedStyle(li).position));
        assert.ok(
          seen.every((position) => position !== 'sticky'),
          seen.join(),
        );
      }));

  it('Carrusel: a named region that takes the focus and moves with the arrows; the page never goes sideways', () =>
    open('Carrusel-four', {}, async (page) => {
      const region = page.getByRole('region', { name: 'Testimonios' }).locator('[tabindex="0"]');
      await region.focus();
      const start = await region.evaluate((node) => node.scrollLeft);
      for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(600);
      assert.ok((await region.evaluate((node) => node.scrollLeft)) > start + 100);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
      const { violations } = await new AxeBuilder({ page }).include('#testimonios').analyze();
      assert.deepEqual(
        violations.map((v) => v.id),
        [],
      );
    }));

  it('Carrusel: every testimonial can be reached and is whole in the middle, on a phone too', async () => {
    for (const width of [1280, 360])
      await open('Carrusel-long', { width }, async (page) => {
        const seen = await page.$$eval('#testimonios li', async (all) => {
          const whole = [];
          for (const li of all) {
            li.scrollIntoView({ inline: 'center', block: 'center', behavior: 'instant' });
            await new Promise((done) => setTimeout(done, 200));
            const range = document.createRange();
            range.selectNodeContents(li.querySelector('p'));
            const [text, box] = [range.getBoundingClientRect(), li.getBoundingClientRect()];
            whole.push(
              box.left >= -1 && box.right <= innerWidth + 1 && text.bottom <= box.bottom && text.right <= box.right,
            );
          }
          return whole;
        });
        assert.deepEqual(seen, [true, true, true]);
      });
  });

  it('Carrusel: a browser without the buttons keeps its scrollbar in sight; one with them hides it', async () => {
    const bar = (page) =>
      page.$eval('#testimonios [tabindex="0"]', (node) => ({
        buttons: CSS.supports('selector(::scroll-button(right))'),
        bar: getComputedStyle(node).scrollbarWidth,
        // Set where the bar is hidden: Playwright's Firefox hides every bar on its own, so its width says nothing there.
        hides: getComputedStyle(node).getPropertyValue('anchor-name') === '--strip',
      }));
    assert.deepEqual(await open('Carrusel-four', {}, bar), { buttons: true, bar: 'none', hides: true });
    const engine = await firefox.launch();
    try {
      const seen = await open('Carrusel-four', { engine }, bar);
      assert.equal(seen.hides, seen.buttons, JSON.stringify(seen));
    } finally {
      await engine.close();
    }
  });

  it('Carrusel: with reduced motion nothing is animated', () =>
    open('Carrusel-four', { reducedMotion: 'reduce' }, async (page) => {
      const moving = await page.$$eval(
        '#testimonios *',
        (all) => all.filter((n) => getComputedStyle(n).animationName !== 'none').length,
      );
      assert.equal(moving, 0);
    }));
});
