// Rules (US-25 FR-002, data-model.md; T001): the composition lives in composition.json at the root of the site repo,
// versioned, as { "$schemaVersion": 1, "sections": [{ key, reason, custom? }] }, and the build reads it from there;
// without it the site uses DEFAULT_COMPOSITION, and SITE_COMPOSITION stays as an override for tests and variants. An
// invalid file fails the build naming composition.json and the index. Builds are real Astro builds of a throwaway
// copy of the template.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { sectionsPlugin } from '../scripts/sections-plugin.mjs';
import { DEFAULT_COMPOSITION, loadComposition, parseComposition, parseDrawing } from '../src/lib/sections.ts';
import { buildSite, VARIANTS } from './lib/build.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const file = (sections) => ({ $schemaVersion: 1, sections });
const mainIds = (html) =>
  [...(html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '').matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);

describe('the composition file form (data-model.md)', () => {
  it('reads the sections in order, keeping the keys', () => {
    const entries = parseComposition(
      file([
        { key: 'hero/Clasica', reason: 'objetivo: turno' },
        { key: 'contact/Clasica', reason: 'base' },
      ]),
    );
    assert.deepEqual(
      entries.map((e) => e.key),
      ['hero/Clasica', 'contact/Clasica'],
    );
  });

  const reject = (value, message) => assert.throws(() => parseComposition(value, 'composition.json'), { message });

  it('a missing or wrong $schemaVersion fails naming it', () => {
    reject({ sections: [] }, 'composition.json: $schemaVersion must be 1');
    reject({ $schemaVersion: 2, sections: [] }, 'composition.json: $schemaVersion must be 1');
  });

  it('sections must be a list', () => {
    reject({ $schemaVersion: 1 }, 'composition.json: sections must be a list');
  });

  it('a key of more at the top or in an entry fails naming it', () => {
    reject({ ...file([]), extra: 1 }, 'composition.json: unknown key "extra"');
    reject(
      file([{ key: 'hero/Clasica', reason: 'r', color: 'red' }]),
      'composition.json: sections[0]: unknown key "color"',
    );
  });

  it('an entry that is not an object fails naming its index', () => {
    reject(file(['hero/Clasica']), 'composition.json: sections[0] must be an object');
  });

  it('a key that is not "<type>/<Variant>" fails naming its index', () => {
    reject(
      file([
        { key: 'hero/Clasica', reason: 'r' },
        { key: 'servicios/Good', reason: 'r' },
      ]),
      'composition.json: sections[1].key: "servicios/Good" is not "<type>/<Variant>" with a type of hero, services, about, team, gallery, prices, hours, location, testimonials, faq, contact',
    );
  });

  it('a type twice fails naming the index', () => {
    reject(
      file([
        { key: 'about/Clasica', reason: 'r' },
        { key: 'about/Otra', reason: 'r' },
      ]),
      'composition.json: sections[1].key: "about/Otra" repeats the type "about" (one variant per type)',
    );
  });

  it('the reason is required, from 1 to 200 visible characters', () => {
    const msg = (n) => `composition.json: sections[0].reason has ${n} visible characters (from 1 to 200)`;
    reject(file([{ key: 'hero/Clasica' }]), 'composition.json: sections[0].reason must be a text');
    reject(file([{ key: 'hero/Clasica', reason: 7 }]), 'composition.json: sections[0].reason must be a text');
    reject(file([{ key: 'hero/Clasica', reason: '   ' }]), msg(0));
    reject(file([{ key: 'hero/Clasica', reason: 'a'.repeat(201) }]), msg(201));
    // 200 graphemes, each two code units: counted as visible characters, not as UTF-16 length.
    assert.equal(parseComposition(file([{ key: 'hero/Clasica', reason: '👍'.repeat(200) }])).length, 1);
    assert.equal(parseComposition(file([{ key: 'hero/Clasica', reason: ` ${'a'.repeat(200)} ` }])).length, 1);
  });

  it('a reason with a control, bidi or invisible character fails, as the CLI refuses it', () => {
    for (const code of [0x0a, 0x7f, 0x061c, 0x200b, 0x200e, 0x202e, 0x2028, 0x2060, 0x2066, 0xfeff])
      reject(
        file([{ key: 'hero/Clasica', reason: `a${String.fromCharCode(code)}b` }]),
        'composition.json: sections[0].reason has a control, bidi or invisible character',
      );
    reject(
      file([{ key: 'hero/Clasica', reason: `a${String.fromCharCode(0xd800)}b` }]),
      'composition.json: sections[0].reason has a control, bidi or invisible character',
    );
    assert.equal(parseComposition(file([{ key: 'hero/Clasica', reason: 'ñandú, café y 👍' }])).length, 1);
  });

  it('custom is only for an a-medida section: on a library type it fails naming it', () => {
    reject(
      file([{ key: 'hero/Clasica', reason: 'r', custom: true }]),
      'composition.json: sections[0].custom: "hero/Clasica" is a library variant, not "a-medida/<Nombre>"',
    );
    reject(
      file([{ key: 'hero/Clasica', reason: 'r', custom: false }]),
      'composition.json: sections[0].custom: "hero/Clasica" is a library variant, not "a-medida/<Nombre>"',
    );
  });

  it('the list form of SITE_COMPOSITION reads as before', () => {
    assert.deepEqual(
      parseComposition(['hero/Clasica']).map((e) => e.key),
      ['hero/Clasica'],
    );
    assert.deepEqual(loadComposition(''), parseComposition(DEFAULT_COMPOSITION));
  });
});

describe('the build reads composition.json at the site root (FR-002, AC-1, AC-3)', () => {
  let copy;
  before(async () => {
    copy = await templateCopy();
  });
  after(() => copy && removeCopy(copy));

  const write = (value) => writeFile(path.join(copy, 'composition.json'), `${JSON.stringify(value, null, 2)}\n`);
  const build = (name, composition) =>
    buildSite({ data: VARIANTS.address.data, out: path.join(copy, `out-${name}`), site: copy, composition });

  it('renders its sections in its order', async () => {
    await write(
      file([
        { key: 'hero/Clasica', reason: 'base' },
        { key: 'contact/Clasica', reason: 'objetivo: contacto primero' },
        { key: 'about/Clasica', reason: 'base' },
      ]),
    );
    const built = build('file');
    assert.equal(built.status, 0, built.output);
    const ids = mainIds(await readFile(path.join(copy, 'out-file', 'index.html'), 'utf8'));
    // The hero is the h1, not a <section id>: the page holds exactly these two, in the file's order.
    assert.deepEqual(ids, ['contacto', 'nosotros']);
  });

  it('changing only the file changes the page (AC-3)', async () => {
    await write(
      file([
        { key: 'hero/Clasica', reason: 'base' },
        { key: 'about/Clasica', reason: 'base' },
        { key: 'contact/Clasica', reason: 'base' },
      ]),
    );
    const built = build('reordered');
    assert.equal(built.status, 0, built.output);
    assert.deepEqual(mainIds(await readFile(path.join(copy, 'out-reordered', 'index.html'), 'utf8')), [
      'nosotros',
      'contacto',
    ]);
  });

  it('an invalid file fails the build naming composition.json and the index', async () => {
    await write(file([{ key: 'hero/Clasica', reason: '' }]));
    const built = build('invalid');
    assert.notEqual(built.status, 0);
    assert.ok(built.output.includes('composition.json: sections[0].reason has 0 visible characters'), built.output);
  });

  it('SITE_COMPOSITION overrides the file', async () => {
    await write(file([{ key: 'hero/Clasica', reason: '' }]));
    const built = build('override', ['hero/Clasica', 'contact/Clasica']);
    assert.equal(built.status, 0, built.output);
    assert.deepEqual(mainIds(await readFile(path.join(copy, 'out-override', 'index.html'), 'utf8')), ['contacto']);
  });
});

// US-27 (data-model.md; T003): the drawing of the trade is a design choice of the composition, optional.
describe('composition.json: drawing', () => {
  const file = (rest) => ({ $schemaVersion: 1, sections: [{ key: 'hero/Clasica', reason: 'r' }], ...rest });

  it('names a drawing of src/assets/drawings/, or none', () => {
    assert.equal(parseDrawing(file({ drawing: 'taller-mecanico' })), 'taller-mecanico');
    assert.equal(parseDrawing(file({})), undefined);
    assert.equal(parseDrawing(['hero/Clasica']), undefined);
    assert.equal(parseComposition(file({ drawing: 'taller-mecanico' })).length, 1);
  });

  it('a name that is not one fails naming it: it becomes a path', () => {
    for (const drawing of ['../x', 'a/b', 'A', '', 7, null, 'x.svg'])
      assert.throws(() => parseComposition(file({ drawing })), /composition\.json: drawing/);
  });

  it('a drawing without a file fails the build naming it', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'drawing-'));
    try {
      const compositionFile = path.join(root, 'composition.json');
      await writeFile(compositionFile, JSON.stringify({ $schemaVersion: 1, sections: [], drawing: 'nave' }));
      const load = () => sectionsPlugin({ root, compositionFile }).load('\0virtual:specmate/sections');
      assert.throws(load, { message: 'composition.json: drawing "nave" does not exist in src/assets/drawings/' });
      await mkdir(path.join(root, 'src', 'assets', 'drawings'), { recursive: true });
      await writeFile(path.join(root, 'src', 'assets', 'drawings', 'nave.svg'), '<svg/>');
      assert.equal(load(), 'export default [];\n');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
