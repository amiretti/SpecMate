// The section library (US-20, ADR-0040 point 3): a variant is src/sections/<type>/<Variant>.astro and is found by its
// path, with no registry. A composition is the ordered list of variants a page renders, as "<type>/<Variant>". It
// comes from composition.json at the root of the site repo (US-25 FR-002), written by `specmate compose` as
// { "$schemaVersion": 1, "sections": [{ key, reason, custom? }] }; SITE_COMPOSITION overrides it with another file,
// which may also be a bare list of keys (tests and variants; scripts/site-env.mjs). Without either it is
// DEFAULT_COMPOSITION (US-23 S4). A composition that names a variant without a file fails the build naming it.
// The ids of a section belong to its type (SECTION_IDS), so a type appears once per composition. What the library does
// not have is an a-medida section (US-25 FR-008): src/sections/a-medida/<Nombre>.astro, marked custom: true.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { COMPONENT_NAME, type Site } from './site.ts';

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
export const VARIANT_NAME = COMPONENT_NAME;

/**
 * The folder of a site's a-medida sections (US-25 FR-008; ADR-0032 point 5): what the library does not have, written
 * for one site as src/sections/a-medida/<Nombre>.astro, keyed "a-medida/<Nombre>" and marked custom: true in the
 * composition. It is not a section type: it has no id of its own in SECTION_IDS and no header link.
 */
export const CUSTOM_TYPE = 'a-medida';

/** A library variant of the composition. */
export interface LibraryEntry {
  key: string;
  type: SectionType;
  variant: string;
}

/** An a-medida section of the composition; `variant` is its name, the key of its content in brief.custom. */
export interface CustomEntry {
  key: string;
  type: typeof CUSTOM_TYPE;
  variant: string;
  custom: true;
}

export type Entry = LibraryEntry | CustomEntry;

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
 * Whether an entry of the composition renders something: a library section with its data, or an a-medida one with its
 * content. Sections.astro leaves out the rest, so the rhythm (US-27) is that of the sections the page shows.
 */
export const isShown = (entry: Entry, site: Site): boolean =>
  entry.type === CUSTOM_TYPE ? site.custom[entry.variant] !== undefined : hasSection(entry.type, site);

/**
 * The title of the location section (US-23 S3, decision L6; ADR-0035): "Ubicación" only with a confirmed address; with
 * only a service area it is "Zona de atención", with no address, map nor "Cómo llegar".
 */
export const locationTitle = (site: Pick<Site, 'address'>): string =>
  site.address === undefined ? 'Zona de atención' : 'Ubicación';

const NAV_LABELS: Partial<Record<SectionType, (site: Site) => string>> = {
  services: () => 'Servicios',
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

/** Where the phone menu goes to reach a section and close itself (src/chrome/header/Sticky.astro, Sections.astro). */
export const closingId = (id: string): string => `ir-${id}`;
export const closingHref = (href: string): string => href.replace('#', '#ir-');

/**
 * The header links: one per section of the page that has a label, in the order of the composition. "Servicios" goes to
 * the first free section of the brief, the only one whose id is not of its type (US-27 FR-010).
 */
export function navLinks(site: Site, types: readonly SectionType[]): { href: string; label: string }[] {
  return types.flatMap((type) => {
    const label = NAV_LABELS[type];
    const id = type === 'services' ? site.sections[0]?.id : SECTION_IDS[type];
    return label && id && hasSection(type, site) ? [{ href: `/#${id}`, label: label(site) }] : [];
  });
}

/** The reason of a composition entry: from 1 to 200 visible characters (graphemes of the trimmed text). */
export const REASON_MAX = 200;
const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });
export const visibleLength = (text: string): number => [...graphemes.segment(text.trim())].length;

/**
 * Control, bidi and invisible characters: the same set the CLI refuses in a reason (packages/cli/src/domain/
 * text-safety.ts), so a hand-edited composition.json cannot carry what `specmate compose` would reject.
 */
const isHidden = (code: number): boolean =>
  code < 0x20 ||
  (code >= 0x7f && code <= 0x9f) ||
  code === 0x061c ||
  (code >= 0x200b && code <= 0x200f) ||
  (code >= 0x2028 && code <= 0x202e) ||
  code === 0x2060 ||
  (code >= 0x2066 && code <= 0x2069) ||
  code === 0xfeff;
export const hasHidden = (text: string): boolean => [...text].some((ch) => isHidden(ch.codePointAt(0) ?? 0));

const ENTRY_KEYS = new Set(['key', 'reason', 'custom']);
const LIST_ENTRY_KEYS = new Set(['key', 'custom']);
const FILE_KEYS = new Set(['$schemaVersion', 'sections', 'drawing']);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads a composition, one variant per type and any a-medida sections, one per name: a list (SITE_COMPOSITION of tests
 * and variants) of "<type>/<Variant>" and of { "key": "a-medida/<Nombre>", "custom": true }, or the file form of
 * composition.json (US-25 data-model.md). Fails naming the entry that is not valid, an a-medida section without the
 * mark custom: true included; errors of the file form start with `name`, the file that holds it.
 */
export function parseComposition(value: unknown, name = 'composition.json'): Entry[] {
  if (isObject(value)) return parseCompositionFile(value, name);
  if (!Array.isArray(value)) throw new Error('composition: must be a list of "<type>/<Variant>"');
  const seen = new Set<string>();
  return value.map((item, i) => {
    const at = `composition[${i}]`;
    if (!isObject(item)) return checkMark(parseKey(item, at, seen), undefined, at);
    const extra = Object.keys(item).find((k) => !LIST_ENTRY_KEYS.has(k));
    if (extra !== undefined) throw new Error(`${at}: unknown key ${JSON.stringify(extra)}`);
    return checkMark(parseKey(item.key, `${at}.key`, seen), item, `${at}.custom`);
  });
}

/**
 * The mark of an entry (US-25 FR-008, FR-009): `custom` is exactly true on an a-medida section and absent on a library
 * variant. `holder` is the object of the entry (none for a bare key of the list form).
 */
function checkMark(entry: Entry, holder: Record<string, unknown> | undefined, at: string): Entry {
  if (entry.type === CUSTOM_TYPE) {
    if (holder?.custom !== true)
      throw new Error(`${at}: ${JSON.stringify(entry.key)} is an a-medida section and needs "custom": true`);
  } else if (holder !== undefined && 'custom' in holder) {
    throw new Error(`${at}: ${JSON.stringify(entry.key)} is a library variant, not "${CUSTOM_TYPE}/<Nombre>"`);
  }
  return entry;
}

function parseKey(key: unknown, at: string, seen: Set<string>): Entry {
  if (typeof key === 'string' && (key === CUSTOM_TYPE || key.startsWith(`${CUSTOM_TYPE}/`))) {
    const [, name, ...rest] = key.split('/');
    if (name === undefined || rest.length > 0 || !VARIANT_NAME.test(name))
      throw new Error(`${at}: ${JSON.stringify(key)} is not "${CUSTOM_TYPE}/<Nombre>" with a component name`);
    if (seen.has(key)) throw new Error(`${at}: ${JSON.stringify(key)} repeats the a-medida section "${name}"`);
    seen.add(key);
    return { key, type: CUSTOM_TYPE, variant: name, custom: true };
  }
  const [type, variant, ...rest] = typeof key === 'string' ? key.split('/') : [];
  if (type === undefined || variant === undefined || rest.length > 0 || !isType(type) || !VARIANT_NAME.test(variant))
    throw new Error(
      `${at}: ${JSON.stringify(key)} is not "<type>/<Variant>" with a type of ${SECTION_TYPES.join(', ')}`,
    );
  if (seen.has(type))
    throw new Error(`${at}: ${JSON.stringify(key)} repeats the type "${type}" (one variant per type)`);
  seen.add(type);
  return { key: `${type}/${variant}`, type, variant };
}

/** The name of a drawing: the category of the trade, never a path. */
const DRAWING_NAME = /^[a-z][a-z0-9-]*$/;

/**
 * The drawing of the trade the composition names (US-27, data-model.md): a file of src/assets/drawings/, shown when
 * the client confirmed no cover photo. A design choice, like a variant, not a datum of the client. Undefined without it.
 */
export function parseDrawing(value: unknown, name = 'composition.json'): string | undefined {
  if (!isObject(value) || value.drawing === undefined) return undefined;
  if (typeof value.drawing !== 'string' || !DRAWING_NAME.test(value.drawing))
    throw new Error(`${name}: drawing must be the name of a file of ${DRAWINGS}, without its extension`);
  return value.drawing;
}

export const DRAWINGS = 'src/assets/drawings/';
export const drawingFile = (drawing: string): string => `${DRAWINGS}${drawing}.svg`;

function parseCompositionFile(value: Record<string, unknown>, name: string): Entry[] {
  const unknownKey = Object.keys(value).find((k) => !FILE_KEYS.has(k));
  if (unknownKey !== undefined) throw new Error(`${name}: unknown key ${JSON.stringify(unknownKey)}`);
  if (value.$schemaVersion !== 1) throw new Error(`${name}: $schemaVersion must be 1`);
  parseDrawing(value, name);
  if (!Array.isArray(value.sections)) throw new Error(`${name}: sections must be a list`);
  const seen = new Set<string>();
  return value.sections.map((entry, i) => {
    const at = `${name}: sections[${i}]`;
    if (!isObject(entry)) throw new Error(`${at} must be an object`);
    const extra = Object.keys(entry).find((k) => !ENTRY_KEYS.has(k));
    if (extra !== undefined) throw new Error(`${at}: unknown key ${JSON.stringify(extra)}`);
    const parsed = parseKey(entry.key, `${at}.key`, seen);
    if (typeof entry.reason !== 'string') throw new Error(`${at}.reason must be a text`);
    const length = visibleLength(entry.reason);
    if (length < 1 || length > REASON_MAX)
      throw new Error(`${at}.reason has ${length} visible characters (from 1 to ${REASON_MAX})`);
    if (!entry.reason.isWellFormed() || hasHidden(entry.reason))
      throw new Error(`${at}.reason has a control, bidi or invisible character`);
    return checkMark(parsed, entry, `${at}.custom`);
  });
}

/**
 * The content of the a-medida sections against the composition (US-25 FR-008): a key of brief.custom (`site.custom`,
 * the confirmed ones) that names no a-medida section of the composition fails naming it. Base.astro runs it on every
 * build, where it has both. An a-medida section without content renders nothing.
 */
export function checkCustomContent(site: Pick<Site, 'custom'>, entries: readonly Entry[]): void {
  const names = new Set(entries.flatMap((entry) => (entry.type === CUSTOM_TYPE ? [entry.variant] : [])));
  const stray = Object.keys(site.custom).find((name) => !names.has(name));
  if (stray !== undefined)
    throw new Error(`brief.custom.${stray}: the composition has no a-medida section "${CUSTOM_TYPE}/${stray}"`);
}

/**
 * The list form of a key of the virtual module (Base.astro): an a-medida key carries its mark again, which the
 * plugin already required when it read the composition.
 */
export const listEntry = (key: string): string | { key: string; custom: true } =>
  key.startsWith(`${CUSTOM_TYPE}/`) ? { key, custom: true } : key;

/** The composition in `file`, or the default one when no file is given. */
export function loadComposition(file: string): Entry[] {
  return parseComposition(...readComposition(file));
}

/** The drawing of the composition file, or undefined. */
export const loadDrawing = (file: string): string | undefined => parseDrawing(...readComposition(file));

function readComposition(file: string): [value: unknown, name?: string] {
  if (file === '') return [DEFAULT_COMPOSITION];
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
  return [value, path.basename(file)];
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
