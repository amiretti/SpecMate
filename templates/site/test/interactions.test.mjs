// Rules (US-27, first round of the pilot; Harvi, 2026-12-31): no link of any site is underlined, at rest or on hover; a
// link answers the pointer with one of the interaction effects instead (magnification in the header, blur of the others
// in a list of links, crossfade between pages, the brand as shared element). "Cómo llegar" opens in a new tab: Google
// Maps with a mouse; on a touch screen it asks which app, with no JavaScript (popover). Reduced motion: no effect moves.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium, devices } from 'playwright';
import { directionsApps } from '../src/lib/directions.ts';
import garage from './fixtures/sites/workshop.mjs';
import { buildSite, writeFixturePhotos } from './lib/build.mjs';
import { srcDir } from './lib/paths.mjs';
import { variantFindings } from './lib/section-rules.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const address = { street: 'Bulones 455', locality: 'Parque Ficticio', region: 'Buenos Aires', country: 'Argentina' };

describe('the apps "Cómo llegar" offers', () => {
  it('Google Maps, Waze and Apple Maps, all to the confirmed address', () => {
    const apps = directionsApps({ address });
    assert.deepEqual(
      apps.map((a) => a.name),
      ['Google Maps', 'Waze', 'Apple Maps'],
    );
    const text = 'Bulones 455, Parque Ficticio, Buenos Aires, Argentina';
    assert.equal(new URL(apps[0].href).searchParams.get('query'), text);
    assert.equal(new URL(apps[1].href).searchParams.get('q'), text);
    assert.equal(new URL(apps[2].href).searchParams.get('q'), text);
  });

  it('to the confirmed coordinates when there are some, which is exact', () => {
    const [, waze, apple] = directionsApps({ address, geo: { latitude: -34.6, longitude: -58.4 } });
    assert.equal(new URL(waze.href).searchParams.get('ll'), '-34.6,-58.4');
    assert.equal(new URL(apple.href).searchParams.get('ll'), '-34.6,-58.4');
  });

  it('none without a confirmed address', () => assert.deepEqual(directionsApps({}), []));
});

describe('no underlined links', () => {
  it('a variant that underlines a link breaks the rules', () => {
    for (const css of ['text-decoration: underline', 'text-decoration-line: underline', 'text-decoration: 1px dotted'])
      assert.deepEqual(
        variantFindings('a/B.astro', `<a href="#x">x</a>\n<style>\n  a { ${css}; }\n</style>\n`).map((f) => f.rule),
        ['underline'],
      );
    assert.deepEqual(variantFindings('a/B.astro', '<style>\n  a { text-decoration: none; }\n</style>\n'), []);
  });

  it('neither does the shared stylesheet', async () => {
    const css = await readFile(path.join(srcDir, 'styles', 'global.css'), 'utf8');
    assert.doesNotMatch(css, /text-decoration(?:-line)?\s*:(?!\s*none)/);
  });
});

describe('in the page (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  let server;
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    const data = path.join(copy, 'garage.relevamiento.json');
    const file = structuredClone(garage);
    file.brief.address = { ...address, source: 'info.txt', confirmedBy: 'Harvi' };
    await writeFile(data, JSON.stringify(file));
    const out = path.join(copy, 'out-interactions');
    const built = buildSite({
      data,
      out,
      site: copy,
      composition: ['hero/Banda', 'services/Lateral', 'location/Clasica', 'contact/Banda'],
    });
    assert.equal(built.status, 0, built.output);
    server = await serve(out);
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    await server?.close();
    if (copy) await removeCopy(copy);
  });
  async function open(options, use) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
    try {
      const page = await context.newPage();
      await page.goto(`${server.url}/`, { waitUntil: 'load' });
      return await use(page, context);
    } finally {
      await context.close();
    }
  }

  it('no link is underlined, at rest nor on hover', () =>
    open({}, async (page) => {
      const underlined = () =>
        page.$$eval('a', (all) =>
          all.filter((a) => getComputedStyle(a).textDecorationLine !== 'none').map((a) => a.textContent.trim()),
        );
      assert.deepEqual(await underlined(), []);
      for (const link of await page.locator('a:not(.skip-link):visible').all()) {
        await link.hover();
        assert.deepEqual(await underlined(), []);
      }
    }));

  const scales = (page) =>
    page.$$eval('header .bar a', (all) => all.map((a) => Number(getComputedStyle(a).scale.split(' ')[0]) || 1));

  it('magnification: the header link under the pointer grows, its neighbours less, the rest stays', () =>
    open({}, async (page) => {
      await page.locator('header .bar a').nth(1).hover();
      await page.waitForTimeout(400);
      const [before, at, next, ...rest] = await scales(page);
      assert.ok(at > next && next > 1 && before === next, JSON.stringify([before, at, next, rest]));
      assert.ok(rest.every((s) => s === 1));
    }));

  it('blur: over a link of a list the others go out of focus, and nothing is blurred at rest', () =>
    open({}, async (page) => {
      const blurred = () =>
        page.$$eval('footer li a', (all) => all.map((a) => /blur\((?!0)/.test(getComputedStyle(a).filter)));
      assert.ok((await blurred()).every((b) => !b));
      await page.locator('footer li a').first().hover();
      await page.waitForTimeout(400);
      const [first, ...others] = await blurred();
      assert.ok(!first && others.length > 0 && others.every(Boolean));
    }));

  it('with reduced motion nothing grows nor blurs, and the link still answers', () =>
    open({ reducedMotion: 'reduce' }, async (page) => {
      const link = page.locator('header .bar a').nth(1);
      const rest = await link.evaluate((a) => getComputedStyle(a).backgroundColor);
      await link.hover();
      assert.ok((await scales(page)).every((s) => s === 1));
      assert.notEqual(await link.evaluate((a) => getComputedStyle(a).backgroundColor), rest);
    }));

  // Harvi, 2026-12-31, every site: on a phone the menu is the icon with three bars, never the word.
  it('on a phone the menu is an icon, named "Menú" for a screen reader, large enough for a finger', () =>
    open({ ...devices['Pixel 7'] }, async (page) => {
      const menu = page.locator('header summary');
      const { width, height } = await menu.boundingBox();
      assert.ok(width >= 44 && height >= 44, `${width} × ${height}`);
      const word = await menu.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const seen = [...node.querySelectorAll('*')].filter((n) => n.textContent.trim());
        return seen.every((n) => n.getBoundingClientRect().width <= 1) && seen.length > 0;
      });
      assert.ok(word, 'the word is not on the screen');
      assert.match(await page.locator('header nav').ariaSnapshot(), /Menú/);
      const bars = () => menu.locator('.bars').evaluate((n) => getComputedStyle(n, '::before').rotate);
      assert.equal(await bars(), 'none');
      await menu.tap();
      await page.waitForTimeout(400);
      assert.notEqual(await bars(), 'none', 'it turns into a cross');
      assert.ok(await page.locator('header .menu a:visible').first().isVisible());
      await menu.tap();
      assert.equal(await page.locator('header .menu a:visible').count(), 0);
    }));

  it('on a phone, choosing a section closes the menu and shows the section, every time', () =>
    open({ ...devices['Pixel 7'] }, async (page) => {
      const first = page.locator('header .menu a:visible').first();
      for (const section of ['ubicacion', 'contacto', 'contacto', 'ubicacion']) {
        await page.locator('header summary').tap();
        assert.ok(await first.isVisible());
        await page.locator(`header .menu a:visible[href$="${section}"]`).tap();
        await page.waitForTimeout(900);
        assert.equal(await page.locator('header .menu a:visible').count(), 0, `the menu closed (${section})`);
        const [title, bar] = await page.evaluate(
          (id) => [
            document.querySelector(`#${id} h2`).getBoundingClientRect().top,
            document.querySelector('header').getBoundingClientRect().bottom,
          ],
          section,
        );
        assert.ok(title >= bar && title <= 800, `the title of ${section} is in sight (${title})`);
      }
    }));

  it('with a mouse "Cómo llegar" is one link to Google Maps, in a new tab', () =>
    open({}, async (page) => {
      const links = page.locator('#ubicacion a:visible');
      assert.equal(await links.count(), 1);
      assert.match(await links.getAttribute('href'), /^https:\/\/www\.google\.com\/maps\//);
      assert.equal(await links.getAttribute('target'), '_blank');
      assert.match(await links.getAttribute('rel'), /noopener/);
      assert.equal(await page.locator('#ubicacion button:visible').count(), 0);
    }));

  it('on a phone it asks which app, and each one opens in a new tab', () =>
    open({ ...devices['Pixel 7'] }, async (page) => {
      assert.equal(await page.locator('#ubicacion a:visible').count(), 0);
      await page.locator('#ubicacion button:visible').tap();
      const apps = page.locator('#ubicacion a:visible');
      // Apple Maps only shows on an Apple phone.
      assert.deepEqual(await apps.allInnerTexts(), ['Google Maps', 'Waze']);
      for (const app of await apps.all()) assert.equal(await app.getAttribute('target'), '_blank');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#ubicacion a:visible').count(), 0);
    }));

  it('crossfade: the pages of a site fade into each other, with the brand as shared element', async () => {
    const css = await readFile(path.join(srcDir, 'styles', 'global.css'), 'utf8');
    assert.match(
      css,
      /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*@view-transition \{\s*navigation: auto;/,
    );
    await open({}, async (page) =>
      assert.equal(
        await page.locator('header .brand').evaluate((a) => getComputedStyle(a).viewTransitionName),
        'brand',
      ),
    );
  });
});
