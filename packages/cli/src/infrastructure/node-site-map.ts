// SiteMap over node:fs (US-27 T014, ADR-0043; the precedent is node-site-photos.ts): the map has one place in the site,
// src/assets/map/ubicacion.svg. It is first a temp file in that folder and the rename is a separate step the caller takes
// after recording it. The folder is created level by level and a link at any level is refused: nothing is written or
// deleted through a link that leaves the site.
import { createHash, randomBytes } from 'node:crypto';
import { lstat, mkdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SiteMap } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';
import { MAP_FILE } from '../domain/map.ts';

const LEVELS = MAP_FILE.split('/').slice(0, -1);
const NAME = path.posix.basename(MAP_FILE);

const statOrNone = (target: string) =>
  lstat(target).catch((error) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  });

/** The site's map folder, real and inside the site; created level by level when `create`, else undefined if absent. */
async function mapFolder(siteDir: string, create: boolean): Promise<string | undefined> {
  let dir = await realpath(siteDir);
  for (const level of LEVELS) {
    dir = path.join(dir, level);
    if (!(await statOrNone(dir))) {
      if (!create) return undefined;
      await mkdir(dir);
    }
    const stat = await lstat(dir);
    if (stat.isSymbolicLink() || !stat.isDirectory())
      throw new SpecmateError(`${dir} is a link or not a folder: no map is written or deleted through it`);
  }
  if ((await realpath(dir)) !== dir) throw new SpecmateError(`${dir} resolves outside the site: no map is written`);
  return dir;
}

/** Whether the map is in `dir`; fails if what is there is not a regular file. */
async function hasMap(dir: string): Promise<boolean> {
  const stat = await statOrNone(path.join(dir, NAME));
  if (stat && !stat.isFile())
    throw new SpecmateError(`${NAME} in ${dir} is not a regular file: it is not replaced nor deleted`);
  return stat !== undefined;
}

export const nodeSiteMap: SiteMap = {
  file: (siteDir) => path.join(siteDir, ...LEVELS, NAME),

  async stage(siteDir, svg) {
    const dir = (await mapFolder(siteDir, true)) as string;
    await hasMap(dir);
    const bytes = Buffer.from(svg, 'utf8');
    const temp = path.join(dir, `.${NAME}.tmp-${randomBytes(6).toString('hex')}`);
    const discard = () => rm(temp, { force: true });
    try {
      await writeFile(temp, bytes, { flag: 'wx' });
    } catch (error) {
      await discard();
      throw error;
    }
    return {
      sha256: createHash('sha256').update(bytes).digest('hex'),
      commit: () => rename(temp, path.join(dir, NAME)),
      discard,
    };
  },

  async remove(siteDir) {
    const dir = await mapFolder(siteDir, false);
    if (!dir || !(await hasMap(dir))) return false;
    await rm(path.join(dir, NAME));
    return true;
  },
};
