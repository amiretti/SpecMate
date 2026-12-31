// The map of the place (ADR-0043; contract in specs/020-calidad-visual/data-model.md, "Mapa de Ubicación"): streets of
// OpenStreetMap that `specmate map` drew once into src/assets/map/ubicacion.svg. What was downloaded is not trusted, so
// the file never goes into the page as it is: it is read here against its whole grammar, which allows six layers of
// streets and a few street names and nothing else, and the component writes them again, escaped by Astro.
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { hasHidden, visibleLength } from './sections.ts';
import { placeProblem, type Site } from './site.ts';

export const MAP_MAX_BYTES = 40 * 1024;
const MAX_NAMES = 7;
const NAME_MAX = 40;

/** The layers, from the back to the front. */
const LAYERS = ['park', 'water', 'rail', 'minor', 'mid', 'major'] as const;

export interface SiteMap {
  layers: Array<{ name: (typeof LAYERS)[number]; d: string }>;
  names: Array<{ x: string; y: string; transform: string; text: string }>;
}

const ROOT = /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1600 800" aria-hidden="true">/y;
const NAMES = /<g class="names">/y;
const NUMBER = String.raw`-?\d{1,5}(?:\.\d{1,3})?`;
const NAME = new RegExp(
  `<text x="(${NUMBER})" y="(${NUMBER})" transform="(rotate\\(${NUMBER} ${NUMBER} ${NUMBER}\\))">([^<>]*)</text>`,
  'y',
);
/** What nobody sees and could hide a text in a name: the same the CLI drops (packages/cli/src/domain/map.ts). */
const INVISIBLE = /[\p{C}\p{Default_Ignorable_Code_Point}]/u;
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>' };

const tooBig = (bytes: number) => new Error(`${bytes} bytes (limit ${MAP_MAX_BYTES})`);

function streetName(escaped: string): string {
  if (/&(?!(?:amp|lt|gt);)/.test(escaped)) throw new Error(`the name ${JSON.stringify(escaped)} is not escaped`);
  const text = escaped.replace(/&(?:amp|lt|gt);/g, (entity) => ENTITIES[entity] ?? '');
  if (hasHidden(text) || INVISIBLE.test(text))
    throw new Error(`the name ${JSON.stringify(text)} has a control, bidi or invisible character`);
  const length = visibleLength(text);
  if (length < 1 || length > NAME_MAX) throw new Error(`a name has ${length} characters (from 1 to ${NAME_MAX})`);
  return text;
}

/** What a map holds; throws saying what is wrong when it holds anything else. */
export function parseMap(source: string): SiteMap {
  const bytes = Buffer.byteLength(source);
  // Not read any further: the patterns below are only for a small file.
  if (bytes > MAP_MAX_BYTES) throw tooBig(bytes);
  let at = 0;
  /** Takes `pattern` if it comes next, after any white space. */
  const take = (pattern: RegExp): RegExpExecArray | null => {
    while (/[ \r\n\t]/.test(source.charAt(at))) at += 1;
    pattern.lastIndex = at;
    const found = pattern.exec(source);
    if (found) at = pattern.lastIndex;
    return found;
  };
  const need = (pattern: RegExp): void => {
    if (!take(pattern)) throw new Error(`${JSON.stringify(source.slice(at, at + 60))} is not part of a map`);
  };
  const map: SiteMap = { layers: [], names: [] };
  need(ROOT);
  for (const name of LAYERS) {
    const layer = take(new RegExp(`<path class="${name}" d="(M[Mmlz\\d ,-]*)" ?/>`, 'y'));
    if (layer) map.layers.push({ name, d: String(layer[1]) });
  }
  if (take(NAMES)) {
    for (let name = take(NAME); name; name = take(NAME)) {
      const [, x = '', y = '', transform = '', text = ''] = name;
      map.names.push({ x, y, transform, text: streetName(text) });
    }
    need(/<\/g>/y);
    const { length } = map.names;
    if (length < 1 || length > MAX_NAMES) throw new Error(`it has ${length} street names (from 1 to ${MAX_NAMES})`);
  }
  need(/<\/svg>/y);
  need(/$/y);
  return map;
}

/**
 * The confirmed map of the site in `root`; fails naming the file when it is missing, a link, too big, breaks the rules or
 * is not the one that was confirmed. The bytes compared are the ones that go into the page.
 */
export function readMap(root: string, { file, sha256 }: NonNullable<Site['map']>): SiteMap {
  try {
    const problem = placeProblem(root, file);
    if (problem !== undefined) throw new Error(problem);
    const { size } = statSync(path.join(root, file));
    if (size > MAP_MAX_BYTES) throw tooBig(size);
    const bytes = readFileSync(path.join(root, file));
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
      throw new Error(
        'it is not the map that was confirmed (its sha256 is another): run `specmate map <slug>`, look at it, then ' +
          '`specmate map <slug> confirm` and `specmate brief <slug>`',
      );
    }
    return parseMap(bytes.toString('utf8'));
  } catch (error) {
    throw new Error(`${file} cannot go into the page: ${error instanceof Error ? error.message : String(error)}`);
  }
}
