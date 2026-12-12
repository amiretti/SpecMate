// The section library (US-20, ADR-0040 point 3): a variant is src/sections/<type>/<Variant>.astro and is found by its
// path, with no registry. A composition is the ordered list of variants a page renders, as "<type>/<Variant>"; until
// the option files of E3 exist it comes from the JSON file named by SITE_COMPOSITION (scripts/site-env.mjs); without
// one it is DEFAULT_COMPOSITION (US-23 S4). A composition that names a variant without a file fails the build naming it.
// The ids of a section belong to its type (SECTION_IDS), so a type appears once per composition.
import { readFileSync } from 'node:fs';
import type { Site } from './site.ts';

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

/**
 * The composition without SITE_COMPOSITION (US-23 S4, US-24 S5): the Clasica variant of every type, in page order. A
 * type without confirmed data renders nothing, so a brief without team, prices, gallery or testimonials is unchanged.
 */
export const DEFAULT_COMPOSITION = [
  'hero/Clasica',
  'about/Clasica',
  'team/Clasica',
  'services/Clasica',
  'prices/Clasica',
  'gallery/Clasica',
  'testimonials/Clasica',
  'hours/Clasica',
  'location/Clasica',
  'contact/Clasica',
  'faq/Clasica',
] as const;

/**
 * The id of each type's section (US-23 S4), the same for every variant; the header links to it. The hero's is its h1
 * (the page title); services take the id of each free section of the brief.
 */
export const SECTION_IDS = {
  hero: 'titulo',
  about: 'nosotros',
  team: 'equipo',
  prices: 'precios',
  gallery: 'galeria',
  testimonials: 'testimonios',
  hours: 'horarios',
  location: 'ubicacion',
  contact: 'contacto',
  faq: 'preguntas',
} as const;

/**
 * Whether the brief has the confirmed data a section type shows (US-23 S3; ADR-0035): a variant renders nothing
 * without it, and the header does not link to it. Name, about and one contact channel are required by the brief.
 */
export function hasSection(type: SectionType, site: Site): boolean {
  switch (type) {
    case 'services':
      return site.sections.length > 0;
    case 'hours':
      return site.hours.length > 0;
    case 'location':
      return site.address !== undefined || site.areaServed.length > 0;
    case 'faq':
      return site.faq.length > 0;
    case 'team':
      return site.team.length > 0;
    case 'gallery':
      return site.gallery.length > 0;
    case 'prices':
      return site.prices.length > 0;
    case 'testimonials':
      return site.testimonials.length > 0;
    case 'hero':
    case 'about':
    case 'contact':
      return true;
  }
}

/**
 * The title of the location section (US-23 S3, decision L6; ADR-0035): "Ubicación" only with a confirmed address; with
 * only a service area it is "Zona de atención", with no address, map nor "Cómo llegar".
 */
export const locationTitle = (site: Pick<Site, 'address'>): string =>
  site.address === undefined ? 'Zona de atención' : 'Ubicación';

const NAV_LABELS: Partial<Record<SectionType, (site: Site) => string>> = {
  about: () => 'Nosotros',
  team: () => 'Equipo',
  prices: () => 'Precios',
  gallery: () => 'Galería',
  testimonials: () => 'Testimonios',
  hours: () => 'Horarios',
  location: locationTitle,
  contact: () => 'Contacto',
  faq: () => 'Preguntas frecuentes',
};

/** The header links: one per section of the page that has a label, in the order of the composition. */
export function navLinks(site: Site, types: readonly SectionType[]): { href: string; label: string }[] {
  return types.flatMap((type) => {
    const label = NAV_LABELS[type];
    const id = SECTION_IDS[type as keyof typeof SECTION_IDS];
    return label && id && hasSection(type, site) ? [{ href: `/#${id}`, label: label(site) }] : [];
  });
}

/** Reads a composition: a list of "<type>/<Variant>", one per type. Fails naming the entry that is not one. */
export function parseComposition(value: unknown): Entry[] {
  if (!Array.isArray(value)) throw new Error('composition: must be a list of "<type>/<Variant>"');
  const seen = new Set<string>();
  return value.map((entry, i) => {
    const [type, variant, ...rest] = typeof entry === 'string' ? entry.split('/') : [];
    if (type === undefined || variant === undefined || rest.length > 0 || !isType(type) || !VARIANT_NAME.test(variant))
      throw new Error(
        `composition[${i}]: ${JSON.stringify(entry)} is not "<type>/<Variant>" with a type of ${SECTION_TYPES.join(', ')}`,
      );
    if (seen.has(type))
      throw new Error(`composition[${i}]: ${JSON.stringify(entry)} repeats the type "${type}" (one variant per type)`);
    seen.add(type);
    return { key: `${type}/${variant}`, type, variant };
  });
}

/** The composition in `file`, or the default one when no file is given. */
export function loadComposition(file: string): Entry[] {
  if (file === '') return parseComposition(DEFAULT_COMPOSITION);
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
