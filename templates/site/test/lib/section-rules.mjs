// The section library control (US-20 FR-004, FR-007, FR-008, AC-3, AC-8; ADR-0040 point 3): a library folder holds
// only <type>/<Variant>.astro, with <type> one of SECTION_TYPES and <Variant> a component name; a variant styles itself
// with tokens only (the literal detector of FR-001) and never reaches outside itself: no style= attribute, no
// is:global <style>, no :global(), no stylesheet imported in the frontmatter and no <link> (both reach the page
// unscoped). A README.md at the top of the library is allowed. The chrome (US-21 S5: src/chrome/<part>/<Variant>.astro,
// <part> one of CHROME_PARTS) is held to the same rules. US-24 (L9): no horizontal scroll container (a strip that moves
// sideways is driven by the page scroll instead), and every animation or transition sits in
// @media (prefers-reduced-motion: no-preference). US-25 (FR-009): an a-medida section of the site
// (src/sections/a-medida/<Nombre>.astro) is held to the same rules plus `literal text`.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { CHROME_PARTS } from '../../src/lib/chrome.ts';
import { CUSTOM_TYPE, SECTION_TYPES, VARIANT_NAME } from '../../src/lib/sections.ts';
import { findLiterals } from './css-literals.mjs';
import { motionDeclarations, NO_PREFERENCE } from './motion.mjs';

/** `import './x.css'`, `import s from "x.scss?inline"`: a stylesheet module, with or without bindings or a query. */
const STYLESHEET_IMPORT =
  /\bimport\s+(?:[^'";]*?\bfrom\s+)?['"][^'"]+\.(?:css|scss|sass|less|styl|stylus|pcss|postcss)(?:\?[^'"]*)?['"]/g;

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** overflow-x or overflow-inline that scrolls, or the overflow shorthand whose first (x) value does. */
const HORIZONTAL_SCROLL =
  /(?<![\w-])(?:overflow-(?:x|inline)\s*:\s*(?:auto|scroll)\b|overflow\s*:\s*(?:auto|scroll)\b)/gi;

/** Blanks every character of `match` except newlines, so offsets and line numbers stay right. */
const blank = (match) => match.replace(/[^\n]/g, ' ');

/** The findings of one variant's source, with lines counted from the top of the file. */
export function variantFindings(file, source) {
  const findings = [];
  const frontmatter = source.match(/^---\r?\n[\s\S]*?\r?\n---/);
  // A stylesheet imported by the frontmatter or linked by the markup is global: Astro does not scope it.
  for (const match of (frontmatter?.[0] ?? '').matchAll(STYLESHEET_IMPORT)) {
    findings.push({ file, line: lineOf(source, match.index), rule: 'stylesheet import' });
  }
  let markup = frontmatter ? blank(frontmatter[0]) + source.slice(frontmatter[0].length) : source;
  for (const match of markup.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi)) {
    const [, attributes, css] = match;
    const start = lineOf(source, match.index);
    if (/\bis:global\b/.test(attributes)) findings.push({ file, line: start, rule: 'is:global' });
    const cssStart = lineOf(source, match.index + match[0].indexOf('>') + 1);
    for (const global of css.matchAll(/:global\(/g)) {
      findings.push({ file, line: cssStart + lineOf(css, global.index) - 1, rule: ':global(' });
    }
    for (const literal of findLiterals(css)) {
      findings.push({ file, line: cssStart + literal.line - 1, rule: `literal ${literal.kind}` });
    }
    const text = css.replace(/\/\*[\s\S]*?\*\//g, blank);
    for (const scroll of text.matchAll(HORIZONTAL_SCROLL)) {
      findings.push({ file, line: cssStart + lineOf(text, scroll.index) - 1, rule: 'horizontal scroll' });
    }
    for (const motion of motionDeclarations(text)) {
      if (motion.value === 'none' || motion.stack.some((at) => NO_PREFERENCE.test(at))) continue;
      findings.push({ file, line: cssStart + lineOf(text, motion.index) - 1, rule: 'motion' });
    }
  }
  markup = markup.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, blank);
  for (const match of markup.matchAll(/<[a-z][\w:-]*\b[^>]*?\sstyle\s*=/gi)) {
    findings.push({ file, line: lineOf(markup, match.index + match[0].lastIndexOf('style')), rule: 'style=' });
  }
  for (const match of markup.matchAll(/<link\b/gi)) {
    findings.push({ file, line: lineOf(markup, match.index), rule: '<link>' });
  }
  return findings.sort((a, b) => a.line - b.line);
}

/** Elements with no content and no closing tag: `<br>` closes itself. */
const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));

/**
 * A walker over the markup of an .astro file (frontmatter, <style>, <script> and comments already blanked) that returns
 * the offset where every run of visible text starts: text between tags, at the top or inside an element, also when the
 * element is written within a {} expression. Text inside an expression (code, strings, comments) and in a tag
 * (attributes) is not visible text.
 */
function textRuns(markup) {
  const texts = [];
  let i = 0;

  /** Skips a quoted string or a template literal starting at `i` (its quote). */
  function skipString() {
    const quote = markup[i++];
    while (i < markup.length && markup[i] !== quote) {
      if (markup[i] === '\\') i += 2;
      else if (quote === '`' && markup.startsWith('${', i)) {
        i++;
        skipExpression();
      } else i++;
    }
    i++;
  }

  /** `<` at `i` starts markup inside an expression (not a comparison): after an operator, a bracket or `return`. */
  function startsMarkup() {
    if (!/[A-Za-z>]/.test(markup[i + 1] ?? '')) return false;
    const before = markup.slice(0, i).trimEnd();
    return /[([{,;?:=&|!>]$/.test(before) || /\breturn$/.test(before);
  }

  /** Skips a {} expression starting at `i` (its `{`), walking the markup written inside it. */
  function skipExpression() {
    let depth = 0;
    while (i < markup.length) {
      const ch = markup[i];
      if (ch === '"' || ch === "'" || ch === '`') skipString();
      else if (markup.startsWith('//', i)) i = endOf('\n', i, 0);
      else if (markup.startsWith('/*', i)) i = endOf('*/', i, 2);
      else if (ch === '<' && startsMarkup()) content(true);
      else {
        if (ch === '{') depth++;
        else if (ch === '}') depth--;
        i++;
        if (depth === 0) return;
      }
    }
  }

  /** The offset after `end` found from `from` (`size` of it skipped), or the end of the markup. */
  function endOf(end, from, size) {
    const at = markup.indexOf(end, from);
    return at === -1 ? markup.length : at + size;
  }

  /** Skips a tag starting at `i` (its `<`): { closing, selfClosing }. Attribute values and {} are not text. */
  function tag() {
    i++;
    const closing = markup[i] === '/';
    if (closing) i++;
    const name = /^[A-Za-z][\w:.-]*/.exec(markup.slice(i))?.[0] ?? '';
    i += name.length;
    let selfClosing = false;
    while (i < markup.length && markup[i] !== '>') {
      if (markup[i] === '"' || markup[i] === "'") skipString();
      else if (markup[i] === '{') skipExpression();
      else {
        selfClosing = markup.startsWith('/>', i);
        i++;
      }
    }
    i++;
    return { closing, selfClosing: selfClosing || VOID.has(name.toLowerCase()) };
  }

  /** Walks content from `i`: the whole markup, or (`nested`) one element written within an expression. */
  function content(nested) {
    let depth = 0;
    while (i < markup.length) {
      const ch = markup[i];
      if (ch === '{') skipExpression();
      else if (ch === '<' && /[A-Za-z/>]/.test(markup[i + 1] ?? '')) {
        const { closing, selfClosing } = tag();
        if (closing) depth--;
        else if (!selfClosing) depth++;
        if (nested && depth <= 0) return;
      } else if (/\s/.test(ch)) i++;
      else {
        texts.push(i++);
        while (i < markup.length && markup[i] !== '<' && markup[i] !== '{') i++;
      }
    }
  }

  content(false);
  return texts;
}

/**
 * The `literal text` rule of an a-medida section (US-25 FR-009; plan decision 6): a visible text outside {} fails, so
 * no copy reaches the page without a source in the brief (brief.custom.<Nombre>). One finding per line.
 */
export function literalTextFindings(file, source) {
  const frontmatter = source.match(/^---\r?\n[\s\S]*?\r?\n---/);
  const markup = (frontmatter ? blank(frontmatter[0]) + source.slice(frontmatter[0].length) : source)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, blank);
  const lines = [...new Set(textRuns(markup).map((index) => lineOf(markup, index)))];
  return lines.map((line) => ({ file, line, rule: 'literal text' }));
}

/** The findings of a variant, plus `literal text` when it is an a-medida section (`custom`), by line. */
export function customFindings(file, source, custom) {
  const findings = variantFindings(file, source);
  if (!custom) return findings;
  return [...findings, ...literalTextFindings(file, source)].sort((a, b) => a.line - b.line);
}

/**
 * Checks a folder of `<folder>/<Variant>.astro`, `<folder>` one of `folders` (a finding `unknownRule` otherwise).
 * Files in `customFolder` (an a-medida section) are also held to `literal text`. Returns `{file, line, rule}` per
 * finding, `file` relative to `dir` with forward slashes; `line` is 0 for a finding about a folder or a file name.
 */
async function libraryFindings(dir, folders, unknownRule, customFolder) {
  const findings = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      if (entry.name !== 'README.md') findings.push({ file: entry.name, line: 0, rule: 'not a type folder' });
      continue;
    }
    if (!folders.includes(entry.name) && entry.name !== customFolder) {
      findings.push({ file: entry.name, line: 0, rule: unknownRule });
      continue;
    }
    for (const variant of await readdir(path.join(dir, entry.name), { withFileTypes: true })) {
      const file = `${entry.name}/${variant.name}`;
      const name = variant.name.replace(/\.astro$/, '');
      if (!variant.isFile() || !variant.name.endsWith('.astro') || !VARIANT_NAME.test(name)) {
        findings.push({ file, line: 0, rule: 'variant name' });
        continue;
      }
      const source = await readFile(path.join(dir, entry.name, variant.name), 'utf8');
      findings.push(...customFindings(file, source, entry.name === customFolder));
    }
  }
  return findings;
}

/** Checks a section library folder (src/sections/ or a fixture of it), its a-medida sections included (US-25). */
export const sectionFindings = (dir) => libraryFindings(dir, SECTION_TYPES, 'unknown section type', CUSTOM_TYPE);

/** Checks a chrome folder (src/chrome/ or a fixture of it): header and footer variants. */
export const chromeFindings = (dir) => libraryFindings(dir, CHROME_PARTS, 'unknown chrome part');
