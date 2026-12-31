// FICTITIOUS map (US-27, ADR-0043): an invented grid of streets with invented names, in the form `specmate map` writes
// (specs/020-calidad-visual/data-model.md). Nothing here comes from OpenStreetMap: it is no real place.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { MAP_FILE } from '../../../src/lib/site.ts';

const CONFIRMED = 'fixture: cliente inventado, por correo, 2026-01-01';
const datum = (fields) => ({ ...fields, source: 'fixture: mapa inventado', confirmedBy: CONFIRMED });

const TURN = (-32 * Math.PI) / 180;
/** A point of the grid, in blocks from the confirmed one, on the map. */
const at = (x, y) => [
  Math.round(800 + (x * Math.cos(TURN) - y * Math.sin(TURN)) * 92),
  Math.round(400 + (x * Math.sin(TURN) + y * Math.cos(TURN)) * 92),
];
const line = (...points) => {
  const [first, ...rest] = points.map(([x, y]) => at(x, y));
  let [px, py] = first;
  const steps = rest.map(([x, y]) => {
    const step = `${x - px},${y - py}`;
    [px, py] = [x, y];
    return step;
  });
  return `M${first.join(',')}l${steps.join(' ')}`;
};
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const LONG = 12;
// Streets run at half blocks, so the place is in the middle of one and an avenue passes by its door.
const across = (y) => line([-LONG, y], [LONG, y]);
const down = (x) => line([x, -LONG], [x, LONG]);
const block = (x, y, w, h) => `${line([x, y], [x + w, y], [x + w, y + h], [x, y + h])}z`;
const name = (text, x, y, turned = false) => {
  const [px, py] = at(x, y);
  return `<text x="${px}" y="${py}" transform="rotate(${turned ? 58 : -32} ${px} ${py})">${text}</text>`;
};
const PATHS = [
  ['park', block(3, -4, 2, 2) + block(-6, 2, 1, 1)],
  ['water', `${line([-12, 6], [-5, 7], [2, 6.4], [9, 8], [9, 12], [-12, 12])}z`],
  ['rail', line([-12, -5.5], [-4, -5.4], [4, -6.4], [12, -6.6])],
  ['minor', [...range(-9, 9).filter((y) => y !== 0 && y !== 4).map(across), ...range(-11, 11).filter((x) => x % 5 !== 2).map(down)].join('')],
  ['mid', across(4) + down(-3) + down(7)],
  ['major', line([-12, 0], [2, 0], [12, 1.6]) + down(2)],
];
export const NAMES = ['Av. de los Inventos', 'Pasaje Ficticio', 'Los Ejemplos', 'Tuerca &amp; Tornillo', 'Calle Imaginaria', 'Bulones', 'Doctora Nadie'];
const [avenue, passage, examples, nuts, imaginary, bolts, doctor] = NAMES;
const PLACED = [
  name(avenue, 3.6, 0.25),
  name(passage, 1, 1.5, true),
  name(examples, -1.2, -1),
  name(nuts, 5, 3),
  name(imaginary, 5, -1.6, true),
  name(bolts, -1, 1.6, true),
  name(doctor, 1.2, -3),
];

/** The source of a map; `inside` replaces what it holds. */
export const mapSource = (inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 800" aria-hidden="true">${
    inside ?? `${PATHS.map(([layer, d]) => `<path class="${layer}" d="${d}"/>`).join('')}<g class="names">${PLACED.join('')}</g>`
  }</svg>`;

/** What the brief of a fixture adds to have that map. */
export const MAP_DATA = {
  geo: datum({ latitude: -34.5, longitude: -58.5 }),
  map: datum({ file: MAP_FILE, sha256: createHash('sha256').update(mapSource()).digest('hex') }),
};

/** Writes the map into `site`, a copy of the template or an empty folder. */
export async function writeFixtureMap(site, source = mapSource()) {
  const file = path.join(site, ...MAP_FILE.split('/'));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, source);
  return file;
}
