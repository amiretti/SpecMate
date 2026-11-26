// SiteBrand over node:fs (US-18 plan decision 7). The logo is written as `logo-claro.<ext>` or `logo-oscuro.<ext>` in the
// site's own src/assets/brand/, through a temp file in the same folder and a rename, so a failure never leaves half a
// logo. The name is checked here too, and the folder must be a real folder of the site, not a link out of it.
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SiteBrand } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';

const NAME = /^logo-(?:claro|oscuro)\.(?:svg|png|jpe?g|webp)$/;

export const nodeSiteBrand: SiteBrand = {
  async write(siteDir, name, bytes) {
    if (!NAME.test(name)) throw new SpecmateError(`${name} is not a name the brand folder accepts`);
    const site = await realpath(siteDir);
    const dir = path.join(site, 'src', 'assets', 'brand');
    await mkdir(dir, { recursive: true });
    // Every level below the site must be a real folder: a link here would send the copy somewhere else.
    for (const level of [path.join(site, 'src'), path.join(site, 'src', 'assets'), dir])
      if (!(await lstat(level)).isDirectory())
        throw new SpecmateError(`${level} is a link, not a folder: the logo is not copied through it`);
    if ((await realpath(dir)) !== dir)
      throw new SpecmateError(`${dir} resolves outside the site: the logo is not copied`);
    const target = path.join(dir, name);
    const temp = path.join(dir, `.${name}.tmp-${randomBytes(6).toString('hex')}`);
    try {
      await writeFile(temp, bytes, { flag: 'wx' });
      await rename(temp, target);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  },
};
