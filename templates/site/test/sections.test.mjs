// Rule (US-20 FR-001 to FR-003, AC-1, AC-2; ADR-0040 point 3): a section variant is src/sections/<type>/<Variant>.astro,
// found by its path; a composition is an ordered list of "<type>/<Variant>"; naming one that does not exist fails
// naming it. The types are the CLI's section ids (the CLI test section-types checks they stay equal).
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  compositionSource,
  DEFAULT_COMPOSITION,
  loadComposition,
  parseComposition,
  SECTION_TYPES,
} from '../src/lib/sections.ts';

describe('SECTION_TYPES', () => {
  it('are the eleven section ids of the relevamiento, in order', () => {
    assert.deepEqual(
      [...SECTION_TYPES],
      ['hero', 'services', 'about', 'team', 'gallery', 'prices', 'hours', 'location', 'testimonials', 'faq', 'contact'],
    );
  });
});

describe('parseComposition', () => {
  it('reads each entry as its type and variant, in order', () => {
    assert.deepEqual(parseComposition(['services/Good', 'hero/Split2']), [
      { key: 'services/Good', type: 'services', variant: 'Good' },
      { key: 'hero/Split2', type: 'hero', variant: 'Split2' },
    ]);
  });

  it('an empty list is a page without library sections', () => {
    assert.deepEqual(parseComposition([]), []);
  });

  it('refuses something that is not a list (an object is the file form of composition.json, US-25)', () => {
    assert.throws(() => parseComposition('services/Good'), {
      message: 'composition: must be a list of "<type>/<Variant>"',
    });
    assert.throws(() => parseComposition({ services: 'Good' }), {
      message: 'composition.json: unknown key "services"',
    });
  });

  for (const [entry, label] of [
    ['servicios/Good', 'an unknown type'],
    ['services/good', 'a variant that does not start with a capital'],
    ['services/Good Cards', 'a variant with a space'],
    ['services/../Good', 'a path'],
    ['services', 'no variant'],
    [42, 'something that is not text'],
  ]) {
    it(`refuses ${label}, naming the entry`, () => {
      assert.throws(() => parseComposition(['hero/Split', entry]), {
        message: `composition[1]: ${JSON.stringify(entry)} is not "<type>/<Variant>" with a type of ${SECTION_TYPES.join(', ')}`,
      });
    });
  }
});

describe('compositionSource', () => {
  const present = new Set(['src/sections/services/Good.astro', 'src/sections/hero/Split.astro']);
  const exists = (file) => present.has(file);

  it('imports only the variants it names, by their path, in order (AC-1)', () => {
    assert.equal(
      compositionSource(parseComposition(['services/Good', 'hero/Split']), exists),
      [
        'import S0 from "/src/sections/services/Good.astro";',
        'import S1 from "/src/sections/hero/Split.astro";',
        'export default [["services/Good", S0], ["hero/Split", S1]];',
        '',
      ].join('\n'),
    );
  });

  it('an empty composition imports nothing', () => {
    assert.equal(compositionSource([], exists), 'export default [];\n');
  });

  it('a variant without a file fails naming it (AC-2)', () => {
    assert.throws(() => compositionSource(parseComposition(['services/Good', 'faq/NoExiste']), exists), {
      message: 'section variant "faq/NoExiste" does not exist in src/sections/',
    });
  });
});

describe('loadComposition', () => {
  const dirs = [];
  const tempFile = async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'composition-'));
    dirs.push(dir);
    return path.join(dir, 'composition.json');
  };
  after(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));

  // US-23 S4: no longer empty; the default composition is pinned in sections-default.test.mjs.
  it('without a file the composition is the default one', () => {
    assert.deepEqual(
      loadComposition('').map((entry) => entry.key),
      [...DEFAULT_COMPOSITION],
    );
  });

  it('reads and validates a JSON file', async () => {
    const file = await tempFile();
    await writeFile(file, '["services/Good"]');
    assert.deepEqual(loadComposition(file), [{ key: 'services/Good', type: 'services', variant: 'Good' }]);
  });

  it('a file that is not JSON fails naming it', async () => {
    const file = await tempFile();
    await writeFile(file, '[services/Good');
    assert.throws(
      () => loadComposition(file),
      (error) => error.message.startsWith(`composition: ${file} is not JSON`),
    );
  });

  it('a file that does not exist fails naming it', () => {
    const file = path.join(tmpdir(), 'no-such-composition.json');
    assert.throws(
      () => loadComposition(file),
      (error) => error.message.startsWith(`composition: cannot read ${file}`),
    );
  });
});
