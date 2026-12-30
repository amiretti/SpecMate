// Step 7 of the relevamiento: the logo (US-18, ADR-0031 step 7, ADR-0032 D3/D4/D7). The logo is required as a decision,
// not as a file: it ends as a client file copied to the site, a wordmark text or "se cotiza aparte", always confirmed by
// Harvi. Nothing is drawn or generated and no quote is computed. A file is accepted only for the formats the site
// template takes, checked by extension and by its first bytes, and its copy gets a fixed name, so no client path ever
// decides where something is written (principle V).

import { TEXT_MAX } from './business-profile.ts';
import { SpecmateError } from './errors.ts';
import { extension } from './inventory.ts';
import { textProblem } from './text-safety.ts';

export const LOGO_MAX_BYTES = 5 * 1024 * 1024;
export const WORDMARK_MAX = 60;
/** Where a logo is copied inside the site (the template reads it only from here). */
export const BRAND_DIR = 'src/assets/brand';

export class InvalidLogoStepError extends SpecmateError {}
export class InvalidLogoValueError extends SpecmateError {}

export type LogoRole = 'light' | 'dark';

export interface LogoFile {
  /** The file of the inventory it was copied from. */
  source: string;
  /** Its SHA-256, the one the inventory took. */
  sha256: string;
  /** The copy, relative to the site. */
  copiedTo: string;
}

export type LogoStep =
  | { version: 1; resolution: 'file'; light: LogoFile; dark?: LogoFile; alt: string; confirmedBy: string }
  | { version: 1; resolution: 'wordmark'; text: string; confirmedBy: string }
  | { version: 1; resolution: 'quote'; confirmedBy: string };

const RESOLUTIONS = ['file', 'wordmark', 'quote'];
const KEYS: Record<string, string[]> = {
  file: ['version', 'resolution', 'light', 'dark', 'alt', 'confirmedBy'],
  wordmark: ['version', 'resolution', 'text', 'confirmedBy'],
  quote: ['version', 'resolution', 'confirmedBy'],
};
const COPY = /^src\/assets\/brand\/logo-(?:claro|oscuro)\.(?:svg|png|jpe?g|webp)$/;
const FORMATS = 'svg, png, jpg, jpeg or webp';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const length = (text: string) => [...text].length;

/** Reads `steps.logo` as saved; an absent step is undefined (the logo is pending). Fails naming the field. */
export function parseLogoStep(saved: unknown): LogoStep | undefined {
  if (saved === undefined) return undefined;
  const fail = (at: string, problem: string) => new InvalidLogoStepError(`steps.logo${at} ${problem}`);
  if (!isRecord(saved)) throw fail('', 'must be an object');
  if (saved.version !== 1) throw fail('.version', 'must be 1');
  if (typeof saved.resolution !== 'string' || !RESOLUTIONS.includes(saved.resolution))
    throw fail('.resolution', `must be one of: ${RESOLUTIONS.join(', ')}`);
  const resolution = saved.resolution;
  for (const key of Object.keys(saved))
    if (!(KEYS[resolution] as string[]).includes(key)) throw fail(`.${key}`, 'is not a known key');
  if (typeof saved.confirmedBy !== 'string' || saved.confirmedBy === '') throw fail('.confirmedBy', 'must be text');
  const confirmedBy = saved.confirmedBy;
  if (resolution === 'quote') return { version: 1, resolution, confirmedBy };
  if (resolution === 'wordmark') {
    if (typeof saved.text !== 'string' || saved.text === '') throw fail('.text', 'must be text');
    return { version: 1, resolution, text: saved.text, confirmedBy };
  }
  const logoFile = (value: unknown, at: string): LogoFile => {
    if (!isRecord(value)) throw fail(at, 'must be an object');
    for (const key of Object.keys(value))
      if (!['source', 'sha256', 'copiedTo'].includes(key)) throw fail(`${at}.${key}`, 'is not a known key');
    if (typeof value.source !== 'string' || value.source === '') throw fail(`${at}.source`, 'must be text');
    if (typeof value.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(value.sha256))
      throw fail(`${at}.sha256`, 'must be a SHA-256 in hex');
    if (typeof value.copiedTo !== 'string' || !COPY.test(value.copiedTo))
      throw fail(`${at}.copiedTo`, 'must be directly in src/assets/brand/ as logo-claro or logo-oscuro');
    return { source: value.source, sha256: value.sha256, copiedTo: value.copiedTo };
  };
  if (typeof saved.alt !== 'string' || saved.alt === '') throw fail('.alt', 'must be text');
  return {
    version: 1,
    resolution: 'file',
    light: logoFile(saved.light, '.light'),
    ...(saved.dark === undefined ? {} : { dark: logoFile(saved.dark, '.dark') }),
    alt: saved.alt,
    confirmedBy,
  };
}

/** Whether step 7 is done: any of the three resolutions, confirmed. US-19 does not build the brief without it (AC-9). */
export const isLogoResolved = (step: LogoStep | undefined): boolean => step !== undefined;

/** The shape of `brief.logo` a file resolution turns into (D7-B); the wordmark and the quote put nothing in the brief. */
export function logoForBrief(
  step: LogoStep | undefined,
): { light: string; dark?: string; alt: string; source: string; confirmedBy: string } | undefined {
  if (step?.resolution !== 'file') return undefined;
  return {
    light: step.light.copiedTo,
    ...(step.dark ? { dark: step.dark.copiedTo } : {}),
    alt: step.alt,
    source: [step.light.source, step.dark?.source].filter(Boolean).join(', '),
    confirmedBy: step.confirmedBy,
  };
}

// ---- the file (plan decision 7) ----

const startsWith = (bytes: Uint8Array, signature: readonly number[], at = 0) =>
  signature.every((value, i) => bytes[at + i] === value);

/** Whether the first bytes say the format; also used for the photos of US-25 (`content.ts`). */
export const SIGNATURES: Readonly<Record<string, (bytes: Uint8Array) => boolean>> = {
  png: (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  webp: (bytes) => startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8),
  svg: (bytes) => {
    const head = new TextDecoder('utf-8').decode(bytes.subarray(0, 512)).replace(/^﻿/, '').trimStart();
    return head.startsWith('<svg') || head.startsWith('<?xml');
  },
};
const FORMAT_OF: Record<string, string> = { svg: 'svg', png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp' };

/** Why these bytes cannot be copied as a logo, or undefined when they can: format, size and first bytes. */
export function logoFileProblem(file: string, bytes: Uint8Array): string | undefined {
  const ext = extension(file);
  const format = FORMAT_OF[ext];
  if (format === undefined) return `${ext ? `.${ext}` : 'a file without extension'} is not accepted: use ${FORMATS}`;
  if (bytes.length === 0) return 'is empty';
  if (bytes.length > LOGO_MAX_BYTES) return `is larger than ${LOGO_MAX_BYTES / (1024 * 1024)} MB`;
  const signature = SIGNATURES[format] as (bytes: Uint8Array) => boolean;
  return signature(bytes)
    ? undefined
    : `its content is not ${format === 'svg' ? 'an' : 'a'} ${format} file (the first bytes do not say so)`;
}

/** Where the copy of `name` lives in the site, with "/" as every path of a step. */
export const copiedTo = (name: string): string => [BRAND_DIR, name].join('/');

/** The name of the copy: by role, with the extension of the client file, never its name. */
export const brandName = (role: LogoRole, file: string): string =>
  `logo-${role === 'light' ? 'claro' : 'oscuro'}.${extension(file)}`;

/** The step of a file resolution, from the copies made. */
export function logoFileStep(light: LogoFile, dark: LogoFile | undefined, alt: string, by: string): LogoStep {
  return { version: 1, resolution: 'file', light, ...(dark ? { dark } : {}), alt, confirmedBy: by };
}

// ---- the text (plan decision 6) ----

const checkedText = (field: string, value: string, max: number): string => {
  const text = value.trim();
  if (text === '') throw new InvalidLogoValueError(`${field}: must not be empty`);
  if (length(text) > max) throw new InvalidLogoValueError(`${field}: is longer than ${max} characters`);
  const problem = textProblem(text);
  if (problem) throw new InvalidLogoValueError(`${field}: ${problem}`);
  return text;
};

export const checkedAlt = (value: string): string => checkedText('alt', value, TEXT_MAX);

export function wordmarkStep(value: string, by: string): LogoStep {
  return { version: 1, resolution: 'wordmark', text: checkedText('text', value, WORDMARK_MAX), confirmedBy: by };
}

export const quoteStep = (by: string): LogoStep => ({ version: 1, resolution: 'quote', confirmedBy: by });
