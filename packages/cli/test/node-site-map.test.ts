// Rules (US-27 T014; the precedent is node-site-photos.ts): the map is written to src/assets/map/ubicacion.svg of the
// site only, first as a temp file and then with a rename, and never through a link at any level.
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { nodeSiteMap } from '../src/infrastructure/node-site-map.ts';

let work: string;
let site: string;
const folder = () => path.join(site, 'src', 'assets', 'map');
const target = () => path.join(folder(), 'ubicacion.svg');
beforeEach(async () => {
  work = await realpath(await mkdtemp(path.join(tmpdir(), 'specmate-map-')));
  site = path.join(work, 'sitio');
  await mkdir(site);
});
afterEach(async () => {
  await rm(work, { recursive: true, force: true });
});

it('stages, then puts in place, creating the folder; the hash is the one of the file', async () => {
  const staged = await nodeSiteMap.stage(site, '<svg>ñ</svg>');
  expect(await readdir(folder())).toEqual([expect.stringMatching(/^\.ubicacion\.svg\.tmp-/)]);
  await staged.commit();
  expect(await readdir(folder())).toEqual(['ubicacion.svg']);
  const bytes = await readFile(target());
  expect(bytes.toString('utf8')).toBe('<svg>ñ</svg>');
  expect(staged.sha256).toBe(createHash('sha256').update(bytes).digest('hex'));
  expect(nodeSiteMap.file(site)).toBe(target());
});

it('replaces the earlier map, and a discard leaves it as it was', async () => {
  await (await nodeSiteMap.stage(site, 'uno')).commit();
  await (await nodeSiteMap.stage(site, 'dos')).discard();
  expect(await readFile(target(), 'utf8')).toBe('uno');
  expect(await readdir(folder())).toEqual(['ubicacion.svg']);
  await (await nodeSiteMap.stage(site, 'tres')).commit();
  expect(await readFile(target(), 'utf8')).toBe('tres');
});

it('removes the map and tells whether there was one', async () => {
  expect(await nodeSiteMap.remove(site)).toBe(false);
  await (await nodeSiteMap.stage(site, 'uno')).commit();
  expect(await nodeSiteMap.remove(site)).toBe(true);
  expect(await readdir(folder())).toEqual([]);
  expect(await nodeSiteMap.remove(site)).toBe(false);
});

it.each([['src'], ['src/assets'], ['src/assets/map']])(
  'refuses a link at %s, to write and to delete',
  async (level) => {
    const outside = path.join(work, 'afuera');
    const rest = path.relative(path.join(site, ...level.split('/')), folder());
    await mkdir(path.join(outside, rest), { recursive: true });
    await writeFile(path.join(outside, rest, 'ubicacion.svg'), 'ajeno');
    const link = path.join(site, ...level.split('/'));
    await mkdir(path.dirname(link), { recursive: true });
    await symlink(outside, link, 'junction');
    await expect(nodeSiteMap.stage(site, 'x')).rejects.toThrow('link');
    await expect(nodeSiteMap.remove(site)).rejects.toThrow('link');
    expect(await readdir(path.join(outside, rest))).toEqual(['ubicacion.svg']);
    expect(await readFile(path.join(outside, rest, 'ubicacion.svg'), 'utf8')).toBe('ajeno');
  },
);

it('refuses a target that is not a regular file: a folder, or a link', async () => {
  await mkdir(target(), { recursive: true });
  await expect(nodeSiteMap.stage(site, 'x')).rejects.toThrow('not a regular file');
  await expect(nodeSiteMap.remove(site)).rejects.toThrow('not a regular file');
  await rm(target(), { recursive: true });
  // A junction needs no privilege on Windows, and is a link for lstat everywhere.
  const outside = path.join(work, 'afuera');
  await mkdir(outside);
  await symlink(outside, target(), 'junction');
  await expect(nodeSiteMap.stage(site, 'x')).rejects.toThrow('not a regular file');
  await expect(nodeSiteMap.remove(site)).rejects.toThrow('not a regular file');
  expect(await readdir(folder())).toEqual(['ubicacion.svg']);
});
