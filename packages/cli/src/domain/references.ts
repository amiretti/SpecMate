// Step 10 of the relevamiento: the references (US-18, ADR-0031 step 10), the sites the client likes and dislikes. They
// are optional, are design input and are never published. Every address is validated before anything is saved and is
// never visited (FR-012, principle V): this module parses a string and nothing else.
import { SpecmateError } from './errors.ts';
import { hasUnsafeCharacters, looksLikeSecret, textProblem } from './text-safety.ts';

export const URL_MAX = 500;
export const NOTE_MAX = 200;

export type Opinion = 'like' | 'dislike';
export const OPINIONS: readonly Opinion[] = ['like', 'dislike'];

export type ReferenceState = 'found' | 'confirmed';
const STATES: readonly ReferenceState[] = ['found', 'confirmed'];

export interface Reference {
  /** The normalized address (`URL.href`). */
  url: string;
  /** A proposal from the agent may come without one; Harvi gives it when she confirms. */
  opinion?: Opinion;
  note?: string;
  state: ReferenceState;
  confirmedBy?: string;
  /** A found reference: the file of the inventory it came from and the phrase there. */
  source?: string;
  quote?: string;
}

/** `steps.references`. */
export interface ReferencesStep {
  version: 1;
  items: Reference[];
}

export const emptyReferences = (): ReferencesStep => ({ version: 1, items: [] });

export class InvalidReferenceError extends SpecmateError {}
export class InvalidReferencesStepError extends SpecmateError {}

const length = (text: string) => [...text].length;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Why `raw` is not an address that can be saved, or undefined; the address is parsed, never opened. */
function urlProblem(raw: string): string | undefined {
  const text = raw.trim();
  if (hasUnsafeCharacters(text)) return 'has control or invisible characters';
  if (length(text) > URL_MAX) return `is longer than ${URL_MAX} characters`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return 'is not a valid address';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'must be http or https';
  if (url.username !== '' || url.password !== '') return 'must not carry credentials (user or password)';
  if (url.hostname === '') return 'has no host';
  if (length(url.href) > URL_MAX) return `is longer than ${URL_MAX} characters`;
  return undefined;
}

/** The normalized address; fails naming the field `url`. */
export function normalizeUrl(raw: string): string {
  const problem = urlProblem(raw);
  if (problem) throw new InvalidReferenceError(`url: ${problem}`);
  return new URL(raw.trim()).href;
}

const noteProblem = (note: unknown): string | undefined => {
  if (typeof note !== 'string') return 'must be text';
  const text = note.trim();
  if (text === '') return 'must not be empty';
  if (length(text) > NOTE_MAX) return `is longer than ${NOTE_MAX} characters`;
  return textProblem(text);
};

const isOpinion = (value: unknown): value is Opinion => (OPINIONS as readonly unknown[]).includes(value);

// ---- what is saved (plan decision 8) ----

const KEYS = ['url', 'opinion', 'note', 'state', 'confirmedBy', 'source', 'quote'];

/** Reads `steps.references` as saved; an absent step is empty. Fails naming the field that has another shape. */
export function parseReferencesStep(saved: unknown): ReferencesStep {
  if (saved === undefined) return emptyReferences();
  const fail = (at: string, problem: string) => new InvalidReferencesStepError(`steps.references${at} ${problem}`);
  if (!isRecord(saved)) throw fail('', 'must be an object');
  for (const key of Object.keys(saved))
    if (key !== 'version' && key !== 'items') throw fail(`.${key}`, 'is not a known key');
  if (saved.version !== 1) throw fail('.version', 'must be 1');
  if (!Array.isArray(saved.items)) throw fail('.items', 'must be a list');
  const seen = new Set<string>();
  const items = saved.items.map((raw: unknown, i: number): Reference => {
    const at = `.items[${i}]`;
    if (!isRecord(raw)) throw fail(at, 'must be an object');
    for (const extra of Object.keys(raw)) if (!KEYS.includes(extra)) throw fail(`${at}.${extra}`, 'is not a known key');
    if (typeof raw.url !== 'string') throw fail(`${at}.url`, 'must be text');
    const problem = urlProblem(raw.url);
    if (problem) throw fail(`${at}.url`, problem);
    const url = new URL(raw.url.trim()).href;
    if (url !== raw.url) throw fail(`${at}.url`, `must be the normalized address (${url})`);
    if (seen.has(url)) throw fail(`${at}.url`, 'appears twice');
    seen.add(url);
    if (typeof raw.state !== 'string' || !(STATES as readonly string[]).includes(raw.state))
      throw fail(`${at}.state`, `must be one of: ${STATES.join(', ')}`);
    const state = raw.state as ReferenceState;
    if (raw.opinion !== undefined || state === 'confirmed') {
      if (!isOpinion(raw.opinion)) throw fail(`${at}.opinion`, 'must be like or dislike');
    }
    if (raw.note !== undefined) {
      const bad = noteProblem(raw.note);
      if (bad) throw fail(`${at}.note`, bad);
    }
    for (const key of ['source', 'quote'] as const)
      if ((state === 'found' || raw[key] !== undefined) && (typeof raw[key] !== 'string' || raw[key] === ''))
        throw fail(`${at}.${key}`, 'must be text');
    if (state === 'confirmed' && (typeof raw.confirmedBy !== 'string' || raw.confirmedBy === ''))
      throw fail(`${at}.confirmedBy`, 'must be text');
    return {
      url,
      ...(isOpinion(raw.opinion) ? { opinion: raw.opinion } : {}),
      ...(typeof raw.note === 'string' ? { note: raw.note } : {}),
      state,
      ...(state === 'confirmed' ? { confirmedBy: raw.confirmedBy as string } : {}),
      ...(typeof raw.source === 'string' ? { source: raw.source } : {}),
      ...(typeof raw.quote === 'string' ? { quote: raw.quote } : {}),
    };
  });
  return { version: 1, items };
}

// ---- changes ----

/**
 * Harvi's own reference: confirmed, never delegated. The same address is one entry: the last opinion wins and takes
 * the place of the first. Fails naming the field, saving nothing, when a value is not valid (FR-012).
 */
export function addReference(
  step: ReferencesStep,
  rawUrl: string,
  opinion: string,
  note: string | undefined,
  by: string,
): ReferencesStep {
  const url = normalizeUrl(rawUrl);
  if (!isOpinion(opinion))
    throw new InvalidReferenceError(`opinion: must be like or dislike (not ${JSON.stringify(opinion)})`);
  if (note !== undefined) {
    const problem = noteProblem(note);
    if (problem) throw new InvalidReferenceError(`note: ${problem}`);
  }
  const next: Reference = {
    url,
    opinion,
    ...(note === undefined ? {} : { note: note.trim() }),
    state: 'confirmed',
    confirmedBy: by,
  };
  const at = step.items.findIndex((item) => item.url === url);
  const items = [...step.items];
  if (at === -1) items.push(next);
  else items[at] = next;
  return { version: 1, items };
}

const missing = (url: string) => new InvalidReferenceError(`url: ${JSON.stringify(url)} is not in the references`);

export function removeReference(step: ReferencesStep, rawUrl: string): ReferencesStep {
  const url = normalizeUrl(rawUrl);
  if (!step.items.some((item) => item.url === url)) throw missing(url);
  return { version: 1, items: step.items.filter((item) => item.url !== url) };
}

/** Confirms what an agent proposed, as it is (source and quote kept). It needs an opinion to confirm. */
export function confirmReference(step: ReferencesStep, rawUrl: string, by: string): ReferencesStep {
  const url = normalizeUrl(rawUrl);
  const current = step.items.find((item) => item.url === url);
  if (!current) throw missing(url);
  if (current.state === 'confirmed') return step;
  if (current.opinion === undefined)
    throw new InvalidReferenceError(
      `opinion: the proposal has none; give it with specmate references <slug> add ${url} like|dislike`,
    );
  const confirmed: Reference = { ...current, state: 'confirmed', confirmedBy: by };
  return { version: 1, items: step.items.map((item) => (item.url === url ? confirmed : item)) };
}

// ---- what an agent proposes (plan decision 9, D5-B) ----

/** At most this many references in one proposal. */
export const PROPOSED_MAX = 20;

export interface ProposedReference {
  /** The normalized address. */
  url: string;
  /** The address as the agent wrote it: the quote must hold it literally. */
  literal: string;
  opinion?: Opinion;
  source: string;
  quote: string;
}

/** A proposed reference that was not kept for its address, named by its place and source, never by the address. */
export interface DroppedReference {
  index: number;
  source: string;
}

export interface ParsedReferences {
  kept: ProposedReference[];
  dropped: DroppedReference[];
}

const PROPOSED_KEYS = ['url', 'opinion', 'source', 'quote'];

/**
 * Validates the `references` of a proposal whole. `fail(at, problem)` builds the error of the proposal, so the first
 * field that does not hold is named; `sources` are the inventory's text, brand manual and prices files; `maxQuote`
 * is the limit of a quote.
 */
export function parseProposedReferences(
  input: unknown,
  sources: ReadonlySet<string>,
  maxQuote: number,
  fail: (at: string, problem: string) => Error,
): ParsedReferences {
  if (!Array.isArray(input)) throw fail('.references', 'must be a list');
  if (input.length > PROPOSED_MAX) throw fail('.references', `has more than ${PROPOSED_MAX} items`);
  const kept: ProposedReference[] = [];
  const dropped: DroppedReference[] = [];
  input.forEach((raw: unknown, i: number) => {
    const at = `.references[${i}]`;
    if (!isRecord(raw)) throw fail(at, 'must be an object');
    for (const extra of Object.keys(raw))
      if (!PROPOSED_KEYS.includes(extra)) throw fail(`${at}.${extra}`, 'is not a known key');
    if (typeof raw.url !== 'string') throw fail(`${at}.url`, 'must be text');
    const problem = urlProblem(raw.url);
    if (problem) throw fail(`${at}.url`, problem);
    if (raw.opinion !== undefined && !isOpinion(raw.opinion)) throw fail(`${at}.opinion`, 'must be like or dislike');
    if (typeof raw.source !== 'string' || !sources.has(raw.source))
      throw fail(
        `${at}.source`,
        `${JSON.stringify(raw.source)} is not a text, brand manual or prices file of the inventory`,
      );
    if (typeof raw.quote !== 'string' || raw.quote.trim() === '')
      throw fail(`${at}.quote`, 'is required: copy the phrase from the file');
    if (length(raw.quote) > maxQuote) throw fail(`${at}.quote`, `is longer than ${maxQuote} characters`);
    // The line breaks of a copied phrase are spacing, not hidden characters: the quote is kept with them collapsed.
    const quote = raw.quote.replace(/\s+/g, ' ').trim();
    if (hasUnsafeCharacters(quote)) throw fail(`${at}.quote`, 'has control or invisible characters');
    // An address or quote shaped like a secret drops that reference alone: not saved and never echoed, so the rest of
    // the proposal stands (a long ordinary path such as a social profile also matches the shape).
    if (looksLikeSecret(raw.url) || looksLikeSecret(quote)) {
      dropped.push({ index: i, source: raw.source });
      return;
    }
    kept.push({
      url: new URL(raw.url.trim()).href,
      literal: raw.url.trim(),
      ...(isOpinion(raw.opinion) ? { opinion: raw.opinion } : {}),
      source: raw.source,
      quote,
    });
  });
  return { kept, dropped };
}

const AFTER_ADDRESS = /^(?:$|[\s)>"']|[,.]+(?:$|[\s)>"']))/;

/**
 * Whether `quote` holds `literal` as an address of its own: what follows must be the end of the text, a space or a
 * closing mark, or sentence punctuation before one of those. So "https://good.com.evil.net/" never vouches for
 * "https://good.com" (security review of US-18, B2).
 */
export function quoteHoldsAddress(quote: string, literal: string): boolean {
  for (let at = quote.indexOf(literal); at !== -1; at = quote.indexOf(literal, at + 1))
    if (AFTER_ADDRESS.test(quote.slice(at + literal.length))) return true;
  return false;
}

export interface ReferencesMerge {
  step: ReferencesStep;
  /** The proposals that were applied, in order. */
  applied: Pick<ProposedReference, 'url' | 'opinion' | 'source' | 'quote'>[];
  /** What Harvi should know: a proposal that did not change a confirmed reference. */
  notices: string[];
}

/** Adds the proposals as found; a found one is updated, a confirmed one is never touched. */
export function mergeProposedReferences(
  step: ReferencesStep,
  proposals: readonly Pick<ProposedReference, 'url' | 'opinion' | 'source' | 'quote'>[],
): ReferencesMerge {
  const items = [...step.items];
  const applied: ReferencesMerge['applied'] = [];
  const notices: string[] = [];
  for (const { url, opinion, source, quote } of proposals) {
    const at = items.findIndex((item) => item.url === url);
    if (at !== -1 && items[at]?.state === 'confirmed') {
      notices.push(`references: ${url} is already confirmed, the proposal did not change it`);
      continue;
    }
    const next: Reference = { url, ...(opinion === undefined ? {} : { opinion }), state: 'found', source, quote };
    if (at === -1) items.push(next);
    else items[at] = next;
    applied.push({ url, ...(opinion === undefined ? {} : { opinion }), source, quote });
  }
  return { step: { version: 1, items }, applied, notices };
}
