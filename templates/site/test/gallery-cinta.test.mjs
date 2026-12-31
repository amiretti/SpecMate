// Rule (US-24 S7): the Cinta gallery pins and scrubs. With no preference against motion, the section stays pinned
// under the header while the page scroll slides the strip until its last photo lines up with the frame's end, and the
// page never scrolls sideways (360 and 1280 px). With prefers-reduced-motion: reduce, or with a single photo, it is a
// still grid with its natural height. Built on the invented brief of verify:section, in a copy outside the worktree.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import { buildSite, writeFixture, writeFixturePhotos } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const HEIGHT = 800;
const STEPS = [0, 0.25, 0.5, 0.75, 1];
/** Sections before and after the gallery, so the page scrolls past it even when it is shorter than the viewport. */
const COMPOSITION = [
  'hero/Clasica',
  'services/Clasica',
  'about/Clasica',
  'gallery/Cinta',
  'prices/Clasica',
  'testimonials/Clasica',
];

describe('gallery/Cinta pins the section and scrubs the strip with the page scroll (S7, Chromium)', {
  concurrency: false,
}, () => {
  let copy;
  let browser;
  const servers = {};
  before(async () => {
    copy = await templateCopy();
    const data = await writeFixture('section', path.join(copy, 'section.relevamiento.json'));
    await writeFixturePhotos('section', copy);
    const single = JSON.parse(await readFile(data, 'utf8'));
    single.brief.gallery = single.brief.gallery.slice(0, 1);
    const singleData = path.join(copy, 'single.relevamiento.json');
    await writeFile(singleData, JSON.stringify(single));
    for (const [name, file] of [
      ['many', data],
      ['single', singleData],
    ]) {
      const out = path.join(copy, `out-${name}`);
      const built = buildSite({ data: file, out, site: copy, composition: COMPOSITION });
      assert.equal(built.status, 0, built.output);
      servers[name] = await serve(out);
    }
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    await Promise.all(Object.values(servers).map((server) => server.close()));
    if (copy) await removeCopy(copy);
  });

  /**
   * The strip, title, page overflow and scroll position at each step: along the section's track, or for a section
   * shorter than the viewport (no track), along half a viewport around it, so a still strip is checked while the page
   * really scrolls.
   */
  async function walk(name, width, reducedMotion) {
    const page = await browser.newPage({ viewport: { width, height: HEIGHT }, reducedMotion });
    try {
      await page.goto(`${servers[name].url}/`, { waitUntil: 'load' });
      const { top, height } = await page.$eval('#galeria', (node) => ({
        top: node.getBoundingClientRect().top + window.scrollY,
        height: node.offsetHeight,
      }));
      const rows = [];
      for (const step of STEPS) {
        const y =
          height > HEIGHT ? top + step * (height - HEIGHT) : Math.max(0, top - HEIGHT / 4) + (step * HEIGHT) / 2;
        await page.evaluate((to) => window.scrollTo({ top: to, behavior: 'instant' }), y);
        await page.waitForFunction(() => new Promise((resolve) => requestAnimationFrame(() => resolve(true))));
        // The template scrolls smoothly with no preference against motion, so the jump is instant and checked.
        const at = await page.evaluate(
          (to) => Math.abs(window.scrollY - Math.min(to, document.documentElement.scrollHeight - window.innerHeight)),
          y,
        );
        assert.ok(at <= 1, `the page reached step ${step} before measuring (${at} px away)`);
        rows.push(
          await page.evaluate(() => {
            const strip = document.querySelector('#galeria .strip');
            const frame = strip.parentElement.getBoundingClientRect();
            const root = document.documentElement;
            return {
              lastRight: Math.round(strip.lastElementChild.getBoundingClientRect().right),
              frameRight: Math.round(frame.right),
              title: Math.round(document.querySelector('#galeria h2').getBoundingClientRect().top),
              sideways: root.scrollWidth > root.clientWidth,
              scrollY: Math.round(window.scrollY),
            };
          }),
        );
      }
      return { height, rows };
    } finally {
      await page.close();
    }
  }

  for (const width of [360, 1280]) {
    it(`at ${width} px the title stays pinned and the strip slides to its last photo, with no sideways scroll`, async () => {
      const { height, rows } = await walk('many', width, 'no-preference');
      assert.ok(height > 2 * HEIGHT, `the section is a tall track (${height} px)`);
      assert.ok(rows[0].lastRight > rows[0].frameRight, 'at the start the last photo is past the frame');
      for (let i = 1; i < rows.length; i += 1) {
        assert.ok(rows[i].lastRight < rows[i - 1].lastRight, `the strip moves left at step ${STEPS[i]}`);
      }
      assert.ok(Math.abs(rows.at(-1).lastRight - rows.at(-1).frameRight) <= 2, 'at the end it lines up with the frame');
      const pinned = rows.slice(0, -1).map((row) => row.title);
      assert.equal(new Set(pinned).size, 1, `the title stays put while pinned (${pinned})`);
      assert.deepEqual(
        rows.map((row) => row.sideways),
        STEPS.map(() => false),
      );
    });
  }

  it('with prefers-reduced-motion: reduce it is a still grid with its natural height', async () => {
    const { height, rows } = await walk('many', 1280, 'reduce');
    assert.ok(height < HEIGHT, `no tall track (${height} px)`);
    assert.ok(new Set(rows.map((row) => row.scrollY)).size === STEPS.length, 'the page really scrolled at each step');
    assert.equal(new Set(rows.map((row) => row.lastRight)).size, 1, 'the strip never moves');
    assert.ok(rows[0].lastRight <= rows[0].frameRight, 'every photo fits in the frame');
  });

  it('with a single photo it is still too', async () => {
    const { height, rows } = await walk('single', 1280, 'no-preference');
    assert.ok(height < HEIGHT, `no tall track (${height} px)`);
    assert.ok(new Set(rows.map((row) => row.scrollY)).size === STEPS.length, 'the page really scrolled at each step');
    assert.equal(new Set(rows.map((row) => row.lastRight)).size, 1, 'the photo never moves');
  });
});
