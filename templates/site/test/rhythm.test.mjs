// Rules (US-27 FR-004, FR-005, FR-007; AC-4, AC-5, AC-7; plan decisions 2, 3 and 6; T005): the rhythm of a page is
// computed from its composition alone, from a table with one row per variant. Exactly one section leads (`display`), and
// it is the cover; no two sections in a row share layout, ground and scale, with any composition. Sections.astro puts
// it on a container per section, global.css gives each ground its colors, in pairs of the token contract, and no
// section rises into place on scroll any more. The library is readable on every ground (axe, light and dark).
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import { GROUNDS, LAYOUTS, RHYTHM, rhythm, SCALES, scrolls } from '../src/lib/rhythm.ts';
import { DEFAULT_COMPOSITION, SECTION_TYPES } from '../src/lib/sections.ts';
import { TOKEN_PAIRS } from '../src/lib/tokens.ts';
import { CATEGORIES } from './fixtures/categories.mjs';
import { COMPOSITION } from './fixtures/sites/workshop.mjs';
import { apart } from './lib/apart.mjs';
import { buildSite, writeFixture, writeFixturePhotos } from './lib/build.mjs';
import { visibleText } from './lib/html.mjs';
import { srcDir } from './lib/paths.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const variantsOf = (type) =>
  readdirSync(path.join(srcDir, 'sections', type))
    .filter((f) => f.endsWith('.astro'))
    .map((f) => `${type}/${f.replace(/\.astro$/, '')}`)
    .sort();
const ALL = SECTION_TYPES.flatMap(variantsOf);
/** The k-th variant of each type, in page order. */
const round = (k) => apart(DEFAULT_COMPOSITION.map((key) => variantsOf(key.split('/')[0])[k]));
const same = (a, b) => a.layout === b.layout && a.ground === b.ground && a.scale === b.scale;
/** The first two neighbours of `keys` that look the same, or undefined. */
const repeated = (keys, beats = rhythm(keys)) => {
  const at = beats.findIndex((beat, i) => i > 0 && same(beats[i - 1], beat));
  return at < 0 ? undefined : `${keys[at - 1]} + ${keys[at]}`;
};
/** Every way to pick one variant per type. */
const compositionsOf = (types) =>
  types.reduce((all, type) => all.flatMap((keys) => variantsOf(type).map((key) => [...keys, key])), [[]]);

describe('the table has one row per variant (plan decision 3)', () => {
  it('names the 39 variants of the library and nothing else', () => {
    assert.equal(ALL.length, 39);
    assert.deepEqual(Object.keys(RHYTHM).sort(), [...ALL].sort());
  });

  it('every row uses the declared values, and only a cover is display', () => {
    for (const [key, row] of Object.entries(RHYTHM)) {
      assert.ok(LAYOUTS.includes(row.layout), key);
      assert.ok(SCALES.includes(row.scale), key);
      if (row.ground !== undefined) assert.ok(GROUNDS.includes(row.ground), key);
      assert.equal(row.scale === 'display', key.startsWith('hero/'), key);
    }
  });

  it('two variants of different types with a fixed ground never look the same: nothing could part them', () => {
    const fixed = Object.keys(RHYTHM).filter((key) => RHYTHM[key].ground);
    assert.ok(fixed.length > 0);
    for (const a of fixed)
      for (const b of fixed)
        if (a.split('/')[0] !== b.split('/')[0]) assert.ok(!same(RHYTHM[a], RHYTHM[b]), `${a} + ${b}`);
  });
});

describe('the rhythm of a composition (AC-4, AC-5)', () => {
  it('the scene of the team is dark, and gives way next to a dark section that cannot', () => {
    const grounds = (...keys) => rhythm(keys).map((beat) => beat.ground);
    assert.equal(grounds('hero/Banda', 'services/Lateral', 'prices/Carta', 'team/Escena')[3], 'inverse');
    assert.notEqual(grounds('hero/Banda', 'team/Escena', 'contact/Banda')[1], 'inverse');
  });

  for (const [category, types] of Object.entries(CATEGORIES)) {
    it(`${category}: one leading section, the cover, and no equal neighbours, with any variants`, () => {
      // Every variant of a type beside every variant of the next ones: windows of four cover each choice of a ground.
      for (let i = 0; i < types.length; i += 1) {
        for (const window of compositionsOf(types.slice(i, i + 4))) {
          const keys = [...types.slice(0, i).map((t) => `${t}/Clasica`), ...window];
          const beats = rhythm(keys);
          assert.deepEqual(
            keys.filter((_, at) => beats[at].scale === 'display'),
            [keys[0]],
          );
          assert.equal(repeated(keys, beats), undefined);
        }
      }
    });
  }

  it('any three sections in a row, in any order, a-medida ones included', () => {
    const custom = ['a-medida/Uno', 'a-medida/Dos', 'a-medida/Tres'];
    const keys = [...ALL, ...custom];
    for (const a of keys)
      for (const b of keys)
        for (const c of keys)
          if (new Set([a, b, c].map((k) => (custom.includes(k) ? k : k.split('/')[0]))).size === 3)
            assert.equal(repeated([a, b, c]), undefined);
  });

  it('an a-medida section is a regular stack, and so is a variant with no row yet', () => {
    const [, one, two] = rhythm(['hero/Banda', 'a-medida/Carta', 'about/Nueva']);
    assert.deepEqual([one.layout, one.scale, two.layout, two.scale], ['stack', 'regular', 'stack', 'regular']);
    assert.notEqual(one.ground, two.ground);
    assert.equal(rhythm(['hero/Nueva'])[0].scale, 'display');
  });

  it('depends only on the composition: the same one gives the same rhythm', () => {
    assert.deepEqual(rhythm(COMPOSITION), rhythm([...COMPOSITION]));
    assert.deepEqual(rhythm([]), []);
  });

  it('the garage opens light, then dark, as the chosen direction', () => {
    assert.deepEqual(
      rhythm(COMPOSITION)
        .slice(0, 3)
        .map((b) => b.ground),
      ['base', 'inverse', 'base'],
    );
  });

  it('in the garage no two sections in a row are one block, and a single band is tinted (T007)', () => {
    const grounds = rhythm(COMPOSITION).map((b) => b.ground);
    const at = (key) => grounds[COMPOSITION.indexOf(key)];
    assert.equal(repeated(COMPOSITION), undefined);
    assert.notEqual(at('team/Directorio'), at('testimonials/Destacado'));
    assert.equal(grounds.filter((ground) => ground === 'tint').length, 1);
  });
});

describe('what moves with the scroll (FR-007, AC-7)', () => {
  it('the cover moves, and gives way when the section after it does', () => {
    assert.deepEqual(scrolls(['hero/Banda', 'services/Lateral', 'team/Escena']), [true, false, true]);
    assert.deepEqual(scrolls(['hero/Banda', 'team/Escena', 'contact/Banda']), [false, true, false]);
    assert.deepEqual(scrolls(['hero/Clasica', 'gallery/Cinta']), [false, true]);
    assert.deepEqual(scrolls([]), []);
  });

  it('two scenes in a row fail naming both, in any order; with a still section between them they do not', () => {
    for (const [a, b] of [
      ['team/Escena', 'gallery/Cinta'],
      ['gallery/Cinta', 'team/Escena'],
    ]) {
      assert.throws(
        () => scrolls(['hero/Banda', a, b]),
        (error) => error.message.includes(a) && error.message.includes(b),
      );
      assert.deepEqual(scrolls([a, 'about/Clasica', b]), [true, false, true]);
    }
  });

  it('knows every variant that moves or holds with the scroll of the page, and no other', async () => {
    const moving = [];
    // A strip that follows its own scroll (view(inline)) does not move with the page.
    for (const key of ALL)
      if (
        /animation-timeline:(?! view\(inline\))|position: sticky/.test(
          await readFile(path.join(srcDir, 'sections', `${key}.astro`), 'utf8'),
        )
      )
        moving.push(key);
    assert.deepEqual(moving.sort(), [
      'gallery/Cinta',
      'gallery/Escena',
      'services/Iluminada',
      'team/Escena',
      'team/Letras',
      'testimonials/Apilados',
    ]);
    assert.deepEqual(ALL.filter((key) => !key.startsWith('hero/') && scrolls([key])[0]).sort(), moving);
  });
});

describe('global.css gives each ground its colors in pairs of the contract', () => {
  it('text and accents on tint and inverse are the partner of the ground, never a loose color', async () => {
    const css = await readFile(path.join(srcDir, 'styles', 'global.css'), 'utf8');
    for (const ground of ['tint', 'inverse']) {
      const rule = css.match(new RegExp(`\\[data-ground="${ground}"\\]\\s*\\{([^}]*)\\}`))?.[1] ?? '';
      const partner = TOKEN_PAIRS.find(([back]) => back === ground)[1];
      const value = (property) => rule.match(new RegExp(`(?:^|[\\s;])${property}:\\s*([^;]+);`))?.[1];
      assert.equal(value('background'), `var(--color-${ground})`);
      assert.equal(value('--color-surface'), `var(--color-${ground})`);
      assert.equal(value('--color-on-accent'), `var(--color-${ground})`);
      for (const name of ['text', 'text-muted', 'accent', 'focus'])
        assert.equal(value(`--color-${name}`), `var(--color-${partner})`, `${ground}: ${name}`);
    }
  });
});

const mainOf = (html) => html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
/** The containers of the built page, in order: what they say of the rhythm and what is inside. */
const beatsOf = (html) =>
  mainOf(html)
    .split(/(?=<div\b[^>]*\bdata-ground=)/)
    .slice(1)
    .map((chunk) => {
      const tag = chunk.match(/^<div\b[^>]*>/)[0];
      const read = (name) => tag.match(new RegExp(`\\bdata-${name}="([^"]+)"`))?.[1];
      return {
        layout: read('layout'),
        ground: read('ground'),
        scale: read('scale'),
        text: visibleText(`<body>${chunk}</body>`),
      };
    });

describe('the built page (AC-4, AC-5, AC-7)', { concurrency: false }, () => {
  let copy;
  let browser;
  const pages = {};
  const servers = {};
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    const garage = await writeFixture('workshop', path.join(copy, 'workshop.relevamiento.json'));
    const full = await writeFixture('section', path.join(copy, 'section.relevamiento.json'));
    const small = await writeFixture('small', path.join(copy, 'small.relevamiento.json'));
    const targets = { garage: [garage, COMPOSITION], small: [small, [...DEFAULT_COMPOSITION]] };
    for (const k of [0, 1, 2]) targets[`round${k}`] = [full, round(k)];
    for (const name of ['restaurante', 'oficios'])
      targets[name] = [full, apart(CATEGORIES[name].map((type) => variantsOf(type)[0]))];
    // No photo on the cover, so it has the drawing that turns.
    const scenes = JSON.parse(await readFile(garage, 'utf8'));
    const { gallery, team: people } = JSON.parse(await readFile(full, 'utf8')).brief;
    const withPhoto = people.find((member) => member.photo);
    scenes.brief.gallery = gallery;
    scenes.brief.team = ['Ana Paz', 'Elsa Sol'].map((name) => ({ ...withPhoto, name }));
    const team = path.join(copy, 'scenes.relevamiento.json');
    await writeFile(team, JSON.stringify(scenes));
    const drawn = (...keys) => ({
      $schemaVersion: 1,
      sections: keys.map((key) => ({ key, reason: 'r' })),
      drawing: 'taller-mecanico',
    });
    targets.apart = [team, drawn('hero/Banda', 'services/Lateral', 'team/Escena', 'contact/Clasica', 'gallery/Cinta')];
    targets.together = [team, drawn('hero/Banda', 'team/Escena', 'contact/Clasica')];
    for (const [name, [data, composition]] of Object.entries(targets)) {
      const out = path.join(copy, `out-${name}`);
      const built = buildSite({ data, out, site: copy, composition });
      assert.equal(built.status, 0, built.output);
      pages[name] = await readFile(path.join(out, 'index.html'), 'utf8');
      servers[name] = await serve(out);
    }
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    await Promise.all(Object.values(servers).map((server) => server.close()));
    if (copy) await removeCopy(copy);
  });

  for (const name of ['garage', 'small', 'restaurante', 'oficios', 'round0', 'round1', 'round2']) {
    it(`${name}: exactly one section leads, the cover, and no two in a row look the same`, () => {
      const beats = beatsOf(pages[name]);
      assert.ok(beats.length > 1, 'containers with a ground');
      for (const beat of beats) assert.ok(beat.text, 'a section without data leaves no empty container');
      assert.deepEqual(
        beats.map((b) => b.scale === 'display'),
        beats.map((_, i) => i === 0),
      );
      assert.equal(
        beats.findIndex((beat, i) => i > 0 && same(beats[i - 1], beat)),
        -1,
      );
    });
  }

  it('the leading section is the one that shows the differentiator, and no other does', () => {
    const shows = beatsOf(pages.garage).map((b) => b.text.includes('no cobramos nada que no esté ahí'));
    assert.deepEqual(
      shows,
      shows.map((_, i) => i === 0),
    );
  });

  /** The positions in the page of the sections with something animated. */
  const animated = (page) =>
    page.$$eval('main [data-ground]', (sections) =>
      sections.flatMap((section, i) =>
        [...section.querySelectorAll('*')].some((node) => getComputedStyle(node).animationName !== 'none') ? [i] : [],
      ),
    );

  it('no two sections in a row move with the scroll, and the scenes of a page do move', async () => {
    const seen = {};
    for (const name of ['garage', 'round0', 'round1', 'round2', 'restaurante', 'apart', 'together']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' });
      await page.goto(`${servers[name].url}/`);
      seen[name] = await animated(page);
      assert.ok(
        seen[name].every((at, i) => i === 0 || at - seen[name][i - 1] > 1),
        `${name}: sections ${seen[name]} move`,
      );
      await page.close();
    }
    assert.deepEqual(seen.together, [1], 'the cover gives way to the scene');
    assert.deepEqual(seen.apart, [0, 2, 4]);
  });

  it('with reduced motion nothing in the page is animated', async () => {
    for (const name of ['garage', 'apart']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
      await page.goto(`${servers[name].url}/`);
      assert.deepEqual(await animated(page), []);
      await page.close();
    }
  });

  for (const colorScheme of ['light', 'dark']) {
    for (const k of [0, 1, 2]) {
      it(`round ${k} is readable on every ground, ${colorScheme} (axe)`, async () => {
        const page =
          await // Without motion: a link that is still fading to the color of the new ground is not a color of the page.
          (
            await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme, reducedMotion: 'reduce' })
          ).newPage();
        await page.goto(`${servers[`round${k}`].url}/`);
        const free = round(k).map((key) => !RHYTHM[key].ground);
        for (const ground of GROUNDS) {
          await page.$$eval(
            '[data-ground]',
            (all, [value, open]) => {
              for (const [i, node] of all.entries()) if (open[i]) node.dataset.ground = value;
            },
            [ground, free],
          );
          const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
          assert.deepEqual(
            violations.flatMap((v) => v.nodes.map((n) => `${ground}: ${n.target.join(' ')}`)),
            [],
          );
        }
        await page.context().close();
      });
    }
  }
});
