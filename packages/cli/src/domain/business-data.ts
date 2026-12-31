// Step 5 of the relevamiento: the business data the site publishes (US-19, ADR-0031 step 5, ADR-0040 point 4). Each
// value is checked here with the same rules the brief schema applies, so a bad one fails when it is loaded, naming the
// field, and not later when the brief is built. A value Harvi types is "found" until confirmed, and changing a
// confirmed value asks for confirmation again (FR-007): nothing reaches the brief without an action of Harvi
// (principle XI). Deterministic: no model, no network.
import { CATEGORIES } from './business-profile.ts';
import { SpecmateError } from './errors.ts';
import { textProblem } from './text-safety.ts';

export class InvalidBusinessDataError extends SpecmateError {}
export class InvalidBusinessStepError extends SpecmateError {}

export interface PhoneNumber {
  display: string;
  e164: string;
}

export interface Address {
  street: string;
  locality: string;
  region?: string;
  postalCode?: string;
  country: string;
}

/** Where the business is, for the map (ADR-0043): Harvi gives it; it is not geocoded nor proposed by an agent. */
export interface Geo {
  latitude: number;
  longitude: number;
}

export type Day = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
export const DAYS: readonly Day[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface HoursEntry {
  label: string;
  days: Day[];
  opens?: string;
  closes?: string;
}

/** The fields of step 5 and the shape of each value. A credential's id comes from `CATEGORIES.required`. */
export interface Values {
  name: string;
  tagline: string;
  about: string;
  phone: PhoneNumber;
  whatsapp: PhoneNumber;
  email: string;
  address: Address;
  areaServed: string;
  mapsUrl: string;
  hours: HoursEntry[];
  profiles: string[];
  geo: Geo;
}

export type CredentialField = `credential:${string}`;
export type DataField = keyof Values | CredentialField;

export const DATA_FIELDS: readonly (keyof Values)[] = [
  'name',
  'tagline',
  'about',
  'phone',
  'whatsapp',
  'email',
  'address',
  'areaServed',
  'mapsUrl',
  'hours',
  'profiles',
  'geo',
];

/** The channels the brief accepts as contact; one of them must be confirmed (ADR-0040 point 4). */
export const CHANNELS = ['phone', 'whatsapp', 'email'] as const;
/** Required by the brief (spec 008 FR-004), besides a channel and the site URL. */
export const REQUIRED: readonly (keyof Values)[] = ['name', 'tagline', 'about'];

/** The label each credential shows on the site: from this table, never from client text (data-model). */
export const CREDENTIAL_LABELS: Readonly<Record<string, string>> = {
  'license-number': 'Matrícula profesional',
  'bar-registration': 'Matrícula del colegio de abogados',
  'professional-registration': 'Matrícula del consejo profesional',
};

export type State = 'found' | 'inferred' | 'confirmed';

export interface DataValue<T = unknown> {
  state: State;
  /** `null` only for a credential confirmed as "no aplica". */
  value: T | null;
  /** A file of the inventory, "Harvi" or "steps.profile.samples". */
  source?: string;
  quote?: string;
  confirmedBy?: string;
  delegated?: boolean;
}

/** `steps.business`. A field that is missing is simply not there. */
export interface Business {
  version: 1;
  fields: Partial<{ [K in keyof Values]: DataValue<Values[K]> }> & Partial<Record<CredentialField, DataValue<string>>>;
}

export const emptyBusiness = (): Business => ({ version: 1, fields: {} });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const length = (text: string) => [...text].length;
const digits = (text: string) => text.replace(/\D/g, '');

/**
 * Caps of every text this step writes into the brief, in code points: at or under the brief schema's TEXT_LIMITS
 * (templates/site/src/lib/site.ts), so what loads here also builds (US-22 FR-007; test/text-limits.test.ts).
 */
export const BUSINESS_TEXT_MAX = Object.freeze({
  name: 60,
  tagline: 120,
  about: 1000,
  areaServed: 80,
  credential: 120,
  hoursLabel: 60,
  street: 120,
  locality: 80,
  region: 80,
  postalCode: 20,
  country: 60,
  phoneDisplay: 30,
});
const URL_MAX = 500;
// The brief schema's email (templates/site/src/lib/site.ts): plain ASCII local part and a dotted host name.
const EMAIL =
  /^[A-Za-z0-9._+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;
const E164 = /^\+\d{8,15}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SPANISH_DAYS: Readonly<Record<string, Day>> = {
  lun: 'Monday',
  lunes: 'Monday',
  mar: 'Tuesday',
  martes: 'Tuesday',
  mie: 'Wednesday',
  mié: 'Wednesday',
  miercoles: 'Wednesday',
  miércoles: 'Wednesday',
  jue: 'Thursday',
  jueves: 'Thursday',
  vie: 'Friday',
  viernes: 'Friday',
  sab: 'Saturday',
  sáb: 'Saturday',
  sabado: 'Saturday',
  sábado: 'Saturday',
  dom: 'Sunday',
  domingo: 'Sunday',
};

const KNOWN_CREDENTIALS = new Set(CATEGORIES.flatMap((row) => row.required));
const isCredential = (name: string): name is CredentialField =>
  name.startsWith('credential:') && KNOWN_CREDENTIALS.has(name.slice('credential:'.length));
export const isDataField = (name: string): name is DataField =>
  (DATA_FIELDS as readonly string[]).includes(name) || isCredential(name);

/** The credentials a category requires, by id (`CATEGORIES.required`); none for "other:" or no category. */
export const credentialsFor = (category: string | undefined): readonly string[] =>
  CATEGORIES.find((row) => row.id === category)?.required ?? [];

class Problem extends Error {}
const problem = (text: string): never => {
  throw new Problem(text);
};

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return problem('must be text');
  const text = value.trim();
  if (text === '') return problem('must not be empty');
  const hidden = textProblem(text);
  if (hidden) return problem(hidden);
  if (length(text) > max) return problem(`is longer than ${max} characters`);
  return text;
}

function httpsUrl(value: unknown): string {
  const text = cleanText(value, URL_MAX);
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return problem(`must be an https URL, got ${JSON.stringify(text)}`);
  }
  if (url.protocol !== 'https:') return problem(`must be an https URL, got ${JSON.stringify(text)}`);
  if (url.username || url.password) return problem('must not carry credentials');
  return url.href;
}

function phone(value: unknown): PhoneNumber {
  if (!isRecord(value)) return problem('must be { display, e164 }');
  for (const key of Object.keys(value))
    if (key !== 'display' && key !== 'e164') problem(`has an unknown key ${JSON.stringify(key)}`);
  const e164 = cleanText(value.e164, 16);
  if (!E164.test(e164)) problem('e164 must be +<country><number>, 8 to 15 digits');
  const display = cleanText(value.display, BUSINESS_TEXT_MAX.phoneDisplay);
  if (digits(display) !== digits(e164)) problem('display must have the same digits as e164');
  return { display, e164 };
}

function address(value: unknown): Address {
  if (!isRecord(value)) return problem('must be { street, locality, region?, postalCode?, country }');
  const allowed = ['street', 'locality', 'region', 'postalCode', 'country'];
  for (const key of Object.keys(value))
    if (!allowed.includes(key)) problem(`has an unknown key ${JSON.stringify(key)}`);
  const result: Address = {
    street: cleanText(value.street, BUSINESS_TEXT_MAX.street),
    locality: cleanText(value.locality, BUSINESS_TEXT_MAX.locality),
    country: cleanText(value.country, BUSINESS_TEXT_MAX.country),
  };
  if (value.region !== undefined) result.region = cleanText(value.region, BUSINESS_TEXT_MAX.region);
  if (value.postalCode !== undefined) result.postalCode = cleanText(value.postalCode, BUSINESS_TEXT_MAX.postalCode);
  return result;
}

function day(value: unknown): Day {
  if (typeof value !== 'string') return problem('a day must be text');
  const text = value.trim();
  if ((DAYS as readonly string[]).includes(text)) return text as Day;
  const spanish = SPANISH_DAYS[text.toLowerCase()];
  return spanish ?? problem(`${JSON.stringify(text)} is not a day (lun, mar, mié, jue, vie, sáb, dom)`);
}

function hours(value: unknown): HoursEntry[] {
  if (!Array.isArray(value) || value.length === 0) return problem('must be a non-empty list');
  return value.map((raw) => {
    if (!isRecord(raw)) return problem('each entry must be { label, days, opens?, closes? }');
    for (const key of Object.keys(raw))
      if (!['label', 'days', 'opens', 'closes'].includes(key)) problem(`has an unknown key ${JSON.stringify(key)}`);
    if (!Array.isArray(raw.days) || raw.days.length === 0) problem('days must be a non-empty list');
    const entry: HoursEntry = {
      label: cleanText(raw.label, BUSINESS_TEXT_MAX.hoursLabel),
      days: (raw.days as unknown[]).map(day),
    };
    if ((raw.opens === undefined) !== (raw.closes === undefined))
      problem('opens and closes go together, or neither (closed)');
    if (raw.opens !== undefined) {
      if (typeof raw.opens !== 'string' || !TIME.test(raw.opens)) problem('opens must be HH:MM');
      if (typeof raw.closes !== 'string' || !TIME.test(raw.closes)) problem('closes must be HH:MM');
      entry.opens = raw.opens as string;
      entry.closes = raw.closes as string;
    }
    return entry;
  });
}

// The range of the brief schema. Adding 0 turns -0 into 0, which is what JSON keeps.
function coordinate(value: unknown, name: string, limit: number): number {
  if (typeof value !== 'number' || !(Math.abs(value) <= limit))
    return problem(`${name} must be a number between -${limit} and ${limit}, with a decimal point`);
  return value + 0;
}

function geo(value: unknown): Geo {
  if (!isRecord(value)) return problem('must be { latitude, longitude }');
  for (const key of Object.keys(value))
    if (key !== 'latitude' && key !== 'longitude') problem(`has an unknown key ${JSON.stringify(key)}`);
  return {
    latitude: coordinate(value.latitude, 'latitude', 90),
    longitude: coordinate(value.longitude, 'longitude', 180),
  };
}

const DECIMAL = /^-?\d{1,3}(?:\.\d+)?$/;
/** Coordinates as they are typed: plain decimals with a point; anything else becomes a value `setData` refuses. */
export const geoFromText = (latitude: string, longitude: string): Geo => {
  const read = (text: string) => (DECIMAL.test(text) ? Number(text) : Number.NaN);
  return { latitude: read(latitude), longitude: read(longitude) };
};

/** The value of `name`, normalized; throws `Problem` with what is wrong. */
function checkValue(name: DataField, value: unknown): unknown {
  if (isCredential(name)) return cleanText(value, BUSINESS_TEXT_MAX.credential);
  switch (name) {
    case 'name':
    case 'tagline':
    case 'about':
    case 'areaServed':
      return cleanText(value, BUSINESS_TEXT_MAX[name]);
    case 'email': {
      const text = cleanText(value, 254);
      return EMAIL.test(text) ? text : problem('must be an email address');
    }
    case 'mapsUrl':
      return httpsUrl(value);
    case 'phone':
    case 'whatsapp':
      return phone(value);
    case 'address':
      return address(value);
    case 'hours':
      return hours(value);
    case 'geo':
      return geo(value);
    case 'profiles': {
      if (!Array.isArray(value)) return problem('must be a list of https URLs');
      return [...new Set(value.map(httpsUrl))];
    }
    default:
      return problem('is not a known field');
  }
}

const named = (name: string, run: () => unknown) => {
  try {
    return run();
  } catch (error) {
    if (error instanceof Problem) throw new InvalidBusinessDataError(`${name}: ${error.message}`);
    throw error;
  }
};

function withValue(business: Business, name: DataField, next: DataValue): Business {
  return { ...business, fields: { ...business.fields, [name]: next } };
}

/**
 * Harvi's own value, or a correction: found, from Harvi, never confirmed (AC-9). With the category, a credential must
 * be one it requires. Fails naming the field, and nothing changes.
 */
export function setData(business: Business, name: DataField, value: unknown, category?: string): Business {
  if (!isDataField(name)) throw new InvalidBusinessDataError(`${name}: is not a known field (${fieldList()})`);
  if (isCredential(name) && category !== undefined && !credentialsFor(category).includes(name.slice(11)))
    throw new InvalidBusinessDataError(`${name}: the category ${JSON.stringify(category)} does not require it`);
  const checked = named(name, () => checkValue(name, value));
  return withValue(business, name, { state: 'found', value: checked, source: 'Harvi' });
}

const fieldList = (fields: readonly string[] = DATA_FIELDS) =>
  [...fields, ...[...KNOWN_CREDENTIALS].map((id) => `credential:${id}`)].join(', ');

/** Confirms what was found or inferred, as it is. */
export function confirmData(business: Business, name: DataField, by: string): Business {
  const current = business.fields[name as keyof Business['fields']] as DataValue | undefined;
  if (!current) throw new InvalidBusinessDataError(`${name}: nothing to confirm yet; give a value first`);
  if (current.state === 'confirmed') return business;
  return withValue(business, name, { ...current, state: 'confirmed', confirmedBy: by, delegated: false });
}

/** Confirms every field that was found or inferred (AC-1). */
export function confirmAll(business: Business, by: string): Business {
  let next = business;
  for (const [name, value] of Object.entries(business.fields))
    if (value && value.state !== 'confirmed') next = confirmData(next, name as DataField, by);
  return next;
}

/** "No aplica" for a credential the category requires: confirmed, with no value (FR-005). */
export function markNotApplicable(business: Business, name: DataField, by: string): Business {
  if (!isCredential(name))
    throw new InvalidBusinessDataError(`${name}: only a credential can be marked as not applicable`);
  return withValue(business, name, {
    state: 'confirmed',
    value: null,
    source: 'Harvi',
    confirmedBy: by,
    delegated: false,
  });
}

/** "No sé, elegí vos" for the tagline: the sample of the tone chosen in step 4, confirmed and delegated (D3-A). */
export function pickTagline(business: Business, sample: string, by: string): Business {
  const value = named('tagline', () => checkValue('tagline', sample));
  return withValue(business, 'tagline', {
    state: 'confirmed',
    value,
    source: 'steps.profile.samples',
    confirmedBy: by,
    delegated: true,
  });
}

/** What keeps step 5 from closing, by name; empty when it can close (FR-005, AC-5, AC-6). */
export function businessGaps(business: Business, category: string | undefined): string[] {
  const gaps: string[] = [];
  const fields = business.fields as Record<string, DataValue | undefined>;
  const required = [...REQUIRED, ...credentialsFor(category).map((id) => `credential:${id}`)];
  for (const name of required) if (!fields[name]) gaps.push(name);
  for (const [name, value] of Object.entries(fields))
    if (value && value.state !== 'confirmed') gaps.push(`${name} (to confirm)`);
  if (!CHANNELS.some((channel) => fields[channel]?.state === 'confirmed') && !CHANNELS.some((c) => fields[c]))
    gaps.push('a contact channel: phone, whatsapp or email');
  return gaps;
}

// ---- what is saved ----

const FIELD_KEYS = ['state', 'value', 'source', 'quote', 'confirmedBy', 'delegated'];
const STATES: readonly string[] = ['found', 'inferred', 'confirmed'];

/** Reads `steps.business` as saved; an absent step is empty. Fails naming the field that has another shape. */
export function parseBusinessStep(saved: unknown): Business {
  if (saved === undefined) return emptyBusiness();
  const fail = (at: string, text: string) => new InvalidBusinessStepError(`steps.business${at} ${text}`);
  if (!isRecord(saved)) throw fail('', 'must be an object');
  if (saved.version !== 1) throw fail('.version', 'must be 1');
  if (!isRecord(saved.fields)) throw fail('.fields', 'must be an object');
  let business = emptyBusiness();
  for (const [key, raw] of Object.entries(saved.fields)) {
    // The alt of the hero left this step for the cover of steps.content (US-25 T015): an old one is dropped.
    if (key === 'imageAlt') continue;
    const at = `.fields[${JSON.stringify(key)}]`;
    if (!isDataField(key)) throw fail(at, 'is not a known field');
    if (!isRecord(raw)) throw fail(at, 'must be an object');
    for (const extra of Object.keys(raw))
      if (!FIELD_KEYS.includes(extra)) throw fail(`${at}.${extra}`, 'is not a known key');
    if (typeof raw.state !== 'string' || !STATES.includes(raw.state))
      throw fail(`${at}.state`, `must be one of: ${STATES.join(', ')}`);
    const notApplicable = raw.value === null && isCredential(key) && raw.state === 'confirmed';
    let value: unknown = null;
    if (!notApplicable) {
      try {
        value = checkValue(key, raw.value);
      } catch (error) {
        if (error instanceof Problem) throw fail(`${at}.value`, error.message);
        throw error;
      }
    }
    for (const text of ['source', 'quote'] as const)
      if (raw[text] !== undefined && typeof raw[text] !== 'string') throw fail(`${at}.${text}`, 'must be text');
    if (raw.state === 'confirmed') {
      if (typeof raw.confirmedBy !== 'string' || raw.confirmedBy === '')
        throw fail(`${at}.confirmedBy`, 'must be text');
      if (typeof raw.delegated !== 'boolean') throw fail(`${at}.delegated`, 'must be true or false');
    }
    business = withValue(business, key, {
      state: raw.state as State,
      value,
      ...(typeof raw.source === 'string' ? { source: raw.source } : {}),
      ...(typeof raw.quote === 'string' ? { quote: raw.quote } : {}),
      ...(raw.state === 'confirmed'
        ? { confirmedBy: raw.confirmedBy as string, delegated: raw.delegated as boolean }
        : {}),
    });
  }
  return business;
}

// ---- the proposal of the reading agent (FR-003, D3-A) ----

export interface ProposedData {
  value: unknown;
  kind: 'found' | 'inferred';
  source: string;
  quote?: string;
}

/** Everything but the coordinates: those are only of Harvi (ADR-0043 point 4). */
const PROPOSABLE = DATA_FIELDS.filter((name) => name !== 'geo');
const PROPOSED_KEYS = ['value', 'kind', 'source', 'quote'];

/**
 * Validates the `business` key of a proposal whole; fails naming the first field that does not hold. `sources` are the
 * inventory's text files; a found value needs the phrase it was copied from (`quote`, at most `maxQuote` characters).
 */
export function parseProposedBusiness(
  input: unknown,
  sources: ReadonlySet<string>,
  maxQuote: number,
  fail: (at: string, problem: string) => Error,
): Partial<Record<DataField, ProposedData>> {
  if (!isRecord(input)) throw fail('.business', 'must be an object');
  const result: Partial<Record<DataField, ProposedData>> = {};
  for (const [key, raw] of Object.entries(input)) {
    const at = `.business[${JSON.stringify(key)}]`;
    if (!isDataField(key) || key === 'geo') throw fail(at, `is not a known field (allowed: ${fieldList(PROPOSABLE)})`);
    if (!isRecord(raw)) throw fail(at, 'must be an object');
    for (const extra of Object.keys(raw))
      if (!PROPOSED_KEYS.includes(extra)) throw fail(`${at}.${extra}`, 'is not a known key');
    let value: unknown;
    try {
      value = checkValue(key, raw.value);
    } catch (error) {
      if (error instanceof Problem) throw fail(`${at}.value`, error.message);
      throw error;
    }
    if (raw.kind !== 'found' && raw.kind !== 'inferred') throw fail(`${at}.kind`, 'must be "found" or "inferred"');
    if (typeof raw.source !== 'string' || !sources.has(raw.source))
      throw fail(
        `${at}.source`,
        `${JSON.stringify(raw.source)} is not a text, brand manual or prices file of the inventory`,
      );
    if (raw.quote !== undefined && typeof raw.quote !== 'string') throw fail(`${at}.quote`, 'must be text');
    if (raw.kind === 'found' && (raw.quote === undefined || raw.quote.trim() === ''))
      throw fail(`${at}.quote`, 'is required for a found value: copy the phrase from the file');
    if (typeof raw.quote === 'string') {
      if (length(raw.quote) > maxQuote) throw fail(`${at}.quote`, `is longer than ${maxQuote} characters`);
      const hidden = textProblem(raw.quote);
      if (hidden) throw fail(`${at}.quote`, hidden);
    }
    result[key] = {
      value,
      kind: raw.kind,
      source: raw.source,
      ...(typeof raw.quote === 'string' ? { quote: raw.quote } : {}),
    };
  }
  return result;
}

const normalized = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Whether a found value is in the phrase it was copied from (security review M2): an agent cannot pair an invented
 * phone or credential with a real phrase of the file. A value that is not there is saved as inferred.
 */
export function quoteHoldsValue(name: DataField, value: unknown, quote: string): boolean {
  const said = normalized(quote);
  const holds = (text: string) => said.includes(normalized(text));
  if (typeof value === 'string') return holds(value);
  if (name === 'phone' || name === 'whatsapp') {
    const { display, e164 } = value as PhoneNumber;
    return holds(display) || digits(quote).includes(digits(e164));
  }
  if (name === 'address') return holds((value as Address).street);
  if (name === 'hours') return (value as HoursEntry[]).every((entry) => holds(entry.label));
  if (name === 'profiles') return (value as string[]).every((url) => holds(url.replace(/\/$/, '')));
  return false;
}

export interface BusinessCandidate {
  value: unknown;
  state: 'found' | 'inferred';
  source: string;
  quote?: string;
}

/** Adds what the agent proposed; a confirmed value is never changed (principle XI). */
export function mergeProposedBusiness(
  saved: Business,
  candidates: Partial<Record<DataField, BusinessCandidate>>,
): { business: Business; notices: string[] } {
  let business = saved;
  const notices: string[] = [];
  for (const [name, candidate] of Object.entries(candidates) as [DataField, BusinessCandidate][]) {
    const current = (saved.fields as Record<string, DataValue | undefined>)[name];
    if (current?.state === 'confirmed') {
      notices.push(`${name}: already confirmed; the proposal did not change it`);
      continue;
    }
    business = withValue(business, name, {
      state: candidate.state,
      value: candidate.value,
      source: candidate.source,
      ...(candidate.quote === undefined ? {} : { quote: candidate.quote }),
    });
  }
  return { business, notices };
}
