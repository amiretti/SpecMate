// Rules (US-27 FR-001, FR-006, FR-007; AC-1, AC-6, AC-7; T006): in Chromium with the real CSP, at 360x800 and
// 1280x800, the cover of a garage with no photo shows whole, without scrolling, its name, tagline, differentiator, main
// button and the drawing of the trade; the secondary color is on that screen and on the button, with its pair; the
// drawing turns with the scroll, except with reduced motion or when the next section is the one that moves. With a
// confirmed photo the same texts are whole on that screen, and in Clasica the photo is the screen, edge to edge.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import section from './fixtures/sites/section.mjs';
import workshop, { COMPOSITION, DIFFERENTIATOR } from './fixtures/sites/workshop.mjs';
import { buildSite, root, writeFixturePhotos } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const SCREENS = [
  [360, 800],
  [1280, 800],
];
const { name, tagline } = workshop.brief;
const LONG = {
  name: 'Ferretería y Bulonería Hermanos del Sur',
  differentiator:
    'Vendemos tornillos, clavos y bulones por unidad, cortamos caños a medida y te decimos qué llevar antes de que gastes de más.',
};

describe('the first screen of the garage (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  const servers = {};
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    const gallery = structuredClone(workshop);
    gallery.brief.gallery = section.brief.gallery;
    const photo = structuredClone(workshop);
    photo.brief.image = { ...section.brief.gallery[0], caption: undefined };
    const longest = structuredClone(photo);
    longest.brief.name.text = LONG.name;
    longest.brief.differentiator.text = LONG.differentiator;
    const file = (keys, drawing) => ({
      $schemaVersion: 1,
      sections: keys.map((key) => ({ key, reason: 'r' })),
      ...(drawing ? { drawing } : {}),
    });
    const rest = COMPOSITION.slice(1);
    for (const [target, relevamiento, composition] of [
      ['Banda', workshop, file(COMPOSITION, 'taller-mecanico')],
      ['initial', workshop, file(COMPOSITION)],
      ['Clasica', workshop, file(['hero/Clasica', ...rest], 'taller-mecanico')],
      ['Centrada', workshop, file(['hero/Centrada', ...rest], 'taller-mecanico')],
      ['initial-Clasica', workshop, file(['hero/Clasica', ...rest])],
      ['initial-Centrada', workshop, file(['hero/Centrada', ...rest])],
      ['photo-Banda', photo, file(COMPOSITION)],
      ['photo-Clasica', photo, file(['hero/Clasica', ...rest])],
      ['photo-Centrada', photo, file(['hero/Centrada', ...rest])],
      ['photo-long', longest, file(['hero/Clasica', ...rest])],
      [
        'photo-pinned',
        { ...photo, brief: { ...photo.brief, gallery: section.brief.gallery } },
        file(['hero/Clasica', 'gallery/Cinta', 'contact/Banda']),
      ],
      ['pinned', gallery, file(['hero/Banda', 'gallery/Cinta', 'contact/Banda'], 'taller-mecanico')],
    ]) {
      const data = path.join(copy, `${target}.relevamiento.json`);
      await writeFile(data, JSON.stringify(relevamiento));
      const out = path.join(copy, `out-${target}`);
      const built = buildSite({ data, out, site: copy, composition });
      assert.equal(built.status, 0, built.output);
      servers[target] = await serve(out);
    }
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    await Promise.all(Object.values(servers).map((server) => server.close()));
    if (copy) await removeCopy(copy);
  });

  async function open(target, [width, height], options = {}) {
    const context = await browser.newContext({ viewport: { width, height }, ...options });
    const page = await context.newPage();
    await page.goto(`${servers[target].url}/`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    return page;
  }

  /** The box of each text of the cover (by its range, so of what is painted) and of its button. */
  const texts = (page, wanted) =>
    page.evaluate((pieces) => {
      const cover = document.querySelector('[data-scale="display"]');
      const clean = (text) => text.replace(/\s+/g, ' ').trim();
      const box = (rect) => ({ top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom });
      return pieces.map((piece) => {
        const node = [...cover.querySelectorAll('h1, p, a')].find((n) => clean(n.textContent) === piece);
        if (!node) return { piece, missing: true };
        const range = document.createRange();
        range.selectNodeContents(node);
        return { piece, ...box(node.matches('a') ? node.getBoundingClientRect() : range.getBoundingClientRect()) };
      });
    }, wanted);

  for (const screen of SCREENS) {
    const [width, height] = screen;
    const at = `${width}x${height}`;
    for (const target of [
      'Banda',
      'initial',
      'Clasica',
      'Centrada',
      'initial-Clasica',
      'initial-Centrada',
      'photo-Banda',
      'photo-Clasica',
      'photo-Centrada',
    ]) {
      it(`${target} at ${at}: name, tagline, differentiator and button are whole on the first screen`, async () => {
        const page = await open(target, screen);
        const boxes = await texts(page, [name.text, tagline.text, DIFFERENTIATOR, 'Pedir presupuesto']);
        for (const box of boxes) {
          assert.ok(!box.missing, `"${box.piece}" is on the cover`);
          assert.ok(box.top >= 0 && box.left >= 0 && box.right <= width && box.bottom <= height, JSON.stringify(box));
        }
        assert.ok(boxes[3].bottom - boxes[3].top >= 44, 'a button a thumb can press');
        await page.context().close();
      });
    }

    for (const target of ['Banda', 'initial']) {
      it(`${target} at ${at}: the picture of the cover is on that screen, big, and never under the text`, async () => {
        const page = await open(target, screen);
        const { cover, visual, piece } = await page.evaluate(() => {
          const box = (node) => {
            const { top, left, right, bottom } = node.getBoundingClientRect();
            return { top, left, right, bottom };
          };
          const visual = document.querySelector('[data-scale="display"] [aria-hidden="true"]');
          const caliper = visual.querySelector('.still');
          return {
            cover: box(document.querySelector('[data-scale="display"]')),
            visual: box(visual),
            piece: box(caliper ?? visual),
          };
        });
        assert.ok(cover.bottom <= height, `the cover ends on the first screen (${cover.bottom})`);
        const shown = Math.min(visual.right, width) - Math.max(visual.left, 0);
        const tall = Math.min(visual.bottom, height) - Math.max(visual.top, 0);
        assert.ok(shown * tall >= width * height * 0.25, `${Math.round(shown)}x${Math.round(tall)} px of picture`);
        assert.ok(
          piece.top >= 0 && piece.left >= 0 && piece.right <= width && piece.bottom <= height,
          JSON.stringify(piece),
        );
        for (const box of await texts(page, [name.text, tagline.text, DIFFERENTIATOR, 'Pedir presupuesto'])) {
          const apart =
            box.right <= piece.left || box.left >= piece.right || box.bottom <= piece.top || box.top >= piece.bottom;
          assert.ok(apart, `"${box.piece}" ${JSON.stringify(box)} over the picture ${JSON.stringify(piece)}`);
        }
        await page.context().close();
      });
    }

    for (const target of ['Clasica', 'Centrada', 'initial-Clasica', 'initial-Centrada']) {
      it(`${target} at ${at}: without a photo the cover is not bare: a big picture on that screen, clear of the text (FR-009)`, async () => {
        const page = await open(target, screen);
        const visual = await page.$eval('[data-scale="display"] .art', (node) => {
          const { top, left, right } = node.getBoundingClientRect();
          return {
            top,
            left,
            right,
            bottom: document.querySelector('[data-scale="display"]').getBoundingClientRect().bottom,
          };
        });
        const drawn = await page.locator('[data-scale="display"] .art svg').count();
        assert.equal(drawn, target.startsWith('initial') ? 0 : 1);
        const shown = Math.min(visual.right, width) - Math.max(visual.left, 0);
        const tall = Math.min(visual.bottom, height) - visual.top;
        assert.ok(shown * tall >= width * height * 0.2, `${Math.round(shown)}x${Math.round(tall)} px of picture`);
        for (const box of await texts(page, [name.text, tagline.text, DIFFERENTIATOR, 'Pedir presupuesto']))
          assert.ok(box.bottom <= visual.top || box.right <= visual.left, `"${box.piece}" over the picture`);
        assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
        await page.context().close();
      });
    }

    for (const target of ['photo-Clasica', 'photo-long']) {
      it(`${target} at ${at}: the photo is the screen, edge to edge, and the words stand on the page, not on it`, async () => {
        const page = await open(target, screen);
        const wanted =
          target === 'photo-long'
            ? [LONG.name, tagline.text, LONG.differentiator, 'Pedir presupuesto']
            : [name.text, tagline.text, DIFFERENTIATOR, 'Pedir presupuesto'];
        const {
          cover,
          frame,
          words,
          paper,
          page: ground,
        } = await page.evaluate(() => {
          const box = (node) => {
            const { top, left, right, bottom } = node.getBoundingClientRect();
            return { top, left, right, bottom };
          };
          const cover = document.querySelector('[data-scale="display"]');
          const words = cover.querySelector('h1').parentElement;
          return {
            cover: box(cover),
            frame: box(cover.querySelector('picture')),
            words: box(words),
            paper: getComputedStyle(words).backgroundColor,
            page: getComputedStyle(cover).backgroundColor,
          };
        });
        assert.ok(frame.left <= 0 && frame.right >= width, JSON.stringify(frame));
        // A name this long sets the header in two lines, which moves the cover down by the second one.
        const ends = cover.bottom - height;
        assert.ok(
          target === 'photo-long' ? ends < 40 : Math.abs(ends) <= 1,
          `the cover ends with the screen (${ends})`,
        );
        assert.equal(frame.top, cover.top);
        const hidden = (words.right - words.left) * Math.max(0, frame.bottom - Math.max(words.top, frame.top));
        const shown = (frame.right - frame.left) * (frame.bottom - frame.top) - hidden;
        assert.ok(shown >= width * height * 0.25, `${Math.round((shown / width / height) * 100)} % of photo`);
        assert.equal(paper, ground, 'the block is the page itself');
        for (const box of await texts(page, wanted)) {
          assert.ok(!box.missing, `"${box.piece}" is on the cover`);
          assert.ok(box.top >= words.top && box.left >= words.left, JSON.stringify({ box, words }));
          assert.ok(box.right <= words.right && box.bottom <= Math.min(words.bottom, height), JSON.stringify(box));
        }
        assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
        await page.context().close();
      });
    }

    it(`the differentiator weighs more than the tagline and less than the name, at ${at}`, async () => {
      const page = await open('Banda', screen);
      const [title, line, own] = await page.evaluate(
        (pieces) =>
          pieces.map((piece) => {
            const node = [...document.querySelectorAll('[data-scale="display"] :is(h1, p)')].find(
              (n) => n.textContent.trim() === piece,
            );
            const style = getComputedStyle(node.firstElementChild ?? node);
            return { size: Number.parseFloat(style.fontSize), weight: Number(style.fontWeight) };
          }),
        [name.text, tagline.text, DIFFERENTIATOR],
      );
      assert.ok(own.size >= line.size * 1.2 && own.weight > line.weight, JSON.stringify({ line, own }));
      assert.ok(own.size < title.size, 'the name still leads');
      await page.context().close();
    });
  }

  for (const colorScheme of ['light', 'dark']) {
    it(`the secondary color is on the first screen and is the button, ${colorScheme}, and every pair is AA`, async () => {
      for (const screen of SCREENS) {
        const page = await open('Banda', screen, { colorScheme });
        const seen = await page.evaluate(() => {
          const token = (value) => {
            const root = getComputedStyle(document.documentElement).getPropertyValue(`--color-${value}`).trim();
            const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(root.slice(i, i + 2), 16));
            return `rgb(${r}, ${g}, ${b})`;
          };
          const button = getComputedStyle(document.querySelector('[data-scale="display"] a'));
          const painted = [...document.querySelectorAll('[data-scale="display"] svg *')].filter((node) => {
            const box = node.getBoundingClientRect();
            return getComputedStyle(node).fill === token('secondary') && box.top < window.innerHeight && box.width > 0;
          });
          return {
            secondary: token('secondary'),
            on: token('on-secondary'),
            background: button.backgroundColor,
            color: button.color,
            painted: painted.length,
          };
        });
        assert.equal(seen.background, seen.secondary);
        assert.equal(seen.color, seen.on);
        assert.ok(seen.painted > 0, 'a piece of the drawing in the secondary color');
        const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
        assert.deepEqual(
          violations.flatMap((v) => v.nodes.map((n) => n.target.join(' '))),
          [],
        );
        await page.context().close();
      }
    });
  }

  const turnAt = async (page, y) => {
    await page.evaluate((to) => window.scrollTo({ top: to, behavior: 'instant' }), y);
    await page.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => done(true))));
    return page.evaluate(() => {
      const part = (name) => getComputedStyle(document.querySelector(`[data-scale="display"] ${name}`));
      return { turns: part('.turns').rotate, still: part('.still').rotate };
    });
  };

  it('the disc turns with the scroll and the caliper stays put; nothing is lost when it does not (AC-7)', async () => {
    const page = await open('Banda', [1280, 800], { reducedMotion: 'no-preference' });
    const start = await turnAt(page, 0);
    const later = await turnAt(page, 400);
    assert.notEqual(start.turns, later.turns);
    assert.equal(later.still, 'none');
    await page.context().close();
    const calm = await open('Banda', [1280, 800], { reducedMotion: 'reduce' });
    assert.equal((await turnAt(calm, 400)).turns, 'none');
    const hidden = await calm.$$eval('main :is(h1, h2, h3, p, li, a, dt, dd)', (all) =>
      all
        // The map apps of "Cómo llegar" wait in a closed popover, with or without motion.
        .filter(
          (n) => !n.closest('[popover]') && !n.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        )
        .map((n) => n.textContent),
    );
    assert.deepEqual(hidden, []);
    await calm.context().close();
  });

  it('the photo of Clasica comes closer with the scroll; not with reduced motion, nor before a scene (FR-007)', async () => {
    const scaleAt = async (page, y) => {
      await page.evaluate((to) => window.scrollTo({ top: to, behavior: 'instant' }), y);
      await page.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => done(true))));
      return page.$eval('[data-scale="display"] img', (img) =>
        Number(getComputedStyle(img).scale.replace('none', '1')),
      );
    };
    const at400 = {};
    for (const [target, reducedMotion] of [
      ['photo-Clasica', 'no-preference'],
      ['photo-Clasica', 'reduce'],
      ['photo-pinned', 'no-preference'],
    ]) {
      const page = await open(target, [1280, 800], { reducedMotion });
      assert.equal(await scaleAt(page, 0), 1);
      at400[`${target} ${reducedMotion}`] = await scaleAt(page, 400);
      await page.context().close();
    }
    assert.ok(at400['photo-Clasica no-preference'] > 1.05, JSON.stringify(at400));
    assert.equal(at400['photo-Clasica reduce'], 1);
    assert.equal(at400['photo-pinned no-preference'], 1);
  });

  it('with the pinned gallery right after it, the cover stays still (FR-007)', async () => {
    const page = await open('pinned', [1280, 800], { reducedMotion: 'no-preference' });
    assert.equal((await turnAt(page, 400)).turns, 'none');
    await page.context().close();
  });
});
