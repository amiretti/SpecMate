// The section library's Vite plugin (US-20, ADR-0040 point 3): the virtual module `virtual:specmate/sections` imports the
// variants of the composition (composition.json or SITE_COMPOSITION, scripts/site-env.mjs), found by their path in src/sections/<type>/<Variant>.astro, with no
// registry. A variant the composition names and that has no file fails the build naming it (src/lib/sections.ts). An
// a-medida section of the site (US-25 FR-008), "a-medida/<Nombre>" marked custom: true, resolves the same way to
// src/sections/a-medida/<Nombre>.astro; without the mark the composition fails naming it.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { compositionSource, loadComposition } from '../src/lib/sections.ts';

const ID = 'virtual:specmate/sections';
const RESOLVED = `\0${ID}`;

/** @param {{ root: string, compositionFile: string }} options */
export function sectionsPlugin({ root, compositionFile }) {
  return {
    name: 'specmate-sections',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return undefined;
      return compositionSource(loadComposition(compositionFile), (file) => existsSync(path.join(root, file)));
    },
  };
}
