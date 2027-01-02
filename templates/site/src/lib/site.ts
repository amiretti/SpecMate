// The validator of relevamiento.json (US-14, plan decision 1): the only definition of the brief schema. HTML,
// JSON-LD and metadata all render from the `Site` it returns. It throws naming the offending field by its full path
// (`brief.contact.email.confirmedBy`), so bad data fails the build. Every publishable datum carries `source` and
// `confirmedBy` (constitution XI): a required one must be confirmed; an unconfirmed optional one is dropped. An
// unknown key fails at every level (FR-011), so a typo never makes a datum vanish. No dependencies.
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

export const SCHEMA_VERSION = 1;
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export type Day = (typeof DAYS)[number];
/**
 * What the visitor may be asked to do (US-27): the actions of the CLI's relevamiento, which
 * packages/cli/test/text-limits.test.ts holds to this list. The button of each one is in action.ts.
 */
export const ACTIONS = ['call', 'whatsapp', 'book', 'visit', 'quote'] as const;
export type Action = (typeof ACTIONS)[number];
const isAction = (value: unknown): value is Action => (ACTIONS as readonly unknown[]).includes(value);
export type AiCrawlerPolicy = 'allow' | 'block';

export interface AllowedOrigin {
  origin: string;
  reason: string;
}

export interface Hours {
  label: string;
  days: Day[];
  opens?: string;
  closes?: string;
}

export interface Address {
  street: string;
  locality: string;
  region?: string;
  postalCode?: string;
  country: string;
}

export interface PhoneNumber {
  display: string;
  e164: string;
}

export interface Contact {
  phone?: PhoneNumber;
  whatsapp?: PhoneNumber;
  email?: string;
}

export type Section = { id: string; title: string; body: string } | { id: string; title: string; items: string[] };

/**
 * A component name, a capital and then letters or digits: a section variant and the name of an a-medida section. It
 * lives here, not in sections.ts, because the CLI loads this module alone to validate a brief (node-site-brief.ts).
 */
export const COMPONENT_NAME = /^[A-Z][A-Za-z0-9]*$/;

/** The content of an a-medida section (US-25 FR-008): a title and a text or a list, as a free section. */
export type CustomContent = { title: string; text: string } | { title: string; items: string[] };

/** A photo of the brief: a repo-relative file directly in src/assets/photos/ (src/lib/photos.ts publishes it). */
export interface Photo {
  file: string;
  alt: string;
}

export interface TeamMember {
  name: string;
  role: string;
  bio?: string;
  photo?: Photo;
}

export interface GalleryItem extends Photo {
  caption?: string;
}

export interface Price {
  concept: string;
  /** As written in the brief: no currency nor number format is applied. */
  price: string;
  detail?: string;
}

export interface Testimonial {
  text: string;
  /** The given name and the initial of the family name ("Marta G."): the full surname never leaves the parser. */
  author: string;
  context?: string;
}

export interface Logo {
  /** Repo-relative path of the logo for light backgrounds. */
  light: string;
  /** Repo-relative path of the logo for dark backgrounds. */
  dark?: string;
  alt: string;
}

export interface Site {
  url: string;
  aiCrawlers: AiCrawlerPolicy;
  exampleNotice?: string;
  name: string;
  tagline: string;
  about: string;
  /** What sets the business apart, in the client's words, and what the visitor is asked to do (US-27). */
  differentiator?: string;
  action?: Action;
  /** At least one confirmed channel. */
  contact: Contact;
  hours: Hours[];
  address?: Address;
  areaServed: string[];
  geo?: { latitude: number; longitude: number };
  /** The map behind Ubicación (ADR-0043), only with the address and the coordinates confirmed too. */
  map?: { file: string; sha256: string };
  mapsUrl?: string;
  profiles: string[];
  faq: Array<{ question: string; answer: string }>;
  /** Data a regulated category must show (a license number, a bar registration), each with its label (US-19 D4-A). */
  credentials: Array<{ label: string; value: string }>;
  sections: Section[];
  /** The confirmed team, prices and testimonials (US-22); no product variant shows them until US-24. */
  team: TeamMember[];
  gallery: GalleryItem[];
  prices: Price[];
  testimonials: Testimonial[];
  /** The confirmed content of each a-medida section, by its component name (US-25 FR-008, brief.custom). */
  custom: Record<string, CustomContent>;
  logo?: Logo;
  /** The photo of the hero, also the Open Graph image; without a confirmed one the site has none (US-25 T015). */
  image?: Photo;
  /** Third-party origins a page may request (ADR-0030), each with its reason; checked by `check:origins`. */
  allowedOrigins: AllowedOrigin[];
}

export interface ParseOptions {
  /** Root of the site repo: logo paths resolve against it and must stay inside it. */
  root: string;
}

type Rec = Record<string, unknown>;
/** Reads one key of an untyped record (TS index-signature access without a literal-key lint clash). */
const field = (record: Rec, key: string): unknown => record[key];
const isRecord = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

const SOURCED = ['source', 'confirmedBy'] as const;

/**
 * Maximum length of every publishable text (US-22 FR-007, D3; #75), in characters as a reader sees them (graphemes),
 * on the trimmed text. Over it the build fails naming the path, like any other bad datum. The CLI keeps its own caps at
 * or under these (packages/cli/test/text-limits.test.ts).
 */
export const TEXT_LIMITS = Object.freeze({
  name: 60,
  tagline: 120,
  about: 1000,
  differentiator: 280,
  sectionTitle: 80,
  sectionBody: 1000,
  sectionItem: 120,
  faqQuestion: 160,
  faqAnswer: 600,
  credentialLabel: 60,
  credentialValue: 120,
  hoursLabel: 60,
  areaServed: 80,
  street: 120,
  locality: 80,
  region: 80,
  postalCode: 20,
  country: 60,
  phoneDisplay: 30,
  logoAlt: 160,
  exampleNotice: 200,
  teamName: 80,
  teamRole: 80,
  teamBio: 400,
  priceConcept: 80,
  price: 40,
  priceDetail: 200,
  testimonialText: 400,
  authorGiven: 40,
  authorFamily: 40,
  testimonialContext: 80,
  photoAlt: 160,
  galleryCaption: 160,
});

/**
 * Most code points one character may hold (security review of US-22): combining marks never end a character, so
 * without this a capped text could weigh megabytes. The longest emoji in use, a kiss with two skin tones, has 10.
 */
export const MAX_CHARACTER_CODE_POINTS = 10;

const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });
/**
 * Characters as a reader counts them: "á" (composed or not), "ñ" and an emoji made of several code points are one.
 * Fails naming `at` when one character holds more than MAX_CHARACTER_CODE_POINTS code points.
 */
function characters(value: string, at: string): number {
  let count = 0;
  for (const { segment } of graphemes.segment(value)) {
    const points = [...segment].length;
    if (points > MAX_CHARACTER_CODE_POINTS) {
      fail(at, `has a character of ${points} code points (max ${MAX_CHARACTER_CODE_POINTS})`);
    }
    count += 1;
  }
  return count;
}
// Anchors the page already uses; their headings take `titulo-<anchor>`, and so does each free section's heading, so a
// section id must be none of these and must not start with "titulo" (security review of US-14).
const RESERVED_IDS = new Set(['contenido', 'titulo', 'nosotros', 'horarios', 'ubicacion', 'contacto', 'preguntas']);
const SECTION_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Where an image of the brief may live and in which formats; the files published are exactly the validated ones. */
interface AssetFolder {
  dir: string;
  file: RegExp;
  formats: string;
}
// Logos: every format is converted to AVIF and WebP at build time, SVG included (src/lib/logo.ts).
const LOGO: AssetFolder = {
  dir: 'src/assets/brand/',
  file: /\.(svg|png|jpe?g|webp)$/i,
  formats: 'svg, png, jpg, jpeg or webp',
};
// Photos of the team and the gallery (US-22 FR-004): no SVG, a photo is a raster (src/lib/photos.ts).
const PHOTO: AssetFolder = {
  dir: 'src/assets/photos/',
  file: /\.(png|jpe?g|webp)$/i,
  formats: 'png, jpg, jpeg or webp',
};

/** The only place the map of the site may be (ADR-0043); its content is checked by src/lib/map.ts, which the build runs. */
export const MAP_FILE = 'src/assets/map/ubicacion.svg';
const SHA256 = /^[0-9a-f]{64}$/;

function fail(at: string, problem: string): never {
  throw new Error(`relevamiento: "${at}" ${problem}`);
}

const join = (parent: string, key: string) => (parent ? `${parent}.${key}` : key);

function record(value: unknown, at: string): Rec {
  if (!isRecord(value)) fail(at, 'must be an object');
  return value;
}

/** A record whose keys are all in `allowed` (plus `$comment`); an unknown key fails naming it (FR-011). */
function strict(value: unknown, at: string, allowed: readonly string[]): Rec {
  const item = record(value, at);
  for (const key of Object.keys(item)) {
    if (key !== '$comment' && !allowed.includes(key)) fail(join(at, key), 'is not a known field (typo?)');
  }
  return item;
}

/** A non-empty, well-formed string, trimmed; with `max`, at most that many characters (FR-007). */
function text(parent: Rec, key: string, at: string, max?: number): string {
  const value = parent[key];
  if (typeof value !== 'string' || value.trim() === '') fail(at, 'must be a non-empty string');
  // A lone surrogate would later fail URL encoding without naming the field.
  if (!value.isWellFormed()) fail(at, 'must be well-formed text (it holds a lone surrogate)');
  const trimmed = value.trim();
  if (max !== undefined) {
    const length = characters(trimmed, at);
    if (length > max) fail(at, `has ${length} characters (max ${max})`);
  }
  return trimmed;
}

function optionalText(parent: Rec, key: string, at: string, max?: number): string | undefined {
  return parent[key] === undefined ? undefined : text(parent, key, at, max);
}

function list(parent: Rec, key: string, at: string): unknown[] {
  const value = parent[key];
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(at, 'must be an array');
  return value;
}

/** Checks `source` (always required) and `confirmedBy`; returns whether the datum is confirmed (FR-002). */
function confirmed(item: Rec, at: string): boolean {
  text(item, 'source', `${at}.source`);
  const by = field(item, 'confirmedBy');
  if (by === undefined) return false;
  if (typeof by !== 'string') fail(`${at}.confirmedBy`, 'must be text: who confirmed it, how and when');
  if (!by.isWellFormed()) fail(`${at}.confirmedBy`, 'must be well-formed text (it holds a lone surrogate)');
  return by.trim() !== '';
}

function required(item: Rec, at: string): void {
  if (!confirmed(item, at)) {
    fail(`${at}.confirmedBy`, 'is required: the client must confirm this datum (who confirmed it, how and when)');
  }
}

const digits = (value: string) => value.replace(/\D/g, '');
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// Strict on purpose (security review): no ?, #, %, &, quotes, whitespace or control chars, which would add
// headers to a mailto: URL or break out of an attribute. Plain ASCII local part and a dotted host name.
const EMAIL =
  /^[A-Za-z0-9._+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

function siteUrl(value: unknown, at: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(at, 'is required (absolute https URL)');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    fail(at, `must be an absolute https URL, got ${JSON.stringify(value)}`);
  }
  if (url.protocol !== 'https:') fail(at, `must use https, got ${JSON.stringify(value)}`);
  if (url.search || url.hash || url.username || url.password)
    fail(at, 'must not carry a query, fragment or credentials');
  // pageUrl resolves every page from the origin: a path here would be silently dropped.
  if (url.pathname !== '/') fail(at, `must be the site origin, without a path (got ${url.pathname})`);
  return url.href.replace(/\/+$/, '');
}

function httpsUrl(value: unknown, at: string): string {
  let url: URL | undefined;
  try {
    url = typeof value === 'string' ? new URL(value) : undefined;
  } catch {
    url = undefined;
  }
  if (url?.protocol !== 'https:') fail(at, `must be an https URL, got ${JSON.stringify(value)}`);
  if (url.username || url.password) fail(at, 'must not carry credentials');
  return url.href;
}

/** An allow-listed origin: `https://host[:port]` exactly (no path, query or credentials) plus its reason. */
function parseAllowedOrigin(raw: unknown, i: number): AllowedOrigin {
  const at = `brief.allowedOrigins[${i}]`;
  const item = strict(raw, at, ['origin', 'reason']);
  const value = field(item, 'origin');
  const url = new URL(httpsUrl(value, `${at}.origin`));
  if (value !== url.origin) fail(`${at}.origin`, `must be an origin like https://host, got ${JSON.stringify(value)}`);
  // A wildcard host parses as a URL but is not an origin: it must not read as an allow-list of a whole domain.
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(url.hostname)) {
    fail(`${at}.origin`, `must name one exact host, without wildcards, got ${JSON.stringify(value)}`);
  }
  return { origin: url.origin, reason: text(item, 'reason', `${at}.reason`) };
}

/** A required text datum: `{ text, source, confirmedBy }`. */
function requiredText(brief: Rec, key: 'name' | 'tagline' | 'about'): string {
  const at = `brief.${key}`;
  const item = strict(field(brief, key), at, ['text', ...SOURCED]);
  required(item, at);
  return text(item, 'text', `${at}.text`, TEXT_LIMITS[key]);
}

/** US-27: optional; its form is checked even when unconfirmed, and only a confirmed one reaches the site. */
function parseDifferentiator(raw: unknown): string | undefined {
  if (raw === undefined) return undefined;
  const at = 'brief.differentiator';
  const item = strict(raw, at, ['text', ...SOURCED]);
  const value = text(item, 'text', `${at}.text`, TEXT_LIMITS.differentiator);
  return confirmed(item, at) ? value : undefined;
}

function parseAction(raw: unknown): Action | undefined {
  if (raw === undefined) return undefined;
  const at = 'brief.action';
  const item = strict(raw, at, ['value', ...SOURCED]);
  const value = field(item, 'value');
  if (!isAction(value)) return fail(`${at}.value`, `must be one of: ${ACTIONS.join(', ')}`);
  return confirmed(item, at) ? value : undefined;
}

/** A phone or WhatsApp number; its format is checked even when unconfirmed. */
function parseNumber(raw: unknown, at: string): PhoneNumber | undefined {
  const item = strict(raw, at, ['display', 'e164', ...SOURCED]);
  const ok = confirmed(item, at);
  const e164 = text(item, 'e164', `${at}.e164`);
  if (!/^\+\d{8,15}$/.test(e164)) fail(`${at}.e164`, 'must be +<country><number>, 8 to 15 digits');
  const display = text(item, 'display', `${at}.display`, TEXT_LIMITS.phoneDisplay);
  if (digits(display) !== digits(e164)) fail(`${at}.display`, `must have the same digits as ${at}.e164`);
  return ok ? { display, e164 } : undefined;
}

/** Phone, WhatsApp and email are separate channels (FR-005); at least one must be confirmed (FR-004). */
function parseContact(raw: unknown): Contact {
  const at = 'brief.contact';
  const item = strict(raw ?? {}, at, ['phone', 'whatsapp', 'email']);
  const contact: Contact = {};
  const unconfirmed: string[] = [];
  for (const channel of ['phone', 'whatsapp'] as const) {
    const value = field(item, channel);
    if (value === undefined) continue;
    const number = parseNumber(value, `${at}.${channel}`);
    if (number) contact[channel] = number;
    else unconfirmed.push(`"${at}.${channel}.confirmedBy"`);
  }
  const rawEmail = field(item, 'email');
  if (rawEmail !== undefined) {
    const email = strict(rawEmail, `${at}.email`, ['address', ...SOURCED]);
    const ok = confirmed(email, `${at}.email`);
    const address = text(email, 'address', `${at}.email.address`);
    if (!EMAIL.test(address)) fail(`${at}.email.address`, 'must be an email address');
    if (ok) contact.email = address;
    else unconfirmed.push(`"${at}.email.confirmedBy"`);
  }
  if (Object.keys(contact).length === 0) {
    const missing = unconfirmed.length > 0 ? `; unconfirmed: ${unconfirmed.join(', ')}` : '';
    fail(at, `needs at least one confirmed contact channel (phone, whatsapp or email)${missing}`);
  }
  return contact;
}

function parseHours(raw: unknown, i: number): Hours | undefined {
  const at = `brief.hours[${i}]`;
  const item = strict(raw, at, ['label', 'days', 'opens', 'closes', ...SOURCED]);
  const ok = confirmed(item, at);
  const label = text(item, 'label', `${at}.label`, TEXT_LIMITS.hoursLabel);
  const days = field(item, 'days');
  if (!Array.isArray(days) || days.length === 0 || !days.every((d) => (DAYS as readonly unknown[]).includes(d))) {
    fail(`${at}.days`, `must list days among ${DAYS.join(', ')}`);
  }
  let hours: Hours = { label, days: days as Day[] };
  const { opens, closes } = item;
  if (opens !== undefined || closes !== undefined) {
    if (opens === undefined || closes === undefined) fail(at, 'needs both opens and closes, or neither (closed)');
    if (typeof opens !== 'string' || !TIME.test(opens)) fail(`${at}.opens`, 'must be HH:MM');
    if (typeof closes !== 'string' || !TIME.test(closes)) fail(`${at}.closes`, 'must be HH:MM');
    hours = { ...hours, opens, closes };
  }
  return ok ? hours : undefined;
}

function parseAddress(raw: unknown): Address | undefined {
  if (raw === undefined) return undefined;
  const at = 'brief.address';
  const item = strict(raw, at, ['street', 'locality', 'region', 'postalCode', 'country', ...SOURCED]);
  const ok = confirmed(item, at);
  const address: Address = {
    street: text(item, 'street', `${at}.street`, TEXT_LIMITS.street),
    locality: text(item, 'locality', `${at}.locality`, TEXT_LIMITS.locality),
    country: text(item, 'country', `${at}.country`, TEXT_LIMITS.country),
  };
  const region = optionalText(item, 'region', `${at}.region`, TEXT_LIMITS.region);
  const postalCode = optionalText(item, 'postalCode', `${at}.postalCode`, TEXT_LIMITS.postalCode);
  if (region !== undefined) address.region = region;
  if (postalCode !== undefined) address.postalCode = postalCode;
  return ok ? address : undefined;
}

function coordinate(item: Rec, key: string, at: string, limit: number): number {
  const value = field(item, key);
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > limit) {
    fail(at, `must be a number between -${limit} and ${limit}`);
  }
  return value;
}

function parseGeo(raw: unknown): Site['geo'] {
  if (raw === undefined) return undefined;
  const at = 'brief.geo';
  const item = strict(raw, at, ['latitude', 'longitude', ...SOURCED]);
  const ok = confirmed(item, at);
  const latitude = coordinate(item, 'latitude', `${at}.latitude`, 90);
  const longitude = coordinate(item, 'longitude', `${at}.longitude`, 180);
  return ok ? { latitude, longitude } : undefined;
}

function parseMapsUrl(raw: unknown): string | undefined {
  if (raw === undefined) return undefined;
  const at = 'brief.mapsUrl';
  const item = strict(raw, at, ['url', ...SOURCED]);
  const ok = confirmed(item, at);
  const url = httpsUrl(field(item, 'url'), `${at}.url`);
  return ok ? url : undefined;
}

function parseSections(brief: Rec): Section[] {
  const seen = new Set<string>();
  return list(brief, 'sections', 'brief.sections').flatMap((raw, i) => {
    const at = `brief.sections[${i}]`;
    const item = strict(raw, at, ['id', 'title', 'body', 'items', ...SOURCED]);
    const ok = confirmed(item, at);
    const id = text(item, 'id', `${at}.id`);
    if (!SECTION_ID.test(id)) fail(`${at}.id`, 'must be lowercase letters, digits and hyphens (it is the anchor)');
    if (RESERVED_IDS.has(id) || id === 'titulo' || id.startsWith('titulo-') || seen.has(id))
      fail(`${at}.id`, `"${id}" is already used on the page`);
    seen.add(id);
    const title = text(item, 'title', `${at}.title`, TEXT_LIMITS.sectionTitle);
    const hasBody = field(item, 'body') !== undefined;
    const hasItems = field(item, 'items') !== undefined;
    if (hasBody === hasItems) fail(at, 'needs either body (a text) or items (a list), not both');
    let section: Section;
    if (hasBody) section = { id, title, body: text(item, 'body', `${at}.body`, TEXT_LIMITS.sectionBody) };
    else {
      const entries = list(item, 'items', `${at}.items`);
      if (entries.length === 0) fail(`${at}.items`, 'must list at least one item');
      const items = entries.map((_, j) =>
        text(entries as unknown as Rec, String(j), `${at}.items[${j}]`, TEXT_LIMITS.sectionItem),
      );
      section = { id, title, items };
    }
    return ok ? [section] : [];
  });
}

/**
 * brief.custom (US-25 FR-007, FR-008): { [Nombre]: { title, text | items, source, confirmedBy } }, keyed by the component
 * name of an a-medida section, with the limits of a free section. The form is checked always; only a confirmed entry is
 * returned. That the name is a section of the composition is checked by the build.
 */
function parseCustom(brief: Rec): Record<string, CustomContent> {
  const raw = field(brief, 'custom');
  if (raw === undefined) return {};
  const custom = record(raw, 'brief.custom');
  const entries = Object.keys(custom).flatMap((name): [string, CustomContent][] => {
    const at = `brief.custom.${name}`;
    if (!COMPONENT_NAME.test(name)) fail(at, 'must be a component name: a capital, then letters or digits');
    const item = strict(field(custom, name), at, ['title', 'text', 'items', ...SOURCED]);
    const ok = confirmed(item, at);
    const title = text(item, 'title', `${at}.title`, TEXT_LIMITS.sectionTitle);
    const hasText = field(item, 'text') !== undefined;
    if (hasText === (field(item, 'items') !== undefined))
      fail(at, 'needs either text (a text) or items (a list), not both');
    let content: CustomContent;
    if (hasText) content = { title, text: text(item, 'text', `${at}.text`, TEXT_LIMITS.sectionBody) };
    else {
      const entries = list(item, 'items', `${at}.items`);
      if (entries.length === 0) fail(`${at}.items`, 'must list at least one item');
      const items = entries.map((_, j) =>
        text(entries as unknown as Rec, String(j), `${at}.items[${j}]`, TEXT_LIMITS.sectionItem),
      );
      content = { title, items };
    }
    return ok ? [[name, content]] : [];
  });
  // fromEntries defines own data properties, so no name can reach a prototype.
  return Object.fromEntries(entries);
}

/** A repo-relative image directly in `folder.dir`, in one of its formats; never outside the repo nor the folder. */
function assetPath(item: Rec, key: string, at: string, root: string, folder: AssetFolder): string {
  const value = text(item, key, at);
  if (path.isAbsolute(value) || /^[\\/]/.test(value) || /^[A-Za-z]:/.test(value) || value.includes('\\')) {
    fail(at, 'must be a path relative to the repo, with forward slashes');
  }
  if (value.split('/').some((part) => part === '..' || part === '.' || part === '')) {
    fail(at, 'must not leave the repo (no "..", "." or empty segments)');
  }
  if (!value.startsWith(folder.dir) || value.slice(folder.dir.length).includes('/') || !folder.file.test(value)) {
    fail(at, `must be an image (${folder.formats}) directly in ${folder.dir}`);
  }
  const file = path.resolve(root, ...value.split('/'));
  let real: string;
  try {
    if (!statSync(file).isFile()) fail(at, `is not a file: ${value}`);
    real = realpathSync(file);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('relevamiento:')) throw error;
    fail(at, `does not exist in the repo: ${value}`);
  }
  // A symlink must resolve inside the repo (the folder itself may be a link out of it) and inside the repo's own
  // folder (not to another file or folder of the repo). An SVG logo's content is not filtered: it is never published
  // as SVG (src/lib/logo.ts rasterizes it).
  const base = realpathSync(root);
  const within = (dir: string) => {
    const rel = path.relative(dir, real);
    return !rel.startsWith('..') && !path.isAbsolute(rel);
  };
  if (!within(base)) fail(at, 'must not leave the repo (it resolves outside it)');
  if (!within(path.resolve(base, ...folder.dir.split('/'))))
    fail(at, `must not leave ${folder.dir} (it resolves outside it)`);
  return value;
}

/**
 * Why `file`, a path of the template's own code, cannot be read from the site in `root`, or undefined when it can: it is
 * a regular file exactly there, never a link nor inside a linked folder. Drawings and the map go inline into the page.
 */
export function placeProblem(root: string, file: string): string | undefined {
  const folder = `${path.posix.dirname(file)}/`;
  const at = path.join(root, file);
  const info = lstatSync(at, { throwIfNoEntry: false });
  if (info === undefined) return `does not exist in ${folder}`;
  if (!info.isFile()) return 'is not a regular file';
  return realpathSync(at) === path.join(realpathSync(root), file) ? undefined : `is outside ${folder}`;
}

/**
 * The map (ADR-0043): its one file and the sha256 of the bytes that were confirmed, checked confirmed or not; the build
 * compares it with the file (src/lib/map.ts). Confirmed, it needs the point and the address it shows.
 */
function parseMap(raw: unknown, root: string, site: Pick<Site, 'address' | 'geo'>): Site['map'] {
  if (raw === undefined) return undefined;
  const at = 'brief.map';
  const item = strict(raw, at, ['file', 'sha256', ...SOURCED]);
  const ok = confirmed(item, at);
  if (text(item, 'file', `${at}.file`) !== MAP_FILE) fail(`${at}.file`, `must be ${MAP_FILE}`);
  const sha256 = field(item, 'sha256');
  if (typeof sha256 !== 'string' || !SHA256.test(sha256)) {
    fail(`${at}.sha256`, 'must be the sha256 of the confirmed map (64 lowercase hexadecimal digits)');
  }
  const problem = placeProblem(root, MAP_FILE);
  if (problem !== undefined) fail(`${at}.file`, problem);
  if (!ok) return undefined;
  for (const key of ['address', 'geo'] as const) {
    if (!site[key]) fail(at, `needs a confirmed brief.${key}: the map shows that place`);
  }
  return { file: MAP_FILE, sha256 };
}

function parseLogo(raw: unknown, root: string): Logo | undefined {
  if (raw === undefined) return undefined;
  const at = 'brief.logo';
  const item = strict(raw, at, ['light', 'dark', 'alt', ...SOURCED]);
  const ok = confirmed(item, at);
  const logo: Logo = {
    light: assetPath(item, 'light', `${at}.light`, root, LOGO),
    alt: text(item, 'alt', `${at}.alt`, TEXT_LIMITS.logoAlt),
  };
  if (field(item, 'dark') !== undefined) logo.dark = assetPath(item, 'dark', `${at}.dark`, root, LOGO);
  return ok ? { light: logo.light, ...(logo.dark ? { dark: logo.dark } : {}), alt: logo.alt } : undefined;
}

const BRIEF_KEYS = [
  'exampleNotice',
  'site',
  'name',
  'tagline',
  'about',
  'differentiator',
  'action',
  'contact',
  'hours',
  'address',
  'areaServed',
  'geo',
  'map',
  'mapsUrl',
  'profiles',
  'faq',
  'credentials',
  'sections',
  'team',
  'gallery',
  'prices',
  'testimonials',
  'custom',
  'logo',
  'image',
  'allowedOrigins',
] as const;

/** Sets `key` on `target` only when the text is there: an absent optional text leaves no key behind. */
function withOptional<T extends object>(target: T, key: string, value: string | undefined): T {
  if (value !== undefined) Object.assign(target, { [key]: value });
  return target;
}

/** A photo of the brief: its file in src/assets/photos/, checked confirmed or not, and its alt (FR-004). */
function parsePhoto(item: Rec, at: string, root: string): Photo {
  return {
    file: assetPath(item, 'file', `${at}.file`, root, PHOTO),
    alt: text(item, 'alt', `${at}.alt`, TEXT_LIMITS.photoAlt),
  };
}

/**
 * The photo of the hero (US-25 T015): a file of the client with its alt, and like every optional datum it is published
 * only when confirmed. No photo of the template ever stands in for it (principle XI).
 */
function parseImage(raw: unknown, root: string): Photo | undefined {
  if (raw === undefined) return undefined;
  const at = 'brief.image';
  const item = strict(raw, at, ['file', 'alt', ...SOURCED]);
  const photo = parsePhoto(item, at, root);
  return confirmed(item, at) ? photo : undefined;
}

function parseTeamMember(raw: unknown, at: string, root: string): TeamMember | undefined {
  const item = strict(raw, at, ['name', 'role', 'bio', 'photo', ...SOURCED]);
  const name = text(item, 'name', `${at}.name`, TEXT_LIMITS.teamName);
  const role = text(item, 'role', `${at}.role`, TEXT_LIMITS.teamRole);
  const bio = optionalText(item, 'bio', `${at}.bio`, TEXT_LIMITS.teamBio);
  const rawPhoto = field(item, 'photo');
  const photo =
    rawPhoto === undefined
      ? undefined
      : parsePhoto(strict(rawPhoto, `${at}.photo`, ['file', 'alt']), `${at}.photo`, root);
  if (!confirmed(item, at)) return undefined;
  const member: TeamMember = withOptional({ name, role }, 'bio', bio);
  if (photo) member.photo = photo;
  return member;
}

function parseGalleryItem(raw: unknown, at: string, root: string): GalleryItem | undefined {
  const item = strict(raw, at, ['file', 'alt', 'caption', ...SOURCED]);
  const photo = parsePhoto(item, at, root);
  const caption = optionalText(item, 'caption', `${at}.caption`, TEXT_LIMITS.galleryCaption);
  return confirmed(item, at) ? withOptional(photo, 'caption', caption) : undefined;
}

function parsePrice(raw: unknown, at: string): Price | undefined {
  const item = strict(raw, at, ['concept', 'price', 'detail', ...SOURCED]);
  const concept = text(item, 'concept', `${at}.concept`, TEXT_LIMITS.priceConcept);
  const price = text(item, 'price', `${at}.price`, TEXT_LIMITS.price);
  const detail = optionalText(item, 'detail', `${at}.detail`, TEXT_LIMITS.priceDetail);
  return confirmed(item, at) ? withOptional({ concept, price }, 'detail', detail) : undefined;
}

// A testimonial comes from the client (US-22 FR-006): one copied from a review platform is not theirs to publish.
// A cheap net on the source and the context; the agents of US-25 are what keep the provenance true. It reads the letters
// as a person does: full width, accents and the Cyrillic ones that look Latin. Facebook is also where a client writes, so
// it needs a word of reviews beside it. No \b: an underscore is a letter for it, so "opiniones_google.txt" would pass.
export function namesReviewPlatform(value: string): boolean {
  const lookalikes: Record<string, string> = {
    '\u0430': 'a',
    '\u0435': 'e',
    '\u043E': 'o',
    '\u0440': 'p',
    '\u0441': 'c',
  };
  const plain = value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\u0430-\u044F]/g, (letter) => lookalikes[letter] ?? letter);
  if (/google|trip[^a-z0-9]?advisor|trustpilot|mercado[^a-z0-9]?libre/.test(plain)) return true;
  if (/(?<![a-z0-9])(?:maps|yelp|booking|g\.page)(?![a-z0-9])/.test(plain)) return true;
  return (
    /facebook|(?<![a-z0-9])fb\.com/.test(plain) &&
    /review|resena|opinion|calificacion|valoracion|recomendacion|estrella/.test(plain)
  );
}

function parseTestimonial(raw: unknown, at: string): Testimonial | undefined {
  const item = strict(raw, at, ['text', 'author', 'context', ...SOURCED]);
  const quote = text(item, 'text', `${at}.text`, TEXT_LIMITS.testimonialText);
  const author = strict(field(item, 'author'), `${at}.author`, ['given', 'family']);
  const given = text(author, 'given', `${at}.author.given`, TEXT_LIMITS.authorGiven);
  const family = optionalText(author, 'family', `${at}.author.family`, TEXT_LIMITS.authorFamily);
  const context = optionalText(item, 'context', `${at}.context`, TEXT_LIMITS.testimonialContext);
  const isConfirmed = confirmed(item, at);
  for (const key of ['source', 'context']) {
    if (namesReviewPlatform(String(field(item, key)))) {
      fail(
        `${at}.${key}`,
        'names a review platform: testimonials come from the client, never from Google, Maps or a review site',
      );
    }
  }
  if (!isConfirmed) return undefined;
  // Only the first character of the family name, as a reader sees it, leaves the parser (D4, AC-10).
  const initial = family === undefined ? undefined : graphemes.segment(family)[Symbol.iterator]().next().value?.segment;
  const published = initial === undefined ? given : `${given} ${initial.toUpperCase()}.`;
  return withOptional({ text: quote, author: published }, 'context', context);
}

/** Validates a parsed relevamiento.json and returns the Site every page renders from. */
export function parseRelevamiento(input: unknown, { root }: ParseOptions): Site {
  if (!isRecord(input)) throw new Error('relevamiento: the file must hold a JSON object');
  const file = strict(input, '', ['$schemaVersion', 'brief', 'steps']);
  if (field(file, '$schemaVersion') !== SCHEMA_VERSION) fail('$schemaVersion', `must be ${SCHEMA_VERSION}`);
  // The state of the relevamiento steps (ADR-0031) is defined by US-15..US-19; the build ignores it.
  if (field(file, 'steps') !== undefined) record(field(file, 'steps'), 'steps');
  const brief = strict(field(file, 'brief'), 'brief', BRIEF_KEYS);

  const settings = strict(field(brief, 'site'), 'brief.site', ['url', 'aiCrawlers', ...SOURCED]);
  required(settings, 'brief.site');
  const policy = field(settings, 'aiCrawlers') ?? 'allow';
  if (policy !== 'allow' && policy !== 'block') fail('brief.site.aiCrawlers', 'must be "allow" or "block"');

  const name = requiredText(brief, 'name');
  const tagline = requiredText(brief, 'tagline');
  const about = requiredText(brief, 'about');
  const contact = parseContact(field(brief, 'contact'));

  const hours = list(brief, 'hours', 'brief.hours').flatMap((raw, i) => parseHours(raw, i) ?? []);

  const areaServed = list(brief, 'areaServed', 'brief.areaServed').flatMap((raw, i) => {
    const at = `brief.areaServed[${i}]`;
    const item = strict(raw, at, ['name', ...SOURCED]);
    const zone = text(item, 'name', `${at}.name`, TEXT_LIMITS.areaServed);
    return confirmed(item, at) ? [zone] : [];
  });

  // Every profile URL must be https, confirmed or not: a bad URL fails instead of hiding.
  const profiles = list(brief, 'profiles', 'brief.profiles').flatMap((raw, i) => {
    const at = `brief.profiles[${i}]`;
    const item = strict(raw, at, ['url', ...SOURCED]);
    const url = httpsUrl(field(item, 'url'), `${at}.url`);
    return confirmed(item, at) ? [url] : [];
  });

  const faq = list(brief, 'faq', 'brief.faq').flatMap((raw, i) => {
    const at = `brief.faq[${i}]`;
    const item = strict(raw, at, ['question', 'answer', ...SOURCED]);
    const question = text(item, 'question', `${at}.question`, TEXT_LIMITS.faqQuestion);
    const answer = text(item, 'answer', `${at}.answer`, TEXT_LIMITS.faqAnswer);
    return confirmed(item, at) ? [{ question, answer }] : [];
  });

  const credentials = list(brief, 'credentials', 'brief.credentials').flatMap((raw, i) => {
    const at = `brief.credentials[${i}]`;
    const item = strict(raw, at, ['label', 'value', ...SOURCED]);
    const label = text(item, 'label', `${at}.label`, TEXT_LIMITS.credentialLabel);
    const value = text(item, 'value', `${at}.value`, TEXT_LIMITS.credentialValue);
    return confirmed(item, at) ? [{ label, value }] : [];
  });

  // US-22: optional lists, shown by the variants of US-24; only confirmed items reach the site.
  const team = list(brief, 'team', 'brief.team').flatMap(
    (raw, i) => parseTeamMember(raw, `brief.team[${i}]`, root) ?? [],
  );
  const gallery = list(brief, 'gallery', 'brief.gallery').flatMap(
    (raw, i) => parseGalleryItem(raw, `brief.gallery[${i}]`, root) ?? [],
  );
  const prices = list(brief, 'prices', 'brief.prices').flatMap((raw, i) => parsePrice(raw, `brief.prices[${i}]`) ?? []);
  const testimonials = list(brief, 'testimonials', 'brief.testimonials').flatMap(
    (raw, i) => parseTestimonial(raw, `brief.testimonials[${i}]`) ?? [],
  );

  const site: Site = {
    url: siteUrl(field(settings, 'url'), 'brief.site.url'),
    aiCrawlers: policy,
    name,
    tagline,
    about,
    contact,
    hours,
    areaServed,
    profiles,
    faq,
    credentials,
    sections: parseSections(brief),
    team,
    gallery,
    prices,
    testimonials,
    custom: parseCustom(brief),
    allowedOrigins: list(brief, 'allowedOrigins', 'brief.allowedOrigins').map(parseAllowedOrigin),
  };
  const differentiator = parseDifferentiator(field(brief, 'differentiator'));
  if (differentiator !== undefined) site.differentiator = differentiator;
  const action = parseAction(field(brief, 'action'));
  if (action) site.action = action;
  const address = parseAddress(field(brief, 'address'));
  if (address) site.address = address;
  const geo = parseGeo(field(brief, 'geo'));
  if (geo) site.geo = geo;
  const map = parseMap(field(brief, 'map'), root, site);
  if (map) site.map = map;
  const maps = parseMapsUrl(field(brief, 'mapsUrl'));
  if (maps) site.mapsUrl = maps;
  const logo = parseLogo(field(brief, 'logo'), root);
  if (logo) site.logo = logo;
  const image = parseImage(field(brief, 'image'), root);
  if (image) site.image = image;
  // A text of the template, outside principle XI (US-22 D2): the notice that the business is invented, written by
  // Harvi, not by the client, so it takes no provenance. It has a cap like every published text.
  const notice = optionalText(brief, 'exampleNotice', 'brief.exampleNotice', TEXT_LIMITS.exampleNotice);
  if (notice !== undefined) site.exampleNotice = notice;
  return site;
}

/** Reads and validates a relevamiento.json file; a missing or malformed file fails naming it (FR-001). */
export function loadRelevamiento(file: string, root: string): Site {
  let raw: string;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(`relevamiento: cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `relevamiento: ${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return parseRelevamiento(json, { root });
}

/** "07:00" -> "7:00". */
const clock = (time: string) => time.replace(/^0(\d)/, '$1');

/** Visible hours text; the schema uses the same opens/closes pair (FR-004). */
export function hoursText(hours: Hours): string {
  return hours.opens && hours.closes ? `${clock(hours.opens)} a ${clock(hours.closes)}` : 'Cerrado';
}

/** One-line postal address, as shown and as searched. */
export function addressText(address: Address): string {
  return [address.street, address.locality, address.region, address.postalCode, address.country]
    .filter((part) => part !== undefined)
    .join(', ');
}

/** A Google Maps search built only from the confirmed address (ADR-0035), never Places data. */
export function mapsUrl(address: Address): string {
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', addressText(address));
  return url.href;
}

/** "Cómo llegar" (FR-009): the confirmed Maps link if there is one, else the address search; only with an address. */
export function directionsUrl(site: Pick<Site, 'address' | 'mapsUrl'>): string | undefined {
  if (!site.address) return undefined;
  return site.mapsUrl ?? mapsUrl(site.address);
}

/** Absolute URL of a path of the site. */
export function pageUrl(site: Pick<Site, 'url'>, path: string): string {
  return new URL(path, `${site.url}/`).href;
}
