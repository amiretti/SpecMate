// Build inputs read from the environment (astro.config.mjs): SITE_DATA picks the site's relevamiento.json (by
// default the one at the repo root, US-14 FR-001), SITE_COMPOSITION another composition than the repo's
// composition.json (US-20, US-25 FR-002), SITE_OUT the output dir. Used to build the example variants
// and the test fixtures from the same code (scripts/build-variants.mjs). Kept apart from the config so the
// type-checked config needs no Node type definitions.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Root of the site repo: logo paths in the brief resolve against it. */
export const root = fileURLToPath(new URL('../', import.meta.url));

/** Absolute path of the relevamiento.json the site is built from. */
export const dataFile = path.resolve(root, process.env.SITE_DATA ?? 'relevamiento.json');

/** The site's composition, versioned at the repo root and written by `specmate compose` (US-25 FR-002). */
const repoComposition = path.join(root, 'composition.json');

/**
 * Absolute path of the composition the page renders: SITE_COMPOSITION (tests and variants), else the repo's
 * composition.json, else '' (DEFAULT_COMPOSITION, src/lib/sections.ts).
 */
export const compositionFile = process.env.SITE_COMPOSITION
  ? path.resolve(root, process.env.SITE_COMPOSITION)
  : existsSync(repoComposition)
    ? repoComposition
    : '';

/** Output directory: SITE_OUT (absolute) or ./dist. */
export const outDir = process.env.SITE_OUT ? path.resolve(root, process.env.SITE_OUT) : './dist';
