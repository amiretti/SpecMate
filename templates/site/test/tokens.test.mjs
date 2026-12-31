// Rule (FR-001, AC-1, ADR-0030 "Estilos"): brand styles come from tokens.json -> custom properties; hand-written
// CSS has 0 literals; a missing or invalid token fails naming it; changing a value changes the CSS.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildTokensCss, TOKEN_PAIRS, TOKEN_PATHS } from '../src/lib/tokens.ts';
import { findLiterals } from './lib/css-literals.mjs';
import { distDir, srcDir } from './lib/paths.mjs';
import { listFiles } from './lib/scan.mjs';

const tokens = JSON.parse(await readFile(path.join(srcDir, 'data', 'tokens.json'), 'utf8'));
const clone = () => structuredClone(tokens);
const declarations = (css) => [...css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);
/** The declarations of the contract, without the ones the build derives from them (--color-*-ink and --color-*-dim, US-27). */
const own = (css) => declarations(css ?? '').filter(([name]) => !/-(?:ink|dim)$/.test(name));

// Custom properties and values that US-09's tokens.css defined, plus the ones the section library adds (US-20,
// ADR-0040 point 3): the example tokens.json keeps them.
const LEGACY = {
  '--color-bg': '#fffaf2',
  '--color-surface': '#f4e9d8',
  '--color-text': '#1f1a14',
  '--color-text-muted': '#4a3f33',
  '--color-accent': '#7a3e0c',
  '--color-on-accent': '#ffffff',
  '--color-focus': '#1d4ed8',
  '--color-secondary': '#2f5d50',
  '--color-on-secondary': '#ffffff',
  '--color-tint': '#f6ead6',
  '--color-on-tint': '#1f1a14',
  '--color-inverse': '#1a1612',
  '--color-on-inverse': '#f3ead9',
  '--font-body': '"Inter Variable", system-ui, sans-serif',
  '--font-heading': 'Georgia, "Times New Roman", serif',
  '--font-size-base': '1.125rem',
  '--font-size-small': '1rem',
  '--font-size-h1': 'clamp(2rem, 1.4rem + 3vw, 3.25rem)',
  '--font-size-h2': 'clamp(1.5rem, 1.2rem + 1.5vw, 2rem)',
  '--font-size-display': 'clamp(2.5rem, 1.6rem + 4.5vw, 4.5rem)',
  '--line-height': '1.6',
  '--space-1': '0.5rem',
  '--space-2': '1rem',
  '--space-3': '1.5rem',
  '--space-4': '2.5rem',
  '--space-5': '4rem',
  '--radius': '0.5rem',
  '--content-width': '68rem',
  '--focus-width': '3px',
};
const LEGACY_DARK = {
  '--color-bg': '#1a1612',
  '--color-surface': '#2a231c',
  '--color-text': '#f3ead9',
  '--color-text-muted': '#d6c8b2',
  '--color-accent': '#f0b06e',
  '--color-on-accent': '#1a1612',
  '--color-focus': '#93c5fd',
  '--color-secondary': '#8cc7b3',
  '--color-on-secondary': '#1a1612',
  '--color-tint': '#3a2f24',
  '--color-on-tint': '#f3ead9',
  '--color-inverse': '#0f0c09',
  '--color-on-inverse': '#f3ead9',
};

describe('tokens.json -> CSS custom properties', () => {
  const css = buildTokensCss(tokens);
  const [lightPart, darkPart] = css.split('@media (prefers-color-scheme: dark)');

  it('keeps the custom properties and light values of the contract', () => {
    assert.deepEqual(Object.fromEntries(own(lightPart)), LEGACY);
    assert.match(lightPart ?? '', /color-scheme:\s*light dark/);
  });

  it('keeps the dark palette inside prefers-color-scheme: dark', () => {
    assert.deepEqual(Object.fromEntries(own(darkPart)), LEGACY_DARK);
  });

  it('declares one custom property per token (29 light + 13 dark)', () => {
    assert.equal(own(lightPart).length, 29);
    assert.equal(own(darkPart).length, 13);
  });

  it('changing a token value changes the generated CSS, only that declaration and its ink', () => {
    const changed = clone();
    changed.color.light.accent = '#112233';
    changed.space['3'] = '2rem';
    const next = buildTokensCss(changed);
    assert.notEqual(next, css);
    assert.match(next, /--color-accent:\s*#112233;/);
    assert.match(next, /--space-3:\s*2rem;/);
    const before = new Set(declarations(css).map(([k, v]) => `${k}: ${v}`));
    const added = declarations(next)
      .map(([k, v]) => `${k}: ${v}`)
      .filter((d) => !before.has(d));
    assert.deepEqual(added.sort(), ['--color-accent-ink: #112233', '--color-accent: #112233', '--space-3: 2rem']);
  });

  it('the output has no @import, url(), markup or escapes', () => {
    assert.ok(css.length > 0);
    assert.doesNotMatch(css, /@import|url\(|<|\\/);
  });

  it('is deterministic', () => {
    assert.equal(buildTokensCss(tokens), buildTokensCss(clone()));
  });
});

describe('invalid tokens fail naming the token', () => {
  const cases = [
    ['a missing colour', (t) => delete t.color.light.bg, 'color.light.bg'],
    ['a missing dark colour', (t) => delete t.color.dark.focus, 'color.dark.focus'],
    ['a missing category', (t) => delete t.space, 'space'],
    ['a missing size', (t) => delete t.font.size.h1, 'font.size.h1'],
    ['a missing spacing step', (t) => delete t.space['4'], 'space.4'],
    ['a missing radius', (t) => delete t.radius, 'radius'],
    ['a missing content width', (t) => delete t.contentWidth, 'contentWidth'],
    ['a missing line height', (t) => delete t.font.lineHeight, 'font.lineHeight'],
    ['an invalid colour', (t) => Object.assign(t.color.light, { text: 'red' }), 'color.light.text'],
    ['a short hex colour', (t) => Object.assign(t.color.dark, { accent: '#fff' }), 'color.dark.accent'],
    ['a size without unit', (t) => Object.assign(t.font.size, { base: '18' }), 'font.size.base'],
    ['a non-string size', (t) => Object.assign(t.font.size, { small: 16 }), 'font.size.small'],
    ['a malformed clamp()', (t) => Object.assign(t.font.size, { h2: 'clamp(1rem; color: red)' }), 'font.size.h2'],
    ['an invalid spacing', (t) => Object.assign(t.space, { 2: 'big' }), 'space.2'],
    ['an invalid radius', (t) => Object.assign(t, { radius: '1 rem' }), 'radius'],
    [
      'a font family with CSS injection',
      (t) => Object.assign(t.font, { family: 'a; } body { color: red' }),
      'font.family',
    ],
    ['a non-numeric line height', (t) => Object.assign(t.font, { lineHeight: 'tall' }), 'font.lineHeight'],
    ['an unknown token', (t) => Object.assign(t.color.light, { extra: '#000000' }), 'color.light.extra'],
    ['a missing heading family', (t) => delete t.font.familyHeading, 'font.familyHeading'],
    ['a missing display size', (t) => delete t.font.size.display, 'font.size.display'],
    ['an invalid heading family', (t) => Object.assign(t.font, { familyHeading: 'a; } x {' }), 'font.familyHeading'],
  ];
  for (const [label, mutate, name] of cases) {
    it(`${label} -> error naming ${name}`, () => {
      const broken = clone();
      mutate(broken);
      assert.throws(
        () => buildTokensCss(broken),
        (error) => {
          assert.ok(error instanceof Error);
          assert.ok(error.message.includes(name), `message "${error.message}" must name ${name}`);
          return true;
        },
      );
    });
  }

  it('a file that is not an object -> error naming tokens', () => {
    assert.throws(() => buildTokensCss(null), /tokens/);
    assert.throws(() => buildTokensCss([]), /tokens/);
  });
});

describe('hand-written CSS has no literals', () => {
  it('every .css under src/ is free of colour, font, size, spacing and radius literals', async () => {
    const files = (await listFiles(srcDir)).filter((f) => f.endsWith('.css'));
    assert.ok(
      files.some((f) => f.endsWith('global.css')),
      'global.css not found',
    );
    const hits = [];
    for (const file of files) {
      for (const hit of findLiterals(await readFile(file, 'utf8'))) {
        hits.push(`${path.relative(srcDir, file)}:${hit.line} ${hit.property}: ${hit.value}`);
      }
    }
    assert.deepEqual(hits, []);
  });

  it('src/ keeps no hand-written copy of the tokens stylesheet', async () => {
    const files = (await listFiles(srcDir)).map((f) => path.relative(srcDir, f).replaceAll('\\', '/'));
    assert.equal(files.includes('styles/tokens.css'), false);
  });
});

describe('dist/ loads tokens as an external stylesheet', () => {
  it('serves dist/tokens.css generated from tokens.json', async () => {
    const built = await readFile(path.join(distDir, 'tokens.css'), 'utf8').catch(() => '');
    assert.equal(built.trim(), buildTokensCss(tokens).trim());
  });

  it('index.html links /tokens.css and carries no inline style', async () => {
    const html = await readFile(path.join(distDir, 'index.html'), 'utf8');
    const link = html.match(/<link\b[^>]*href="\/tokens\.css"[^>]*>/)?.[0] ?? '';
    assert.match(link, /rel="stylesheet"/);
    assert.doesNotMatch(html, /<style\b|\sstyle=/i);
  });

  it('the bundled stylesheet no longer inlines the tokens', async () => {
    const files = (await listFiles(path.join(distDir, '_astro'))).filter((f) => f.endsWith('.css'));
    assert.ok(files.length > 0);
    for (const file of files) {
      assert.doesNotMatch(await readFile(file, 'utf8'), /--color-bg\s*:/, path.basename(file));
    }
  });
});

// Rule (US-16 plan decision 1): the CLI reads the list of contract tokens from here, so it names every token
// buildTokensCss requires, in the order of the example tokens.json, and nothing else.
describe('TOKEN_PATHS', () => {
  const leaves = (node, prefix = '') =>
    Object.entries(node).flatMap(([key, value]) => {
      if (key === '$comment') return [];
      const here = prefix ? `${prefix}.${key}` : key;
      return typeof value === 'object' && value !== null ? leaves(value, here) : [here];
    });

  it('lists the 42 leaves of the contract, in the order of the example tokens.json', () => {
    assert.equal(TOKEN_PATHS.length, 42);
    assert.deepEqual([...TOKEN_PATHS], leaves(tokens));
  });

  const PARTNER = {
    bg: 'text',
    text: 'bg',
    surface: 'text',
    accent: 'on-accent',
    'on-accent': 'accent',
    secondary: 'on-secondary',
    'on-secondary': 'secondary',
    tint: 'on-tint',
    'on-tint': 'tint',
    inverse: 'on-inverse',
    'on-inverse': 'inverse',
  };

  it('each one is required: dropping it fails naming it', () => {
    for (const tokenPath of TOKEN_PATHS) {
      const copy = clone();
      const keys = tokenPath.split('.');
      const last = keys.pop();
      delete keys.reduce((node, key) => node[key], copy)[last];
      // A colour of a pair names its partner (AC-6); text, in two pairs, names the first one's background.
      const [, mode, name] = keys.length === 2 && keys[0] === 'color' ? [...keys, last] : [];
      const partner = PARTNER[name] ? ` (pair of color.${mode}.${PARTNER[name]})` : '';
      assert.throws(() => buildTokensCss(copy), {
        message: `tokens.json: token "${tokenPath}" is missing${partner}`,
      });
    }
  });
});

// Rule (US-20 FR-005, FR-006, AC-5, AC-6; ADR-0040 point 3): the contract adds a secondary colour, a soft tint and a
// fixed dark background, each with the text that goes on it, in light and dark; a heading family and a display size.
// Colours come in pairs: a background without its text, or a text without its background, fails naming both.
describe('the section library contract', () => {
  const css = buildTokensCss(tokens);
  const [lightPart, darkPart] = css.split('@media (prefers-color-scheme: dark)');
  const NEW_COLORS = ['secondary', 'on-secondary', 'tint', 'on-tint', 'inverse', 'on-inverse'];

  it('declares the new colours in light and in dark (AC-5)', () => {
    for (const part of [lightPart, darkPart]) {
      const names = declarations(part ?? '').map(([name]) => name);
      for (const color of NEW_COLORS) assert.ok(names.includes(`--color-${color}`), color);
    }
  });

  it('declares the heading family and the display size (AC-5)', () => {
    assert.match(lightPart ?? '', /--font-heading:\s*Georgia/);
    assert.match(lightPart ?? '', /--font-size-display:\s*clamp\(/);
  });

  it('exports the pairs, background first', () => {
    assert.deepEqual(
      TOKEN_PAIRS.map((pair) => pair.join('/')),
      ['bg/text', 'surface/text', 'accent/on-accent', 'secondary/on-secondary', 'tint/on-tint', 'inverse/on-inverse'],
    );
  });

  for (const mode of ['light', 'dark']) {
    for (const [back, fore] of [
      ['tint', 'on-tint'],
      ['secondary', 'on-secondary'],
      ['inverse', 'on-inverse'],
      ['accent', 'on-accent'],
    ]) {
      it(`${mode}: a ${back} without ${fore} fails naming both (AC-6)`, () => {
        const copy = clone();
        delete copy.color[mode][fore];
        assert.throws(() => buildTokensCss(copy), {
          message: `tokens.json: token "color.${mode}.${fore}" is missing (pair of color.${mode}.${back})`,
        });
      });
      it(`${mode}: a ${fore} without ${back} fails naming both (AC-6)`, () => {
        const copy = clone();
        delete copy.color[mode][back];
        assert.throws(() => buildTokensCss(copy), {
          message: `tokens.json: token "color.${mode}.${back}" is missing (pair of color.${mode}.${fore})`,
        });
      });
    }
  }
});

// Rule (security review of US-16): a CSS comment inside clamp() would swallow the rest of the generated CSS.
describe('tokens with a CSS comment', () => {
  for (const value of ['clamp(1rem/*, 2rem)', 'clamp(1rem*/, 2rem)']) {
    it(`refuses ${value}`, () => {
      const copy = clone();
      copy.font.size.h1 = value;
      assert.throws(() => buildTokensCss(copy), /token "font\.size\.h1" is invalid/);
    });
  }
});

// US-27 T008: a brand color is only written as text where it can be read. The contract checks each color with its pair,
// not on the page, so the build decides: the color itself at 4.5:1 or more on the page, the text color otherwise.
describe('brand colors as text (--color-*-ink)', () => {
  const inks = (change) => {
    const t = clone();
    change(t.color.light);
    const root = buildTokensCss(t).split('@media')[0];
    return ['accent', 'secondary'].map((name) => root.match(new RegExp(`--color-${name}-ink: ([^;]+);`))?.[1]);
  };

  it('is the brand color when it contrasts with the page', () =>
    assert.deepEqual(
      inks((c) => Object.assign(c, { bg: '#ffffff', text: '#111111', accent: '#0b4a8f', secondary: '#b33c00' })),
      ['#0b4a8f', '#b33c00'],
    ));

  it('is the text color when it does not, at either side of 4.5:1', () => {
    // On white, #767676 is 4.54:1 and #777777 is 4.48:1.
    assert.deepEqual(
      inks((c) => Object.assign(c, { bg: '#ffffff', text: '#111111', accent: '#767676', secondary: '#777777' })),
      ['#767676', '#111111'],
    );
  });

  it('the dim text of each ground still reads, and stays as it is when its pair has no room (US-27 T017)', () => {
    const channel = (hex, at) => {
      const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (hex) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
    const contrast = (a, b) => {
      const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (high + 0.05) / (low + 0.05);
    };
    for (const css of buildTokensCss(tokens).split('@media')) {
      const color = (name) => css.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))[1];
      for (const [name, ground] of [
        ['text', 'bg'],
        ['on-tint', 'tint'],
        ['on-inverse', 'inverse'],
      ]) {
        const dim = contrast(color(`${name}-dim`), color(ground));
        assert.ok(dim >= 4.5 && dim < contrast(color(name), color(ground)), `${name}: ${dim}`);
      }
    }
    const tight = structuredClone(tokens);
    Object.assign(tight.color.light, { bg: '#ffffff', text: '#767676' });
    assert.match(buildTokensCss(tight), /--color-text-dim: #767676;/);
  });

  it('each mode decides on its own', () => {
    const dark = buildTokensCss(tokens).split('@media')[1];
    assert.match(dark, /--color-accent-ink: #f0b06e;/);
  });
});
