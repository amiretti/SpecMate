// Rules (US-25 FR-008, FR-009, AC-8, AC-9; ADR-0032 point 5; T008): what the library does not have is an a-medida
// section, src/sections/a-medida/<Nombre>.astro of the site, keyed "a-medida/<Nombre>" and marked custom: true in the
// composition. Without the mark, or with custom on a library type, the build fails naming it. It is held to the same
// rules as a variant plus `literal text` ("un texto visible fuera de {}" fails, with file and line): its content comes
// from brief.custom.<Nombre>, and a key of brief.custom that names no a-medida section of the composition breaks the
// build. verify:section takes it with --from. Builds are real Astro builds of a throwaway copy of the template.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  CUSTOM_TYPE,
  checkCustomContent,
  compositionSource,
  DEFAULT_COMPOSITION,
  parseComposition,
} from '../src/lib/sections.ts';
import { buildSite, root, writeFixture, writeFixturePhotos } from './lib/build.mjs';
import { srcDir } from './lib/paths.mjs';
import { literalTextFindings, sectionFindings } from './lib/section-rules.mjs';
import { fixtureSections, removeCopy, templateCopy } from './lib/template-copy.mjs';

const CARTA = { key: 'a-medida/Carta', type: 'a-medida', variant: 'Carta', custom: true };
const file = (sections) => ({ $schemaVersion: 1, sections });
const reject = (value, message) => assert.throws(() => parseComposition(value), { message });

const dirs = [];
/** A folder holding `files` ({ rel: text }), in a temp dir removed after the run. */
async function folder(files) {
  const dir = await mkdtemp(path.join(tmpdir(), 'a-medida-'));
  dirs.push(dir);
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.join(dir, path.dirname(rel)), { recursive: true });
    await writeFile(path.join(dir, rel), text);
  }
  return dir;
}
after(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));

describe('an a-medida section in the composition (FR-008)', () => {
  it('the type is "a-medida"', () => {
    assert.equal(CUSTOM_TYPE, 'a-medida');
  });

  it('the file form reads it with custom: true', () => {
    assert.deepEqual(
      parseComposition(
        file([
          { key: 'hero/Clasica', reason: 'base' },
          { key: 'a-medida/Carta', reason: 'la carta de maderas no la tiene la biblioteca', custom: true },
        ]),
      ),
      [{ key: 'hero/Clasica', type: 'hero', variant: 'Clasica' }, CARTA],
    );
  });

  it('the file form without the mark, or with custom other than true, fails naming it (AC-9)', () => {
    const message =
      'composition.json: sections[0].custom: "a-medida/Carta" is an a-medida section and needs "custom": true';
    reject(file([{ key: 'a-medida/Carta', reason: 'r' }]), message);
    reject(file([{ key: 'a-medida/Carta', reason: 'r', custom: false }]), message);
    reject(file([{ key: 'a-medida/Carta', reason: 'r', custom: 'true' }]), message);
  });

  it('custom on a library type still fails naming it', () => {
    reject(
      file([{ key: 'hero/Clasica', reason: 'r', custom: true }]),
      'composition.json: sections[0].custom: "hero/Clasica" is a library variant, not "a-medida/<Nombre>"',
    );
  });

  it('the list form marks it as { key, custom: true }', () => {
    assert.deepEqual(parseComposition(['hero/Clasica', { key: 'a-medida/Carta', custom: true }]), [
      { key: 'hero/Clasica', type: 'hero', variant: 'Clasica' },
      CARTA,
    ]);
  });

  it('the list form without the mark fails naming it (AC-9)', () => {
    reject(
      ['hero/Clasica', 'a-medida/Carta'],
      'composition[1]: "a-medida/Carta" is an a-medida section and needs "custom": true',
    );
    reject(
      [{ key: 'a-medida/Carta' }],
      'composition[0].custom: "a-medida/Carta" is an a-medida section and needs "custom": true',
    );
  });

  it('the list form refuses custom on a library type and any other key, naming them', () => {
    reject(
      [{ key: 'hero/Clasica', custom: true }],
      'composition[0].custom: "hero/Clasica" is a library variant, not "a-medida/<Nombre>"',
    );
    reject([{ key: 'a-medida/Carta', custom: true, reason: 'r' }], 'composition[0]: unknown key "reason"');
  });

  for (const key of ['a-medida/carta', 'a-medida/Carta Vinos', 'a-medida/../Carta', 'a-medida', 'a-medida/']) {
    it(`refuses ${JSON.stringify(key)}, naming it`, () => {
      reject(
        [{ key, custom: true }],
        `composition[0].key: ${JSON.stringify(key)} is not "a-medida/<Nombre>" with a component name`,
      );
    });
  }

  it('two a-medida sections with different names are fine; the same name twice fails naming it', () => {
    const otra = { key: 'a-medida/Otra', custom: true };
    assert.equal(parseComposition([{ key: 'a-medida/Carta', custom: true }, otra]).length, 2);
    reject(
      [otra, { key: 'a-medida/Otra', custom: true }],
      'composition[1].key: "a-medida/Otra" repeats the a-medida section "Otra"',
    );
  });

  it('the virtual module imports it from src/sections/a-medida/', () => {
    assert.equal(
      compositionSource([CARTA], (f) => f === 'src/sections/a-medida/Carta.astro'),
      'import S0 from "/src/sections/a-medida/Carta.astro";\nexport default [["a-medida/Carta", S0]];\n',
    );
    assert.throws(() => compositionSource([CARTA], () => false), {
      message: 'section variant "a-medida/Carta" does not exist in src/sections/',
    });
  });
});

describe('brief.custom and the composition (FR-008)', () => {
  const content = { title: 'T', items: ['a'] };

  it('a key of brief.custom that names an a-medida section of the composition is fine', () => {
    checkCustomContent({ custom: { Carta: content } }, [CARTA]);
    checkCustomContent({ custom: {} }, [CARTA]);
  });

  it('a key of brief.custom that names no a-medida section of the composition fails naming it', () => {
    assert.throws(() => checkCustomContent({ custom: { Carta: content, Otra: content } }, [CARTA]), {
      message: 'brief.custom.Otra: the composition has no a-medida section "a-medida/Otra"',
    });
    // A library variant of the same name is not an a-medida section.
    assert.throws(() => checkCustomContent({ custom: { Clasica: content } }, parseComposition(DEFAULT_COMPOSITION)), {
      message: 'brief.custom.Clasica: the composition has no a-medida section "a-medida/Clasica"',
    });
  });
});

describe('the literal text rule of an a-medida section (FR-009)', () => {
  const at = (markup) => literalTextFindings('a-medida/X.astro', `---\nconst c = { t: 'Hola' };\n---\n${markup}`);
  const lines = (markup) => at(markup).map((f) => f.line);

  it('a text outside {} fails naming file, line and rule', () => {
    assert.deepEqual(at('<section>\n  <h2>{c.t}</h2>\n  <p>Texto suelto</p>\n</section>'), [
      { file: 'a-medida/X.astro', line: 6, rule: 'literal text' },
    ]);
  });

  it('a text at the top of the markup, or next to an expression, fails', () => {
    assert.deepEqual(lines('Hola'), [4]);
    assert.deepEqual(lines('<p>{c.t} y más</p>'), [4]);
    assert.deepEqual(lines('<p>&middot;</p>'), [4]);
  });

  it('a text inside markup written within an expression fails too', () => {
    assert.deepEqual(lines('{c && (\n  <p>Hola</p>\n)}'), [5]);
    assert.deepEqual(lines('{[1].map((n) => <li><span>Ítem</span></li>)}'), [4]);
    assert.deepEqual(lines('{c ? <p>{c.t}</p> : <p>Nada</p>}'), [4]);
    assert.deepEqual(lines('<ul>{[1].map((n) => (\n  <li>\n    {n}\n  </li>\n))}</ul>\n<p>Fin</p>'), [9]);
  });

  it('expressions, attributes, comments, the frontmatter and styles are not visible text', () => {
    for (const markup of [
      '<section id="carta" class="a b" aria-labelledby="titulo-carta">\n  <h2 id="titulo-carta">{c.t}</h2>\n</section>',
      '{c.t}',
      "{'<p>texto en un string</p>'}",
      '{`plantilla \u0024{c.t} <b>x</b>`}',
      '{/* un comentario <p>x</p> */ c.t}',
      '{// un comentario <p>x</p>\n c.t}',
      '<!-- un comentario -->\n<p>{c.t}</p>',
      '<img src={c.t} alt="" />\n<br>\n<p>{c.t}</p>',
      '<p data-x={c.t > 1 ? "a" : "b"}>{c.t}</p>',
      '{c.t < 2 ? <p>{c.t}</p> : null}',
      '{c.t<2 && <p>{c.t}</p>}',
      '<>\n  <p>{c.t}</p>\n</>',
      '<p>{c.t}</p>\n<style>\n  p { color: var(--color-text); }\n</style>',
      '<Componente prop={c} />',
    ]) {
      assert.deepEqual(at(markup), [], markup);
    }
  });
});

describe('the library control and an a-medida folder (FR-009, AC-9)', () => {
  it('the template library has no a-medida section and no findings', async () => {
    assert.deepEqual(await sectionFindings(path.join(srcDir, 'sections')), []);
  });

  it('the test a-medida sections: Carta is clean; the loose color and the literal text fail naming them', async () => {
    assert.deepEqual(
      (await sectionFindings(fixtureSections)).filter((f) => f.file.startsWith('a-medida/')),
      [
        { file: 'a-medida/CartaColor.astro', line: 25, rule: 'literal color' },
        { file: 'a-medida/CartaTexto.astro', line: 19, rule: 'literal text' },
      ],
    );
  });

  it('a library variant keeps its rules: literal text applies only to an a-medida section', async () => {
    const markup = '<section><h2>Título</h2><p>Texto</p></section>\n';
    const dir = await folder({ 'services/Texto.astro': markup, 'a-medida/Texto.astro': markup });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'a-medida/Texto.astro', line: 1, rule: 'literal text' }]);
  });

  it('an a-medida file that is not a component name fails naming it', async () => {
    const dir = await folder({ 'a-medida/carta.astro': '<p>{1}</p>\n' });
    assert.deepEqual(await sectionFindings(dir), [{ file: 'a-medida/carta.astro', line: 0, rule: 'variant name' }]);
  });

  it('the default composition and the library variants read as before', () => {
    const entries = parseComposition(DEFAULT_COMPOSITION);
    assert.deepEqual(
      entries,
      DEFAULT_COMPOSITION.map((key) => ({ key, type: key.split('/')[0], variant: 'Clasica' })),
    );
    assert.ok(entries.every((entry) => !('custom' in entry)));
  });
});

describe('a build with an a-medida section (AC-8, AC-9)', { concurrency: false }, () => {
  let copy;
  let data;
  let plain;
  before(async () => {
    copy = await templateCopy(['a-medida/Carta']);
    data = await writeFixture('a-medida', path.join(copy, 'a-medida.relevamiento.json'));
    plain = await writeFixture('section', path.join(copy, 'section.relevamiento.json'));
    await writeFixturePhotos('a-medida', copy);
  });
  after(() => copy && removeCopy(copy));

  const build = (name, composition, brief = data) =>
    buildSite({ data: brief, out: path.join(copy, `out-${name}`), site: copy, composition });

  it('marked, it renders its content from brief.custom, with no header link (AC-8)', async () => {
    const built = build(
      'marked',
      file([
        { key: 'hero/Clasica', reason: 'base' },
        { key: 'a-medida/Carta', reason: 'la carta de maderas no la tiene la biblioteca', custom: true },
      ]),
    );
    assert.equal(built.status, 0, built.output);
    const html = await readFile(path.join(copy, 'out-marked', 'index.html'), 'utf8');
    const main = html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
    assert.match(main, /<section id="carta"[^>]*>[\s\S]*<h2 id="titulo-carta"[^>]*>Carta de maderas<\/h2>/);
    assert.match(main, /<li[^>]*>Paraíso para sillas<\/li>/);
    assert.doesNotMatch(html.match(/<header\b[\s\S]*<\/header>/)?.[0] ?? '', /#carta/);
  });

  it('without the mark the build fails naming it (AC-9)', () => {
    const built = build('unmarked', file([{ key: 'a-medida/Carta', reason: 'r' }]));
    assert.notEqual(built.status, 0);
    assert.ok(
      built.output.includes('sections[0].custom: "a-medida/Carta" is an a-medida section and needs "custom": true'),
      built.output,
    );
  });

  it('a key of brief.custom that names no a-medida section of the composition breaks the build', () => {
    const built = build('stray', ['hero/Clasica']);
    assert.notEqual(built.status, 0);
    assert.ok(
      built.output.includes('brief.custom.Carta: the composition has no a-medida section "a-medida/Carta"'),
      built.output,
    );
  });

  it('a brief without custom builds the library composition as before', () => {
    const built = build('plain', ['hero/Clasica'], plain);
    assert.equal(built.status, 0, built.output);
  });
});

/** Runs scripts/verify-section.mjs as a user would; returns { status, output }. */
function verify(...args) {
  const res = spawnSync(process.execPath, [path.join(root, 'scripts', 'verify-section.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  return { status: res.status, output: `${res.stdout}${res.stderr}` };
}

describe('verify:section with an a-medida section (FR-009)', { concurrency: false }, () => {
  it('the marked one passes the rules, a11y, behavior, html and weight (AC-8)', () => {
    const { status, output } = verify('a-medida/Carta', '--from', fixtureSections);
    assert.equal(status, 0, output);
    for (const control of ['a11y', 'behavior', 'html', 'weight']) {
      assert.match(output, new RegExp(`verify-section a-medida/Carta: check:${control} OK`));
    }
    assert.match(output, /verify-section a-medida\/Carta: 4\/4 controls passed/);
  });

  it('a loose color fails naming the section, file and line, before building (AC-9)', () => {
    const { status, output } = verify('a-medida/CartaColor', '--from', fixtureSections);
    assert.equal(status, 1, output);
    assert.match(output, /verify-section a-medida\/CartaColor: a-medida\/CartaColor\.astro:25 literal color$/m);
    assert.doesNotMatch(output, /check:/);
  });

  it('a literal text fails naming the section, file and line, before building (AC-9)', () => {
    const { status, output } = verify('a-medida/CartaTexto', '--from', fixtureSections);
    assert.equal(status, 1, output);
    assert.match(output, /verify-section a-medida\/CartaTexto: a-medida\/CartaTexto\.astro:19 literal text$/m);
    assert.doesNotMatch(output, /check:/);
  });

  it('one that renders nothing on the invented content cannot be measured, and fails', async () => {
    const from = await folder({
      'a-medida/Vacia.astro': `---\ninterface Props {\n  site: { custom: Record<string, unknown> };\n}\nconst { site } = Astro.props;\n---\n\n{site.custom.Otra && <p>{String(site.custom.Otra)}</p>}\n`,
    });
    const { status, output } = verify('a-medida/Vacia', '--from', from);
    assert.equal(status, 1, output);
    assert.match(output, /verify-section a-medida\/Vacia: renders nothing on the invented brief/);
    assert.doesNotMatch(output, /check:/);
  });
});
