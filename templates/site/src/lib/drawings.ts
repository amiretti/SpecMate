// The drawings of the trades (US-27 FR-009, plan decision 5; security review T004). A drawing goes inline into the page
// as an Astro component, which copies its markup as it is, so it is checked before: a regular file directly in
// src/assets/drawings/ (never a link), small, and made only of the shapes and attributes listed here, colored by the
// tokens. What is not listed fails: scripts, handlers, styles, links, embedded content, text and loose colors.
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { DRAWINGS, drawingFile } from './sections.ts';

export const DRAWING_MAX_BYTES = 8 * 1024;

const ELEMENTS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const PLAIN = /^[\w\s.,+-]*$/;
const PAINT = /^(?:none|var\(--color-[a-z-]+\))$/;
/** Each attribute a drawing may use, with what its value looks like. */
const ATTRIBUTES: Record<string, RegExp> = {
  xmlns: /^http:\/\/www\.w3\.org\/2000\/svg$/,
  'aria-hidden': /^true$/,
  // The moving part and the part that stays put, when the drawing has them (global.css).
  class: /^(?:turns|still)$/,
  fill: PAINT,
  stroke: PAINT,
  transform: /^(?:(?:rotate|translate|scale)\([\d\s.,-]+\)\s*)+$/,
  ...Object.fromEntries(
    [
      ...['viewBox', 'd', 'points', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'width', 'height'],
      ...['fill-opacity', 'fill-rule', 'opacity', 'pathLength', 'stroke-dasharray', 'stroke-dashoffset'],
      ...['stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'stroke-width'],
    ].map((name) => [name, PLAIN]),
  ),
};

const TAG = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<>]*")*)\s*\/?>/g;

/** Why a drawing cannot go into a page; empty when it can. */
export function drawingProblems(source: string): string[] {
  const bytes = Buffer.byteLength(source);
  // Not read any further: the patterns below are only for a small file.
  if (bytes > DRAWING_MAX_BYTES) return [`${bytes} bytes (limit ${DRAWING_MAX_BYTES})`];
  const problems: string[] = [];
  const open: string[] = [];
  let roots = 0;
  if (!/^\s*<svg[\s/>]/.test(source)) problems.push('it does not start with <svg>');
  // Whatever is not a well-formed tag of the list is a problem: text, comments, entities, a tag left open.
  const rest = source.replace(TAG, (tag, closing: string, name: string, attributes: string) => {
    if (!ELEMENTS.has(name)) problems.push(`<${name}> is not a shape`);
    if (closing) {
      if (open.pop() !== name) problems.push(`</${name}> closes nothing`);
      return '';
    }
    if (open.length === 0) roots += 1;
    if (!tag.endsWith('/>')) open.push(name);
    for (const [, attribute, value] of attributes.matchAll(/([\w:-]+)="([^"]*)"/g)) {
      const valid = Object.hasOwn(ATTRIBUTES, String(attribute)) ? ATTRIBUTES[String(attribute)] : undefined;
      if (!valid?.test(String(value))) problems.push(`${attribute}="${value}" is not allowed in <${name}>`);
    }
    return '';
  });
  if (open.length > 0) problems.push(`<${open.join('>, <')}> is left open`);
  if (roots > 1) problems.push('it has more than one root');
  if (rest.trim() !== '') problems.push(`${JSON.stringify(rest.trim().slice(0, 60))} is not a shape`);
  return problems;
}

/** The source of a drawing of the site in `root`; fails naming it when it is missing, a link, or breaks the rules. */
export function readDrawing(root: string, drawing: string): string {
  const fail = (problem: string) => new Error(`composition.json: drawing "${drawing}" ${problem}`);
  const file = path.join(root, drawingFile(drawing));
  const info = lstatSync(file, { throwIfNoEntry: false });
  if (info === undefined) throw fail(`does not exist in ${DRAWINGS}`);
  if (!info.isFile()) throw fail('is not a regular file');
  // The folder may be a link itself: the file has to be where it says, inside the site.
  if (realpathSync(file) !== path.join(realpathSync(root), drawingFile(drawing))) throw fail(`is outside ${DRAWINGS}`);
  const source = readFileSync(file, 'utf8');
  const problems = drawingProblems(source);
  if (problems.length > 0) throw fail(`cannot go into the page: ${problems.join('; ')}`);
  return source;
}
