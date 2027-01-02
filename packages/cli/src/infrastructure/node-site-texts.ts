// SiteTexts over node:fs (US-26 FR-009; plan decision 4): the texts live in the site's .specmate/texts/, each under the
// hash of its original, never the client's name. The .gitignore is inside .specmate/, so a site made before this story
// ignores them too. A link at any level is refused: nothing is written or deleted through one that leaves the site.
import { lstat, mkdir, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SiteTexts } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';

const FOLDER = '.specmate';
const TEXTS = 'texts';
const NAME = /^[0-9a-f]{64}\.md$/;

async function folder(parent: string, name: string): Promise<string> {
  const dir = path.join(parent, name);
  await mkdir(dir).catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  });
  const stat = await lstat(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory())
    throw new SpecmateError(`${dir} is a link or not a folder: no text is written or deleted through it`);
  return dir;
}

/** Writes a file of ours anew: what was there is removed first, so a link is never followed. */
async function write(dir: string, name: string, content: string): Promise<string> {
  const file = path.join(dir, name);
  await rm(file, { force: true });
  await writeFile(file, content, { flag: 'wx' });
  return file;
}

export const nodeSiteTexts: SiteTexts = {
  async replace(siteDir, texts) {
    const own = await folder(await realpath(siteDir), FOLDER);
    await write(own, '.gitignore', '*\n');
    const dir = await folder(own, TEXTS);
    // Only the ones this command writes: a file somebody left here is not ours to delete.
    for (const name of await readdir(dir)) if (NAME.test(name)) await rm(path.join(dir, name), { force: true });
    const files = new Map<string, string>();
    for (const { sha256, text } of texts) {
      const name = `${sha256}.md`;
      if (!NAME.test(name)) throw new SpecmateError(`${name} is not a name the texts folder accepts`);
      files.set(sha256, await write(dir, name, text));
    }
    return files;
  },
};
