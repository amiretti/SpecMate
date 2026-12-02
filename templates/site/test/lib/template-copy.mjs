// A throwaway copy of the template, outside the worktree, for builds that need section variants the product must not
// ship (US-20 plan decision 5): the test variants under test/fixtures/sections/ enter only this copy's src/sections/.
// node_modules is linked, not copied (a junction on Windows), and dist/ and .astro/ are left out.
import { cp, mkdir, mkdtemp, rm, symlink, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { root } from './build.mjs';

const SKIP = new Set(['node_modules', 'dist', '.astro']);

/** Fixture variants: test/fixtures/sections/<type>/<Variant>.astro. */
export const fixtureSections = path.join(root, 'test', 'fixtures', 'sections');

/**
 * Copies the template to a fresh temp dir and adds the variants named as "<type>/<Variant>", taken from `from`
 * (a library folder: the test variants by default), to its src/sections/. Returns the copy's root.
 */
export async function templateCopy(variants = [], from = fixtureSections) {
  const copy = await mkdtemp(path.join(tmpdir(), 'site-copy-'));
  try {
    await fill(copy, variants, from);
  } catch (error) {
    await removeCopy(copy);
    throw error;
  }
  return copy;
}

async function fill(copy, variants, from) {
  await cp(root, copy, {
    recursive: true,
    filter: (source) => !SKIP.has(path.relative(root, source).split(path.sep)[0] ?? ''),
  });
  await symlink(path.join(root, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
  for (const variant of variants) {
    const [type, name] = variant.split('/');
    await mkdir(path.join(copy, 'src', 'sections', type), { recursive: true });
    await cp(path.join(from, type, `${name}.astro`), path.join(copy, 'src', 'sections', type, `${name}.astro`));
  }
}

/** Removes a copy: the node_modules link first, so removing the copy can never reach the template's node_modules. */
export async function removeCopy(copy) {
  await unlink(path.join(copy, 'node_modules')).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  await rm(copy, { recursive: true, force: true });
}
