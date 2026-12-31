// The rhythm of a page (US-27 FR-004, FR-005; plan decisions 2 and 3; data-model.md): each variant says how it is laid
// out and how big it speaks, and the ground under each section is computed from the composition alone. The cover is the
// only `display` section, and no two sections in a row share layout, ground and scale, whatever the composition.
// Sections.astro writes the result on the container of each section and global.css gives each ground its colors.

export const LAYOUTS = ['stack', 'split', 'grid', 'list', 'feature'] as const;
export const SCALES = ['display', 'large', 'regular'] as const;
export const GROUNDS = ['base', 'tint', 'inverse'] as const;
export type Layout = (typeof LAYOUTS)[number];
export type Scale = (typeof SCALES)[number];
export type Ground = (typeof GROUNDS)[number];

export interface Row {
  layout: Layout;
  scale: Scale;
  /** Only for a variant that cannot sit on any other: a cover, one that paints its own band or tinted cards, or a strip wider than its ground. */
  ground?: Ground;
  /** For a variant that looks best on one, and takes another when its neighbours have it. */
  likes?: Ground;
}
export interface Beat extends Row {
  ground: Ground;
}

/** One row per variant of the library (test/rhythm.test.mjs requires them all). */
export const RHYTHM: Readonly<Record<string, Row>> = {
  'hero/Banda': { layout: 'split', scale: 'display', ground: 'base' },
  'hero/Centrada': { layout: 'stack', scale: 'display', ground: 'base' },
  'hero/Clasica': { layout: 'split', scale: 'display', ground: 'base' },
  'services/Clasica': { layout: 'stack', scale: 'large' },
  'services/Iluminada': { layout: 'stack', scale: 'large', likes: 'inverse' },
  'services/Lateral': { layout: 'split', scale: 'large' },
  'services/Tarjetas': { layout: 'grid', scale: 'large' },
  'about/Clasica': { layout: 'stack', scale: 'regular' },
  'about/Columnas': { layout: 'split', scale: 'large' },
  'about/Tarjeta': { layout: 'stack', scale: 'regular', ground: 'base' },
  'team/Circulos': { layout: 'list', scale: 'regular' },
  'team/Clasica': { layout: 'grid', scale: 'regular' },
  'team/Directorio': { layout: 'list', scale: 'regular' },
  'team/Escena': { layout: 'feature', scale: 'large', likes: 'inverse' },
  'team/Letras': { layout: 'feature', scale: 'large', likes: 'base' },
  'gallery/Cinta': { layout: 'feature', scale: 'large', ground: 'base' },
  'gallery/Clasica': { layout: 'grid', scale: 'large' },
  'gallery/Escena': { layout: 'feature', scale: 'large', likes: 'inverse' },
  'gallery/Mosaico': { layout: 'grid', scale: 'large' },
  'prices/Carta': { layout: 'list', scale: 'large', ground: 'base' },
  'prices/Clasica': { layout: 'list', scale: 'large' },
  'prices/Tarjetas': { layout: 'grid', scale: 'large' },
  'hours/Clasica': { layout: 'list', scale: 'regular' },
  'hours/Franja': { layout: 'split', scale: 'regular', ground: 'inverse' },
  'hours/Tarjetas': { layout: 'grid', scale: 'regular', ground: 'base' },
  'location/Clasica': { layout: 'stack', scale: 'regular' },
  'location/Lateral': { layout: 'split', scale: 'regular' },
  'location/Panel': { layout: 'feature', scale: 'regular', ground: 'base' },
  'testimonials/Apilados': { layout: 'feature', scale: 'large', likes: 'base' },
  'testimonials/Carrusel': { layout: 'grid', scale: 'large', likes: 'base' },
  'testimonials/Clasica': { layout: 'list', scale: 'regular' },
  'testimonials/Destacado': { layout: 'feature', scale: 'large' },
  'testimonials/Tarjetas': { layout: 'grid', scale: 'large', ground: 'base' },
  'faq/Acordeon': { layout: 'list', scale: 'regular' },
  'faq/Clasica': { layout: 'stack', scale: 'regular' },
  'faq/Columnas': { layout: 'grid', scale: 'regular' },
  'contact/Banda': { layout: 'feature', scale: 'large', ground: 'inverse' },
  'contact/Clasica': { layout: 'stack', scale: 'large' },
  'contact/Filas': { layout: 'split', scale: 'large' },
};

/** Ubicación over the map of the place (ADR-0043), in any variant: streets and card take the colors of the page's own ground. */
const WITH_MAP: Row = { layout: 'feature', scale: 'regular', ground: 'base' };

/** An a-medida section, and a library variant that has no row yet, is a regular stack; a cover is always the cover. */
const rowOf = (key: string, map: boolean): Row =>
  (map && key.startsWith('location/') ? WITH_MAP : RHYTHM[key]) ??
  (key.startsWith('hero/')
    ? { layout: 'stack', scale: 'display', ground: 'base' }
    : { layout: 'stack', scale: 'regular' });

/** After the cover, a dark section closes the opening; from there on the page is light, with one tinted and one dark in five. */
const AFTER = ['base', 'tint', 'base', 'inverse', 'base'] as const;
const preferred = (position: number): Ground =>
  position === 0 ? 'inverse' : (AFTER[(position - 1) % AFTER.length] ?? 'base');

/** Two neighbours that would read as one: the same in everything, or two dark bands stuck together. */
const clash = (a: Row | undefined, b: Row): boolean =>
  a !== undefined &&
  a.ground === b.ground &&
  (b.ground === 'inverse' || (a.layout === b.layout && a.scale === b.scale));

/**
 * The rhythm of the sections of a page, in order. A free section takes the ground of its position, or the next one that
 * tells it apart from the section before and from a fixed one after: each neighbour rules out one ground of the three
 * at most, so there is always one left. `map`: the site has a map, which only changes Ubicación.
 */
export function rhythm(keys: readonly string[], { map = false }: { map?: boolean } = {}): Beat[] {
  const rows = keys.map((key) => rowOf(key, map));
  const beats: Beat[] = [];
  let position = 0;
  for (const [i, row] of rows.entries()) {
    const free = (ground: Ground): boolean =>
      !clash(beats[i - 1], { ...row, ground }) && !(rows[i + 1]?.ground && clash(rows[i + 1], { ...row, ground }));
    const ground =
      row.ground ?? [...(row.likes ? [row.likes] : []), preferred(position), ...GROUNDS].find(free) ?? 'base';
    beats.push({ ...row, ground });
    if (row.scale !== 'display') position += 1;
  }
  return beats;
}

/** The variants that tie an animation to the scroll, besides the cover, whose drawing turns (FR-007). */
const SCENES: ReadonlySet<string> = new Set([
  'gallery/Cinta',
  'gallery/Escena',
  'services/Iluminada',
  'team/Escena',
  'team/Letras',
  'testimonials/Apilados',
]);

/**
 * Which sections of a page move with the scroll, in order (US-27 FR-007): never two in a row. The cover gives way to
 * the section after it. A scene cannot (its scoped styles do not see their container), so two of them together fail the
 * build, naming both.
 */
export function scrolls(keys: readonly string[]): boolean[] {
  const scene = keys.map((key) => SCENES.has(key));
  const at = scene.findIndex((moves, i) => moves && scene[i + 1]);
  if (at >= 0)
    throw new Error(
      `${keys[at]} and ${keys[at + 1]} both move with the scroll and are next to each other: choose another variant for one of them, or put a section between them`,
    );
  return keys.map((key, i) => scene[i] || (key.startsWith('hero/') && !scene[i + 1]));
}
