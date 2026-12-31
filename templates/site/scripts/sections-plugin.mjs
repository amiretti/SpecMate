// The section library's Vite plugin (US-20, ADR-0040 point 3): the virtual module `virtual:specmate/sections` imports the
// variants of the composition (composition.json or SITE_COMPOSITION, scripts/site-env.mjs), found by their path in src/sections/<type>/<Variant>.astro, with no
// registry. A variant the composition names and that has no file fails the build naming it (src/lib/sections.ts). An
// a-medida section of the site (US-25 FR-008), "a-medida/<Nombre>" marked custom: true, resolves the same way to
// src/sections/a-medida/<Nombre>.astro; without the mark the composition fails naming it. The library's variants are held
// to its style rules by the template's own tests; an a-medida section is written for one site, so the build holds it to
// them, naming file and line (FR-009).
// US-27: `virtual:specmate/drawing` is the drawing of the trade the composition names, checked before it goes inline into
// the page (src/lib/drawings.ts), or undefined; `virtual:specmate/fonts` imports the heading font of the template only for
// a site whose tokens name Arial Black.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readDrawing } from '../src/lib/drawings.ts';
import { compositionSource, drawingFile, loadComposition, loadDrawing, variantFile } from '../src/lib/sections.ts';
import { namesArialBlack } from '../src/lib/tokens.ts';
import { customFindings } from '../test/lib/section-rules.mjs';

const SECTIONS = 'virtual:specmate/sections';
const DRAWING = 'virtual:specmate/drawing';
const FONTS = 'virtual:specmate/fonts';
const IDS = [SECTIONS, DRAWING, FONTS];
const HEADING_FONT = '@fontsource/archivo-black/latin-400.css';

/** @param {{ root: string, compositionFile: string }} options */
export function sectionsPlugin({ root, compositionFile }) {
  /** The name of the drawing, already checked, or undefined. */
  const checkedDrawing = () => {
    const drawing = loadDrawing(compositionFile);
    if (drawing !== undefined) readDrawing(root, drawing);
    return drawing;
  };
  const drawingSource = () => {
    const drawing = checkedDrawing();
    if (drawing === undefined) return 'export default undefined;\n';
    return `import Drawing from ${JSON.stringify(`/${drawingFile(drawing)}`)};\nexport default Drawing;\n`;
  };
  const fontsSource = () => {
    const tokens = JSON.parse(readFileSync(path.join(root, 'src', 'data', 'tokens.json'), 'utf8'));
    return namesArialBlack(String(tokens?.font?.familyHeading))
      ? `import ${JSON.stringify(HEADING_FONT)};\n`
      : 'export {};\n';
  };
  return {
    name: 'specmate-sections',
    resolveId: (id) => (IDS.includes(id) ? `\0${id}` : undefined),
    load(id) {
      if (id === `\0${DRAWING}`) return drawingSource();
      if (id === `\0${FONTS}`) return fontsSource();
      if (id !== `\0${SECTIONS}`) return undefined;
      const entries = loadComposition(compositionFile);
      checkedDrawing();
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
    // Astro also emits the file of an SVG it renders inline: no page links to it, so it is not published.
    generateBundle(_, bundle) {
      const drawing = loadDrawing(compositionFile);
      if (drawing === undefined) return;
      for (const [name, file] of Object.entries(bundle))
        if (file.type === 'asset' && file.names.includes(path.basename(drawingFile(drawing)))) delete bundle[name];
    },
  };
}
