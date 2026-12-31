// tokens.json -> CSS custom properties (FR-001, ADR-0030 "Estilos"). Throws naming the offending token, so a
// broken tokens file fails the build instead of shipping a half-styled site.

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const LENGTH = /^(0|\d*\.?\d+(rem|em|px|vw|vh|ch|%))$/;
const CLAMP = /^clamp\([0-9a-z.+\-*/%, ()]+\)$/;
const FAMILY = /^[A-Za-z0-9 ,'"_-]+$/;

type Check = (value: unknown) => boolean;
const isColor: Check = (v) => typeof v === 'string' && HEX_COLOR.test(v);
const isLength: Check = (v) => typeof v === 'string' && LENGTH.test(v);
// A CSS comment inside clamp() would swallow the rest of the generated CSS (security review of US-16).
const isSize: Check = (v) =>
  typeof v === 'string' && (LENGTH.test(v) || (CLAMP.test(v) && balanced(v) && !/\/\*|\*\//.test(v)));
const isFamily: Check = (v) => typeof v === 'string' && FAMILY.test(v.trim()) && v.trim().length > 0;
const isLineHeight: Check = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

function balanced(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

// US-20 (ADR-0040 point 3): the section library adds a secondary colour, a soft tint and a fixed dark background, each
// with the text that goes on it, a heading family and a display size.
const COLORS = [
  'bg',
  'surface',
  'text',
  'text-muted',
  'accent',
  'on-accent',
  'focus',
  'secondary',
  'on-secondary',
  'tint',
  'on-tint',
  'inverse',
  'on-inverse',
] as const;
const SIZES = ['base', 'small', 'h1', 'h2', 'display'] as const;

/** Colours used together, background first (ADR-0040: "Los colores se usan siempre en pareja"). */
export const TOKEN_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['bg', 'text'],
  ['surface', 'text'],
  ['accent', 'on-accent'],
  ['secondary', 'on-secondary'],
  ['tint', 'on-tint'],
  ['inverse', 'on-inverse'],
];
const STEPS = ['1', '2', '3', '4', '5'] as const;

/** Every token the contract requires, by dotted path, in the order of the example tokens.json (US-16: the CLI reads it). */
export const TOKEN_PATHS: readonly string[] = [
  ...(['light', 'dark'] as const).flatMap((mode) => COLORS.map((name) => `color.${mode}.${name}`)),
  'font.family',
  'font.familyHeading',
  ...SIZES.map((name) => `font.size.${name}`),
  'font.lineHeight',
  ...STEPS.map((step) => `space.${step}`),
  'radius',
  'contentWidth',
  'focusWidth',
];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(path: string, problem: string): never {
  throw new Error(`tokens.json: token "${path}" ${problem}`);
}

function section(parent: Record<string, unknown>, key: string, path: string): Record<string, unknown> {
  const value = parent[key];
  if (value === undefined) fail(path, 'is missing');
  if (!isRecord(value)) fail(path, 'must be an object');
  return value;
}

function leaf(parent: Record<string, unknown>, key: string, path: string, check: Check, expects: string): string {
  const value = parent[key];
  if (value === undefined) fail(path, 'is missing');
  if (!check(value)) fail(path, `is invalid (expected ${expects}, got ${JSON.stringify(value)})`);
  return String(value);
}

function noExtras(node: Record<string, unknown>, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(node)) {
    if (!allowed.includes(key)) fail(path === '' ? key : `${path}.${key}`, 'is not a known token');
  }
}

const ARIAL_BLACK = /(?:^|,)\s*(["']?)arial black\1\s*(?:,|$)/i;

/** Whether a font stack names Arial Black, the one family the template has its own copy of (US-27 plan decision 10). */
export const namesArialBlack = (family: string): boolean => ARIAL_BLACK.test(family);

/**
 * The heading stack the page uses: Archivo Black, self-hosted and as wide, before an Arial Black many phones do not
 * have. Any other stack stays as it is. scripts/sections-plugin.mjs loads the font only for a site that needs it.
 */
export const headingStack = (family: string): string =>
  namesArialBlack(family) ? `"Archivo Black", ${family}` : family;

/** WCAG 2.2 relative luminance of a `#rrggbb` color. */
const luminance = (hex: string): number => {
  const channel = (at: number): number => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** WCAG 2.2 AA for text of any size. */
const READABLE = 4.5;

/**
 * The brand colors as text on the page (US-27 T008): `--color-accent-ink` and `--color-secondary-ink`. The contract only
 * checks a color with its pair, so a brand color that does not read on the page gives way to the text color. Any other
 * ground sets both to its own text color (global.css).
 */
const inks = (rows: ReadonlyArray<readonly [string, string]>): Array<readonly [string, string]> => {
  const { bg, text, ...colors } = Object.fromEntries(rows) as Record<'bg' | 'text' | 'accent' | 'secondary', string>;
  return (['accent', 'secondary'] as const).map(
    (name) => [`${name}-ink`, contrast(colors[name], bg) >= READABLE ? colors[name] : text] as const,
  );
};

/**
 * Text still to be read (US-27 T017): `--color-text-dim`, `--color-on-tint-dim` and `--color-on-inverse-dim`, each text
 * color as close to its ground as it still reads (AA). A pair with no room to spare stays as it is.
 */
const dims = (rows: ReadonlyArray<readonly [string, string]>): Array<readonly [string, string]> => {
  const colors = Object.fromEntries(rows);
  const mix = (fore: string, back: string, share: number): string =>
    `#${[1, 3, 5]
      .map((at) => {
        const [f, b] = [fore, back].map((hex) => Number.parseInt(hex.slice(at, at + 2), 16)) as [number, number];
        return Math.round(b + (f - b) * share)
          .toString(16)
          .padStart(2, '0');
      })
      .join('')}`;
  return (
    [
      ['text', 'bg'],
      ['on-tint', 'tint'],
      ['on-inverse', 'inverse'],
    ] as const
  ).map(([name, ground]) => {
    const [fore, back] = [colors[name], colors[ground]] as [string, string];
    const step = Array.from({ length: 20 }, (_, i) => mix(fore, back, (i + 1) / 20));
    return [`${name}-dim`, step.find((color) => contrast(color, back) >= READABLE) ?? fore] as const;
  });
};

export function buildTokensCss(tokens: unknown): string {
  if (!isRecord(tokens)) throw new Error('tokens.json: tokens must be a JSON object');
  noExtras(tokens, ['$comment', 'color', 'font', 'space', 'radius', 'contentWidth', 'focusWidth'], '');

  const colorRoot = section(tokens, 'color', 'color');
  noExtras(colorRoot, ['light', 'dark'], 'color');
  const palette = (mode: 'light' | 'dark'): Array<readonly [string, string]> => {
    const colors = section(colorRoot, mode, `color.${mode}`);
    noExtras(colors, COLORS, `color.${mode}`);
    for (const [back, fore] of TOKEN_PAIRS) {
      const [has, lacks] = colors[back] === undefined ? [fore, back] : [back, fore];
      if (colors[has] !== undefined && colors[lacks] === undefined)
        fail(`color.${mode}.${lacks}`, `is missing (pair of color.${mode}.${has})`);
    }
    return COLORS.map((name) => [name, leaf(colors, name, `color.${mode}.${name}`, isColor, '#rrggbb')] as const);
  };
  const light = palette('light');
  const dark = palette('dark');

  const font = section(tokens, 'font', 'font');
  noExtras(font, ['family', 'familyHeading', 'size', 'lineHeight'], 'font');
  const family = leaf(font, 'family', 'font.family', isFamily, 'a font stack');
  const familyHeading = leaf(font, 'familyHeading', 'font.familyHeading', isFamily, 'a font stack');
  const sizes = section(font, 'size', 'font.size');
  noExtras(sizes, SIZES, 'font.size');
  const sizeValues = SIZES.map((n) => [n, leaf(sizes, n, `font.size.${n}`, isSize, 'a length or clamp()')] as const);
  const lineHeight = leaf(font, 'lineHeight', 'font.lineHeight', isLineHeight, 'a positive number');

  const space = section(tokens, 'space', 'space');
  noExtras(space, STEPS, 'space');
  const spaceValues = STEPS.map((n) => [n, leaf(space, n, `space.${n}`, isLength, 'a length')] as const);

  const radius = leaf(tokens, 'radius', 'radius', isLength, 'a length');
  const contentWidth = leaf(tokens, 'contentWidth', 'contentWidth', isLength, 'a length');
  const focusWidth = leaf(tokens, 'focusWidth', 'focusWidth', isLength, 'a length');

  const colorLines = (rows: Array<readonly [string, string]>, indent: string) =>
    rows.map(([n, v]) => `${indent}--color-${n}: ${v};`).join('\n');

  return `/* Generated from src/data/tokens.json (ADR-0030). Do not edit by hand. */
:root {
  color-scheme: light dark;

${colorLines([...light, ...inks(light), ...dims(light)], '  ')}

  --font-body: ${family};
  --font-heading: ${headingStack(familyHeading)};
${sizeValues.map(([n, v]) => `  --font-size-${n}: ${v};`).join('\n')}
  --line-height: ${lineHeight};

${spaceValues.map(([n, v]) => `  --space-${n}: ${v};`).join('\n')}

  --radius: ${radius};
  --content-width: ${contentWidth};
  --focus-width: ${focusWidth};
}

@media (prefers-color-scheme: dark) {
  :root {
${colorLines([...dark, ...inks(dark), ...dims(dark)], '    ')}
  }
}
`;
}
