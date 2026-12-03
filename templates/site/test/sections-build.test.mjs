// Rule (US-20 FR-002, FR-003, AC-1, AC-2, D1): a variant dropped in src/sections/<type>/ is used by a composition that
// names it, with no other file edited; a composition naming a missing variant breaks the build naming it; without a
// composition the page is the one the template already builds, even with a variant present but unused. Each case is a
// real Astro build of a throwaway copy of the template (test/lib/template-copy.mjs).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { buildSite, VARIANTS } from './lib/build.mjs';
import { listFiles } from './lib/scan.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const indexOf = (dir) => readFile(path.join(dir, 'index.html'), 'utf8');

describe('a composition of section variants', () => {
  let copy;
  before(async () => {
    copy = await templateCopy(['services/Good']);
  });
  after(() => copy && removeCopy(copy));

  it('renders a variant found by its path, after the page content (AC-1)', async () => {
    const out = path.join(copy, 'out-good');
    const built = buildSite({ data: VARIANTS.address.data, out, site: copy, composition: ['services/Good'] });
    assert.equal(built.status, 0, built.output);
    const html = await indexOf(out);
    assert.match(html, /<section[^>]*aria-labelledby="titulo-variante-good"/);
    assert.ok(html.indexOf('titulo-variante-good') > html.indexOf('titulo-contacto'), 'after the page content');
    const css = await Promise.all(
      (await listFiles(path.join(out, '_astro'))).filter((f) => f.endsWith('.css')).map((f) => readFile(f, 'utf8')),
    );
    assert.ok(
      css.some((text) => text.includes('var(--color-tint)')),
      'the variant styles ship as an external stylesheet',
    );
  });

  it('a variant that does not exist breaks the build naming it (AC-2)', () => {
    const built = buildSite({
      data: VARIANTS.address.data,
      out: path.join(copy, 'out-missing'),
      site: copy,
      composition: ['services/Good', 'services/NoExiste'],
    });
    assert.notEqual(built.status, 0);
    assert.ok(
      built.output.includes('section variant "services/NoExiste" does not exist in src/sections/'),
      built.output,
    );
  });

  it('an entry with an unknown type breaks the build naming it', () => {
    const built = buildSite({
      data: VARIANTS.address.data,
      out: path.join(copy, 'out-type'),
      site: copy,
      composition: ['servicios/Good'],
    });
    assert.notEqual(built.status, 0);
    assert.ok(built.output.includes('composition[0]: "servicios/Good"'), built.output);
  });

  it('without a composition the page is unchanged, even with an unused variant present (D1)', async () => {
    const out = path.join(copy, 'out-none');
    const built = buildSite({ data: VARIANTS.address.data, out, site: copy });
    assert.equal(built.status, 0, built.output);
    // The baseline is the template without variants, built here from the same data in its own copy: the test never
    // leans on a prior dist/ nor builds the template root, which other test files build at the same time.
    const plain = await templateCopy();
    try {
      const base = path.join(plain, 'out-template');
      const template = buildSite({ data: VARIANTS.address.data, out: base, site: plain });
      assert.equal(template.status, 0, template.output);
      assert.equal(await indexOf(out), await indexOf(base));
    } finally {
      await removeCopy(plain);
    }
  });
});
