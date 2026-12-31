// The section library's Vite plugin (US-20, ADR-0040 point 3): the virtual module `virtual:specmate/sections` imports the
// variants of the composition (composition.json or SITE_COMPOSITION, scripts/site-env.mjs), found by their path in src/sections/<type>/<Variant>.astro, with no
// registry. A variant the composition names and that has no file fails the build naming it (src/lib/sections.ts). An
// a-medida section of the site (US-25 FR-008), "a-medida/<Nombre>" marked custom: true, resolves the same way to
// src/sections/a-medida/<Nombre>.astro; without the mark the composition fails naming it. The library's variants are held
// to its style rules by the template's own tests; an a-medida section is written for one site, so the build holds it to
// them, naming file and line (FR-009).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  compositionSource,
  DRAWINGS,
  drawingFile,
  loadComposition,
  loadDrawing,
  variantFile,
} from '../src/lib/sections.ts';
import { customFindings } from '../test/lib/section-rules.mjs';

const ID = 'virtual:specmate/sections';
const RESOLVED = `\0${ID}`;

/** @param {{ root: string, compositionFile: string }} options */
export function sectionsPlugin({ root, compositionFile }) {
  return {
    name: 'specmate-sections',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return undefined;
      const entries = loadComposition(compositionFile);
      const drawing = loadDrawing(compositionFile);
      if (drawing !== undefined && !existsSync(path.join(root, drawingFile(drawing))))
        throw new Error(`composition.json: drawing "${drawing}" does not exist in ${DRAWINGS}`);
      const source = compositionSource(entries, (file) => existsSync(path.join(root, file)));
      const broken = entries
        .filter((entry) => entry.custom)
        .flatMap((entry) =>
          customFindings(`${entry.key}.astro`, readFileSync(path.join(root, variantFile(entry)), 'utf8'), true),
        );
      if (broken.length > 0)
        throw new Error(
          `a-medida section breaks the library rules:\n${broken.map((f) => `${f.file}:${f.line} ${f.rule}`).join('\n')}`,
        );
      return source;
    },
  };
}
