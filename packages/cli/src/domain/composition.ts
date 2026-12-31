// The composition of the site (US-25 FR-001 to FR-003, ADR-0032 points 1, 3 and 5; data-model.md): the ordered list of
// sections and the variant of each one, written to composition.json at the root of the site repo. The base comes from
// a table, without a model (ADR-0041): the confirmed sections of step 6 in their order, without the ones that have no
// confirmed data (missing, never invented), and the variant of each type from the table by goal.action. An agent only
// proposes variant changes, with a reason, validated whole; Harvi confirms them, or sets, orders and removes herself.
// What the library does not have is an a-medida section (FR-008): a change of type "a-medida" whose variant is its name,
// so several may enter. It is not in the table: it enters last once confirmed, is written `custom: true` and is quoted
// apart. Its content is `custom.<Nombre>` of steps.content.
import type { Action } from './business-profile.ts';
import { SpecmateError } from './errors.ts';
import { isSectionType, SECTION_TYPES, type SectionType } from './sections.ts';
import { textProblem } from './text-safety.ts';

export class InvalidCompositionError extends SpecmateError {}
export class InvalidCompositionStepError extends SpecmateError {}

/** A reason has from 1 to this many visible characters (graphemes of the trimmed text), as composition.json asks. */
export const COMPOSITION_REASON_MAX = 200;

/** The variant a main action asks for (plan decision 1). A type the table does not name uses Clasica. */
export const ACTION_VARIANTS: Readonly<Partial<Record<Action, { type: SectionType; variant: string }>>> = {
  book: { type: 'hero', variant: 'Centrada' },
  quote: { type: 'contact', variant: 'Banda' },
};
const ACTION_LABELS: Readonly<Record<Action, string>> = {
  call: 'llamada',
  whatsapp: 'WhatsApp',
  book: 'turno',
  visit: 'visita',
  quote: 'presupuesto',
};
const BASE_VARIANT = 'Clasica';
const BASE_REASON = 'variante base';
const SET_REASON = 'elegida por Harvi';

/** A component name, as the template's COMPONENT_NAME: a capital, then letters or digits. */
const COMPONENT_NAME = /^[A-Z][A-Za-z0-9]*$/;

/** The type of an a-medida section, as the template's CUSTOM_TYPE: src/sections/a-medida/<Nombre>.astro. */
export const CUSTOM_TYPE = 'a-medida';
type EntryType = SectionType | typeof CUSTOM_TYPE;

export interface CompositionEntry {
  type: EntryType;
  variant: string;
  reason: string;
}

export interface BaseComposition {
  entries: CompositionEntry[];
  /** Confirmed sections left out because the brief has no confirmed data for them. */
  missing: SectionType[];
}

export interface VariantChange {
  type: EntryType;
  variant: string;
  reason: string;
  state: 'found' | 'confirmed';
  /** Who confirmed it, how and when. */
  by?: string;
}

/** `steps.composition` (data-model.md): not published; `specmate compose confirm` writes composition.json from it. */
export interface CompositionStep {
  version: 1;
  /** The composition of the table, as `{ key, reason }`, recomputed when the relevamiento changes. */
  base: { key: string; reason: string }[];
  /** At most one found and one confirmed change per section (a library type, or an a-medida name). */
  changes: VariantChange[];
  /** The order Harvi confirmed, when she changed or shortened it: types, and "a-medida/<Nombre>". */
  order?: string[];
}

/** Which variants exist per type in the site's src/sections/ (read by the infrastructure). */
export type AvailableVariants = Readonly<Partial<Record<string, readonly string[]>>>;

export const emptyComposition = (): CompositionStep => ({ version: 1, base: [], changes: [] });

const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });
const visibleLength = (text: string) => [...graphemes.segment(text.trim())].length;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const fail = (problem: string) => new InvalidCompositionError(`compose: ${problem}`);
/** A composition key, "<type>/<Variant>": a name, not a path (joined, as the architecture rule asks). */
const keyOf = (entry: { type: string; variant: string }) => [entry.type, entry.variant].join('/');
/** What a section is called to order, confirm or remove it: its type, or "a-medida/<Nombre>". */
export const sectionName = (entry: { type: string; variant: string }) =>
  entry.type === CUSTOM_TYPE ? keyOf(entry) : entry.type;
const variantFile = (type: string, variant: string) => ['src', 'sections', type, `${variant}.astro`].join('/');

interface TeamScene {
  variant: string;
  reason: string;
}
const WITH_PHOTOS: TeamScene = { variant: 'Escena', reason: 'todo el equipo tiene foto' };
const WITH_LETTERS: TeamScene = { variant: 'Letras', reason: 'falta la foto de alguien del equipo' };

/**
 * The scene where the team shines (US-27 T015, T016): 2 to 6 people, and a site whose library has the variant. With a
 * confirmed photo each it is team/Escena; if one is missing, team/Letras for everybody. A resource, not a rule: with any
 * other team the base stays, and Harvi may change either.
 */
export function teamScene(team: unknown, available: readonly string[] = []): TeamScene | undefined {
  if (!Array.isArray(team) || team.length < 2 || team.length > 6) return undefined;
  const photos = team.every((member) => isRecord(member) && member.photo !== undefined);
  const scene = photos ? WITH_PHOTOS : WITH_LETTERS;
  return available.includes(scene.variant) ? scene : undefined;
}

/** The base composition: the table, never a model (FR-001, decision 1). */
export function baseComposition(
  sections: readonly SectionType[],
  action: Action | undefined,
  hasData: (type: SectionType) => boolean,
  /** The scene of the team, if it has one (`teamScene`). */
  scene?: TeamScene,
): BaseComposition {
  const byAction = action === undefined ? undefined : ACTION_VARIANTS[action];
  const entries: CompositionEntry[] = [];
  for (const type of sections) {
    if (!hasData(type)) continue;
    if (type === 'team' && scene) {
      entries.push({ type, ...scene });
      continue;
    }
    entries.push(
      byAction?.type === type && action !== undefined
        ? { type, variant: byAction.variant, reason: `objetivo: ${ACTION_LABELS[action]}` }
        : { type, variant: BASE_VARIANT, reason: BASE_REASON },
    );
  }
  const missing = SECTION_TYPES.filter((type) => sections.includes(type) && !hasData(type));
  return { entries, missing };
}

const baseEntries = (step: CompositionStep): CompositionEntry[] =>
  step.base.map(({ key, reason }) => {
    const [type, variant] = key.split('/') as [SectionType, string];
    return { type, variant, reason };
  });

const confirmedCustom = (step: CompositionStep) =>
  step.changes.filter((change) => change.type === CUSTOM_TYPE && change.state === 'confirmed');

/** The sections of the composition, by name: the saved order or the base, then the a-medida ones added since. */
const currentSections = (step: CompositionStep): string[] => {
  const ordered = step.order ?? baseEntries(step).map((e) => e.type);
  const added = confirmedCustom(step).map(sectionName);
  return [...ordered, ...added.filter((name) => !ordered.includes(name))];
};

/** The names of the a-medida sections, proposed or confirmed: the ones `specmate content` takes content for. */
export const customSections = (step: CompositionStep): string[] => [
  ...new Set(step.changes.flatMap((change) => (change.type === CUSTOM_TYPE ? [change.variant] : []))),
];

/**
 * Puts a new base in the step. When its sections differ from the saved ones, the order is dropped and so are the
 * changes of a type that left; `reset` tells whether something was dropped. A new variant of the table keeps both.
 */
export function withBase(step: CompositionStep, base: BaseComposition): { step: CompositionStep; reset: boolean } {
  const next = base.entries.map((entry) => ({ key: keyOf(entry), reason: entry.reason }));
  if (JSON.stringify(next) === JSON.stringify(step.base)) return { step, reset: false };
  const types: EntryType[] = base.entries.map((entry) => entry.type);
  const sameTypes = types.length === step.base.length && baseEntries(step).every((entry) => types.includes(entry.type));
  if (sameTypes) return { step: { ...step, base: next }, reset: false };
  const changes = step.changes.filter((change) => change.type === CUSTOM_TYPE || types.includes(change.type));
  const reset = step.order !== undefined || changes.length !== step.changes.length;
  const { order: _, ...rest } = step;
  return { step: { ...rest, base: next, changes }, reset };
}

/** The composition as it is written: the base, in the confirmed order, with the confirmed changes. */
export function effectiveComposition(step: CompositionStep): CompositionEntry[] {
  const entries = new Map([...baseEntries(step), ...confirmedCustom(step)].map((entry) => [sectionName(entry), entry]));
  return currentSections(step).flatMap((name) => {
    const entry = entries.get(name);
    if (entry === undefined) return [];
    const { type, variant, reason } =
      step.changes.find((c) => sectionName(c) === name && c.state === 'confirmed') ?? entry;
    return [{ type, variant, reason }];
  });
}

function checkVariant(type: EntryType, variant: unknown, available: AvailableVariants, at: string): string {
  if (typeof variant !== 'string' || !COMPONENT_NAME.test(variant))
    throw fail(`${at} ${JSON.stringify(variant)} is not a component name`);
  if (!(available[type] ?? []).includes(variant))
    throw fail(`${at} ${JSON.stringify(variant)} has no file ${variantFile(type, variant)}`);
  return variant;
}

/** A library type of the composition, or `a-medida`, which adds a section to it. */
function checkType(step: CompositionStep, type: unknown, at: string): EntryType {
  if (type === CUSTOM_TYPE) return CUSTOM_TYPE;
  const types = currentSections(step);
  if (typeof type !== 'string' || !isSectionType(type) || !types.includes(type))
    throw fail(`${at} ${JSON.stringify(type)} is not in the composition (${types.join(', ')})`);
  return type;
}

function checkReason(reason: unknown, at: string): string {
  if (typeof reason !== 'string') throw fail(`${at} must be text`);
  const length = visibleLength(reason);
  if (length < 1 || length > COMPOSITION_REASON_MAX)
    throw fail(`${at} has ${length} visible characters (from 1 to ${COMPOSITION_REASON_MAX})`);
  const problem = textProblem(reason);
  if (problem !== undefined) throw fail(`${at} ${problem}`);
  return reason.trim();
}

/** Replaces the found change of each section, keeping the confirmed one until this is confirmed. */
const withChanges = (step: CompositionStep, added: VariantChange[]): CompositionStep => {
  const id = (change: VariantChange) => `${sectionName(change)}:${change.state}`;
  const replaced = new Set(added.map(id));
  return {
    ...step,
    changes: [...step.changes.filter((change) => !replaced.has(id(change))), ...added],
  };
};

/**
 * The agent's proposal, from stdin: `{ "changes": [{ type, variant, reason }] }`. It is validated whole before anything
 * changes (decision 2): a type outside the composition, a variant without a file or an invalid reason fail naming it.
 */
export function proposeChanges(step: CompositionStep, payload: unknown, available: AvailableVariants): CompositionStep {
  if (!isRecord(payload)) throw fail('the proposal must be an object with "changes"');
  for (const key of Object.keys(payload))
    if (key !== 'changes') throw fail(`${JSON.stringify(key)} is not a known key`);
  const list = payload.changes;
  if (!Array.isArray(list) || list.length === 0) throw fail('changes must list at least one change');
  const seen = new Set<string>();
  const added = list.map((raw: unknown, i: number): VariantChange => {
    const at = `changes[${i}]`;
    if (!isRecord(raw)) throw fail(`${at} must be an object`);
    for (const key of Object.keys(raw))
      if (!['type', 'variant', 'reason'].includes(key)) throw fail(`${at}.${key} is not a known key`);
    const type = checkType(step, raw.type, `${at}.type`);
    // A repeated type fails before its variant is looked at; an a-medida section is told apart by its name.
    const repeated = (name: string) => {
      if (seen.has(name)) throw fail(`${at}.type ${JSON.stringify(name)} appears twice`);
      seen.add(name);
    };
    if (type !== CUSTOM_TYPE) repeated(type);
    const variant = checkVariant(type, raw.variant, available, `${at}.variant`);
    if (type === CUSTOM_TYPE) repeated(sectionName({ type, variant }));
    const reason = checkReason(raw.reason, `${at}.reason`);
    return { type, variant, reason, state: 'found' };
  });
  return withChanges(step, added);
}

/** Harvi confirms the found change of a section, or all of them. */
export function confirmChanges(step: CompositionStep, target: string, by: string): CompositionStep {
  const found = step.changes.filter(
    (change) => change.state === 'found' && (target === 'all' || sectionName(change) === target),
  );
  if (found.length === 0)
    throw fail(target === 'all' ? 'no proposed change to confirm' : `no proposed change for ${JSON.stringify(target)}`);
  const confirmed = found.map((change): VariantChange => ({ ...change, state: 'confirmed', by }));
  const rest = step.changes.filter((change) => !found.includes(change));
  return withChanges({ ...step, changes: rest }, confirmed);
}

/** Harvi sets a variant herself: confirmed at once, and a found change of that section is dropped. */
export function setVariant(
  step: CompositionStep,
  type: string,
  variant: string,
  available: AvailableVariants,
  by: string,
): CompositionStep {
  const checked = checkType(step, type, 'type');
  const name = checkVariant(checked, variant, available, 'variant');
  const change: VariantChange = { type: checked, variant: name, reason: SET_REASON, state: 'confirmed', by };
  return withChanges({ ...step, changes: step.changes.filter((c) => sectionName(c) !== sectionName(change)) }, [
    change,
  ]);
}

/** The order must list exactly the sections of the composition, each once. */
export function orderComposition(step: CompositionStep, types: readonly string[]): CompositionStep {
  const current = currentSections(step);
  const exact =
    types.length === current.length &&
    new Set(types).size === types.length &&
    types.every((type) => current.includes(type));
  if (!exact)
    throw fail(`the order must list exactly the sections of the composition (${current.join(', ')}), each once`);
  return { ...step, order: [...types] };
}

export function removeFromComposition(step: CompositionStep, type: string): CompositionStep {
  const current = currentSections(step);
  const custom = customSections(step).some((variant) => sectionName({ type: CUSTOM_TYPE, variant }) === type);
  if (!custom && !current.includes(type)) throw fail(`${JSON.stringify(type)} is not in the composition`);
  if (current.length === 1 && current.includes(type)) throw fail('a composition keeps at least one section');
  if (!custom) return { ...step, order: current.filter((t) => t !== type) };
  // An a-medida section lives in its changes: it leaves with them, proposed or confirmed.
  return {
    ...step,
    changes: step.changes.filter((change) => sectionName(change) !== type),
    ...(step.order ? { order: step.order.filter((t) => t !== type) } : {}),
  };
}

/**
 * Before writing (FR-003): a section twice or without confirmed data in the brief fails naming it. An a-medida section
 * needs its own content, `custom.<Nombre>` confirmed (`hasContent`).
 */
export function requireData(
  entries: readonly CompositionEntry[],
  hasData: (type: SectionType) => boolean,
  hasContent: (name: string) => boolean = () => false,
): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    const name = sectionName(entry);
    if (seen.has(name)) throw fail(`${JSON.stringify(name)} appears twice in the composition`);
    seen.add(name);
    const { type, variant } = entry;
    if (type === CUSTOM_TYPE) {
      if (!hasContent(variant))
        throw fail(
          `${JSON.stringify(name)} has no confirmed content: propose custom.${variant} with specmate content and confirm it, or remove the section`,
        );
    } else if (!hasData(type))
      throw fail(`${JSON.stringify(type)} has no confirmed data in the brief: confirm it or remove the section`);
  }
}

/**
 * Before writing: every variant, the base ones of the table included, must have its file in the site's library, or the
 * build would fail on a composition that `confirm` reported as written.
 */
export function requireFiles(entries: readonly CompositionEntry[], available: AvailableVariants): void {
  for (const entry of entries)
    if (!(available[entry.type] ?? []).includes(entry.variant))
      throw fail(
        `${JSON.stringify(keyOf(entry))} has no file ${variantFile(entry.type, entry.variant)}: add it to the site or set another variant`,
      );
}

/** The drawing of the trade (US-27), when the site has one for the confirmed category: `available` are its files. */
export const drawingFor = (category: string | undefined, available: readonly string[]): string | undefined =>
  available.find((name) => name === category);

/** The content of composition.json (data-model.md). */
export const compositionFile = (entries: readonly CompositionEntry[], drawing?: string) => ({
  $schemaVersion: 1 as const,
  ...(drawing === undefined ? {} : { drawing }),
  sections: entries.map((entry) => ({
    key: keyOf(entry),
    reason: entry.reason,
    ...(entry.type === CUSTOM_TYPE ? { custom: true as const } : {}),
  })),
});

// ---- as saved ----

const KEY = /^([a-z]+)\/([A-Z][A-Za-z0-9]*)$/;
const CUSTOM_KEY = /^a-medida\/[A-Z][A-Za-z0-9]*$/;

/** Reads `steps.composition` as saved; an absent step is empty. Fails naming the field that has another shape. */
export function parseCompositionStep(saved: unknown): CompositionStep {
  if (saved === undefined) return emptyComposition();
  const bad = (at: string, problem: string) => new InvalidCompositionStepError(`steps.composition${at} ${problem}`);
  if (!isRecord(saved)) throw bad('', 'must be an object');
  for (const key of Object.keys(saved))
    if (!['version', 'base', 'changes', 'order'].includes(key)) throw bad(`.${key}`, 'is not a known key');
  if (saved.version !== 1) throw bad('.version', 'must be 1');
  if (!Array.isArray(saved.base)) throw bad('.base', 'must be a list');
  if (!Array.isArray(saved.changes)) throw bad('.changes', 'must be a list');
  const text = (value: unknown, at: string): string => {
    if (typeof value !== 'string' || value === '') throw bad(at, 'must be text');
    return value;
  };
  const type = (value: unknown, at: string): SectionType => {
    if (typeof value !== 'string' || !isSectionType(value))
      throw bad(at, `must be one of: ${SECTION_TYPES.join(', ')}`);
    return value;
  };
  const base = saved.base.map((raw: unknown, i: number) => {
    const at = `.base[${i}]`;
    if (!isRecord(raw)) throw bad(at, 'must be an object');
    const key = text(raw.key, `${at}.key`);
    const match = KEY.exec(key);
    if (match === null || !isSectionType(String(match[1]))) throw bad(`${at}.key`, 'must be "<type>/<Variant>"');
    return { key, reason: text(raw.reason, `${at}.reason`) };
  });
  const changes = saved.changes.map((raw: unknown, i: number): VariantChange => {
    const at = `.changes[${i}]`;
    if (!isRecord(raw)) throw bad(at, 'must be an object');
    for (const key of Object.keys(raw))
      if (!['type', 'variant', 'reason', 'state', 'by'].includes(key)) throw bad(`${at}.${key}`, 'is not a known key');
    if (raw.state !== 'found' && raw.state !== 'confirmed') throw bad(`${at}.state`, 'must be found or confirmed');
    const variant = text(raw.variant, `${at}.variant`);
    if (!COMPONENT_NAME.test(variant)) throw bad(`${at}.variant`, 'must be a component name');
    const change: VariantChange = {
      type: raw.type === CUSTOM_TYPE ? CUSTOM_TYPE : type(raw.type, `${at}.type`),
      variant,
      reason: text(raw.reason, `${at}.reason`),
      state: raw.state,
    };
    if (raw.by !== undefined) change.by = text(raw.by, `${at}.by`);
    return change;
  });
  const step: CompositionStep = { version: 1, base, changes };
  if (saved.order !== undefined) {
    if (!Array.isArray(saved.order)) throw bad('.order', 'must be a list');
    step.order = saved.order.map((value: unknown, i: number) =>
      typeof value === 'string' && CUSTOM_KEY.test(value) ? value : type(value, `.order[${i}]`),
    );
  }
  return step;
}
