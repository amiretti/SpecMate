// The variant where the confirmed content of a section shines (US-27 FR-007, T015 to T017), for the base composition of
// `specmate compose`: a table over how much there is and how long it is, without a model. Some variants move with the
// scroll of the page (scenes): a page has at most MAX_SCENES, never two in a row, and the sections left without one take
// the still variant. Resources, not rules: with little content the base stays, and Harvi may change any of them.
import type { SectionType } from './sections.ts';

export interface Pick {
  variant: string;
  reason: string;
}
interface Option extends Pick {
  /** It moves with the scroll of the page: the same list as SCENES in the template's src/lib/rhythm.ts (a test compares them). */
  moves?: true;
}
export type Picks = Partial<Record<SectionType, Pick>>;

export const MAX_SCENES = 3;
/** Who gets a scene first when not all can: people and photos before words. */
const FIRST: readonly SectionType[] = ['team', 'gallery', 'testimonials', 'services'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (brief: Record<string, unknown>, key: string): Record<string, unknown>[] => {
  const value = brief[key];
  return Array.isArray(value) ? value.filter(isRecord) : [];
};
const lengthOf = (value: unknown): number => [...String(value ?? '')].length;

/** From 2 to 6: each person, or each testimonial, takes a screen. */
const fitsScreens = (n: number): boolean => n >= 2 && n <= 6;
/** The longest testimonial that fits a panel, and its context, as canPile in the template's src/lib/quotes.ts. */
const QUOTE_MAX = 150;
const CONTEXT_MAX = 60;
/** What is said of a person fits their screen, where nobody could scroll to the rest: sceneOf in src/lib/team.ts. */
const wordsFit = (member: Record<string, unknown>): boolean =>
  Math.ceil(lengthOf(member.role) / 22) + Math.ceil(lengthOf(member.bio) / 26) <= 8;
/** The services that fit a page as large lines, and the longest one. */
const LINES = { min: 3, max: 8, length: 48 };

/** What suits each section, the best first. */
const OPTIONS: Partial<Record<SectionType, (brief: Record<string, unknown>) => Option[]>> = {
  team: (brief) => {
    const team = listOf(brief, 'team');
    if (!fitsScreens(team.length) || !team.every(wordsFit)) return [];
    return team.every((member) => member.photo !== undefined)
      ? [{ variant: 'Escena', reason: 'todo el equipo tiene foto', moves: true }]
      : [{ variant: 'Letras', reason: 'falta la foto de alguien del equipo', moves: true }];
  },
  gallery: (brief) =>
    listOf(brief, 'gallery').length >= 3
      ? [{ variant: 'Escena', reason: 'hay 3 fotos o más: la primera se abre a toda la página', moves: true }]
      : [],
  testimonials: (brief) => {
    const quotes = listOf(brief, 'testimonials');
    if (quotes.length < 2) return [];
    const strip: Option = { variant: 'Carrusel', reason: 'varios testimonios, de a uno' };
    return fitsScreens(quotes.length) &&
      quotes.every((quote) => lengthOf(quote.text) <= QUOTE_MAX && lengthOf(quote.context) <= CONTEXT_MAX)
      ? [{ variant: 'Apilados', reason: 'pocos testimonios y cortos: se leen de a uno', moves: true }, strip]
      : [strip];
  },
  services: (brief) => {
    const lists = listOf(brief, 'sections').flatMap((section) => (Array.isArray(section.items) ? [section.items] : []));
    const lines =
      lists.length > 0 &&
      lists.every(
        (items) =>
          items.length >= LINES.min && items.length <= LINES.max && items.every((i) => lengthOf(i) <= LINES.length),
      );
    return lines
      ? [{ variant: 'Iluminada', reason: 'pocos servicios y cortos: cada uno es una línea', moves: true }]
      : [];
  },
  prices: () => [{ variant: 'Tarjetas', reason: 'los precios a la vista, para comparar' }],
};

/** The variant of each section of the page that has one better than the base. */
export const pickVariants = (
  brief: Record<string, unknown>,
  /** The sections of the page, in order. */
  types: readonly SectionType[],
  available: Readonly<Partial<Record<string, readonly string[]>>>,
): Picks => {
  const picks: Picks = {};
  const moving = new Set<number>();
  const turn = (type: SectionType) => (FIRST.includes(type) ? FIRST.indexOf(type) : FIRST.length);
  for (const type of [...types].sort((a, b) => turn(a) - turn(b))) {
    const at = types.indexOf(type);
    const room = moving.size < MAX_SCENES && !moving.has(at - 1) && !moving.has(at + 1);
    const option = OPTIONS[type]?.(brief).find((o) => available[type]?.includes(o.variant) && (!o.moves || room));
    if (!option) continue;
    if (option.moves) moving.add(at);
    picks[type] = { variant: option.variant, reason: option.reason };
  }
  return picks;
};
