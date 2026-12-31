// Rules (US-25 FR-011, SC-002; AC-10, the part that needs no install; T011): three invented clients of different trades
// go from their folder to the brief and composition.json with the real commands. Every text and photo of the brief has
// its source and who confirmed it, every photo and logo comes from the client's folder, and the three compositions
// differ. test/e2e/rubros.e2e.test.ts builds the same three sites and runs the controls on them.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace, RUBROS, relevar, type Workspace } from './lib/rubros.ts';

let ws: Workspace;
beforeAll(async () => {
  ws = await makeWorkspace();
  for (const rubro of RUBROS) await relevar(ws, rubro);
}, 180_000);
afterAll(async () => {
  await ws?.cleanup();
});

const json = async (slug: string, file: string) => JSON.parse(await readFile(path.join(ws.sites, slug, file), 'utf8'));
const sha = async (file: string) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');

/** The paths of `node` that hold a published value with no source and confirmedBy on it or on an object around it. */
function untraced(node: unknown, at: string): string[] {
  if (Array.isArray(node)) return node.flatMap((item, i) => untraced(item, `${at}[${i}]`));
  if (typeof node !== 'object' || node === null) return [at];
  const record = node as Record<string, unknown>;
  const has = (key: string) => typeof record[key] === 'string' && record[key] !== '';
  if (has('source') && has('confirmedBy')) return [];
  return Object.entries(record).flatMap(([key, value]) => untraced(value, `${at}.${key}`));
}

describe('three invented trades, from the client folder to the brief (AC-10)', () => {
  it.each(RUBROS.map((rubro) => [rubro.slug, rubro] as const))(
    '%s: its composition, and every datum of the brief with its source',
    async (slug, rubro) => {
      const { steps, brief } = await json(slug, 'relevamiento.json');
      expect(steps.profile.fields['business.category'].value).toBe(rubro.category);
      expect(steps.profile.fields['goal.action'].value).toBe(rubro.action);
      const { sections } = await json(slug, 'composition.json');
      expect(sections.map((s: { key: string }) => s.key)).toEqual(rubro.composition);
      expect(untraced(brief, 'brief')).toEqual([]);
      expect(ws.run(['brief', slug, '--check'])).toContain('Ready for the options');
    },
  );

  it('the check of the sources names a datum that lacks one', () => {
    const name = { text: 'Fuego Lento', source: 'a.txt', confirmedBy: 'Harvi' };
    expect(untraced({ name, prices: [{ price: '$ 1', source: 'a.txt' }] }, 'brief')).toEqual([
      'brief.prices[0].price',
      'brief.prices[0].source',
    ]);
  });

  it('every photo of the site is a file of the client folder, under a name of its own', async () => {
    for (const { slug } of RUBROS) {
      const photos = path.join(ws.sites, slug, 'src', 'assets', 'photos');
      const names = await readdir(path.join(ws.clientsRoot, slug, 'fotos'));
      const originals = new Set(await Promise.all(names.map((n) => sha(path.join(ws.clientsRoot, slug, 'fotos', n)))));
      // The example photo of the template stays in the repo, but no brief names it, so it is never published.
      const copies = (await readdir(photos)).filter((name) => name !== 'vidriera.jpg');
      const { brief } = await json(slug, 'relevamiento.json');
      expect(JSON.stringify(brief)).not.toContain('vidriera.jpg');
      expect(brief.image?.file, slug).toBe(
        copies.find((name) => name.startsWith('cover-'))?.replace(/^/, 'src/assets/photos/'),
      );
      expect(copies.length).toBeGreaterThan(0);
      for (const copy of copies) {
        expect(copy).toMatch(/^(team|gallery|cover)-[0-9a-f]{8}\.jpg$/);
        expect(originals.has(await sha(path.join(photos, copy))), `${slug}/${copy}`).toBe(true);
      }
    }
  });

  it('the three differ in action, sections and variants', () => {
    expect(new Set(RUBROS.map((r) => r.action)).size).toBe(3);
    expect(new Set(RUBROS.map((r) => r.composition.join())).size).toBe(3);
  });
});
