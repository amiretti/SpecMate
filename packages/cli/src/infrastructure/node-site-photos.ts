// SitePhotos over node:fs (US-25 FR-006; the logo's precedent, node-site-brand.ts, security review of US-18 M2 and B1).
// A confirmed photo is written as `team-<8 hex>.<ext>` or `gallery-<8 hex>.<ext>` in the site's own src/assets/photos/,
// never under the client's file name. Every copy is first a temp file in that folder; the rename into place is a
// separate step the caller takes after recording the confirmation, so a failure never leaves a copy the step does not
// name. The folder is created level by level and a link at any level is refused: nothing is ever created or deleted
// through a link that leaves the site. The name is checked here too.
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SitePhotos } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';

const NAME = /^(?:team|gallery)-[0-9a-f]{8}\.(?:png|jpe?g|webp)$/;
const LEVELS = ['src', 'assets', 'photos'];

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';
const statOrNone = (target: string) =>
  lstat(target).catch((error) => {
    if (isMissing(error)) return undefined;
    throw error;
  });

const checkName = (name: string) => {
  if (!NAME.test(name)) throw new SpecmateError(`${name} is not a name the photos folder accepts`);
};

/** Fails if `dir` is a link or anything but a real folder. */
async function requireFolder(dir: string): Promise<void> {
  const stat = await lstat(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory())
    throw new SpecmateError(`${dir} is a link or not a folder: no photo is copied or deleted through it`);
}

/** The site's photos folder, real and inside the site; created level by level when `create`, else undefined if absent. */
async function photosFolder(siteDir: string, create: boolean): Promise<string | undefined> {
  const site = await realpath(siteDir);
  let dir = site;
  for (const level of LEVELS) {
    dir = path.join(dir, level);
    if (!(await statOrNone(dir))) {
      if (!create) return undefined;
      await mkdir(dir);
    }
    await requireFolder(dir);
  }
  if ((await realpath(dir)) !== dir) throw new SpecmateError(`${dir} resolves outside the site: no photo is copied`);
  return dir;
}

/** Fails if `name` in `dir` is there and is not a regular file. */
async function requireFileOrNone(dir: string, name: string): Promise<boolean> {
  const stat = await statOrNone(path.join(dir, name));
  if (stat && (!stat.isFile() || stat.isSymbolicLink()))
    throw new SpecmateError(`${name} in ${dir} is not a regular file: it is not replaced nor deleted`);
  return stat !== undefined;
}

export const nodeSitePhotos: SitePhotos = {
  async stage(siteDir, files) {
    for (const { name } of files) checkName(name);
    const dir = (await photosFolder(siteDir, true)) as string;
    // The same photo confirmed twice for one use is one copy.
    const unique = [...new Map(files.map((file) => [file.name, file])).values()];
    for (const { name } of unique) await requireFileOrNone(dir, name);
    const staged: { temp: string; target: string }[] = [];
    const discard = async () => {
      await Promise.all(staged.map(({ temp }) => rm(temp, { force: true })));
    };
    try {
      for (const { name, bytes } of unique) {
        const temp = path.join(dir, `.${name}.tmp-${randomBytes(6).toString('hex')}`);
        staged.push({ temp, target: path.join(dir, name) });
        await writeFile(temp, bytes, { flag: 'wx' });
      }
    } catch (error) {
      await discard();
      throw error;
    }
    return {
      async commit() {
        for (const { temp, target } of staged) await rename(temp, target);
      },
      discard,
    };
  },

  async remove(siteDir, name) {
    checkName(name);
    const dir = await photosFolder(siteDir, false);
    if (dir && (await requireFileOrNone(dir, name))) await rm(path.join(dir, name));
  },
};
