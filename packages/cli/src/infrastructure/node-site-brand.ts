// SiteBrand over node:fs (US-18 plan decision 7; security review, M2 and B1). The logo is written as
// `logo-claro.<ext>` or `logo-oscuro.<ext>` in the site's own src/assets/brand/. Every copy is first a temp file in that
// folder; the rename into place is a separate step the caller takes after recording the choice, so a failure never leaves
// a new logo under an old step. The folder is created level by level and a link at any level is refused: nothing is
// ever created through a link that leaves the site. The name is checked here too.
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SiteBrand } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';

const NAME = /^logo-(?:claro|oscuro)\.(?:svg|png|jpe?g|webp)$/;

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

/** Creates `dir` if it is not there and fails if it is, or becomes, anything but a real folder. */
async function ensureFolder(dir: string): Promise<void> {
  const exists = await lstat(dir).then(
    () => true,
    (error) => {
      if (isMissing(error)) return false;
      throw error;
    },
  );
  if (!exists) await mkdir(dir);
  const stat = await lstat(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory())
    throw new SpecmateError(`${dir} is a link or not a folder: the logo is not copied through it`);
}

export const nodeSiteBrand: SiteBrand = {
  async stage(siteDir, files) {
    for (const { name } of files)
      if (!NAME.test(name)) throw new SpecmateError(`${name} is not a name the brand folder accepts`);
    const site = await realpath(siteDir);
    let dir = site;
    for (const level of ['src', 'assets', 'brand']) {
      dir = path.join(dir, level);
      await ensureFolder(dir);
    }
    if ((await realpath(dir)) !== dir)
      throw new SpecmateError(`${dir} resolves outside the site: the logo is not copied`);
    for (const { name } of files) {
      const stat = await lstat(path.join(dir, name)).catch((error) => {
        if (isMissing(error)) return undefined;
        throw error;
      });
      if (stat && (!stat.isFile() || stat.isSymbolicLink()))
        throw new SpecmateError(`${name} in ${dir} is not a regular file: it is not replaced`);
    }
    const staged: { temp: string; target: string }[] = [];
    const discard = async () => {
      await Promise.all(staged.map(({ temp }) => rm(temp, { force: true })));
    };
    try {
      for (const { name, bytes } of files) {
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
};
