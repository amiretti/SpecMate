// The content of the site (US-25 FR-004 to FR-007, ADR-0041, ADR-0032 point 3; data-model.md `steps.content`): the
// cover (the photo of the hero), the free sections, the team, the prices, the testimonials, the gallery and the a-medida
// sections. An agent proposes them
// from the client's material; this module validates the proposal whole, and nothing in it is confirmed until Harvi
// says so. Unlike `profile`, a quote that is not in its file rejects the item: content is published, so what cannot be
// traced to the client's own words is not kept, not even as inferred. Photos are chosen by the number of the inventory
// list, never by path (security review of US-18, M1), and their copy gets a name of its own. Only what Harvi confirmed
// reaches the brief, each item with its `source` and `confirmedBy` (principle XI). No model is called here.
import { choose } from './choice.ts';
import { SpecmateError } from './errors.ts';
import { extension, filesOfKind } from './inventory.ts';
import { SIGNATURES } from './logo.ts';
import { MAX_QUOTE, MIN_QUOTE, normalizeQuote, quoteIn } from './quote.ts';
import { textProblem } from './text-safety.ts';

export class InvalidContentProposalError extends SpecmateError {}
export class InvalidContentStepError extends SpecmateError {}
export class InvalidContentTargetError extends SpecmateError {}

export const CONTENT_LISTS = ['cover', 'sections', 'team', 'prices', 'testimonials', 'gallery'] as const;
export type ContentList = (typeof CONTENT_LISTS)[number];
export const DESTINATIONS = [...CONTENT_LISTS, 'custom'] as const;
export type Destination = (typeof DESTINATIONS)[number];
export type PhotoUse = 'team' | 'gallery' | 'cover';
/** The lists whose items are a photo with its alt, without a text nor a quote. */
type PhotoList = Extract<ContentList, PhotoUse> extends infer L ? Exclude<L, 'team'> : never;
type TextList = Exclude<ContentList, PhotoList>;
const isPhotoList = (list: Destination): list is PhotoList => list === 'gallery' || list === 'cover';

/**
 * Caps of every text, in code points; each one is the TEXT_LIMITS of the brief text it becomes (graphemes), or less, so
 * `content propose` rejects what the build would reject later (test/text-limits.test.ts).
 */
export const CONTENT_TEXT_MAX = Object.freeze({
  sectionTitle: 80,
  sectionText: 1000,
  sectionItem: 120,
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
 * A testimonial comes from the client, never from a review platform (US-22 FR-006, #113). The same function as
 * the template's site.ts, which the build applies again; test/content.test.ts keeps both equal.
 */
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

/** The name of an a-medida section: the template's COMPONENT_NAME (site.ts), kept equal by test/content.test.ts. */
export const COMPONENT_NAME = /^[A-Z][A-Za-z0-9]*$/;

/**
 * Largest photo copied into the site. A JPEG straight from a 48 MP phone camera weighs 6 to 9 MB; past 10 MB the file is
 * a scan or a raw export that only makes the site repo heavy, since the build publishes at most 1600 px and 250 KB
 * (US-24). The logo, a graphic, stays at 5 MB.
 */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Narrower than this, a photo is shown smaller than its use was designed for: the template publishes the team at 480 px
 * and the gallery at 1600 px at most, never enlarged (src/lib/photos.ts); 1600 px is also what the inventory asks of a
 * cover (US-15 FR-002). Only a notice: Harvi decides.
 */
export const PHOTO_MIN_WIDTH: Readonly<Record<PhotoUse, number>> = Object.freeze({
  team: 480,
  gallery: 1600,
  cover: 1600,
});

/** Where a confirmed photo is copied inside the site: the template publishes photos only from here. */
export const PHOTOS_DIR = 'src/assets/photos';
const PHOTO_FORMATS = 'png, jpg, jpeg or webp';
const PHOTO_FORMAT_OF: Readonly<Record<string, string>> = { png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp' };
/** Inventory notices that mean the site cannot publish the photo. */
const UNPUBLISHABLE = ['unreadable', 'too-many-pixels'];
/** Files a text may come from (FR-004): the same kinds as `profile propose`. A quote is read only in .txt and .md. */
const SOURCE_KINDS = ['text', 'brand-manual', 'prices'] as const;
const READABLE_AS_TEXT = new Set(['txt', 'md']);

/** The author of a testimonial, as the brief keeps it: the site publishes only the initial of the family name. */
export interface Author {
  given: string;
  family?: string;
}
const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });

/** "Ana María" is a valid given name and "Marta Gómez" is not, and nothing tells them apart (#114): only a notice. */
const maybeWhole = ({ given, family }: Author): boolean => family === undefined && /\s/.test(given);

/** The author as the site shows it, the rule of the template's `parseTestimonial` (test/content.test.ts compares both). */
export function publishedAuthor({ given, family }: Author): string {
  if (family === undefined) return given;
  const [initial] = [...graphemes.segment(family)].map(({ segment }) => segment);
  return `${given} ${(initial as string).toUpperCase()}.`;
}

export interface ContentPhoto {
  /** The file of the inventory, as the list numbered it. */
  file: string;
  /** Its SHA-256 as the inventory took it: the file copied must still be this one. */
  sha256: string;
  alt: string;
  /** The copy in the site, once confirmed. */
  copiedTo?: string;
}

/** One proposed or confirmed item. `value` has the shape of the brief (data-model.md); photo items have no quote. */
export interface ContentItem {
  value: Record<string, unknown>;
  source: string;
  quote?: string;
  photo?: ContentPhoto;
  state: 'found' | 'confirmed';
  confirmedBy?: string;
}

export interface ContentStep {
  version: 1;
  /** The photo of the hero, at most one; without it the site has none (T015). */
  cover: ContentItem[];
  sections: ContentItem[];
  team: ContentItem[];
  prices: ContentItem[];
  testimonials: ContentItem[];
  gallery: ContentItem[];
  custom: Record<string, ContentItem>;
}

export const emptyContent = (): ContentStep => ({
  version: 1,
  cover: [],
  sections: [],
  team: [],
  prices: [],
  testimonials: [],
  gallery: [],
  custom: {},
});

type Rec = Record<string, unknown>;
type Fail = (at: string, problem: string) => never;

const isRecord = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);
const length = (text: string) => [...text].length;

function record(value: unknown, at: string, fail: Fail, keys?: readonly string[]): Rec {
  if (!isRecord(value)) fail(at, 'must be an object');
  for (const key of Object.keys(value as Rec))
    if (keys && !keys.includes(key)) fail(at ? `${at}.${key}` : key, 'is not a known key');
  return value as Rec;
}

/** A trimmed, safe text of at most `max` characters at `where` (principle V: no control characters, no secret). */
function prose(raw: unknown, where: string, max: number, fail: Fail): string {
  if (typeof raw !== 'string' || raw.trim() === '') fail(where, 'must be text');
  const value = (raw as string).trim();
  if (!value.isWellFormed()) fail(where, 'must be well-formed text (it holds a lone surrogate)');
  if (length(value) > max) fail(where, `is longer than ${max} characters`);
  const problem = textProblem(value);
  if (problem) fail(where, problem);
  return value;
}

/** `item[key]` as prose, or undefined when it is absent and optional. */
function text(item: Rec, key: string, at: string, max: number, fail: Fail, optional = false): string | undefined {
  if (item[key] === undefined && optional) return undefined;
  return prose(item[key], `${at}.${key}`, max, fail);
}

/** A file name or a confirmation as saved: non-empty text, checked by what it names rather than as prose. */
function label(item: Rec, key: string, at: string, fail: Fail, optional = false): string | undefined {
  const raw = item[key];
  if (raw === undefined && optional) return undefined;
  if (typeof raw !== 'string' || raw.trim() === '') fail(`${at}.${key}`, 'must be text');
  return raw as string;
}

/** Copies the optional texts that are there; an absent one leaves no key. */
const withOptional = (target: Rec, entries: Record<string, string | undefined>): Rec => {
  for (const [key, value] of Object.entries(entries)) if (value !== undefined) target[key] = value;
  return target;
};

const M = CONTENT_TEXT_MAX;

/** `{ title, text }` or `{ title, items }`: a free section and an a-medida section. */
function freeText(raw: unknown, at: string, fail: Fail): Rec {
  const item = record(raw, at, fail, ['title', 'text', 'items']);
  const title = text(item, 'title', at, M.sectionTitle, fail) as string;
  if ((item.text === undefined) === (item.items === undefined)) fail(at, 'needs either text or items, not both');
  if (item.text !== undefined) return { title, text: text(item, 'text', at, M.sectionText, fail) };
  if (!Array.isArray(item.items) || item.items.length === 0) fail(`${at}.items`, 'must be a non-empty list');
  const items = item.items as unknown[];
  return { title, items: items.map((entry, i) => prose(entry, `${at}.items[${i}]`, M.sectionItem, fail)) };
}

const VALUES: Readonly<Record<TextList, (raw: unknown, at: string, fail: Fail) => Rec>> = {
  sections: freeText,
  team(raw, at, fail) {
    const item = record(raw, at, fail, ['name', 'role', 'bio']);
    return withOptional(
      { name: text(item, 'name', at, M.teamName, fail), role: text(item, 'role', at, M.teamRole, fail) },
      { bio: text(item, 'bio', at, M.teamBio, fail, true) },
    );
  },
  prices(raw, at, fail) {
    const item = record(raw, at, fail, ['concept', 'price', 'detail']);
    return withOptional(
      { concept: text(item, 'concept', at, M.priceConcept, fail), price: text(item, 'price', at, M.price, fail) },
      { detail: text(item, 'detail', at, M.priceDetail, fail, true) },
    );
  },
  testimonials(raw, at, fail) {
    const item = record(raw, at, fail, ['text', 'author', 'context']);
    const quoteText = text(item, 'text', at, M.testimonialText, fail);
    const author = record(item.author, `${at}.author`, fail, ['given', 'family']);
    return withOptional(
      {
        text: quoteText,
        author: withOptional(
          { given: text(author, 'given', `${at}.author`, M.authorGiven, fail) },
          { family: text(author, 'family', `${at}.author`, M.authorFamily, fail, true) },
        ),
      },
      { context: text(item, 'context', at, M.testimonialContext, fail, true) },
    );
  },
};

/** What a photo item publishes besides the photo: the caption, only in the gallery. */
const photoValue = (list: PhotoList, item: Rec, at: string, fail: Fail): Rec =>
  list === 'cover' ? {} : withOptional({}, { caption: text(item, 'caption', at, M.galleryCaption, fail, true) });

/** The items of a list; the cover is one photo. */
function items(raw: unknown, list: ContentList, fail: Fail): unknown[] {
  if (!Array.isArray(raw)) fail(list, 'must be a list');
  if (list === 'cover' && (raw as unknown[]).length > 1) fail(list, 'takes one photo');
  return raw as unknown[];
}

// ---- the inventory, as content sees it ----

/** The files a text may come from: text, brand and price files still there (FR-004). */
export function contentSources(inventory: unknown): Set<string> {
  return new Set(SOURCE_KINDS.flatMap((kind) => filesOfKind(inventory, kind)));
}

/** A photo of the inventory list, with what the inventory took of it. */
export interface PhotoEntry {
  file: string;
  sha256?: string;
  width?: number;
  notices: string[];
}

/** The photos of the inventory still there, in its order: the list `specmate content` numbers (FR-006). */
export function inventoryPhotos(inventory: unknown): PhotoEntry[] {
  if (inventory === undefined) return [];
  const entries = (inventory as { entries: Rec[] }).entries;
  return filesOfKind(inventory, 'photo').map((file) => {
    const found = entries.find((entry) => entry.path === file) as Rec;
    return {
      file,
      ...(typeof found.sha256 === 'string' ? { sha256: found.sha256 } : {}),
      ...(typeof found.width === 'number' ? { width: found.width } : {}),
      notices: Array.isArray(found.notices) ? found.notices.filter((n): n is string => typeof n === 'string') : [],
    };
  });
}

/** The uses a photo is too narrow for; an unknown width is too narrow for both. */
export const lowResolutionFor = (photo: PhotoEntry): PhotoUse[] =>
  (['team', 'gallery', 'cover'] as const).filter((use) => (photo.width ?? 0) < PHOTO_MIN_WIDTH[use]);

// ---- the proposal (contracts/cli.md) ----

/** A quote to find in its file; `whole` is a testimonial's own text, which must be literally there too. */
export interface QuoteCheck {
  at: string;
  source: string;
  quote: string;
  whole?: boolean;
}

export interface ContentProposal {
  /** The destinations the proposal brings, each item found. */
  lists: Partial<Record<ContentList, ContentItem[]>>;
  custom?: Record<string, ContentItem>;
  checks: QuoteCheck[];
  /** Low resolution, unknown sizes and an author that may hold a family name: notices, never rejections. */
  notices: string[];
}

const ITEM_KEYS: Readonly<Record<ContentList, readonly string[]>> = {
  sections: ['value', 'source', 'quote'],
  team: ['value', 'source', 'quote', 'photo', 'alt'],
  prices: ['value', 'source', 'quote'],
  testimonials: ['value', 'source', 'quote'],
  gallery: ['photo', 'alt', 'caption'],
  cover: ['photo', 'alt'],
};

/**
 * Validates a whole proposal against the inventory: shapes, limits, sources and photo numbers. The quotes are checked
 * afterwards against the files (`verifyQuotes`); nothing here reads a file. Fails naming the field.
 */
export function parseContentProposal(
  input: unknown,
  sources: ReadonlySet<string>,
  photos: readonly PhotoEntry[],
): ContentProposal {
  const fail: Fail = (at, problem) => {
    throw new InvalidContentProposalError(`proposal${at ? `.${at}` : ''}: ${problem}`);
  };
  const proposal = record(input, '', fail, DESTINATIONS);
  const checks: QuoteCheck[] = [];
  const notices: string[] = [];

  const pickPhoto = (item: Rec, at: string, use: PhotoUse): ContentPhoto => {
    const raw = item.photo;
    if (typeof raw !== 'number')
      fail(`${at}.photo`, 'must be the number of a photo in the list specmate content prints');
    const entry = photos[choose(`proposal.${at}.photo`, String(raw), photos.length)] as PhotoEntry;
    if (PHOTO_FORMAT_OF[extension(entry.file)] === undefined)
      fail(`${at}.photo`, `${entry.file} is not a format the site publishes: use ${PHOTO_FORMATS}`);
    const bad = entry.notices.find((notice) => UNPUBLISHABLE.includes(notice));
    if (bad) fail(`${at}.photo`, `${entry.file} cannot be published (the inventory marked it ${bad})`);
    if (entry.sha256 === undefined)
      fail(`${at}.photo`, `${entry.file} has no hash in the inventory: run specmate inventory`);
    if (entry.width === undefined) notices.push(`${at}.photo: ${entry.file} has no known size: check its resolution`);
    else if (lowResolutionFor(entry).includes(use))
      notices.push(`${at}.photo: ${entry.file} is under ${PHOTO_MIN_WIDTH[use]} px wide: low resolution`);
    const alt = text(item, 'alt', at, M.photoAlt, fail) as string;
    return { file: entry.file, sha256: entry.sha256 as string, alt };
  };

  /** A text item: its value, then where it comes from and the quote that backs it. */
  const textItem = (raw: unknown, at: string, destination: TextList): ContentItem => {
    const item = record(raw, at, fail, ITEM_KEYS[destination]);
    const value = VALUES[destination](item.value, `${at}.value`, fail);
    const source = label(item, 'source', at, fail) as string;
    if (!sources.has(source)) fail(`${at}.source`, `${source} is not a text file of the inventory`);
    if (!READABLE_AS_TEXT.has(extension(source)))
      fail(`${at}.source`, `${source} cannot be read as text: the quote must be in a .txt or .md file`);
    if (destination === 'testimonials') {
      for (const [key, named] of [
        ['source', source],
        ['value.context', value.context],
      ] as const)
        if (typeof named === 'string' && namesReviewPlatform(named))
          fail(
            `${at}.${key}`,
            'names a review platform: testimonials come from the client, never from Google, Maps or a review site',
          );
      const author = value.author as Author;
      if (maybeWhole(author))
        notices.push(
          `${at}.value.author.given: "${author.given}" is published whole: if it holds the family name, propose it apart in family`,
        );
    }
    const quote = text(item, 'quote', at, MAX_QUOTE, fail) as string;
    if (length(normalizeQuote(quote)) < MIN_QUOTE)
      fail(`${at}.quote`, `is shorter than ${MIN_QUOTE} characters: it proves nothing`);
    checks.push({ at: `${at}.quote`, source, quote });
    if (destination === 'testimonials')
      checks.push({ at: `${at}.value.text`, source, quote: value.text as string, whole: true });
    let photo: ContentPhoto | undefined;
    if (item.photo !== undefined) photo = pickPhoto(item, at, 'team');
    else if (item.alt !== undefined) fail(`${at}.alt`, 'only goes with photo');
    return { value, source, quote, ...(photo ? { photo } : {}), state: 'found' };
  };

  const lists: ContentProposal['lists'] = {};
  for (const destination of CONTENT_LISTS) {
    const raw = proposal[destination];
    if (raw === undefined) continue;
    lists[destination] = items(raw, destination, fail).map((entry, i) => {
      const at = `${destination}[${i}]`;
      if (!isPhotoList(destination)) return textItem(entry, at, destination);
      const item = record(entry, at, fail, ITEM_KEYS[destination]);
      const photo = pickPhoto(item, at, destination);
      return { value: photoValue(destination, item, at, fail), source: photo.file, photo, state: 'found' };
    });
  }
  let custom: Record<string, ContentItem> | undefined;
  if (proposal.custom !== undefined) {
    const given = record(proposal.custom, 'custom', fail);
    custom = {};
    for (const name of Object.keys(given)) {
      if (!COMPONENT_NAME.test(name))
        fail(`custom.${name}`, 'must be a component name: a capital, then letters or digits');
      custom[name] = textItem(given[name], `custom.${name}`, 'sections');
    }
  }
  return { lists, ...(custom ? { custom } : {}), checks, notices };
}

/** Content is only taken for an a-medida section of the composition, `names`: any other would break the build (T009). */
export function requireCustomSections(proposal: ContentProposal, names: readonly string[]): void {
  const stray = Object.keys(proposal.custom ?? {}).find((name) => !names.includes(name));
  if (stray !== undefined)
    throw new InvalidContentProposalError(
      `proposal.custom.${stray}: the composition has no a-medida section "${stray}": add it first with specmate compose`,
    );
}

/**
 * Checks every quote against the text of its file, read by the caller (`texts`: the text, or why it could not be read).
 * A quote that is not there rejects its item, and so the whole proposal: every such item is named at once (AC-4).
 */
export function verifyQuotes(
  checks: readonly QuoteCheck[],
  texts: ReadonlyMap<string, { text: string } | { problem: string }>,
): void {
  const problems = checks.flatMap(({ at, source, quote, whole }) => {
    const read = texts.get(source) ?? { problem: `${source} was not read` };
    if ('problem' in read) return [`proposal.${at}: ${read.problem}`];
    if (whole)
      return normalizeQuote(read.text).includes(normalizeQuote(quote))
        ? []
        : [`proposal.${at}: the testimonial is not literally in ${source}`];
    return quoteIn(read.text, quote) ? [] : [`proposal.${at}: the quote is not in ${source}`];
  });
  if (problems.length > 0) throw new InvalidContentProposalError(problems.join('; '));
}

// ---- steps.content as saved ----

/** The copy of a photo for a use: `<use>-<first 8 hex of its hash>.<ext>`, never the client's name (AC-6). */
export const photoCopy = (use: PhotoUse, file: string, sha256: string): { copiedTo: string } => ({
  copiedTo: [PHOTOS_DIR, `${use}-${sha256.slice(0, 8)}.${extension(file)}`].join('/'),
});
const copyName = (copiedTo: string) => copiedTo.slice(PHOTOS_DIR.length + 1);

/** Reads `steps.content` as saved; an absent step is empty. Fails naming the field. */
export function parseContentStep(saved: unknown): ContentStep {
  if (saved === undefined) return emptyContent();
  const fail: Fail = (at, problem) => {
    throw new InvalidContentStepError(`steps.content${at ? `.${at}` : ''}: ${problem}`);
  };
  const step = record(saved, '', fail, ['version', ...DESTINATIONS]);
  if (step.version !== 1) fail('version', 'must be 1');
  const item = (raw: unknown, at: string, destination: ContentList): ContentItem => {
    const isPhoto = isPhotoList(destination);
    const keys = ['value', 'source', 'state', 'confirmedBy', ...(isPhoto ? [] : ['quote'])];
    if (destination === 'team' || isPhoto) keys.push('photo');
    const given = record(raw, at, fail, keys);
    const value = isPhoto
      ? photoValue(
          destination,
          record(given.value, `${at}.value`, fail, destination === 'cover' ? [] : ['caption']),
          `${at}.value`,
          fail,
        )
      : VALUES[destination](given.value, `${at}.value`, fail);
    const source = label(given, 'source', at, fail) as string;
    const quote = isPhoto ? undefined : text(given, 'quote', at, MAX_QUOTE, fail);
    if (given.state !== 'found' && given.state !== 'confirmed') fail(`${at}.state`, 'must be found or confirmed');
    const state = given.state as ContentItem['state'];
    const confirmedBy = label(given, 'confirmedBy', at, fail, true);
    if ((state === 'confirmed') !== (confirmedBy !== undefined))
      fail(`${at}.confirmedBy`, state === 'confirmed' ? 'is required once confirmed' : 'only goes with confirmed');
    let photo: ContentPhoto | undefined;
    if (given.photo !== undefined || isPhoto) {
      const p = record(given.photo, `${at}.photo`, fail, ['file', 'sha256', 'alt', 'copiedTo']);
      const file = label(p, 'file', `${at}.photo`, fail) as string;
      if (typeof p.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(p.sha256))
        fail(`${at}.photo.sha256`, 'must be a SHA-256 in hex');
      const sha256 = p.sha256 as string;
      const alt = text(p, 'alt', `${at}.photo`, M.photoAlt, fail) as string;
      const expected = photoCopy(isPhoto ? destination : 'team', file, sha256).copiedTo;
      if (state === 'confirmed' ? p.copiedTo !== expected : p.copiedTo !== undefined)
        fail(`${at}.photo.copiedTo`, state === 'confirmed' ? `must be ${expected}` : 'only goes with confirmed');
      photo = { file, sha256, alt, ...(state === 'confirmed' ? { copiedTo: expected } : {}) };
    }
    return {
      value,
      source,
      ...(quote === undefined ? {} : { quote }),
      ...(photo ? { photo } : {}),
      state,
      ...(confirmedBy === undefined ? {} : { confirmedBy }),
    };
  };
  const result = emptyContent();
  for (const destination of CONTENT_LISTS) {
    result[destination] = items(step[destination] ?? [], destination, fail).map((entry, i) =>
      item(entry, `${destination}[${i}]`, destination),
    );
  }
  const custom = record(step.custom ?? {}, 'custom', fail);
  for (const name of Object.keys(custom)) {
    if (!COMPONENT_NAME.test(name))
      fail(`custom.${name}`, 'must be a component name: a capital, then letters or digits');
    result.custom[name] = item(custom[name], `custom.${name}`, 'sections');
  }
  return result;
}

/** A key-order-free text of what makes two items the same proposal. */
function sameness(item: ContentItem): string {
  const canonical = (value: unknown): unknown =>
    isRecord(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, canonical(value[key])]),
        )
      : Array.isArray(value)
        ? value.map(canonical)
        : value;
  return JSON.stringify(
    canonical({
      value: item.value,
      source: item.source,
      quote: item.quote,
      photo: item.photo?.file,
      alt: item.photo?.alt,
    }),
  );
}

/**
 * Puts a proposal in the step. For each destination it brings, the items still found are replaced by the proposed ones;
 * a confirmed item is never touched (ADR-0041) and a proposed one identical to it is skipped. Destinations it does not
 * bring stay as they were.
 */
export function mergeContent(saved: ContentStep, proposal: ContentProposal): { step: ContentStep; notices: string[] } {
  const step: ContentStep = { ...saved, custom: { ...saved.custom } };
  const notices: string[] = [];
  for (const destination of CONTENT_LISTS) {
    const proposed = proposal.lists[destination];
    if (proposed === undefined) continue;
    const kept = saved[destination].filter((item) => item.state === 'confirmed');
    if (destination === 'cover' && kept.length > 0 && proposed.length > 0) {
      notices.push('cover: confirmed; remove it first to propose another');
      continue;
    }
    const known = new Set(kept.map(sameness));
    const fresh = proposed.filter((item, i) => {
      if (!known.has(sameness(item))) return true;
      notices.push(`${destination}[${i}]: already confirmed as it is; not proposed again`);
      return false;
    });
    step[destination] = [...kept, ...fresh];
  }
  if (proposal.custom) {
    for (const [name, item] of Object.entries(saved.custom)) if (item.state !== 'confirmed') delete step.custom[name];
    for (const [name, item] of Object.entries(proposal.custom)) {
      if (saved.custom[name]?.state === 'confirmed')
        notices.push(`custom.${name}: confirmed; remove it first to propose another`);
      else step.custom[name] = item;
    }
  }
  return { step, notices };
}

// ---- confirm and remove, by the number the show command prints ----

export interface Target {
  destination: Destination | 'all';
  /** From 0, in the order the show command lists (custom: by name). */
  index?: number;
  /** The a-medida section a custom target names. */
  name?: string;
}

const customNames = (step: ContentStep) => Object.keys(step.custom).sort();
const itemsOf = (step: ContentStep, destination: Destination): ContentItem[] =>
  destination === 'custom' ? customNames(step).map((name) => step.custom[name] as ContentItem) : step[destination];

const TARGET = new RegExp(`^(${DESTINATIONS.join('|')})([0-9]+)?$`);

/** `all`, `<destination>` or `<destination><n>`; `requireNumber` asks for one item (remove). Fails naming it. */
export function parseTarget(raw: string, step: ContentStep, requireNumber: boolean): Target {
  const fail = (problem: string) => new InvalidContentTargetError(`${JSON.stringify(raw)} ${problem}`);
  const numberNeeded = 'needs a destination and its number, as the list prints it (team2)';
  if (raw === 'all') {
    if (requireNumber) throw fail(numberNeeded);
    return { destination: 'all' };
  }
  const match = TARGET.exec(raw);
  if (!match)
    throw fail(
      `is not a destination: use ${requireNumber ? '' : 'all, or '}${DESTINATIONS.join(', ')}, with the number the list prints`,
    );
  const destination = match[1] as Destination;
  if (match[2] === undefined) {
    if (requireNumber) throw fail(numberNeeded);
    return { destination };
  }
  const index = choose(raw, match[2], itemsOf(step, destination).length);
  return { destination, index, ...(destination === 'custom' ? { name: customNames(step)[index] } : {}) };
}

/** What is still found, by the target that confirms it (`team2`, `custom1`). */
export function pendingTargets(step: ContentStep): string[] {
  return DESTINATIONS.flatMap((destination) =>
    itemsOf(step, destination).flatMap((item, i) => (item.state === 'found' ? [`${destination}${i + 1}`] : [])),
  );
}

/** A copy a confirmation needs: the photo of the inventory and the name it gets in the site. */
export interface PhotoCopy {
  at: string;
  file: string;
  sha256: string;
  name: string;
}

/** Harvi confirms one item, a destination or everything found. A photo gets its copy, which the caller makes. */
export function confirmContent(
  step: ContentStep,
  target: Target,
  by: string,
): { step: ContentStep; copies: PhotoCopy[] } {
  const next: ContentStep = { ...step, custom: { ...step.custom } };
  const copies: PhotoCopy[] = [];
  for (const destination of DESTINATIONS) {
    if (target.destination !== 'all' && target.destination !== destination) continue;
    const names = customNames(step);
    const confirmed = itemsOf(step, destination).map((item, i) => {
      if (item.state === 'confirmed' || (target.index !== undefined && target.index !== i)) return item;
      const photo = item.photo && {
        ...item.photo,
        ...photoCopy(isPhotoList(destination) ? destination : 'team', item.photo.file, item.photo.sha256),
      };
      if (photo)
        copies.push({
          at: `${destination}${i + 1}`,
          file: photo.file,
          sha256: photo.sha256,
          name: copyName(photo.copiedTo),
        });
      return { ...item, ...(photo ? { photo } : {}), state: 'confirmed' as const, confirmedBy: by };
    });
    if (destination !== 'custom') next[destination] = confirmed;
    else for (const [i, name] of names.entries()) next.custom[name] = confirmed[i] as ContentItem;
  }
  if (
    target.index !== undefined &&
    itemsOf(step, target.destination as Destination)[target.index]?.state === 'confirmed'
  )
    throw new InvalidContentTargetError(`${target.destination}${target.index + 1} is already confirmed`);
  if (pendingTargets(next).length === pendingTargets(step).length)
    throw new InvalidContentTargetError(
      target.destination === 'all'
        ? 'nothing to confirm: no item is found'
        : `nothing to confirm in ${target.destination}`,
    );
  return { step: next, copies };
}

/** Takes one item out. `orphan` is the name of its photo copy when no other item uses it, for the caller to delete. */
export function removeContent(step: ContentStep, target: Target): { step: ContentStep; orphan?: string } {
  const destination = target.destination as Destination;
  const index = target.index as number;
  const removed = itemsOf(step, destination)[index] as ContentItem;
  const next: ContentStep = { ...step, custom: { ...step.custom } };
  if (destination === 'custom') delete next.custom[target.name as string];
  else next[destination] = step[destination].filter((_, i) => i !== index);
  const copy = removed.photo?.copiedTo;
  const stillUsed = DESTINATIONS.some((d) => itemsOf(next, d).some((item) => item.photo?.copiedTo === copy));
  return { step: next, ...(copy && !stillUsed ? { orphan: copyName(copy) } : {}) };
}

/** Why these bytes cannot be copied as a photo, or undefined when they can: format, size and first bytes. */
export function photoFileProblem(file: string, bytes: Uint8Array): string | undefined {
  const ext = extension(file);
  const format = PHOTO_FORMAT_OF[ext];
  if (format === undefined) return `.${ext} is not accepted: use ${PHOTO_FORMATS}`;
  if (bytes.length === 0) return 'is empty';
  if (bytes.length > PHOTO_MAX_BYTES) return `is larger than ${PHOTO_MAX_BYTES / (1024 * 1024)} MB`;
  return (SIGNATURES[format] as (bytes: Uint8Array) => boolean)(bytes)
    ? undefined
    : `its content is not a ${format} file (the first bytes do not say so)`;
}

// ---- the brief (FR-007) ----

/**
 * Anchors a free section must not take: the ones the page and the section types already use (site.ts RESERVED_IDS and
 * sections.ts SECTION_IDS), so a section titled "Galería" does not clash with the gallery.
 */
const TAKEN_IDS = new Set([
  'contenido',
  'nosotros',
  'horarios',
  'ubicacion',
  'contacto',
  'preguntas',
  'equipo',
  'precios',
  'galeria',
  'testimonios',
]);
const ID_MAX = 40;

/** The anchor of a free section, from its title: lowercase ASCII words joined by hyphens, unique in the page. */
function sectionId(title: string, used: Set<string>): string {
  const words = title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '');
  // "titulo" and "titulo-..." are the ids of the headings: a suffix would not leave that prefix, so another word goes first.
  const named = words === '' ? 'seccion' : /^titulo(-|$)/.test(words) ? `seccion-${words}` : words;
  const base = named.slice(0, ID_MAX).replace(/-+$/, '');
  let id = base;
  for (let n = 2; TAKEN_IDS.has(id) || used.has(id); n += 1) id = `${base}-${n}`;
  used.add(id);
  return id;
}

/** What `steps.content` adds to the brief: only confirmed items, with `source` and `confirmedBy`; no key when empty. */
export function contentForBrief(step: ContentStep): Rec {
  const provenance = (item: ContentItem, source = item.source) => ({ source, confirmedBy: item.confirmedBy as string });
  const confirmed = (items: ContentItem[]) => items.filter((item) => item.state === 'confirmed');
  const body = (value: Rec, key: 'text' | 'body') =>
    value.text === undefined ? { items: value.items } : { [key]: value.text };
  const used = new Set<string>();
  const lists: Record<string, Rec[]> = {
    sections: confirmed(step.sections).map((item) => ({
      id: sectionId(item.value.title as string, used),
      title: item.value.title,
      ...body(item.value, 'body'),
      ...provenance(item),
    })),
    team: confirmed(step.team).map((item) => {
      const photo = item.photo as ContentPhoto | undefined;
      return {
        ...item.value,
        ...(photo ? { photo: { file: photo.copiedTo, alt: photo.alt } } : {}),
        ...provenance(item, photo ? [item.source, photo.file].join(', ') : item.source),
      };
    }),
    prices: confirmed(step.prices).map((item) => ({ ...item.value, ...provenance(item) })),
    testimonials: confirmed(step.testimonials).map((item) => ({ ...item.value, ...provenance(item) })),
    gallery: confirmed(step.gallery).map((item) => {
      const photo = item.photo as ContentPhoto;
      return { file: photo.copiedTo, alt: photo.alt, ...item.value, ...provenance(item) };
    }),
  };
  const brief: Rec = {};
  const [cover] = confirmed(step.cover);
  if (cover) {
    const photo = cover.photo as ContentPhoto;
    brief.image = { file: photo.copiedTo, alt: photo.alt, ...provenance(cover) };
  }
  for (const [key, items] of Object.entries(lists)) if (items.length > 0) brief[key] = items;
  const custom = Object.entries(step.custom).filter(([, item]) => item.state === 'confirmed');
  if (custom.length > 0)
    brief.custom = Object.fromEntries(
      custom.map(([name, item]) => [
        name,
        { title: item.value.title, ...body(item.value, 'text'), ...provenance(item) },
      ]),
    );
  return brief;
}

/** The confirmed testimonials that may publish a family name whole, said on each brief: the last look before the build (#114). */
export function authorNotices({ testimonials }: ContentStep): string[] {
  return testimonials.flatMap(({ state, value }, i) => {
    const author = value.author as Author;
    if (state !== 'confirmed' || !maybeWhole(author)) return [];
    return `testimonials${i + 1}: "${author.given}" is published whole: if it holds the family name, remove it with specmate content and propose it again with the family name apart`;
  });
}
