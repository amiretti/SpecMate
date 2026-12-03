// The section library (US-20, ADR-0040 point 3): a variant is src/sections/<type>/<Variant>.astro and is found by its
// path, with no registry. A composition is the ordered list of variants a page renders, as "<type>/<Variant>"; until
// the option files of E3 exist it comes from the JSON file named by SITE_COMPOSITION (scripts/site-env.mjs). A
// composition that names a variant without a file fails the build naming it.
import { readFileSync } from 'node:fs';

/** The section types: the ids of the relevamiento's section step (packages/cli/src/domain/sections.ts). */
export const SECTION_TYPES = [
  'hero',
  'services',
  'about',
  'team',
  'gallery',
  'prices',
  'hours',
  'location',
  'testimonials',
  'faq',
  'contact',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** A variant name: a component name, a capital and then letters or digits. */
export const VARIANT_NAME = /^[A-Z][A-Za-z0-9]*$/;

export interface Entry {
  key: string;
  type: SectionType;
  variant: string;
}

const isType = (value: string): value is SectionType => (SECTION_TYPES as readonly string[]).includes(value);

/** Reads a composition: a list of "<type>/<Variant>". Fails naming the entry that is not one. */
export function parseComposition(value: unknown): Entry[] {
  if (!Array.isArray(value)) throw new Error('composition: must be a list of "<type>/<Variant>"');
  return value.map((entry, i) => {
    const [type, variant, ...rest] = typeof entry === 'string' ? entry.split('/') : [];
    if (type === undefined || variant === undefined || rest.length > 0 || !isType(type) || !VARIANT_NAME.test(variant))
      throw new Error(
        `composition[${i}]: ${JSON.stringify(entry)} is not "<type>/<Variant>" with a type of ${SECTION_TYPES.join(', ')}`,
      );
    return { key: `${type}/${variant}`, type, variant };
  });
}

/** The composition in `file`, or an empty one when no file is given. */
export function loadComposition(file: string): Entry[] {
  if (file === '') return [];
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(`composition: cannot read ${file}: ${(error as Error).message}`);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`composition: ${file} is not JSON: ${(error as Error).message}`);
  }
  return parseComposition(value);
}

/** Where a variant lives, relative to the site root. */
export const variantFile = ({ type, variant }: Entry): string => `src/sections/${type}/${variant}.astro`;

/**
 * The source of the module that hands the page its sections, in order: it imports only the variants the composition
 * names, so an unused one never reaches the page nor ships its styles (an eager or lazy import.meta.glob would ship
 * them all). `exists` tells whether a file, relative to the site root, is there; a missing one fails naming it.
 */
export function compositionSource(entries: readonly Entry[], exists: (file: string) => boolean): string {
  const lines = entries.map((entry, i) => {
    if (!exists(variantFile(entry))) throw new Error(`section variant "${entry.key}" does not exist in src/sections/`);
    return `import S${i} from ${JSON.stringify(`/${variantFile(entry)}`)};`;
  });
  const list = entries.map((entry, i) => `[${JSON.stringify(entry.key)}, S${i}]`).join(', ');
  return [...lines, `export default [${list}];`, ''].join('\n');
}
