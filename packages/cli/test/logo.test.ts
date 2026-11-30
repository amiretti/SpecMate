// Rules (US-18 FR-007 to FR-010, AC-5 to AC-9; plan decisions 6 and 7): the shape of steps.logo, when the logo counts as
// resolved, what is taken to the brief, and which bytes may be copied to the site (format, signature, size).
import { describe, expect, it } from 'vitest';
import {
  brandName,
  InvalidLogoStepError,
  isLogoResolved,
  LOGO_MAX_BYTES,
  logoFileProblem,
  logoForBrief,
  parseLogoStep,
} from '../src/domain/logo.ts';

const BY = 'Harvi, specmate logo file, 2026-11-26';
const file = (over: Record<string, unknown> = {}) => ({
  version: 1,
  resolution: 'file',
  light: { source: 'logos/logo.svg', sha256: 'a'.repeat(64), copiedTo: 'src/assets/brand/logo-claro.svg' },
  alt: 'Logo de Peluquería Ana',
  confirmedBy: BY,
  ...over,
});
const bytes = (...values: number[]) => Uint8Array.from(values);
const text = (value: string) => new TextEncoder().encode(value);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0);
const WEBP = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0);

describe('steps.logo as saved (plan decision 6)', () => {
  it('reads the three resolutions and an absent step as unresolved', () => {
    expect(parseLogoStep(undefined)).toBeUndefined();
    expect(parseLogoStep(file())?.resolution).toBe('file');
    const dark = file({
      dark: { source: 'logos/dark.png', sha256: 'b'.repeat(64), copiedTo: 'src/assets/brand/logo-oscuro.png' },
    });
    expect(parseLogoStep(dark)).toEqual(dark);
    const wordmark = { version: 1, resolution: 'wordmark', text: 'Peluquería Ana', confirmedBy: BY };
    expect(parseLogoStep(wordmark)).toEqual(wordmark);
    const quote = { version: 1, resolution: 'quote', confirmedBy: BY };
    expect(parseLogoStep(quote)).toEqual(quote);
  });

  it.each([
    ['not an object', 3, /^steps\.logo must be an object/],
    ['another version', file({ version: 2 }), /steps\.logo\.version must be 1/],
    ['an unknown resolution', file({ resolution: 'draw' }), /steps\.logo\.resolution must be one of/],
    ['no confirmation', file({ confirmedBy: undefined }), /steps\.logo\.confirmedBy must be text/],
    ['an unknown key', file({ price: 10 }), /steps\.logo\.price is not a known key/],
    ['no alt', file({ alt: '' }), /steps\.logo\.alt must be text/],
    [
      'a copy outside src/assets/brand/',
      file({ light: { source: 's', sha256: 'a'.repeat(64), copiedTo: 'src/x.svg' } }),
      /steps\.logo\.light\.copiedTo must be directly in src\/assets\/brand\//,
    ],
    [
      'a wordmark without text',
      { version: 1, resolution: 'wordmark', confirmedBy: BY },
      /steps\.logo\.text must be text/,
    ],
  ])('fails naming the field: %s', (_label, saved, message) => {
    expect(() => parseLogoStep(saved)).toThrow(InvalidLogoStepError);
    expect(() => parseLogoStep(saved)).toThrow(message);
  });
});

describe('resolved and what the brief gets (FR-010, AC-9, AC-14)', () => {
  it('is pending without a step and resolved with any of the three resolutions', () => {
    expect(isLogoResolved(undefined)).toBe(false);
    expect(isLogoResolved(parseLogoStep(file()))).toBe(true);
    expect(isLogoResolved(parseLogoStep({ version: 1, resolution: 'wordmark', text: 'A', confirmedBy: BY }))).toBe(
      true,
    );
    expect(isLogoResolved(parseLogoStep({ version: 1, resolution: 'quote', confirmedBy: BY }))).toBe(true);
  });

  it('turns a file into the shape of brief.logo, with source and confirmedBy, and nothing for the others', () => {
    expect(logoForBrief(parseLogoStep(file()))).toEqual({
      light: 'src/assets/brand/logo-claro.svg',
      alt: 'Logo de Peluquería Ana',
      source: 'logos/logo.svg',
      confirmedBy: BY,
    });
    const dark = parseLogoStep(
      file({
        dark: { source: 'logos/dark.png', sha256: 'b'.repeat(64), copiedTo: 'src/assets/brand/logo-oscuro.png' },
      }),
    );
    expect(logoForBrief(dark)).toMatchObject({
      light: 'src/assets/brand/logo-claro.svg',
      dark: 'src/assets/brand/logo-oscuro.png',
      source: 'logos/logo.svg, logos/dark.png',
    });
    expect(logoForBrief(parseLogoStep({ version: 1, resolution: 'quote', confirmedBy: BY }))).toBeUndefined();
    expect(logoForBrief(undefined)).toBeUndefined();
  });
});

describe('which file may be copied (FR-008, AC-8, plan decision 7)', () => {
  it('accepts svg, png, jpg, jpeg and webp whose first bytes say so', () => {
    expect(logoFileProblem('logos/a.svg', text('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeUndefined();
    expect(logoFileProblem('logos/a.svg', text('﻿ \n<?xml version="1.0"?><svg/>'))).toBeUndefined();
    expect(logoFileProblem('logos/A.PNG', PNG)).toBeUndefined();
    expect(logoFileProblem('logos/a.jpg', JPEG)).toBeUndefined();
    expect(logoFileProblem('logos/a.jpeg', JPEG)).toBeUndefined();
    expect(logoFileProblem('logos/a.webp', WEBP)).toBeUndefined();
  });

  it('refuses another format naming the accepted ones, even when the name says logo', () => {
    for (const name of ['logo.ai', 'logo.psd', 'logo.pdf', 'logo.gif', 'logo'])
      expect(logoFileProblem(`logos/${name}`, PNG)).toMatch(/svg, png, jpg, jpeg or webp/);
  });

  it('refuses a file whose content is not what its extension says, and an empty one', () => {
    expect(logoFileProblem('a.svg', PNG)).toMatch(/is not an svg/);
    expect(logoFileProblem('a.png', JPEG)).toMatch(/is not a png/);
    expect(logoFileProblem('a.jpg', WEBP)).toMatch(/is not a jpg/);
    expect(logoFileProblem('a.webp', PNG)).toMatch(/is not a webp/);
    expect(logoFileProblem('a.png', new Uint8Array())).toMatch(/is empty/);
  });

  it('refuses a file over the limit', () => {
    expect(LOGO_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(logoFileProblem('a.png', new Uint8Array(LOGO_MAX_BYTES + 1))).toMatch(/larger than 5 MB/);
  });

  it('names the copy by its role, never by the client file name', () => {
    expect(brandName('light', 'logos/Mi Logo (1).SVG')).toBe('logo-claro.svg');
    expect(brandName('dark', '../x/oscuro.jpeg')).toBe('logo-oscuro.jpeg');
  });
});
