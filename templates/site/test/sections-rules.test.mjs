// Rule (US-20 FR-004, FR-007, FR-008, AC-3, AC-4, AC-8; ADR-0040 point 3): the library holds only
// <type>/<Variant>.astro with a known type; a variant uses tokens, not loose values, and fails naming file, line and the
// kind of literal; its styles stay inside it, statically (no style=, is:global or :global() and in the browser (the
// style one variant sets on its h2 leaves the h2 of another variant on the same page as it was).
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import { buildSite, VARIANTS } from './lib/build.mjs';
import { srcDir } from './lib/paths.mjs';
import { sectionFindings } from './lib/section-rules.mjs';
import { serve } from './lib/serve.mjs';
import { fixtureSections, removeCopy, templateCopy } from './lib/template-copy.mjs';

const variant = (style, markup = '<section><h2>Título</h2></section>') =>
  `---\n// A variant written by the test.\n---\n\n${markup}\n\n<style>\n${style}\n</style>\n`;

/** A library folder holding `files` ({ "<type>/<File>": source }), in a temp dir removed after the run. */
const dirs = [];
async function library(files) {
  const dir = await mkdtemp(path.join(tmpdir(), 'section-library-'));
  dirs.push(dir);
  for (const [file, source] of Object.entries(files)) {
    await mkdir(path.join(dir, path.dirname(file)), { recursive: true });
    await writeFile(path.join(dir, file), source);
  }
  return dir;
}

describe('the section library control', () => {
  after(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));

  it('the library of the template has no findings', async () => {
    assert.deepEqual(await sectionFindings(path.join(srcDir, 'sections')), []);
  });

  it('the test variants have no findings but the two a-medida sections that break a rule on purpose (US-25 AC-9)', async () => {
    assert.deepEqual(await sectionFindings(fixtureSections), [
      { file: 'a-medida/CartaColor.astro', line: 25, rule: 'literal color' },
      { file: 'a-medida/CartaTexto.astro', line: 19, rule: 'literal text' },
    ]);
  });

  it('a folder that is not a section type fails naming it (AC-3)', async () => {
    const dir = await library({ 'servicios/Cards.astro': variant('.x { color: var(--color-text); }') });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'servicios', line: 0, rule: 'unknown section type' }]);
  });

  for (const name of ['cards.astro', 'Two Cards.astro', 'Cards.tsx']) {
    it(`a variant file named ${JSON.stringify(name)} fails naming it`, async () => {
      const dir = await library({ [`services/${name}`]: variant('.x { color: var(--color-text); }') });
      assert.deepEqual(await sectionFindings(dir), [{ file: `services/${name}`, line: 0, rule: 'variant name' }]);
    });
  }

  for (const [declaration, kind] of [
    ['color: #333;', 'color'],
    ['font-size: 18px;', 'font-size'],
    ['padding: 12px;', 'spacing'],
  ]) {
    it(`a loose ${kind} (${declaration}) fails naming file, line and kind (AC-8)`, async () => {
      const dir = await library({
        'services/Loose.astro': variant(`  .x {\n    background: var(--color-surface);\n    ${declaration}\n  }`),
      });
      // Line 10: three lines of frontmatter, a blank, the markup, a blank, <style>, ".x {", background, the literal.
      assert.deepEqual(await sectionFindings(dir), [
        { file: 'services/Loose.astro', line: 10, rule: `literal ${kind}` },
      ]);
    });
  }

  // US-24 (L9): a variant never shows a horizontal scrollbar; a strip that moves sideways is driven by the page
  // scroll (pin and scrub) instead.
  for (const declaration of ['overflow-x: auto;', 'overflow: scroll hidden;', 'overflow-inline: scroll;']) {
    it(`a horizontal scroll container (${declaration}) fails naming its line`, async () => {
      const dir = await library({ 'gallery/Strip.astro': variant(`  .x {\n    ${declaration}\n  }`) });
      assert.deepEqual(await sectionFindings(dir), [
        { file: 'gallery/Strip.astro', line: 9, rule: 'horizontal scroll' },
      ]);
    });
  }

  it('a carousel that stops at each item may scroll sideways (US-27 T017); a snap in another rule does not count', async () => {
    const dir = await library({
      'gallery/Snap.astro': variant('  .x {\n    overflow-x: auto;\n    scroll-snap-type: x mandatory;\n  }'),
      'gallery/Strip.astro': variant(
        '  .x {\n    overflow-x: auto;\n  }\n  .y {\n    scroll-snap-type: x mandatory;\n  }',
      ),
    });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'gallery/Strip.astro', line: 9, rule: 'horizontal scroll' }]);
  });

  it('keyframes carry the name of their variant: they are not scoped, and two sections of a page would share them', async () => {
    const keyframes = (name) => variant(`  @keyframes ${name} {\n    to {\n      scale: 1;\n    }\n  }`);
    const dir = await library({
      'gallery/Loose.astro': keyframes('open'),
      'gallery/Other.astro': keyframes('gallery-loose-open'),
      'team/Own.astro': keyframes('team-own-open'),
    });
    assert.deepEqual(await sectionFindings(dir), [
      { file: 'gallery/Loose.astro', line: 8, rule: 'keyframes name' },
      { file: 'gallery/Other.astro', line: 8, rule: 'keyframes name' },
    ]);
  });

  it('a vertical scroll or clipped overflow is not a horizontal scroll', async () => {
    const dir = await library({
      'gallery/Clip.astro': variant('  .x {\n    overflow: clip;\n    overflow-y: auto;\n  }'),
    });
    assert.deepEqual(await sectionFindings(dir), []);
  });

  // US-21 S3 and the contract of src/sections/README.md: motion only for visitors with no preference against it.
  it('an animation or transition outside prefers-reduced-motion: no-preference fails naming its line', async () => {
    const dir = await library({
      'gallery/Moving.astro': variant(
        [
          '  .x {',
          '    animation-name: slide;',
          '  }',
          '  @media (prefers-reduced-motion: no-preference) {',
          '    @supports (animation-timeline: view()) {',
          '      .x {',
          '        animation-timeline: view();',
          '        transition: translate 0.2s',
          '      }',
          '    }',
          '  }',
        ].join('\n'),
      ),
    });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'gallery/Moving.astro', line: 9, rule: 'motion' }]);
  });

  it('a style= attribute fails naming its line', async () => {
    const dir = await library({
      'services/Inline.astro': variant(
        '.x { color: var(--color-text); }',
        '<section>\n  <h2 style="color: red">T</h2>\n</section>',
      ),
    });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'services/Inline.astro', line: 6, rule: 'style=' }]);
  });

  it('an is:global <style> and a :global() fail naming their lines', async () => {
    const dir = await library({
      'services/Leaky.astro': `<section><h2>T</h2></section>\n\n<style is:global>\n  h2 { color: var(--color-text); }\n</style>\n\n<style>\n  :global(h2) { color: var(--color-text); }\n</style>\n`,
    });
    assert.deepEqual(await sectionFindings(dir), [
      { file: 'services/Leaky.astro', line: 3, rule: 'is:global' },
      { file: 'services/Leaky.astro', line: 8, rule: ':global(' },
    ]);
  });

  it('a stylesheet imported in the frontmatter or linked in the markup fails naming its line', async () => {
    const dir = await library({
      'services/Imported.astro': `---\nimport { site } from '../../data/site';\nimport './theme.css';\nimport styles from "../x.scss?inline";\n---\n\n<section><h2>{site.name}</h2></section>\n<link rel="stylesheet" href="/x.css" />\n`,
    });
    assert.deepEqual(await sectionFindings(dir), [
      { file: 'services/Imported.astro', line: 3, rule: 'stylesheet import' },
      { file: 'services/Imported.astro', line: 4, rule: 'stylesheet import' },
      { file: 'services/Imported.astro', line: 8, rule: '<link>' },
    ]);
  });

  it('a README.md at the top of the library is allowed; any other loose file is not', async () => {
    const dir = await library({ 'README.md': '# Library\n', 'notes.txt': 'x' });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'notes.txt', line: 0, rule: 'not a type folder' }]);
  });
});

// AC-4 in Chromium: the h2 of about/Plain computes the same with and without services/Good on the page, while Good's
// own h2 shows the style it sets (the positive control: without it, an equal result could mean nothing was styled).
const PROPERTIES = ['color', 'font-family', 'font-size', 'text-transform', 'background-color', 'padding-top'];

describe('the styles of a variant stay inside it (AC-4, Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  before(async () => {
    copy = await templateCopy(['services/Good', 'about/Plain']);
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    if (copy) await removeCopy(copy);
  });

  /** Builds the copy with `composition` and returns the computed PROPERTIES of each `#id`. */
  async function computed(composition, ids) {
    const out = path.join(copy, `out-${composition.length}`);
    const built = buildSite({ data: VARIANTS.address.data, out, site: copy, composition });
    assert.equal(built.status, 0, built.output);
    const server = await serve(out);
    try {
      const page = await browser.newPage();
      await page.goto(`${server.url}/`, { waitUntil: 'load' });
      const result = {};
      for (const id of ids) {
        result[id] = await page.$eval(
          `#${id}`,
          (node, names) =>
            Object.fromEntries(names.map((name) => [name, getComputedStyle(node).getPropertyValue(name)])),
          PROPERTIES,
        );
      }
      await page.close();
      return result;
    } finally {
      await server.close();
    }
  }

  it("Good's h2 style does not reach Plain's h2", async () => {
    const alone = await computed(['about/Plain'], ['titulo-variante-plain']);
    const together = await computed(
      ['services/Good', 'about/Plain'],
      ['titulo-variante-good', 'titulo-variante-plain'],
    );
    assert.equal(together['titulo-variante-good']['text-transform'], 'uppercase', 'Good styles its own h2');
    assert.deepEqual(together['titulo-variante-plain'], alone['titulo-variante-plain']);
  });
});
