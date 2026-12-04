// Rules (US-21 S1, S3; #61): the header is a chrome variant, fixed at the top while the page scrolls, with the logo for
// the background it sits on and a navigation with no underline at rest, reachable by keyboard at every width; on a
// phone the navigation folds into a <details> menu, with no JavaScript. Motion lives only in CSS, only under
// prefers-reduced-motion: no-preference, so a visitor who asks for less motion gets none.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import { FIXTURES, readPages, VARIANTS } from './lib/build.mjs';
import { tags } from './lib/html.mjs';
import { serve } from './lib/serve.mjs';

const home = async (out) => (await readPages(out)).find((p) => p.rel === 'index.html').html;
const headerOf = (html) => html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? '';
const WIDTHS = [360, 768, 1280];

describe('the header markup (S1)', () => {
  it('comes from the chrome variant and holds one navigation with the same links in the bar and in the menu', async () => {
    const header = headerOf(await home(VARIANTS.address.out));
    assert.match(header, /^<header\b[^>]*class="[^"]*\bsite-header\b/);
    assert.equal((header.match(/<nav\b/g) ?? []).length, 1, 'one nav landmark');
    assert.match(header, /<nav\b[^>]*aria-label="Secciones"/);
    const details = header.match(/<details\b[\s\S]*?<\/details>/)?.[0] ?? '';
    assert.match(details, /<summary\b[^>]*>[\s\S]*?Menú[\s\S]*?<\/summary>/, 'a menu for narrow screens');
    const hrefs = tags(header, 'a')
      .map((a) => a.href)
      .filter((href) => href !== '/');
    const inMenu = tags(details, 'a').map((a) => a.href);
    assert.ok(inMenu.length > 0, 'the menu holds links');
    assert.deepEqual(hrefs, [...inMenu, ...inMenu], 'the bar and the menu list the same links, in order');
  });

  it('keeps the logo with its light and dark versions, and the name', async () => {
    const header = headerOf(await home(FIXTURES.content.out));
    assert.equal(tags(header, 'img').length, 1);
    assert.equal(tags(header, 'source')[0]?.media, '(prefers-color-scheme: dark)');
    assert.match(header, /<span\b[^>]*>[^<]+<\/span>/, 'the name next to the logo');
  });
});

describe('the header in the browser, with the real CSP (S1, S3)', { concurrency: false }, () => {
  let server;
  let browser;
  before(async () => {
    server = await serve(VARIANTS.address.out);
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    await server?.close();
  });

  async function open(width, options = {}) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, ...options });
    const page = await context.newPage();
    await page.goto(`${server.url}/`, { waitUntil: 'load' });
    return { context, page };
  }

  for (const width of WIDTHS) {
    it(`stays at the top after scrolling, at ${width} px`, async () => {
      const { context, page } = await open(width);
      assert.equal(await page.$eval('header', (h) => getComputedStyle(h).position), 'sticky');
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
      await page.waitForFunction(() => window.scrollY > 0);
      const top = await page.$eval('header', (h) => Math.round(h.getBoundingClientRect().top));
      assert.equal(top, 0);
      await context.close();
    });

    it(`shows its links without underline and reaches them all by keyboard, at ${width} px`, async () => {
      const { context, page } = await open(width);
      const visible = await page.$$eval('header nav a', (links) =>
        links.filter((a) => a.checkVisibility()).map((a) => getComputedStyle(a).textDecorationLine),
      );
      if (width === 360) {
        assert.deepEqual(visible, [], 'folded into the menu');
        await page.keyboard.press('Tab'); // skip link
        await page.keyboard.press('Tab'); // brand
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'SUMMARY');
        await page.keyboard.press('Enter');
      } else {
        assert.ok(visible.length > 0, 'links in the bar');
        assert.ok(
          visible.every((line) => line === 'none'),
          `no underline at rest: ${visible}`,
        );
      }
      const expected = await page.$$eval('header nav a', (links) =>
        links.filter((a) => a.checkVisibility()).map((a) => a.getAttribute('href')),
      );
      assert.ok(expected.length > 0, 'links to reach');
      const reached = [];
      for (let i = 0; i < 20 && reached.length < expected.length; i += 1) {
        await page.keyboard.press('Tab');
        const href = await page.evaluate(() => document.activeElement?.closest('header nav a')?.getAttribute('href'));
        if (href) reached.push(href);
      }
      assert.deepEqual(reached, expected);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(scrollWidth <= width, `no horizontal overflow (${scrollWidth} px)`);
      await context.close();
    });
  }

  it('animates the sections with no preference and not with prefers-reduced-motion: reduce (S3)', async () => {
    const moving = await open(1280, { reducedMotion: 'no-preference' });
    const names = await moving.page.$$eval('main > section', (all) =>
      all.map((s) => getComputedStyle(s).animationName),
    );
    assert.ok(
      names.some((name) => name !== 'none'),
      `some section moves: ${names}`,
    );
    await moving.context.close();
    const still = await open(1280, { reducedMotion: 'reduce' });
    const stillNames = await still.page.$$eval('main *', (all) =>
      all.map((n) => getComputedStyle(n).animationName).filter((name) => name !== 'none'),
    );
    assert.deepEqual(stillNames, []);
    assert.equal(await still.page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
    await still.context.close();
  });
});

/** Each `animation`/`transition` declaration of `css` with the stack of at-rules it sits in. */
function motionDeclarations(css) {
  const found = [];
  const stack = [];
  let prelude = '';
  for (let i = 0; i < css.length; i += 1) {
    const char = css[i];
    if (char === '{') {
      stack.push(prelude.trim());
      prelude = '';
    } else if (char === '}') {
      stack.pop();
      prelude = '';
    } else if (char === ';') {
      const match = prelude.trim().match(/^(animation|transition)(-[a-z-]+)?\s*:\s*(.+)$/i);
      if (match) found.push({ declaration: prelude.trim(), value: match[3].trim(), stack: [...stack] });
      prelude = '';
    } else {
      prelude += char;
    }
  }
  return found;
}

describe('motion only under prefers-reduced-motion: no-preference (S3)', () => {
  it('the parser sees a declaration and its at-rules (positive control)', () => {
    const found = motionDeclarations(
      '@media (prefers-reduced-motion:no-preference){a{transition:color .2s;}}b{animation:x 1s;}',
    );
    assert.deepEqual(
      found.map((f) => [f.declaration, f.stack[0]]),
      [
        ['transition:color .2s', '@media (prefers-reduced-motion:no-preference)'],
        ['animation:x 1s', 'b'],
      ],
    );
  });

  for (const [name, target] of Object.entries(VARIANTS)) {
    it(`every animation or transition of the ${name} build sits in that media query`, async () => {
      const dir = path.join(target.out, '_astro');
      const css = (
        await Promise.all(
          (await readdir(dir)).filter((f) => f.endsWith('.css')).map((f) => readFile(path.join(dir, f), 'utf8')),
        )
      ).join('\n');
      const motion = motionDeclarations(css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\}/g, ';}'));
      assert.ok(
        motion.some((m) => m.value !== 'none'),
        'the build has motion',
      );
      const loose = motion.filter(
        (m) => m.value !== 'none' && !m.stack.some((at) => /prefers-reduced-motion:\s*no-preference/.test(at)),
      );
      assert.deepEqual(
        loose.map((m) => m.declaration),
        [],
      );
    });
  }
});
