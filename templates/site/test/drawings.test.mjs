// Rules (US-27 FR-009, plan decision 5; conditions of the security review T004): a drawing of the trade is a regular
// file of src/assets/drawings/, never a link nor a file outside it, of at most 8 KB, made only of shapes colored by the
// tokens. It goes inline into the page, so whatever could run, style or load something else fails the build naming it.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { sectionsPlugin } from '../scripts/sections-plugin.mjs';
import { DRAWING_MAX_BYTES, drawingProblems, readDrawing } from '../src/lib/drawings.ts';
import { DRAWINGS } from '../src/lib/sections.ts';
import { root } from './lib/build.mjs';

const svg = (inside, attributes = 'viewBox="0 0 10 10"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${inside}</svg>`;

describe('what a drawing may hold', () => {
  it('shapes colored by tokens pass', () => {
    const inside =
      '<g class="turns"><circle cx="5" cy="5" r="4" fill="var(--color-surface)" stroke="var(--color-text)" stroke-width="1"/></g><path d="M0 0h1v1z" fill="none"/>';
    assert.deepEqual(drawingProblems(svg(inside)), []);
  });

  for (const [name, source] of [
    ['a script', svg('<script>alert(1)</script>')],
    ['a script with a prefix', svg('<svg:script>alert(1)</svg:script>')],
    ['an on* handler', svg('<path d="M0 0" onclick="x()"/>')],
    ['an on* handler on the root', svg('', 'viewBox="0 0 1 1" onload="x()"')],
    ['an on* handler without quotes', svg('<path onclick=x() d="M0 0"/>')],
    ['a style attribute', svg('<path d="M0 0" style="fill:red"/>')],
    ['a style element', svg('<style>path{fill:red}</style>')],
    ['foreignObject', svg('<foreignObject><p>x</p></foreignObject>')],
    ['an external href', svg('<use href="https://example.com/a.svg#x"/>')],
    ['an xlink:href', svg('<image xlink:href="//example.com/a.png"/>')],
    ['a link', svg('<a href="javascript:alert(1)"><path d="M0 0"/></a>')],
    ['an animation that sets an attribute', svg('<animate attributeName="href" to="x"/>')],
    ['a url() fill', svg('<path d="M0 0" fill="url(https://example.com/a.svg#x)"/>')],
    ['a literal color', svg('<path d="M0 0" fill="#b33c00"/>')],
    ['text', svg('Boxes del Sur')],
    ['a doctype', `<!DOCTYPE svg [<!ENTITY x "y">]>${svg('')}`],
    ['a comment', svg('<!-- x --><path d="M0 0"/>')],
    ['no svg', '<p>x</p>'],
    ['a tag left open', svg('<path d="M0 0" <script')],
  ])
    it(`${name} fails`, () => assert.notDeepEqual(drawingProblems(source), []));

  it(`more than ${DRAWING_MAX_BYTES} bytes fails`, () => {
    assert.equal(DRAWING_MAX_BYTES, 8 * 1024);
    assert.match(drawingProblems(svg(`<path d="${'M0 0'.repeat(2100)}"/>`)).join(), /bytes/);
  });
});

describe('where a drawing may live', () => {
  const inFolder = async (run) => {
    const site = await mkdtemp(path.join(tmpdir(), 'drawings-'));
    try {
      await mkdir(path.join(site, DRAWINGS), { recursive: true });
      await run(site);
    } finally {
      await rm(site, { recursive: true, force: true });
    }
  };

  it('a regular file of the folder is read; a folder with its name is not', () =>
    inFolder(async (site) => {
      await writeFile(path.join(site, DRAWINGS, 'nave.svg'), svg(''));
      assert.equal(readDrawing(site, 'nave'), svg(''));
      await mkdir(path.join(site, DRAWINGS, 'carpeta.svg'));
      assert.throws(() => readDrawing(site, 'carpeta'), /drawing "carpeta" is not a regular file/);
      assert.throws(() => readDrawing(site, 'nada'), /drawing "nada" does not exist in src\/assets\/drawings\//);
    }));

  it('a folder that is a link to one outside the site fails', () =>
    inFolder(async (site) => {
      const outside = await mkdtemp(path.join(tmpdir(), 'drawings-outside-'));
      try {
        await writeFile(path.join(outside, 'nave.svg'), svg(''));
        await rm(path.join(site, DRAWINGS), { recursive: true });
        await symlink(outside, path.join(site, 'src', 'assets', 'drawings'), 'junction');
        assert.throws(() => readDrawing(site, 'nave'), /drawing "nave" is outside src\/assets\/drawings\//);
      } finally {
        await rm(outside, { recursive: true, force: true });
      }
    }));

  it('a file that is a link fails', (t) =>
    inFolder(async (site) => {
      await writeFile(path.join(site, 'fuera.svg'), svg(''));
      try {
        await symlink(path.join(site, 'fuera.svg'), path.join(site, DRAWINGS, 'nave.svg'), 'file');
      } catch (error) {
        if (error.code === 'EPERM') return t.skip('this Windows account cannot create file links');
        throw error;
      }
      assert.throws(() => readDrawing(site, 'nave'), /drawing "nave" is not a regular file/);
    }));

  it('the build refuses a drawing that breaks the rules, naming it', () =>
    inFolder(async (site) => {
      await writeFile(path.join(site, DRAWINGS, 'nave.svg'), svg('<script>x()</script>'));
      const compositionFile = path.join(site, 'composition.json');
      await writeFile(compositionFile, JSON.stringify({ $schemaVersion: 1, sections: [], drawing: 'nave' }));
      const plugin = sectionsPlugin({ root: site, compositionFile });
      for (const id of ['sections', 'drawing'])
        assert.throws(() => plugin.load(`\0virtual:specmate/${id}`), /drawing "nave".*script/s);
    }));
});

describe('the drawings of the library', () => {
  it('every one keeps the rules, taller-mecanico included', async () => {
    const files = await readdir(path.join(root, DRAWINGS));
    assert.ok(files.includes('taller-mecanico.svg'));
    for (const file of files) {
      assert.match(file, /^[a-z][a-z0-9-]*\.svg$/);
      assert.deepEqual(drawingProblems(await readFile(path.join(root, DRAWINGS, file), 'utf8')), [], file);
    }
  });
});

describe('a drawing is one closed shape tree (security review of T006)', () => {
  const svg = (inside) => `<svg viewBox="0 0 10 10">${inside}</svg>`;

  it('accepts nested groups and self-closed shapes', () => {
    assert.deepEqual(drawingProblems(svg('<g><circle cx="5" cy="5" r="4"/></g><path d="M0 0h1"></path>')), []);
  });

  for (const [what, source] of Object.entries({
    'a group left open': svg('<g><circle cx="5" cy="5" r="4"/>'),
    'a tag closed twice': `${svg('')}</svg>`,
    'tags closed out of order': svg('<g><path d="M0 0h1"></g></path>'),
    'two roots': `${svg('')}${svg('')}`,
    'an svg left open': '<svg viewBox="0 0 10 10"><g></g>',
  }))
    it(`rejects ${what}`, () => assert.notDeepEqual(drawingProblems(source), []));

  it('does not read a file over the limit: its size is the only problem', () => {
    const problems = drawingProblems(`<svg><a${' '.repeat(DRAWING_MAX_BYTES)}`);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /limit/);
  });
});
