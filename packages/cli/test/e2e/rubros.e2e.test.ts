// Rules (US-25 FR-011, SC-001; AC-1, AC-8, AC-10; T011): the sites of three invented trades, made with the real commands
// (test/lib/rubros.ts), build and pass every ADR-0030 control. The controls run over each client's own dist/, one by
// one: `npm run controls` measures the example variants of the template, not the site. One install serves the three: the
// node_modules folder moves from site to site. Last, one of them gets an a-medida section loaded with the CLI and
// builds again. Takes minutes and needs network and the Playwright browsers. With SPECMATE_E2E_KEEP=1 the sites are
// kept and their folder printed, to open them (quickstart.md section 4).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace, proposal, RUBROS, type Rubro, relevar, type Workspace } from '../lib/rubros.ts';

const CONTROLS = ['behavior', 'a11y', 'lighthouse', 'html', 'links', 'secrets', 'origins'];
const CARTA = fileURLToPath(
  new URL('../../../../templates/site/test/fixtures/sections/a-medida/Carta.astro', import.meta.url),
);

function npmCli(): string {
  const candidates = [
    process.env.npm_execpath,
    path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.join(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  const found = candidates.find((c) => c?.endsWith('.js') && existsSync(c));
  if (!found) throw new Error('npm-cli.js not found next to node');
  return found;
}

/** Runs npm in a site; returns its exit code and its output. */
function runNpm(args: string[], cwd: string) {
  const started = Date.now();
  const res = spawnSync(process.execPath, [npmCli(), ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  const output = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`[${path.basename(cwd)}] npm ${args.join(' ')} -> exit ${res.status} (${seconds} s)`);
  return { status: res.status, output };
}

/** The same, expecting exit 0. Soft, so that one red control does not hide the others of the site. */
function npm(args: string[], cwd: string) {
  const { status, output } = runNpm(args, cwd);
  expect.soft(status, `[${path.basename(cwd)}] npm ${args.join(' ')}\n${output.slice(-3000)}`).toBe(0);
}

let ws: Workspace;
let modules: string;
const siteDir = (slug: string) => path.join(ws.sites, slug);
const home = (slug: string) => readFile(path.join(siteDir(slug), 'dist', 'index.html'), 'utf8');

/** Brings the one node_modules to this site. */
async function install(slug: string) {
  const target = path.join(siteDir(slug), 'node_modules');
  if (modules !== target) await rename(modules, target);
  modules = target;
}

beforeAll(async () => {
  ws = await makeWorkspace();
  for (const rubro of RUBROS) await relevar(ws, rubro);
  const first = siteDir((RUBROS[0] as Rubro).slug);
  const { status, output } = runNpm(['ci'], first);
  if (status !== 0) throw new Error(`npm ci -> exit ${status}\n${output.slice(-3000)}`);
  modules = path.join(first, 'node_modules');
});
afterAll(async () => {
  if (process.env.SPECMATE_E2E_KEEP) console.log(`Sites kept in ${ws.sites}`);
  else await ws?.cleanup();
});

/** The ids of the page's sections, in order (SECTION_IDS of the template). */
const sectionIds = (html: string) =>
  [...html.matchAll(/<section[^>]*aria-labelledby="([^"]+)"/g)].map(([, id]) => id as string);

describe('three invented trades, built and verified (AC-10)', () => {
  it.each(RUBROS.map((rubro) => [rubro.slug, rubro] as const))('%s builds and passes the controls', async (slug) => {
    await install(slug);
    const site = siteDir(slug);
    npm(['run', 'build'], site);
    const html = await home(slug);
    const { brief } = JSON.parse(await readFile(path.join(site, 'relevamiento.json'), 'utf8'));
    expect(html).toContain(brief.name.text);
    expect(html).toContain(brief.prices[0].concept);
    expect(html).not.toContain('Sitio de ejemplo de la plantilla');
    // The hero shows the client's cover, or no photo at all; never the one of the template (T015).
    const hero = html.match(/<section[^>]*aria-labelledby="titulo"[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(hero).toContain('<h1');
    expect(brief.image === undefined, slug).toBe(slug === 'taller-demo');
    expect(hero.includes('<picture')).toBe(brief.image !== undefined);
    expect(html.includes('og:image')).toBe(brief.image !== undefined);
    if (brief.image) expect(hero).toContain(brief.image.alt);
    // AC-1: the page shows the sections of composition.json, one each.
    const { sections } = JSON.parse(await readFile(path.join(site, 'composition.json'), 'utf8'));
    expect(sectionIds(html)).toHaveLength(sections.length);
    for (const control of CONTROLS) npm(['run', `check:${control}`], site);
  });

  it('the dependencies of the site pass their control (one lockfile for the three)', async () => {
    npm(['run', 'check:deps'], path.dirname(modules));
  });

  it('an a-medida section loaded with the CLI is in the page and passes the controls (AC-8)', async () => {
    const slug = 'restaurante-demo';
    const site = siteDir(slug);
    await install(slug);
    const folder = path.join(site, 'src', 'sections', 'a-medida');
    await mkdir(folder, { recursive: true });
    await copyFile(CARTA, path.join(folder, 'Carta.astro'));
    ws.run(['compose', slug, 'set', 'a-medida', 'Carta']);
    ws.run(['content', slug, 'propose', '--clients', ws.clientsRoot], await proposal(slug, 'a-medida'));
    ws.run(['content', slug, 'confirm', 'custom1']);
    expect(ws.run(['compose', slug, 'confirm', 'all'])).toContain('a medida · se cotiza');
    ws.run(['brief', slug]);
    npm(['run', 'build'], site);
    const html = await home(slug);
    expect(sectionIds(html).at(-1)).toBe('titulo-carta');
    expect(html).toContain('Bonarda de guarda');
    for (const control of ['a11y', 'behavior', 'html']) npm(['run', `check:${control}`], site);
  });
});
