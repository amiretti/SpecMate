// Rules (US-27 T013, ADR-0043; contract in specs/020-calidad-visual/data-model.md, "Mapa de Ubicación"): the map of the
// place is a file of the site, confirmed together with the address and the coordinates, made only of streets and a few
// street names; the build reads it as data and writes it again, so nothing else can reach the page. In the page it is the
// background of Ubicación in its three variants, in the colors of the site, light and dark: the pin is on the point at
// any width, nothing covers it, the whole map does what "Cómo llegar" does, and "© OpenStreetMap" is always there.
// Without a map the section is what it was.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, devices } from 'playwright';
import { MAP_MAX_BYTES, parseMap, readMap } from '../src/lib/map.ts';
import { RHYTHM, rhythm } from '../src/lib/rhythm.ts';
import { MAP_FILE, parseRelevamiento } from '../src/lib/site.ts';
import { MAP_DATA, mapSource, NAMES, writeFixtureMap } from './fixtures/map/index.mjs';
import garage from './fixtures/sites/workshop.mjs';
import { buildSite, root, writeFixture, writeFixturePhotos } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const VARIANTS = ['Clasica', 'Lateral', 'Panel'];

const sha = (source) => createHash('sha256').update(source).digest('hex');

async function inFolder(run) {
  const site = await mkdtemp(path.join(tmpdir(), 'map-'));
  try {
    await run(site);
  } finally {
    await rm(site, { recursive: true, force: true });
  }
}
const withMap = (change = () => {}) => {
  const file = structuredClone(garage);
  Object.assign(file.brief, structuredClone(MAP_DATA));
  change(file.brief);
  return file;
};

describe('brief.map', () => {
  const parse = (site, change) => parseRelevamiento(withMap(change), { root: site });
  const rejects = (change, message) =>
    inFolder(async (site) => {
      await writeFixtureMap(site);
      assert.throws(() => parse(site, change), message);
    });

  it('confirmed, with the address and the coordinates confirmed, reaches the site', () =>
    inFolder(async (site) => {
      await writeFixtureMap(site);
      assert.deepEqual(parse(site).map, {
        file: 'src/assets/map/ubicacion.svg',
        sha256: sha(mapSource()),
      });
    }));

  it('is optional', () => assert.equal('map' in parseRelevamiento(garage, { root }), false));

  it('unconfirmed, it does not reach the site, and asks for nothing else', () =>
    inFolder(async (site) => {
      await writeFixtureMap(site);
      const drop = (brief) => {
        delete brief.map.confirmedBy;
        delete brief.geo;
        delete brief.address;
      };
      assert.equal('map' in parse(site, drop), false);
    }));

  for (const key of ['address', 'geo']) {
    it(`without brief.${key} it fails naming it`, () =>
      rejects((brief) => delete brief[key], new RegExp(`"brief\\.map" needs a confirmed brief\\.${key}\\b`)));
    it(`with brief.${key} unconfirmed it fails naming it`, () =>
      rejects(
        (brief) => delete brief[key].confirmedBy,
        new RegExp(`"brief\\.map" needs a confirmed brief\\.${key}\\b`),
      ));
  }

  for (const [what, sha256] of [
    ['no sha256', undefined],
    ['a sha256 that is not text', 7],
    ['a short sha256', 'a'.repeat(63)],
    ['a long sha256', 'a'.repeat(65)],
    ['a sha256 in capitals', 'A'.repeat(64)],
    ['a sha256 with another character', `${'a'.repeat(63)}g`],
    ['a sha256 with a line break', `${'a'.repeat(64)}\n`],
  ])
    it(`${what} fails naming it, confirmed or not`, async () => {
      const change = (b) => Object.assign(b.map, { sha256 });
      await rejects(change, /"brief\.map\.sha256" must be/);
      await rejects((b) => {
        change(b);
        delete b.map.confirmedBy;
      }, /"brief\.map\.sha256" must be/);
    });

  for (const [what, change, message] of [
    ['another path', (b) => Object.assign(b.map, { file: 'src/assets/map/otro.svg' }), /"brief\.map\.file" must be/],
    ['a path out of the repo', (b) => Object.assign(b.map, { file: '../ubicacion.svg' }), /"brief\.map\.file" must be/],
    ['no path', (b) => delete b.map.file, /"brief\.map\.file"/],
    ['no source', (b) => delete b.map.source, /"brief\.map\.source"/],
    ['an unknown key', (b) => Object.assign(b.map, { zoom: 3 }), /"brief\.map\.zoom"/],
    ['a list', (b) => Object.assign(b, { map: [] }), /"brief\.map" must be an object/],
  ])
    it(`${what} fails`, () => rejects(change, message));

  it('without its file it fails, confirmed or not', () =>
    inFolder(async (site) => {
      const missing = /"brief\.map\.file" does not exist in src\/assets\/map\//;
      assert.throws(() => parse(site), missing);
      assert.throws(() => parse(site, (b) => delete b.map.confirmedBy), missing);
    }));

  it('a folder with its name fails', () =>
    inFolder(async (site) => {
      await mkdir(path.join(site, MAP_FILE), { recursive: true });
      assert.throws(() => parse(site), /"brief\.map\.file" is not a regular file/);
    }));

  it('a folder that is a link to one outside the repo fails', () =>
    inFolder((outside) =>
      inFolder(async (site) => {
        await writeFile(path.join(outside, 'ubicacion.svg'), mapSource());
        await mkdir(path.join(site, 'src', 'assets'), { recursive: true });
        await symlink(outside, path.join(site, 'src', 'assets', 'map'), 'junction');
        assert.throws(() => parse(site), /"brief\.map\.file" is outside src\/assets\/map\//);
        assert.throws(
          () => readMap(site, { file: MAP_FILE, sha256: sha(mapSource()) }),
          /is outside src\/assets\/map\//,
        );
      }),
    ));

  it('a file that is a link fails', (t) =>
    inFolder(async (site) => {
      await writeFile(path.join(site, 'fuera.svg'), mapSource());
      await mkdir(path.join(site, 'src', 'assets', 'map'), { recursive: true });
      try {
        await symlink(path.join(site, 'fuera.svg'), path.join(site, MAP_FILE), 'file');
      } catch (error) {
        if (error.code === 'EPERM') return t.skip('this Windows account cannot create file links');
        throw error;
      }
      assert.throws(() => parse(site), /"brief\.map\.file" is not a regular file/);
    }));
});

describe('what a map may hold', () => {
  const names = (...texts) =>
    mapSource(
      `<g class="names">${texts.map((t) => `<text x="1" y="2" transform="rotate(-3 1 2)">${t}</text>`).join('')}</g>`,
    );

  it('the invented map is read whole: its streets in order and its names, unescaped', () => {
    const map = parseMap(mapSource());
    assert.deepEqual(
      map.layers.map((l) => l.name),
      ['park', 'water', 'rail', 'minor', 'mid', 'major'],
    );
    assert.deepEqual(
      map.names.map((n) => n.text),
      NAMES.map((n) => n.replace('&amp;', '&')),
    );
  });

  it('a layer without data is not there, and neither are the names', () =>
    assert.deepEqual(parseMap(`${mapSource('<path class="minor" d="M0 0l5,-5 z"/>')}\n`), {
      layers: [{ name: 'minor', d: 'M0 0l5,-5 z' }],
      names: [],
    }));

  it('a name is text: what looks like markup once unescaped stays text', () =>
    assert.equal(parseMap(names('&lt;b&gt; &amp;lt;')).names[0].text, '<b> &lt;'));

  it('7 names of 40 characters pass', () =>
    assert.equal(parseMap(names(...Array(7).fill('ñ'.repeat(40)))).names.length, 7));

  const path_ = (attributes) => mapSource(`<path ${attributes}/>`);
  for (const [what, source] of [
    ['a script', mapSource('<script>alert(1)</script>')],
    ['a style', mapSource('<style>path{fill:red}</style>')],
    ['an on* handler', path_('class="park" d="M0 0" onclick="x()"')],
    ['an on* handler on the root', mapSource('').replace('<svg', '<svg onload="x()"')],
    ['a style attribute', path_('class="park" d="M0 0" style="fill:red"')],
    ['a color', path_('class="park" d="M0 0" fill="#b33c00"')],
    ['an href', mapSource('<a href="https://example.com"><path class="park" d="M0 0"/></a>')],
    ['an image', mapSource('<image href="https://example.com/a.png"/>')],
    ['a foreignObject', mapSource('<foreignObject><p>x</p></foreignObject>')],
    ['a use', mapSource('<use href="#x"/>')],
    ['a comment', mapSource('<!-- x -->')],
    ['a doctype', `<!DOCTYPE svg>${mapSource()}`],
    ['a class out of the list', path_('class="house" d="M0 0"')],
    ['a layer twice', mapSource('<path class="park" d="M0 0"/><path class="park" d="M0 0"/>')],
    ['layers out of order', mapSource('<path class="major" d="M0 0"/><path class="park" d="M0 0"/>')],
    ['another command in a path', path_('class="park" d="M0 0c1,1 2,2 3,3"')],
    ['a decimal in a path', path_('class="park" d="M0 0l1.5,2"')],
    ['a url in a path', path_('class="park" d="url(#x)"')],
    ['text out of the names', mapSource('Calle Inventada')],
    ['a text out of the names', mapSource('<text x="1" y="2" transform="rotate(0 1 2)">Calle</text>')],
    ['a name with markup', names('<b>Calle</b>')],
    ['a name with a bare >', names('a > b')],
    ['a name with a bare &', names('Uno & Dos')],
    ['another entity', names('Calle&nbsp;Uno')],
    ['a numeric entity', names('&#60;script&#62;')],
    ['an empty name', names('')],
    ['a blank name', names('   ')],
    ['a name of 41 characters', names('a'.repeat(41))],
    ['a name with a bidi character', names('Calle\u202eUno')],
    ['a name with an invisible character', names('Calle\u200bUno')],
    ['a name with a soft hyphen', names('Calle\u00adUno')],
    ['a name with a tag character', names('Calle\u{e0041}')],
    ['a name with a cancel tag', names('Calle\u{e007f}')],
    ['a name with the first tag character', names('Calle\u{e0000}')],
    ['a name with a control character', names('Calle\nUno')],
    ['8 names', names(...Array(8).fill('Calle'))],
    ['an empty group of names', names()],
    ['a transform that is not a turn', names('Calle').replace('rotate(-3 1 2)', 'scale(9)')],
    ['another viewBox', mapSource().replace('0 0 1600 800', '0 0 800 400')],
    ['a tag left open', mapSource('<path class="park" d="M0 0">')],
    ['a group left open', mapSource().replace('</g>', '')],
    ['a root left open', mapSource().replace('</svg>', '')],
    ['two roots', mapSource() + mapSource()],
    ['something after the root', `${mapSource()}<script>x()</script>`],
    ['an empty file', ''],
  ])
    it(`${what} fails`, () => assert.throws(() => parseMap(source), /^Error: .*(?:is not part of a map|name)/s));

  it('more than 40 KB fails by its size alone, before it is read', () =>
    inFolder(async (site) => {
      assert.equal(MAP_MAX_BYTES, 40 * 1024);
      const big = mapSource(`<path class="minor" d="M0 0l${'1,1 '.repeat(11_000)}"/>`);
      assert.throws(() => parseMap(big), /bytes \(limit 40960\)/);
      await writeFixtureMap(site, big);
      assert.throws(() => readMap(site, { file: MAP_FILE, sha256: sha(big) }), /bytes \(limit 40960\)/);
    }));

  it('the error names the file and what is wrong', () =>
    inFolder(async (site) => {
      const source = mapSource('<script>x()</script>');
      await writeFixtureMap(site, source);
      assert.throws(
        () => readMap(site, { file: MAP_FILE, sha256: sha(source) }),
        /src\/assets\/map\/ubicacion\.svg .*<script>/,
      );
    }));
});

describe('the map is the one that was confirmed (security review)', () => {
  it('the same bytes are read', () =>
    inFolder(async (site) => {
      await writeFixtureMap(site);
      assert.equal(readMap(site, { file: MAP_FILE, sha256: sha(mapSource()) }).names.length, 7);
    }));

  for (const [what, source] of [
    ['another valid map', mapSource('<path class="minor" d="M0 0l5,5"/>')],
    ['the same one with a line break at the end', `${mapSource()}\n`],
    [
      'bytes that are read as the same text',
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(mapSource())]),
    ],
  ])
    it(`${what}, put there after confirming, fails saying what to run again`, () =>
      inFolder(async (site) => {
        await writeFixtureMap(site, source);
        assert.throws(
          () => readMap(site, { file: MAP_FILE, sha256: sha(mapSource()) }),
          /ubicacion\.svg.*not the map that was confirmed.*specmate map <slug>.*specmate map <slug> confirm.*specmate brief <slug>/s,
        );
      }));

  it('the build stops there', async () => {
    const copy = await templateCopy();
    try {
      await writeFixtureMap(copy, mapSource('<path class="minor" d="M0 0l5,5"/>'));
      const data = path.join(copy, 'garage.relevamiento.json');
      await writeFile(data, JSON.stringify(withMap()));
      const built = buildSite({ data, out: path.join(copy, 'out'), site: copy, composition: ['location/Clasica'] });
      assert.notEqual(built.status, 0);
      assert.match(built.output, /not the map that was confirmed/);
    } finally {
      await removeCopy(copy);
    }
  });
});

describe('the rhythm of a page with a map', () => {
  it('Ubicación is a feature on the ground of the page, whatever its variant, and it is told apart from any neighbour', () => {
    const others = Object.keys(RHYTHM).filter((key) => !/^(?:hero|location)\//.test(key));
    for (const variant of VARIANTS)
      for (const before of others)
        for (const next of others) {
          const beats = rhythm([before, `location/${variant}`, next], { map: true });
          assert.deepEqual(beats[1], { layout: 'feature', scale: 'regular', ground: 'base' });
          assert.notDeepEqual(beats[0], beats[1], before);
          assert.notDeepEqual(beats[2], beats[1], next);
        }
  });
});

describe('without a map', () => {
  it('the three variants are what they were', async () => {
    const golden = JSON.parse(
      await readFile(fileURLToPath(new URL('./fixtures/map/sin-mapa.json', import.meta.url)), 'utf8'),
    );
    const copy = await templateCopy();
    try {
      await writeFixturePhotos('section', copy);
      for (const fixture of ['section', 'workshop']) {
        const data = await writeFixture(fixture, path.join(copy, `${fixture}.json`));
        for (const variant of VARIANTS) {
          const out = path.join(copy, `out-${fixture}-${variant}`);
          const built = buildSite({ data, out, site: copy, composition: [`location/${variant}`] });
          assert.equal(built.status, 0, built.output);
          const html = (await readFile(path.join(out, 'index.html'), 'utf8'))
            .replace(/ data-astro-cid-\w+/g, '')
            // The mark of the phone menu, on every section since (interactions.test.mjs).
            .replace(/<details class="mark"[\s\S]*?<\/details>/g, '');
          assert.ok(html.includes(golden[`${fixture} ${variant}`]), `${fixture} ${variant}`);
          assert.doesNotMatch(html, /OpenStreetMap/);
        }
      }
    } finally {
      await removeCopy(copy);
    }
  });
});

describe('in the page (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  const servers = {};
  // Ubicación comes after a section on each ground: two sections in a row on the page's own share a space (global.css).
  const PREVIOUS = { inverse: 'hours/Franja', base: 'prices/Carta' };
  before(async () => {
    copy = await templateCopy();
    await writeFixtureMap(copy);
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    const data = path.join(copy, 'garage.relevamiento.json');
    await writeFile(data, JSON.stringify(withMap()));
    for (const [variant, previous] of VARIANTS.flatMap((v) => Object.keys(PREVIOUS).map((ground) => [v, ground]))) {
      const out = path.join(copy, `out-${variant}-${previous}`);
      const composition = ['hero/Banda', PREVIOUS[previous], `location/${variant}`, 'about/Clasica', 'contact/Banda'];
      const built = buildSite({ data, out, site: copy, composition });
      assert.equal(built.status, 0, built.output);
      servers[`${variant} ${previous}`] = await serve(out);
    }
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    for (const server of Object.values(servers)) await server.close();
    if (copy) await removeCopy(copy);
  });

  /** The page of a variant; every other site answers with a blank page, so nothing leaves this machine. */
  async function open(variant, options, use, previous = 'inverse') {
    const { url: home } = servers[`${variant} ${previous}`];
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
    try {
      await context.route(
        (url) => url.origin !== new URL(home).origin,
        (route) => route.fulfill({ contentType: 'text/html', body: '<title>x</title>' }),
      );
      const page = await context.newPage();
      await page.goto(`${home}/`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const ground = await page.locator('div:has(+ div > #ubicacion)').getAttribute('data-ground');
      assert.equal(ground, previous, 'the section before Ubicación');
      await page.locator('#ubicacion').scrollIntoViewIfNeeded();
      return await use(page, context);
    } finally {
      await context.close();
    }
  }
  const wide = (width) => ({ viewport: { width, height: 1000 } });
  /** Where a free spot of the map is, away from the pin, the card and the attribution. */
  const spot = (page) =>
    page.evaluate(() => {
      const pin = document.querySelector('#ubicacion .pin').getBoundingClientRect();
      return { x: pin.right + 24, y: pin.bottom + 6 };
    });

  const CASES = [
    ...[320, 360, 768, 960, 1280, 1920].map((width) => ['inverse', width]),
    ...[360, 1280].map((width) => ['base', width]),
  ];

  for (const variant of VARIANTS)
    describe(`location/${variant}`, () => {
      for (const [previous, width] of CASES)
        it(`at ${width} px, after a section on ${previous}, the pin is on the point, whole and uncovered, the map fills its place and nothing goes sideways`, () =>
          open(
            variant,
            wide(width),
            async (page) => {
              const seen = await page.evaluate(() => {
                const section = document.querySelector('#ubicacion');
                const svg = section.querySelector('.streets');
                const point = new DOMPoint(800, 400).matrixTransform(svg.getScreenCTM());
                const pin = section.querySelector('.pin');
                const box = pin.getBoundingClientRect();
                scrollBy(0, box.top - innerHeight / 2);
                const { left, top, right, bottom, width, height } = pin.getBoundingClientRect();
                const over = [];
                for (const x of [0.1, 0.5, 0.9])
                  for (const y of [0.05, 0.5, 0.95])
                    for (const node of document.elementsFromPoint(left + width * x, top + height * y)) {
                      if (pin.contains(node) || node === svg || svg.contains(node)) break;
                      const own = node.getBoundingClientRect();
                      const inside = own.left <= right && own.right >= left && own.top <= bottom && own.bottom >= top;
                      if (inside && getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)')
                        over.push(node.outerHTML.slice(0, 80));
                    }
                const frame = section.querySelector('.map').getBoundingClientRect();
                const matrix = svg.getScreenCTM();
                const corner = new DOMPoint(0, 0).matrixTransform(matrix);
                const end = new DOMPoint(1600, 800).matrixTransform(matrix);
                const texts = [...svg.querySelectorAll('text')].filter((t) => getComputedStyle(t).display !== 'none');
                return {
                  off: Math.hypot(box.left + box.width / 2 - point.x, box.bottom - point.y),
                  inFrame: left >= frame.left && right <= frame.right && top >= frame.top && bottom <= frame.bottom,
                  over,
                  fills:
                    corner.x <= frame.left + 1 &&
                    corner.y <= frame.top + 1 &&
                    end.x >= frame.right - 1 &&
                    end.y >= frame.bottom - 1,
                  sizes: texts.map(
                    (t) => Number.parseFloat(getComputedStyle(t).fontSize) * Math.hypot(matrix.a, matrix.b),
                  ),
                  sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                };
              });
              assert.ok(seen.off <= 1, `the pin is ${seen.off} px off the point`);
              assert.ok(seen.inFrame, 'the pin is whole');
              assert.deepEqual(seen.over, []);
              assert.ok(seen.fills, 'the map reaches every edge');
              for (const size of seen.sizes) assert.ok(size >= 12 && size <= 22, `street names of ${size} px`);
              assert.equal(seen.sideways, 0);
            },
            previous,
          ));

      for (const [previous, width] of CASES)
        it(`at ${width} px, after a section on ${previous}, the attribution and the pin are beside the card, not over nor under it`, () =>
          open(
            variant,
            wide(width),
            async (page) => {
              const [card, ...others] = await page.evaluate(() =>
                [':is(.card, .panel, .column)', '.osm', '.pin'].map((s) =>
                  document.querySelector(`#ubicacion ${s}`).getBoundingClientRect().toJSON(),
                ),
              );
              for (const one of others)
                assert.ok(
                  one.left >= card.right || one.right <= card.left || one.top >= card.bottom || one.bottom <= card.top,
                  JSON.stringify([one, card]),
                );
            },
            previous,
          ));

      it('a click on the map opens Google Maps in a new tab, and the page stays', () =>
        open(variant, {}, async (page, context) => {
          const { x, y } = await spot(page);
          const [opened] = await Promise.all([context.waitForEvent('page'), page.mouse.click(x, y)]);
          await opened.waitForLoadState();
          assert.match(opened.url(), /^https:\/\/www\.google\.com\/maps\//);
          assert.equal(new URL(page.url()).origin, new URL(servers[`${variant} inverse`].url).origin);
        }));

      it('a tap on the map asks which app, as the button does', () =>
        open(variant, { ...devices['Pixel 7'] }, async (page) => {
          const { x, y } = await spot(page);
          await page.touchscreen.tap(x, y);
          assert.deepEqual(await page.locator('#ubicacion .apps a:visible').allInnerTexts(), ['Google Maps', 'Waze']);
        }));

      it('for a screen reader and the keyboard there is one "Cómo llegar" and the attribution, and no map', () =>
        open(variant, {}, async (page) => {
          const section = page.locator('#ubicacion');
          assert.equal(await section.getByRole('link').count(), 2);
          assert.equal(await section.getByRole('link', { name: 'Cómo llegar' }).count(), 1);
          assert.equal(await section.getByRole('button').count(), 0);
          assert.equal(await section.getByRole('img').count(), 0);
          assert.equal(
            await page.locator('#ubicacion .streets').evaluate((n) => n.closest('[aria-hidden="true"]') !== null),
            true,
          );
        }));

      it('the address can be selected: the link of the map is not over it', () =>
        open(variant, {}, async (page) => {
          const top = await page.locator('#ubicacion address').evaluate((node) => {
            const { left, top, width, height } = node.getBoundingClientRect();
            return document.elementFromPoint(left + width / 3, top + height / 2) === node;
          });
          assert.ok(top);
        }));

      for (const [device, options] of [
        ['with a mouse', {}],
        ['on a phone', { ...devices['Pixel 7'] }],
      ])
        it(`${device} "© OpenStreetMap" is seen whole and opens its license in a new tab`, () =>
          open(variant, options, async (page, context) => {
            const link = page.getByRole('link', { name: '© OpenStreetMap' });
            await link.scrollIntoViewIfNeeded();
            assert.equal(await link.getAttribute('target'), '_blank');
            assert.match(await link.getAttribute('rel'), /noopener/);
            const box = await link.boundingBox();
            assert.ok(box.height >= 24 && box.x >= 0 && box.x + box.width <= page.viewportSize().width + 0.5);
            const [opened] = await Promise.all([
              context.waitForEvent('page'),
              page.mouse.click(box.x + box.width / 2, box.y + box.height / 2),
            ]);
            await opened.waitForLoadState();
            assert.equal(opened.url(), 'https://www.openstreetmap.org/copyright');
          }));

      for (const colorScheme of ['light', 'dark'])
        for (const width of [360, 1280])
          it(`axe finds nothing, ${colorScheme} at ${width} px, and the attribution has its own contrast`, () =>
            open(variant, { ...wide(width), colorScheme }, async (page) => {
              const { violations } = await new AxeBuilder({ page }).include('#ubicacion').analyze();
              assert.deepEqual(
                violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`),
                [],
              );
              const ratio = await page.getByRole('link', { name: '© OpenStreetMap' }).evaluate((node) => {
                const { color, backgroundColor } = getComputedStyle(node);
                const light = (rgb) => {
                  const [r, g, b] = rgb.match(/[\d.]+/g).map((n) => {
                    const c = Number(n) / 255;
                    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
                  });
                  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
                };
                const [a, b] = [light(color), light(backgroundColor)].sort((m, n) => n - m);
                return (a + 0.05) / (b + 0.05);
              });
              assert.ok(ratio >= 4.5, `${ratio}`);
            }));

      it('the colors of the map are those of the site, and change with light and dark', async () => {
        const colors = {};
        for (const colorScheme of ['light', 'dark'])
          await open(variant, { colorScheme }, async (page) => {
            colors[colorScheme] = await page.evaluate(() =>
              ['.streets .minor', '.streets .major', '.pin'].map((s) => {
                const { stroke, fill } = getComputedStyle(document.querySelector(`#ubicacion ${s}`));
                return `${stroke} ${fill}`;
              }),
            );
          });
        for (const [i, light] of colors.light.entries()) assert.notEqual(light, colors.dark[i]);
      });

      it('the section after it does not stick to the map', () =>
        open(variant, {}, async (page) => {
          const gap = await page.evaluate(
            () =>
              document.querySelector('#nosotros h2, #nosotros p').getBoundingClientRect().top -
              Math.max(
                ...[...document.querySelectorAll('#ubicacion .map, #ubicacion .container > *')].map(
                  (node) => node.getBoundingClientRect().bottom,
                ),
              ),
          );
          assert.ok(gap >= 24, `${gap}`);
        }));
    });
});
