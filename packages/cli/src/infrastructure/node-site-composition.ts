// SiteComposition over a client site (US-25 FR-001 to FR-003): the variants are the <type>/<Variant>.astro files of
// its src/sections/ (names only, links skipped), which sections have data comes from its own src/lib/site.ts and
// src/lib/sections.ts (as node-site-brief.ts loads the schema), and composition.json is replaced atomically, never
// through a link. The site repo is Harvi's, reviewed by `security`.
import { randomBytes } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { lstat, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SiteComposition } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';

const FILE = 'composition.json';
const CUSTOM_KEY = /^a-medida\/([A-Z][A-Za-z0-9]*)$/;
const DRAWING_FILE = /^([a-z][a-z0-9-]*)\.svg$/;
const VARIANT_FILE = /^([A-Z][A-Za-z0-9]*)\.astro$/;

async function load(file: string): Promise<Record<string, unknown>> {
  try {
    return await import(pathToFileURL(file).href);
  } catch (error) {
    throw new SpecmateError(`cannot load ${file}: ${(error as Error).message}`);
  }
}

export const nodeSiteComposition: SiteComposition = {
  file: (siteDir) => path.join(siteDir, FILE),

  async variants(siteDir) {
    const dir = path.join(siteDir, 'src', 'sections');
    const result: Record<string, string[]> = {};
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      throw new SpecmateError(
        `the site has no section library in ${dir} (${(error as NodeJS.ErrnoException).code ?? (error as Error).message}): update it from templates/site`,
      );
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      result[entry.name] = (await readdir(path.join(dir, entry.name), { withFileTypes: true }))
        .filter((file) => file.isFile())
        .flatMap((file) => VARIANT_FILE.exec(file.name)?.[1] ?? [])
        .sort();
    }
    return result;
  },

  async drawings(siteDir) {
    let entries: Dirent[];
    try {
      entries = await readdir(path.join(siteDir, 'src', 'assets', 'drawings'), { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    return entries.filter((file) => file.isFile()).flatMap((file) => DRAWING_FILE.exec(file.name)?.[1] ?? []);
  },

  async typesWithData(siteDir, relevamiento) {
    const lib = path.join(siteDir, 'src', 'lib');
    const { parseRelevamiento } = await load(path.join(lib, 'site.ts'));
    const { SECTION_TYPES, hasSection } = await load(path.join(lib, 'sections.ts'));
    if (typeof parseRelevamiento !== 'function' || typeof hasSection !== 'function' || !Array.isArray(SECTION_TYPES))
      throw new SpecmateError(`${lib} does not export parseRelevamiento, hasSection and SECTION_TYPES: update it`);
    let site: unknown;
    try {
      site = parseRelevamiento(relevamiento, { root: siteDir });
    } catch (error) {
      throw new SpecmateError(`the brief does not pass the site schema: ${(error as Error).message}`);
    }
    return (SECTION_TYPES as string[]).filter((type) => hasSection(type, site) === true);
  },

  async scrollProblem(siteDir, keys) {
    const file = path.join(siteDir, 'src', 'lib', 'rhythm.ts');
    // A site made before the rule has no file to ask.
    if (!(await lstat(file).catch(() => undefined))) return undefined;
    const { scrolls } = await load(file);
    if (typeof scrolls !== 'function') return undefined;
    try {
      scrolls(keys);
      return undefined;
    } catch (error) {
      return (error as Error).message;
    }
  },

  async customSections(siteDir) {
    const file = path.join(siteDir, FILE);
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw new SpecmateError(`cannot read ${file}: ${(error as Error).message}`);
    }
    let sections: unknown;
    try {
      sections = (JSON.parse(text) as { sections?: unknown } | null)?.sections;
    } catch (error) {
      throw new SpecmateError(`${file} is not JSON (${(error as Error).message}): run specmate compose confirm`);
    }
    if (!Array.isArray(sections))
      throw new SpecmateError(`${file} has no list of sections: run specmate compose confirm`);
    return sections.flatMap((entry) => CUSTOM_KEY.exec(String(entry?.key))?.[1] ?? []);
  },

  async write(siteDir, composition) {
    const file = path.join(siteDir, FILE);
    const current = await lstat(file).catch(() => undefined);
    if (current !== undefined && !current.isFile())
      throw new SpecmateError(`${file} is not a regular file (a link or a folder): remove it and run confirm again`);
    const temp = path.join(siteDir, `.${FILE}.tmp-${randomBytes(6).toString('hex')}`);
    try {
      await writeFile(temp, `${JSON.stringify(composition, null, 2)}\n`, { flag: 'wx' });
      await rename(temp, file);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  },
};
