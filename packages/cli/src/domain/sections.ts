// Step 6 of the relevamiento: the sections of the site (US-18, ADR-0031 step 6, ADR-0032 point 4). Two tables decide
// everything here, without a model (ADR-0041): category -> suggested section types (a column of `CATEGORIES`) and type
// -> the material of the inventory that backs it. Only the NAME and kind of the client's files take part, never their
// content (principle V), and no content is ever invented to fill a section (principle XI).
import { CATEGORIES } from './business-profile.ts';
import { SpecmateError } from './errors.ts';
import { filesOfKind, type Kind, normalizeName } from './inventory.ts';

/** The closed catalog of section types (plan decision 2). A new type is one line here and one in the table below. */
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

export const isSectionType = (value: string): value is SectionType =>
  (SECTION_TYPES as readonly string[]).includes(value);

/** The sections the table suggests for a category, in order; nothing for "other:", an unknown or no category (AC-2). */
export function suggestedSections(category: string | undefined): readonly SectionType[] {
  return CATEGORIES.find((row) => row.id === category)?.sections ?? [];
}

interface Need {
  /** The kinds of the inventory that can back the type. */
  kinds: readonly Kind[];
  /** When present, only a file whose name matches counts (the inventory does not tell these apart by kind). */
  pattern?: RegExp;
  /** What is missing when nothing backs the type. */
  label: string;
}

/** `null`: the data comes from the business step (plan decision 4, assumption 4), not from the inventory. */
const MATERIAL: Record<SectionType, Need | null> = {
  hero: { kinds: ['photo', 'logo'], label: 'photo or logo' },
  services: { kinds: ['text', 'prices'], label: 'text or prices' },
  about: { kinds: ['text'], label: 'text' },
  team: { kinds: ['photo', 'text'], pattern: /equipo|team|staff/, label: 'a file named equipo, team or staff' },
  gallery: { kinds: ['photo'], label: 'photo' },
  prices: { kinds: ['prices'], label: 'prices' },
  hours: null,
  location: null,
  testimonials: {
    kinds: ['text'],
    pattern: /testimonio|opinion|resena/,
    label: 'a file named testimonio, opinion or reseña',
  },
  faq: { kinds: ['text'], pattern: /faq|preguntas/, label: 'a file named faq or preguntas' },
  contact: null,
};

export interface SectionMaterial {
  /** Files of the inventory that back the section. */
  files: string[];
  /** What is missing; empty when something backs it or when the data comes from the business step. */
  missing: string[];
  /** The data comes from the business step: shown apart, never as missing. */
  fromBusiness: boolean;
}

/** What the inventory holds for a type and what it lacks (FR-003). `inventory` is `steps.inventory` as saved. */
export function materialFor(type: SectionType, inventory: unknown): SectionMaterial {
  const need = MATERIAL[type];
  if (need === null) return { files: [], missing: [], fromBusiness: true };
  const files = need.kinds
    .flatMap((kind) => filesOfKind(inventory, kind))
    .filter((file) => (need.pattern ? need.pattern.test(normalizeName(file)) : true));
  return { files, missing: files.length === 0 ? [need.label] : [], fromBusiness: false };
}

// ---- what is saved (plan decision 5) ----

export class InvalidSectionsStepError extends SpecmateError {}
export class InvalidSectionError extends SpecmateError {}

/** A section Harvi confirmed. `files` and `missing` are fixed when she confirms (FR-005). */
export interface ConfirmedSection {
  type: SectionType;
  missing: string[];
  files: string[];
  confirmedBy: string;
  delegated: boolean;
}

/** `steps.sections`: only the confirmed sections, in order; the suggestion and its material are computed when shown. */
export interface SectionsStep {
  version: 1;
  /** The confirmed category with which the sections were last confirmed. */
  category?: string;
  sections: ConfirmedSection[];
}

export const emptySections = (): SectionsStep => ({ version: 1, sections: [] });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');
const SECTION_KEYS = ['type', 'missing', 'files', 'confirmedBy', 'delegated'];

/** Reads `steps.sections` as saved; an absent step is empty. Fails naming the field that has another shape. */
export function parseSectionsStep(saved: unknown): SectionsStep {
  if (saved === undefined) return emptySections();
  const fail = (at: string, problem: string) => new InvalidSectionsStepError(`steps.sections${at} ${problem}`);
  if (!isRecord(saved)) throw fail('', 'must be an object');
  for (const key of Object.keys(saved))
    if (!['version', 'category', 'sections'].includes(key)) throw fail(`.${key}`, 'is not a known key');
  if (saved.version !== 1) throw fail('.version', 'must be 1');
  if (saved.category !== undefined && (typeof saved.category !== 'string' || saved.category === ''))
    throw fail('.category', 'must be text');
  if (!Array.isArray(saved.sections)) throw fail('.sections', 'must be a list');
  const seen = new Set<string>();
  const sections = saved.sections.map((raw: unknown, i: number): ConfirmedSection => {
    const at = `.sections[${i}]`;
    if (!isRecord(raw)) throw fail(at, 'must be an object');
    for (const extra of Object.keys(raw))
      if (!SECTION_KEYS.includes(extra)) throw fail(`${at}.${extra}`, 'is not a known key');
    if (typeof raw.type !== 'string' || !isSectionType(raw.type))
      throw fail(`${at}.type`, `must be one of: ${SECTION_TYPES.join(', ')}`);
    if (seen.has(raw.type)) throw fail(`${at}.type`, `${raw.type} appears twice`);
    seen.add(raw.type);
    if (!isTextList(raw.missing)) throw fail(`${at}.missing`, 'must be a list of text');
    if (!isTextList(raw.files)) throw fail(`${at}.files`, 'must be a list of text');
    if (typeof raw.confirmedBy !== 'string' || raw.confirmedBy === '') throw fail(`${at}.confirmedBy`, 'must be text');
    if (typeof raw.delegated !== 'boolean') throw fail(`${at}.delegated`, 'must be true or false');
    return {
      type: raw.type,
      missing: raw.missing,
      files: raw.files,
      confirmedBy: raw.confirmedBy,
      delegated: raw.delegated,
    };
  });
  return { version: 1, ...(typeof saved.category === 'string' ? { category: saved.category } : {}), sections };
}

// ---- changes ----

const notInCatalog = (type: string) =>
  new InvalidSectionError(`section: ${JSON.stringify(type)} is not one of: ${SECTION_TYPES.join(', ')}`);

const confirmedSection = (type: SectionType, inventory: unknown, by: string, delegated: boolean): ConfirmedSection => {
  const { files, missing } = materialFor(type, inventory);
  return { type, missing, files, confirmedBy: by, delegated };
};

const withSections = (category: string | undefined, sections: ConfirmedSection[]): SectionsStep => ({
  version: 1,
  ...(category === undefined ? {} : { category }),
  sections,
});

/**
 * Harvi confirms these types, in the order given. A type already confirmed stays where it is and is confirmed again with
 * the material of today; a section without material is confirmed with what is missing recorded, nothing is invented (FR-006).
 */
export function confirmSections(
  step: SectionsStep,
  types: readonly string[],
  inventory: unknown,
  category: string | undefined,
  by: string,
): SectionsStep {
  if (types.length === 0) throw new InvalidSectionError(`section: give at least one of: ${SECTION_TYPES.join(', ')}`);
  const sections = [...step.sections];
  for (const type of types) {
    if (!isSectionType(type)) throw notInCatalog(type);
  }
  for (const type of types as SectionType[]) {
    const next = confirmedSection(type, inventory, by, false);
    const at = sections.findIndex((section) => section.type === type);
    if (at === -1) sections.push(next);
    else sections[at] = next;
  }
  return withSections(category, sections);
}

/** "No sé, elegí vos": confirms, as delegated, what the table suggests and Harvi has not confirmed (FR-004). */
export function pickSections(
  step: SectionsStep,
  category: string | undefined,
  inventory: unknown,
  by: string,
): SectionsStep {
  const suggestion = suggestedSections(category);
  if (suggestion.length === 0)
    throw new InvalidSectionError(
      'section: there is no suggestion to take (the category is not confirmed or has none); confirm sections from the catalog',
    );
  const have = new Set(step.sections.map((section) => section.type));
  const added = suggestion.filter((type) => !have.has(type));
  return withSections(category, [
    ...step.sections,
    ...added.map((type) => confirmedSection(type, inventory, by, true)),
  ]);
}

export function removeSection(step: SectionsStep, type: string): SectionsStep {
  if (!isSectionType(type)) throw notInCatalog(type);
  if (!step.sections.some((section) => section.type === type))
    throw new InvalidSectionError(`section: ${type} is not confirmed, nothing to remove`);
  return { ...step, sections: step.sections.filter((section) => section.type !== type) };
}

/** The list must be exactly the confirmed sections, each once: ordering never adds or drops one. */
export function orderSections(step: SectionsStep, types: readonly string[]): SectionsStep {
  const confirmed: string[] = step.sections.map((section) => section.type);
  const exact =
    types.length === confirmed.length &&
    new Set(types).size === types.length &&
    types.every((type) => confirmed.includes(type));
  if (!exact)
    throw new InvalidSectionError(
      `section: the order must list exactly the confirmed sections (${confirmed.join(', ') || 'none yet'}), each once`,
    );
  const byType = new Map<string, ConfirmedSection>(step.sections.map((section) => [section.type, section]));
  return { ...step, sections: types.map((type) => byType.get(type) as ConfirmedSection) };
}

// ---- what is shown ----

export interface SectionsView {
  /** The confirmed category the suggestion comes from, if any. */
  category: string | undefined;
  /** What the table suggests and Harvi has not confirmed: shown as "inferí", with what is found and missing. */
  suggested: { type: SectionType; material: SectionMaterial }[];
  confirmed: ConfirmedSection[];
  notices: string[];
}

export function viewSections(step: SectionsStep, category: string | undefined, inventory: unknown): SectionsView {
  const have = new Set(step.sections.map((section) => section.type));
  const suggested = suggestedSections(category)
    .filter((type) => !have.has(type))
    .map((type) => ({ type, material: materialFor(type, inventory) }));
  const notices: string[] = [];
  if (category === undefined)
    notices.push('business.category is not confirmed: there is no suggestion, choose from the catalog');
  else if (suggestedSections(category).length === 0)
    notices.push(`the category ${category} has no suggestion: choose from the catalog`);
  if (step.sections.length > 0 && step.category !== category) {
    const before = suggestedSections(step.category).join(', ');
    const now = suggestedSections(category).join(', ');
    if (before !== now)
      notices.push(
        `the category changed from ${step.category ?? 'none'} to ${category ?? 'none'}: it suggests ${now || 'nothing'}; your confirmed sections are kept`,
      );
  }
  return { category, suggested, confirmed: step.sections, notices };
}
