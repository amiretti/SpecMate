// Rule (US-21 S5; ADR-0040 point 3): header and footer are variants in their own folder, src/chrome/<part>/<Variant>.astro
// with <part> one of CHROME_PARTS, held to the same rules as a section variant: tokens only, styles scoped to the
// variant, no style=, is:global, :global(), stylesheet import or <link>. A finding names the file.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { srcDir } from './lib/paths.mjs';
import { chromeFindings, sectionFindings } from './lib/section-rules.mjs';

const variant = (style, markup = '<header><a href="/">Inicio</a></header>') =>
  `---\n// A variant written by the test.\n---\n\n${markup}\n\n<style>\n${style}\n</style>\n`;

const dirs = [];
async function library(files) {
  const dir = await mkdtemp(path.join(tmpdir(), 'chrome-library-'));
  dirs.push(dir);
  for (const [file, source] of Object.entries(files)) {
    await mkdir(path.join(dir, path.dirname(file)), { recursive: true });
    await writeFile(path.join(dir, file), source);
  }
  return dir;
}

describe('the chrome library control', () => {
  after(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));

  it('the chrome of the template has no findings', async () => {
    assert.deepEqual(await chromeFindings(path.join(srcDir, 'chrome')), []);
  });

  it('header and footer folders with clean variants pass', async () => {
    const dir = await library({
      'header/Fixed.astro': variant('.x { color: var(--color-text); }'),
      'footer/Full.astro': variant('.x { color: var(--color-text); }', '<footer><p>Nombre</p></footer>'),
    });
    assert.deepEqual(await chromeFindings(dir), []);
  });

  it('a folder that is not header or footer fails naming it', async () => {
    const dir = await library({ 'nav/Top.astro': variant('.x { color: var(--color-text); }') });
    assert.deepEqual(await chromeFindings(dir), [{ file: 'nav', line: 0, rule: 'unknown chrome part' }]);
  });

  it('a section type is not a chrome part', async () => {
    const dir = await library({ 'hero/Split.astro': variant('.x { color: var(--color-text); }') });
    assert.deepEqual(await chromeFindings(dir), [{ file: 'hero', line: 0, rule: 'unknown chrome part' }]);
  });

  it('header and footer are not section types', async () => {
    const dir = await library({ 'header/Fixed.astro': variant('.x { color: var(--color-text); }') });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'header', line: 0, rule: 'unknown section type' }]);
  });

  it('a variant file with a bad name fails naming it', async () => {
    const dir = await library({ 'header/fixed.astro': variant('.x { color: var(--color-text); }') });
    assert.deepEqual(await chromeFindings(dir), [{ file: 'header/fixed.astro', line: 0, rule: 'variant name' }]);
  });

  it('a loose literal fails naming file, line and kind', async () => {
    const dir = await library({
      'footer/Loose.astro': variant('  .x {\n    color: #333;\n  }', '<footer><p>N</p></footer>'),
    });
    assert.deepEqual(await chromeFindings(dir), [{ file: 'footer/Loose.astro', line: 9, rule: 'literal color' }]);
  });

  it('a style= attribute fails naming file and line', async () => {
    const dir = await library({
      'header/Inline.astro': variant(
        '.x { color: var(--color-text); }',
        '<header>\n  <a href="/" style="color: red">I</a>\n</header>',
      ),
    });
    assert.deepEqual(await chromeFindings(dir), [{ file: 'header/Inline.astro', line: 6, rule: 'style=' }]);
  });

  it('is:global and <link> fail naming the file', async () => {
    const dir = await library({
      'header/Leaky.astro':
        '---\n---\n\n<link rel="stylesheet" href="/x.css" />\n<header>H</header>\n\n<style is:global>\n.x { color: var(--color-text); }\n</style>\n',
    });
    assert.deepEqual(await chromeFindings(dir), [
      { file: 'header/Leaky.astro', line: 4, rule: '<link>' },
      { file: 'header/Leaky.astro', line: 7, rule: 'is:global' },
    ]);
  });
});
