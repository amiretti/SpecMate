// Rules (US-25 FR-008, FR-009, AC-8, AC-9; ADR-0032 point 5; T008): what the library does not have is an a-medida
// section, src/sections/a-medida/<Nombre>.astro of the site, keyed "a-medida/<Nombre>" and marked custom: true in the
// composition. Without the mark, or with custom on a library type, the build fails naming it. It is held to the same
// rules as a variant plus `literal text` ("un texto visible fuera de {}" fails, with file and line): its content comes
// from brief.custom.<Nombre>, and a key of brief.custom that names no a-medida section of the composition breaks the
// build. verify:section takes it with --from. Builds are real Astro builds of a throwaway copy of the template.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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
import { literalTextFindings } from './lib/literal-text.mjs';
import { srcDir } from './lib/paths.mjs';
import { sectionFindings } from './lib/section-rules.mjs';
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
  const FRONTMATTER = 'const c = Astro.props.site.custom.X;';
  const at = (markup, code = FRONTMATTER) => literalTextFindings('a-medida/X.astro', `---\n${code}\n---\n${markup}`);
  const lines = (markup, code) => at(markup, code).map((f) => f.line);
  /** Every source of the list has one finding, on its line 4 (the first of the markup). */
  const refused = (list) => {
    for (const markup of list) assert.deepEqual(lines(markup), [4], markup);
  };
  const accepted = (list) => {
    for (const markup of list) assert.deepEqual(at(markup), [], markup);
  };

  it('a text outside {} fails naming file, line and rule', () => {
    assert.deepEqual(at('<section>\n  <h2>{c.t}</h2>\n  <p>Texto suelto</p>\n</section>'), [
      { file: 'a-medida/X.astro', line: 6, rule: 'literal text' },
    ]);
  });

  it('a text at the top of the markup, or next to an expression, fails', () => {
    refused(['Hola', '<p>{c.t} y más</p>', '<p>&middot;</p>', '<svg><title>Mapa</title></svg>']);
  });

  it('a text inside markup written within an expression fails too', () => {
    assert.deepEqual(lines('{c && (\n  <p>Hola</p>\n)}'), [5]);
    refused(['{c.items.map((n) => <li><span>Ítem</span></li>)}', '{c ? <p>{c.t}</p> : <p>Nada</p>}']);
    assert.deepEqual(lines('<ul>{c.items.map((n) => (\n  <li>\n    {n}\n  </li>\n))}</ul>\n<p>Fin</p>'), [9]);
  });

  it('a text or a number written inside {} fails (M4)', () => {
    refused([
      "<p>{'Hola'}</p>",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: it is Astro source, not a template of this file.
      '<p>{`Hola ${c.t}`}</p>',
      // biome-ignore lint/suspicious/noTemplateCurlyInString: it is Astro source, not a template of this file.
      '<p>{`${35} ${c.t}`}</p>',
      '<p>{c.t ?? "Consultanos"}</p>',
      "<p>{c.t ? c.t : 'Nada'}</p>",
      "<p>{c.t + ' y más'}</p>",
      '<p>{35}</p>',
      '<p>{-35}</p>',
      '<p>{String(35)}</p>',
      '<p>{c.items.map(() => 35)}</p>',
      '<p>{c.items.map(function () { return 35; })}</p>',
      '<p class={c.n > 1 ? "a" : "b"} style="--t: Nuevo">{c.t}</p>',
      "<p>{'★★★★★'}</p>",
      "{['Roble', 'Pino'].map((n) => <li>{n}</li>)}",
      '{[35, 500].map((n) => <li>{n}</li>)}',
      "{'<p>texto en un string</p>'}",
      "<p>{['Hola'].join('')}</p>",
      "<p>{''.concat('Hola')}</p>",
    ]);
  });

  it('a text or a number in a constant of the frontmatter fails on its line (M4)', () => {
    for (const code of [
      "const t = 'Consultá por otras maderas';",
      "const items = ['Roble'];",
      "const facts = { label: 'Clientes' };",
      'const facts = { years: 35 };',
      "const { t = 'Consultanos' } = Astro.props;",
      "function t() { return 'Hola'; }",
      "const t = 'Hola' as const;",
      "enum E { A = 'Hola' }",
      "import t from './textos.json';",
      "import t from './textos.md?raw';",
    ]) {
      assert.deepEqual(lines('<p>{c.t}</p>', code), [2], code);
    }
    for (const code of [
      'const years = 35;',
      'const years = -35;',
      'let years; years = 35;',
      'const { years = 35 } = Astro.props;',
    ]) {
      assert.deepEqual(lines('<p>{years}</p>', code), [4], code);
    }
    for (const code of [
      'const years = () => 35;',
      'function years() { return 35; }',
      'const years = function () { return 35; };',
    ]) {
      assert.deepEqual(lines('<p>{years()}</p>', code), [4], code);
    }
  });

  it('a text in an attribute that a person sees or hears fails (M4)', () => {
    refused([
      '<img src={c.src} alt="Frente del local" />',
      "<img src={c.src} alt={'Frente'} />",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: it is Astro source, not a template of this file.
      '<img src={c.src} alt=`Foto de ${c.t}` />',
      '<img src={c.src} alt=Frente />',
      '<img src={c.src} ALT="Frente" />',
      '<ul aria-label="Maderas"></ul>',
      '<ul aria-description="Maderas"></ul>',
      '<p title="Maderas">{c.t}</p>',
      '<input placeholder="Tu nombre" />',
      '<input type="submit" value="Enviar" />',
      '<p set:html="<b>Hola</b>" />',
      '<p set:text={"Hola"} />',
      '<img {...{ alt: "Frente" }} />',
      '<Foto caption="Frente del local" />',
      '<Dato value={35} />',
    ]);
  });

  it('a text in the CSS fails: content, a list marker, quotes or a custom property (M4)', () => {
    for (const css of [
      "p::before { content: 'Nuevo'; }",
      "p::before { content: 'a;b' }",
      "p::before { content: url(x.svg) / 'Nuevo'; }",
      "ul { list-style-type: '★ '; }",
      "ul { list-style: '- ' inside; }",
      "p { quotes: '«' '»'; }",
      "p { --t: 'Nuevo'; }",
      "p::before { content: 'Nuevo",
      "p::before { con\\74ent: 'Nuevo'; }",
      "@counter-style x { suffix: ' años'; }",
      "@media (width > 30rem) { p::before { CONTENT: 'Nuevo'; } }",
    ]) {
      assert.deepEqual(lines(`<p>{c.t}</p>\n<style>\n  /* x */ ${css}\n</style>`), [6], css);
    }
    // The text of a data- attribute is visible only when the CSS prints it.
    const data = (css) => lines(`<p data-t="Nuevo">{c.t}</p>\n<style>\n  ${css}\n</style>`);
    assert.deepEqual(data('p::before { content: attr(data-t); }'), [4]);
    assert.deepEqual(data("p[data-t='Nuevo'] { color: var(--color-text); }"), []);
  });

  it('CSS with no text of its own is fine', () => {
    for (const css of [
      "p::before { content: ''; }",
      'p::before { content: counter(n); }',
      'p::before { content: none; }',
      "p { grid-template-areas: 'a b' 'c d'; }",
      "p { background: url('./x.svg'); }",
      "/* content: 'Nuevo'; */",
      "a[href^='https'] { color: var(--color-text); }",
    ]) {
      assert.deepEqual(at(`<p>{c.t}</p>\n<style>\n  ${css}\n</style>`), [], css);
    }
  });

  it('code, technical attributes, comments and types are not text', () => {
    accepted([
      '<section id="carta" class="a b" aria-labelledby="titulo-carta">\n  <h2 id="titulo-carta">{c.t}</h2>\n</section>',
      '{c.t}',
      '{/* un comentario <p>x</p> */ c.t}',
      '{// un comentario <p>x</p>\n c.t}',
      '<!-- un comentario -->\n<p>{c.t}</p>',
      '<img src={c.t} alt="" width="40" height={30} loading="lazy" />\n<br>\n<p>{c.t}</p>',
      '<p data-x={c.t > 1 ? "a" : "b"} class:list={["a", { b: c.t }]}>{c.t}</p>',
      '{c.t < 2 ? <p>{c.t}</p> : null}',
      '{c.t<2 && <p>{c.t}</p>}',
      '<>\n  <p>{c.t}</p>\n</>',
      '<p>{c.t}</p>\n<style>\n  p { color: var(--color-text); }\n</style>',
      '<Componente prop={c} class="x" width={400} />',
      "{'text' in c ? <p>{c.text}</p> : null}",
      "{c.kind === 'a' && <p>{c['text']}</p>}",
      "<p>{c.items.slice(0, 3).join(', ')}</p>",
      "<p>{c.t.startsWith('a') ? c.t : ''}</p>",
      "<p>{c.date.toLocaleDateString('es-AR', { day: 'numeric' })}</p>",
      "<p>{new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(c.n)}</p>",
      '<p>{c.items.length + 1}</p>',
      '<p>{c.t}{" "}{c.u}</p>',
    ]);
    const code = [
      "import { Image } from 'astro:assets';",
      "type Kind = 'uno' | 'dos';",
      'interface Props { site: { custom: Record<string, unknown> } }',
      'const MAX = 3;',
      "const Tag = Astro.props.top ? 'h1' : 'h2';",
      "if (!Astro.props.site) throw new Error('falta el sitio');",
    ].join('\n');
    assert.deepEqual(at('<Tag>{Astro.props.site.items.slice(0, MAX)}</Tag>', code), []);
  });

  it('a source that cannot be parsed fails instead of passing unread', () => {
    for (const markup of ['<p>{c.t</p>', '<p>hola']) {
      const [finding, ...rest] = at(markup);
      assert.equal(finding?.rule, 'not readable', markup);
      assert.deepEqual(rest, []);
    }
  });

  it('lines are right after characters outside the basic plane and with CRLF', () => {
    assert.deepEqual(lines('<!-- 🌳🌳 é -->\r\n<p>{c.t}</p>\r\n<p>Hola</p>'), [6]);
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

  for (const [name, finding] of [
    ['CartaColor', 'a-medida/CartaColor.astro:25 literal color'],
    ['CartaTexto', 'a-medida/CartaTexto.astro:19 literal text'],
  ]) {
    it(`marked but breaking a rule, the build fails naming the section, file and line: ${name} (AC-9)`, async () => {
      const file = path.join('a-medida', `${name}.astro`);
      await copyFile(path.join(fixtureSections, file), path.join(copy, 'src', 'sections', file));
      const built = build(name, [{ key: `a-medida/${name}`, custom: true }], plain);
      assert.notEqual(built.status, 0);
      assert.ok(built.output.includes(finding), built.output);
    });
  }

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
