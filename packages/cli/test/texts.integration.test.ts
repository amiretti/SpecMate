// Rules (US-26 FR-001, FR-002, FR-007 to FR-009 · AC-1, AC-3, AC-4, AC-5; plan decisions 4 and 7): `specmate texts
// <slug>` run as a real process. Each PDF and DOCX of the inventory gets a Markdown for the agent to read, the client
// folder is not touched, one that cannot be converted is said by name without stopping the rest, and git never sees the
// texts. Clients and documents are invented.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { clientTexts } from '../src/application/texts-step.ts';
import { nodeClientFolder } from '../src/infrastructure/node-client-folder.ts';
import { nodeDocumentReader, nodeDocumentReaderWith } from '../src/infrastructure/node-document-reader.ts';
import { nodeRelevamientoStore } from '../src/infrastructure/node-relevamiento-store.ts';
import { nodeSiteTexts } from '../src/infrastructure/node-site-texts.ts';
import { type FakeFile, type Fixture, makeFixture, SLUG, specmate } from './lib/client-fixture.ts';
import { docx, paragraph, pdf } from './lib/documents.ts';

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});

const sha = (content: Uint8Array | string) => createHash('sha256').update(content).digest('hex');
const HISTORY = pdf([[['Abrimos en 1985', 50, 700]]]);
const SERVICES = await docx(paragraph('Servicios', 'Heading1') + paragraph('Cortamos llaves en el momento'));
const text = (content: Uint8Array): FakeFile => ({ kind: 'text', content });
const textsDir = () => path.join(fx.site, '.specmate', 'texts');
const saved = async () => (await readdir(textsDir())).sort();
const texts = () => fx.run(['texts', SLUG, ...fx.clients()]);

/** Every file of a folder with its hash. */
async function contents(dir: string): Promise<Record<string, string>> {
  const files = (await readdir(dir, { withFileTypes: true, recursive: true })).filter((entry) => entry.isFile());
  return Object.fromEntries(
    await Promise.all(
      files.map(async (entry) => {
        const file = path.join(entry.parentPath, entry.name);
        return [path.relative(dir, file), sha(await readFile(file))];
      }),
    ),
  );
}

describe('the texts of the documents (AC-1, AC-3)', () => {
  it('one Markdown per PDF and DOCX, listed with its original; the client folder and the relevamiento stay as they were', async () => {
    const list = pdf([
      [
        ['Llave', 50, 700],
        ['Afilado', 50, 680],
        ['$ 2.100', 300, 700],
        ['$ 3.400', 300, 650],
      ],
    ]);
    fx = await makeFixture({
      'a/historia.pdf': text(HISTORY),
      'b/historia.docx': text(SERVICES),
      'manual.pdf': { kind: 'brand-manual', content: pdf([[['Azul y blanco', 50, 700]]]) },
      'precios.pdf': { kind: 'prices', content: list },
      'notas.txt': { kind: 'text', content: 'Hola' },
      'logo.pdf': { kind: 'logo', content: HISTORY.slice(0, 20) },
    });
    const [before, relevamiento] = [await contents(fx.folder), await fx.raw()];
    const res = texts();
    expect(res.err).toBe('');
    expect(res.status).toBe(0);
    expect(await readFile(path.join(textsDir(), `${sha(HISTORY)}.md`), 'utf8')).toBe('Abrimos en 1985\n');
    expect(await readFile(path.join(textsDir(), `${sha(SERVICES)}.md`), 'utf8')).toBe(
      '# Servicios\n\nCortamos llaves en el momento\n',
    );
    expect(await saved()).toHaveLength(4);
    expect(res.out).toContain('Converted 4 of 4');
    expect(res.out).toContain(`[1] a/historia.pdf -> ${path.join(textsDir(), `${sha(HISTORY)}.md`)} (16 bytes)`);
    expect(res.out).toContain('[2] b/historia.docx -> ');
    expect(res.out).toContain(
      'Notice: precios.pdf, page 1: check which product each of these prices belongs to: "$ 2.100", "$ 3.400"',
    );
    expect(res.out).not.toMatch(/notas|logo\.pdf/);
    expect(await contents(fx.folder)).toEqual(before);
    expect(await fx.raw()).toBe(relevamiento);
  });

  it('a second run leaves only the texts of the documents as they are now (FR-007)', async () => {
    fx = await makeFixture({ 'historia.pdf': text(HISTORY), 'servicios.docx': text(SERVICES) });
    texts();
    const changed = pdf([[['Abrimos en 1990', 50, 700]]]);
    await writeFile(path.join(fx.folder, 'historia.pdf'), changed);
    await writeFile(path.join(textsDir(), 'nota-de-harvi.txt'), 'mía');
    expect(texts().status).toBe(0);
    expect(await saved()).toEqual([`${sha(changed)}.md`, `${sha(SERVICES)}.md`, 'nota-de-harvi.txt'].sort());
  });

  it('two files with the same content share their text', async () => {
    fx = await makeFixture({ 'a.pdf': text(HISTORY), 'b.pdf': text(HISTORY) });
    expect(texts().out).toContain('Converted 2 of 2');
    expect(await saved()).toEqual([`${sha(HISTORY)}.md`]);
  });

  it('without documents it says so, and without inventory it asks for it', async () => {
    fx = await makeFixture({ 'notas.txt': { kind: 'text', content: 'Hola' } });
    const none = texts();
    expect(none.status).toBe(0);
    expect(none.out).toContain('No PDF or DOCX to convert');
    await fx.cleanup();
    fx = await makeFixture({}, { inventory: undefined });
    const res = texts();
    expect(res.status).toBe(1);
    expect(res.err).toContain('run specmate inventory first');
  });
});

describe('what cannot be converted does not stop the rest (FR-008, AC-4)', () => {
  it('each one is named with its reason', async () => {
    fx = await makeFixture({
      'contrato.doc': { kind: 'text', content: 'x' },
      'danado.pdf': text(HISTORY.slice(0, 60)),
      'enorme.pdf': text(HISTORY),
      'escaneado.pdf': text(pdf([[]])),
      'falta.pdf': { kind: 'text' },
      'lento.pdf': text(pdf([[['lento', 50, 700]]])),
      'protegido.pdf': text(pdf([[['Uno', 50, 700]]], { locked: true })),
      'sano.docx': text(SERVICES),
      'tarifas.xlsx': { kind: 'prices', content: 'x' },
    });
    const slow = nodeDocumentReaderWith({ milliseconds: 1 });
    const result = await clientTexts(
      { clientsRoot: fx.clientsRoot, clientDir: fx.folder, siteDir: fx.site },
      {
        folder: {
          ...nodeClientFolder,
          // The cap of 50 MB, without writing 50 MB.
          readFile: (root, file, max) => nodeClientFolder.readFile(root, file, file === 'enorme.pdf' ? 10 : max),
        },
        relevamiento: nodeRelevamientoStore,
        specmateRoot: async () => path.resolve(import.meta.dirname, '..', '..', '..'),
        siteTexts: nodeSiteTexts,
        documents: {
          toMarkdown: (bytes, kind) =>
            (Buffer.from(bytes).includes('lento') ? slow : nodeDocumentReader).toMarkdown(bytes, kind),
        },
      },
    ).catch((error) => error);
    expect(result).not.toBeInstanceOf(Error);
    const problems = Object.fromEntries(
      result.documents.map((d: { path: string; problem?: string }) => [d.path, d.problem]),
    );
    expect(problems).toMatchObject({
      'contrato.doc': 'unsupported-format',
      'danado.pdf': 'damaged',
      'escaneado.pdf': 'scanned',
      'lento.pdf': 'timeout',
      'protegido.pdf': 'encrypted',
      'sano.docx': undefined,
      'tarifas.xlsx': 'unsupported-format',
    });
    expect(problems['enorme.pdf']).toContain('is larger than');
    expect(problems['falta.pdf']).toContain('cannot read falta.pdf');
    expect(await saved()).toEqual([`${sha(SERVICES)}.md`]);
  });

  it('the command says what each reason means, and exits 0', async () => {
    fx = await makeFixture({
      'escaneado.pdf': text(pdf([[]])),
      'sano.docx': text(SERVICES),
      'viejo.doc': text(HISTORY),
    });
    const res = texts();
    expect(res.status).toBe(0);
    expect(res.out).toContain('Converted 1 of 3');
    expect(res.out).toContain('[1] escaneado.pdf: not converted, scanned: it has no text');
    expect(res.out).toContain('[3] viejo.doc: not converted, unsupported-format: ask for it as DOCX or PDF');
  });
});

describe('the texts never get into a repo (FR-009, AC-5)', () => {
  it('git sees nothing, in a site whose .gitignore does not know about them', async () => {
    fx = await makeFixture({ 'historia.pdf': text(HISTORY) });
    const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.site, encoding: 'utf8' }).stdout;
    await writeFile(path.join(fx.site, '.gitignore'), 'node_modules/\n');
    git('init', '-q');
    git('add', '-A');
    git('-c', 'user.name=x', '-c', 'user.email=x@x.example', 'commit', '-qm', 'x');
    expect(texts().status).toBe(0);
    expect(await saved()).toHaveLength(1);
    expect(git('status', '--porcelain', '--untracked-files=all')).toBe('');
  });

  it('a client inside the SpecMate repo is refused, as in every command', async () => {
    fx = await makeFixture({ 'historia.pdf': text(HISTORY) });
    const res = specmate(['texts', SLUG, '--clients', import.meta.dirname], fx.sites);
    expect(res.status).toBe(1);
    expect(res.err).toContain('inside the SpecMate repo');
  });

  it('nothing is written nor deleted through a link', async () => {
    fx = await makeFixture({ 'historia.pdf': text(HISTORY) });
    const outside = path.join(fx.work, 'afuera');
    await mkdir(path.join(outside, 'texts'), { recursive: true });
    const other = path.join(outside, 'texts', `${'a'.repeat(64)}.md`);
    await writeFile(other, 'de otro');
    await symlink(outside, path.join(fx.site, '.specmate'), 'junction');
    const res = texts();
    expect(res.status).toBe(1);
    expect(res.err).toContain('is a link');
    expect(await readFile(other, 'utf8')).toBe('de otro');
    expect(await readdir(path.join(outside, 'texts'))).toHaveLength(1);
    await rm(path.join(fx.site, '.specmate'));
  });
});

describe('no connection is opened (FR-001, AC-1)', () => {
  it('not even for a document that links an image and a page of the web', async () => {
    const linked = await docx(
      `${paragraph('Uno')}<w:p><w:r><w:drawing><a:blip xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:link="r9"/></w:drawing></w:r></w:p>`,
      {
        'word/_rels/document.xml.rels':
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="http://127.0.0.1:65530/x.png" TargetMode="External"/></Relationships>',
      },
    );
    const page = pdf([[['Uno', 50, 700]]], { link: 'http://localhost:65530/x' });
    fx = await makeFixture({ 'a.pdf': text(page), 'b.docx': text(linked) });
    // Loaded in the process and in its threads: the first socket leaves a mark and fails.
    const [hook, mark] = [path.join(fx.work, 'hook.cjs'), path.join(fx.work, 'mark')];
    await writeFile(
      hook,
      `const mark = () => { require('node:fs').writeFileSync(${JSON.stringify(mark)}, 'x'); throw new Error('network'); };
require('node:net').Socket.prototype.connect = mark;
require('node:dgram').Socket.prototype.send = mark;
require('node:dns').lookup = mark;`,
    );
    const hooked = (...args: string[]) =>
      spawnSync(process.execPath, ['--require', hook, ...args], { cwd: fx.sites, encoding: 'utf8' });
    const thread =
      "new (require('node:worker_threads').Worker)('fetch(\"http://127.0.0.1:65530\").catch(() => {})', { eval: true })";
    hooked('-e', thread);
    expect(existsSync(mark)).toBe(true); // the hook does see a thread
    await rm(mark);
    const entry = path.resolve(import.meta.dirname, '..', 'src', 'cli', 'index.ts');
    const res = hooked(entry, 'texts', SLUG, ...fx.clients());
    expect(res.stdout).toContain('Converted 2 of 2');
    expect(existsSync(mark)).toBe(false);
  });
});

describe('the built command', () => {
  it('converts alone, without the packages it was built with', async () => {
    fx = await makeFixture({ 'historia.pdf': text(HISTORY), 'servicios.docx': text(SERVICES) });
    const cli = path.resolve(import.meta.dirname, '..');
    const out = path.join(fx.work, 'repo', 'dist');
    const built = spawnSync(process.execPath, [path.join(cli, 'build.mjs'), out], { cwd: cli, encoding: 'utf8' });
    expect(built.stderr).toBe('');
    // The command looks for the template up from where it is: a stand-in of the repo, without node_modules.
    await mkdir(path.join(fx.work, 'repo', 'templates', 'site'), { recursive: true });
    await writeFile(path.join(fx.work, 'repo', 'templates', 'site', 'package.json'), '{"type":"module"}');
    await writeFile(path.join(out, 'package.json'), '{"type":"module"}');
    const args = [path.join(out, 'index.js'), 'texts', SLUG, '--clients', fx.clientsRoot];
    const res = spawnSync(process.execPath, args, { cwd: fx.sites, encoding: 'utf8' });
    expect(res.stderr).toBe('');
    expect(res.stdout).toContain('Converted 2 of 2');
    expect(await readFile(path.join(textsDir(), `${sha(HISTORY)}.md`), 'utf8')).toBe('Abrimos en 1985\n');
  });
});

describe('the command line', () => {
  it('asks for the client folder and takes nothing else', async () => {
    fx = await makeFixture({});
    expect(fx.run(['texts', SLUG]).status).toBe(2);
    expect(fx.run(['texts', SLUG, 'algo', ...fx.clients()]).status).toBe(2);
    expect(fx.run(['texts', SLUG, '--check', ...fx.clients()]).status).toBe(2);
    expect(fx.run(['--help']).out).toContain('specmate texts <slug> [--clients <dir>]');
  });
});
