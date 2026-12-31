// The map of the location section (US-27 T014, ADR-0043; data-model.md, "Mapa de Ubicación"): the query for the streets
// around the confirmed point, the check of the answer, which is JSON of somebody else, and the drawing: an SVG with a
// closed list of elements, no color and no style, the business exactly at 800,400. Deterministic: the same answer gives
// the same bytes. No network here: the answer comes in as text.
import type { Business, DataValue, Geo } from './business-data.ts';
import { SpecmateError } from './errors.ts';
import { hasUnsafeCharacters } from './text-safety.ts';

export class InvalidMapError extends SpecmateError {}

/** Where the map is in the site's repo, always. */
export const MAP_FILE = 'src/assets/map/ubicacion.svg';
export const MAP_MAX_BYTES = 40 * 1024;

// ---- the view: 1600 x 800 units, about 1,900 x 950 m ----

const VIEW = { width: 1600, height: 800 };
const CENTER: Point = [VIEW.width / 2, VIEW.height / 2];
const METERS_PER_UNIT = 1900 / VIEW.width;
const METERS_PER_DEGREE = 111_320;
/** What is drawn past each edge, so the end of a wide line is never seen. */
const MARGIN = 40;
/** The streets of OpenStreetMap stop before the poles, where a degree of longitude also has no width. */
const MAX_LATITUDE = 85;

type Point = readonly [number, number];
interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const DRAWN: Rect = {
  left: -MARGIN,
  top: -MARGIN,
  right: VIEW.width + MARGIN,
  bottom: VIEW.height + MARGIN,
};

const metersPerLongitude = (latitude: number) => METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);

/** The box around the point, with its margin; fails where a map cannot be drawn: a pole or the 180th meridian. */
function boxAround({ latitude, longitude }: Geo) {
  const dLat = ((VIEW.height / 2 + MARGIN) * METERS_PER_UNIT) / METERS_PER_DEGREE;
  const dLon = ((VIEW.width / 2 + MARGIN) * METERS_PER_UNIT) / metersPerLongitude(latitude);
  if (Math.abs(latitude) + dLat > MAX_LATITUDE || Math.abs(longitude) + dLon > 180)
    throw new InvalidMapError(
      'geo: no map can be drawn next to a pole or to the 180th meridian; check the coordinates',
    );
  return { south: latitude - dLat, west: longitude - dLon, north: latitude + dLat, east: longitude + dLon };
}

// ---- the query ----

const CLASSES = {
  major: ['motorway', 'trunk', 'primary'],
  mid: ['secondary', 'tertiary'],
  minor: ['unclassified', 'residential', 'living_street', 'pedestrian'],
} as const;
type StreetClass = keyof typeof CLASSES;
const HIGHWAYS = new Map<string, StreetClass>(
  (Object.keys(CLASSES) as StreetClass[]).flatMap((name) =>
    CLASSES[name].flatMap((highway): [string, StreetClass][] => [
      [highway, name],
      [`${highway}_link`, name],
    ]),
  ),
);
const PARKS = ['park', 'pitch'];

/** The Overpass query: the box, the kinds of ways the drawing has, and nothing of the client. */
export function streetsQuery(geo: Geo): string {
  const { south, west, north, east } = boxAround(geo);
  const bbox = [south, west, north, east].map((degrees) => degrees.toFixed(6)).join(',');
  return [
    `[out:json][timeout:25][bbox:${bbox}];`,
    '(',
    `way["highway"~"^(${[...HIGHWAYS.keys()].join('|')})$"];`,
    `way["leisure"~"^(${PARKS.join('|')})$"];`,
    'way["natural"="water"];',
    'way["railway"="rail"];',
    ');out geom;',
  ].join('');
}

// ---- the answer ----

const LIMITS = { ways: 5000, pointsOfWay: 2000, points: 50_000 };

interface Way {
  tags: Record<string, string>;
  geometry: { lat: number; lon: number }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const within = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Math.abs(value) <= limit;

const refuse = (problem: string): never => {
  throw new InvalidMapError(`the answer with the streets ${problem}: nothing was changed; try again later`);
};

/** The ways of the answer, checked whole: one that has another shape refuses it. */
function parseWays(text: string): Way[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return refuse('is not valid JSON');
  }
  if (!isRecord(json) || !Array.isArray(json.elements)) return refuse('has no list of elements');
  // Overpass answers 200 with a remark, and with what it had so far, when it runs out of time or memory.
  if (json.remark !== undefined) return refuse('did not finish');
  if (json.elements.length > LIMITS.ways) return refuse(`has more than ${LIMITS.ways} elements`);
  let points = 0;
  return json.elements.map((element: unknown): Way => {
    if (!isRecord(element) || element.type !== 'way') return refuse('has an element that is not a way');
    const { tags = {}, geometry } = element;
    if (!isRecord(tags) || !Object.values(tags).every((tag) => typeof tag === 'string'))
      return refuse('has a way with tags that are not text');
    if (!Array.isArray(geometry)) return refuse('has a way without geometry');
    points += geometry.length;
    if (geometry.length > LIMITS.pointsOfWay || points > LIMITS.points) return refuse('has too many points');
    if (!geometry.every((point) => isRecord(point) && within(point.lat, 90) && within(point.lon, 180)))
      return refuse('has a point that is not a latitude and a longitude');
    return { tags: tags as Way['tags'], geometry: geometry as Way['geometry'] };
  });
}

// ---- geometry ----

/** The part of a→b inside `rect`; an end that is inside is the very same point. */
function clipSegment(a: Point, b: Point, rect: Rect): [Point, Point] | undefined {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  let from = 0;
  let to = 1;
  for (const [step, room] of [
    [-dx, a[0] - rect.left],
    [dx, rect.right - a[0]],
    [-dy, a[1] - rect.top],
    [dy, rect.bottom - a[1]],
  ] as const) {
    if (step < 0) from = Math.max(from, room / step);
    else if (step > 0) to = Math.min(to, room / step);
    else if (room < 0) return undefined;
  }
  if (from > to) return undefined;
  const at = (t: number): Point => [a[0] + dx * t, a[1] + dy * t];
  return [from === 0 ? a : at(from), to === 1 ? b : at(to)];
}

/** A line cut to `rect`: one that leaves and comes back is several. */
function clipLine(points: readonly Point[], rect: Rect): Point[][] {
  const lines: Point[][] = [];
  let line: Point[] | undefined;
  for (const [i, b] of points.slice(1).entries()) {
    const part = clipSegment(points[i] as Point, b, rect);
    if (!part) {
      line = undefined;
      continue;
    }
    if (line) line.push(part[1]);
    else {
      line = [...part];
      lines.push(line);
    }
    if (part[1] !== b) line = undefined;
  }
  return lines;
}

/** An area cut to `rect`, side by side (Sutherland-Hodgman); a ring without its last point repeated. */
function clipRing(ring: readonly Point[], rect: Rect): Point[] {
  let points = [...ring];
  for (const [axis, limit, sign] of [
    [0, rect.left, -1],
    [0, rect.right, 1],
    [1, rect.top, -1],
    [1, rect.bottom, 1],
  ] as const) {
    const inside = (p: Point) => (p[axis] - limit) * sign <= 0;
    points = points.flatMap((b, i, all) => {
      const a = all.at(i - 1) as Point;
      if (inside(a) === inside(b)) return inside(b) ? [b] : [];
      const t = (limit - a[axis]) / (b[axis] - a[axis]);
      const cut: Point = axis === 0 ? [limit, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, limit];
      return inside(b) ? [cut, b] : [cut];
    });
  }
  return points;
}

/** How far `p` is from the segment a→b, which may be a single point (a closed way). */
function distance(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/** Douglas-Peucker without recursion: the points that leave the line by more than `tolerance`, and both ends. */
function simplify(points: readonly Point[], tolerance: number): Point[] {
  const kept = new Set([0, points.length - 1]);
  const pending: [number, number][] = [[0, points.length - 1]];
  for (let range = pending.pop(); range; range = pending.pop()) {
    const [first, last] = range;
    let farthest = tolerance;
    let at = 0;
    for (let i = first + 1; i < last; i += 1) {
      const away = distance(points[i] as Point, points[first] as Point, points[last] as Point);
      if (away > farthest) {
        farthest = away;
        at = i;
      }
    }
    if (at === 0) continue;
    kept.add(at);
    pending.push([first, at], [at, last]);
  }
  return points.filter((_, i) => kept.has(i));
}

/** Whole units, without the points that fall on the one before. */
const rounded = (points: readonly Point[]): Point[] =>
  points
    .map(([x, y]): Point => [Math.round(x), Math.round(y)])
    .filter(([x, y], i, all) => i === 0 || x !== all[i - 1]?.[0] || y !== all[i - 1]?.[1]);

function pathData(points: readonly Point[], closed: boolean): string {
  let [x, y] = points[0] as Point;
  let d = `M${x},${y}`;
  for (const [nextX, nextY] of points.slice(1)) {
    const dy = nextY - y;
    d += `l${nextX - x}${dy < 0 ? '' : ' '}${dy}`;
    [x, y] = [nextX, nextY];
  }
  return closed ? `${d}z` : d;
}

// ---- the names ----

const MAX_NAMES = 7;
const MAX_NAME = 40;
/** What a letter takes at the size the site writes the names (17 units), to know what a name covers. */
const LETTER = 9.5;
/** The least a stretch of street must have for each letter to hold a name. */
const STRETCH = 5;
const SHIFT = 40;
const APART = 165;
/** What every screen shows and no card covers: a phone only shows the middle of the map. */
const NAMES_AREA: Rect = { left: 580, top: 205, right: 1225, bottom: 595 };
/** The pin, whose point is at 800,400, with some air. */
const PIN: Rect = { left: 720, top: 220, right: 880, bottom: 415 };
const WEIGHT: Readonly<Record<StreetClass, number>> = { major: 3, mid: 2, minor: 1 };

interface Label {
  text: string;
  x: number;
  y: number;
  angle: number;
  width: number;
  weight: number;
  /** From the business. */
  far: number;
}

/** A street name as it can be drawn, or undefined: a street whose name does not hold is drawn without it. */
function streetName(name: string | undefined): string | undefined {
  if (name === undefined || hasUnsafeCharacters(name) || /[\p{C}\p{Default_Ignorable_Code_Point}]/u.test(name))
    return undefined;
  const text = name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^Avenida /, 'Av. ');
  return /[\p{L}\p{N}]/u.test(text) && [...text].length <= MAX_NAME ? text : undefined;
}

/** Every place where `text` fits along a line. */
function labelsAlong(text: string, line: readonly Point[], weight: number): Label[] {
  const letters = [...text].length;
  const width = letters * LETTER;
  return line.slice(1).flatMap((b, i) => {
    const a = line[i] as Point;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < letters * STRETCH) return [];
    const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    let degrees = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (degrees > 90) degrees -= 180;
    else if (degrees <= -90) degrees += 180;
    // Adding 0 turns -0 into 0: it is written.
    const angle = Number(degrees.toFixed(1)) + 0;
    const shifts = Math.max(0, Math.floor((length - width) / 2 / SHIFT));
    return Array.from({ length: shifts * 2 + 1 }, (_, n) => (n - shifts) * SHIFT).flatMap((shift): Label[] => {
      const along = length / 2 + shift;
      const x = Math.round(a[0] + ux * along);
      const y = Math.round(a[1] + uy * along);
      const ends: [Point, Point] = [
        [x - (ux * width) / 2, y - (uy * width) / 2],
        [x + (ux * width) / 2, y + (uy * width) / 2],
      ];
      const seen = ends.every(
        ([ex, ey]) =>
          ex >= NAMES_AREA.left && ex <= NAMES_AREA.right && ey >= NAMES_AREA.top && ey <= NAMES_AREA.bottom,
      );
      if (!seen || clipSegment(...ends, PIN)) return [];
      return [{ text, x, y, angle, width, weight, far: Math.hypot(x - CENTER[0], y - CENTER[1]) }];
    });
  });
}

/**
 * The street the business is on first (`own`), then the more important ones, the nearer to the business first; each
 * street once and apart from the others.
 */
function chooseNames(labels: readonly Label[], own: string): Label[] {
  const chosen: Label[] = [];
  const order = (a: Label, b: Label) =>
    Number(b.text === own) - Number(a.text === own) ||
    b.weight - a.weight ||
    a.far - b.far ||
    // Always the same order: by name, then from left to right and from the top.
    [a.text, a.x, a.y].join().localeCompare([b.text, b.x, b.y].join(), 'es', { numeric: true });
  for (const label of [...labels].sort(order)) {
    if (chosen.length === MAX_NAMES) break;
    const clear = chosen.every(
      (other) =>
        other.text !== label.text &&
        Math.hypot(other.x - label.x, other.y - label.y) >= Math.max(APART, (other.width + label.width) / 2 + 20),
    );
    if (clear) chosen.push(label);
  }
  return chosen;
}

const escaped = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// ---- the drawing ----

const LAYERS = ['park', 'water', 'rail', 'minor', 'mid', 'major'] as const;
type Layer = (typeof LAYERS)[number];
/** How much detail is lost, in units: more only when the drawing does not fit in its 40 KB. */
const TOLERANCES = [1.5, 3, 6];

function layerOf({ highway = '', leisure = '', natural, railway }: Way['tags']): Layer | undefined {
  const street = HIGHWAYS.get(highway);
  if (street) return street;
  if (PARKS.includes(leisure)) return 'park';
  if (natural === 'water') return 'water';
  return railway === 'rail' ? 'rail' : undefined;
}

function drawWith(ways: readonly { layer: Layer; name: string | undefined; points: Point[] }[], tolerance: number) {
  const paths: Record<Layer, string> = { park: '', water: '', rail: '', minor: '', mid: '', major: '' };
  const labels: Label[] = [];
  let own = { name: '', far: Number.POSITIVE_INFINITY };
  for (const { layer, name, points } of ways) {
    if (layer === 'park' || layer === 'water') {
      const [first, last] = [points[0], points.at(-1)];
      // An area that is not closed is a piece of one: filling it would draw what is not there.
      if (!first || !last || first[0] !== last[0] || first[1] !== last[1]) continue;
      const ring = clipRing(points.slice(1), DRAWN);
      const shape = rounded(simplify([ring.at(-1) ?? first, ...ring], tolerance)).slice(0, -1);
      if (shape.length >= 3) paths[layer] += pathData(shape, true);
      continue;
    }
    for (const line of clipLine(points, DRAWN)) {
      const shape = rounded(simplify(line, tolerance));
      if (shape.length < 2) continue;
      paths[layer] += pathData(shape, false);
      if (name === undefined || layer === 'rail') continue;
      labels.push(...labelsAlong(name, shape, WEIGHT[layer]));
      const far = Math.min(...shape.slice(1).map((b, i) => distance(CENTER, shape[i] as Point, b)));
      if (far < own.far || (far === own.far && name < own.name)) own = { name, far };
    }
  }
  if (!paths.minor && !paths.mid && !paths.major)
    throw new InvalidMapError('there are no streets around these coordinates: check them, or go without a map');
  const names = chooseNames(labels, own.name);
  const texts = names.map(
    ({ text, x, y, angle }) => `<text x="${x}" y="${y}" transform="rotate(${angle} ${x} ${y})">${escaped(text)}</text>`,
  );
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.width} ${VIEW.height}" aria-hidden="true">`,
    ...LAYERS.filter((layer) => paths[layer]).map((layer) => `<path class="${layer}" d="${paths[layer]}"/>`),
    ...(texts.length > 0 ? [`<g class="names">${texts.join('')}</g>`] : []),
    '</svg>',
  ].join('');
  return { svg, names: names.map(({ text }) => text) };
}

/** The map around `geo` from the text of the answer, and the streets it names. */
export function drawMap(geo: Geo, answer: string): { svg: string; names: string[] } {
  boxAround(geo);
  const perLongitude = metersPerLongitude(geo.latitude);
  const ways = parseWays(answer).flatMap(({ tags, geometry }) => {
    const layer = layerOf(tags);
    if (!layer) return [];
    const points = geometry.map(
      ({ lat, lon }): Point => [
        CENTER[0] + ((lon - geo.longitude) * perLongitude) / METERS_PER_UNIT,
        CENTER[1] - ((lat - geo.latitude) * METERS_PER_DEGREE) / METERS_PER_UNIT,
      ],
    );
    return [{ layer, name: streetName(tags.name), points }];
  });
  for (const tolerance of TOLERANCES) {
    const drawing = drawWith(ways, tolerance);
    if (new TextEncoder().encode(drawing.svg).length <= MAP_MAX_BYTES) return drawing;
  }
  throw new InvalidMapError('the map of these streets does not fit in 40 KB: go without a map');
}

// ---- steps.map ----

export interface MapStep {
  version: 1;
  state: 'found' | 'confirmed';
  file: typeof MAP_FILE;
  sha256: string;
  /** The coordinates it was drawn for: one of others is not the map of this business. */
  latitude: number;
  longitude: number;
  fetchedAt: string;
  confirmedBy?: string;
}

const STEP_KEYS = ['version', 'state', 'file', 'sha256', 'latitude', 'longitude', 'fetchedAt', 'confirmedBy'];

/** Reads `steps.map` as saved, if there is one; fails naming the field that has another shape. */
export function parseMapStep(saved: unknown): MapStep | undefined {
  if (saved === undefined) return undefined;
  const check = (ok: boolean, at: string, text: string) => {
    if (!ok) throw new InvalidMapError(`steps.map${at} ${text}: run specmate map again`);
  };
  if (!isRecord(saved)) throw new InvalidMapError('steps.map must be an object: run specmate map again');
  for (const key of Object.keys(saved)) check(STEP_KEYS.includes(key), `.${key}`, 'is not a known key');
  const { version, state, file, sha256, latitude, longitude, fetchedAt, confirmedBy } = saved;
  check(version === 1, '.version', 'must be 1');
  check(state === 'found' || state === 'confirmed', '.state', 'must be found or confirmed');
  check(file === MAP_FILE, '.file', `must be ${MAP_FILE}`);
  check(typeof sha256 === 'string' && /^[0-9a-f]{64}$/.test(sha256), '.sha256', 'must be a SHA-256 in hex');
  check(within(latitude, 90), '.latitude', 'must be a number between -90 and 90');
  check(within(longitude, 180), '.longitude', 'must be a number between -180 and 180');
  check(typeof fetchedAt === 'string' && !Number.isNaN(Date.parse(fetchedAt)), '.fetchedAt', 'must be a date');
  if (state === 'confirmed')
    check(typeof confirmedBy === 'string' && confirmedBy !== '', '.confirmedBy', 'must be text');
  else check(confirmedBy === undefined, '.confirmedBy', 'is only for a confirmed map');
  return saved as unknown as MapStep;
}

const isOf = (step: MapStep, geo: Geo) => step.latitude === geo.latitude && step.longitude === geo.longitude;

/** The confirmed coordinates, for a business that also has its address confirmed; fails naming what is missing. */
export function placeOf({ fields }: Business): Geo {
  const missing = (['address', 'geo'] as const).flatMap((name) => {
    const field = fields[name];
    if (!field) return [`${name} (missing)`];
    return field.state === 'confirmed' ? [] : [`${name} (to confirm)`];
  });
  if (missing.length > 0)
    throw new InvalidMapError(`the map needs ${missing.join(', ')}: give and confirm it with specmate data`);
  return (fields.geo as DataValue<Geo>).value as Geo;
}

/** Harvi looked at the map and it is right. Only the one drawn for the coordinates of now. */
export function confirmMap(step: MapStep, geo: Geo, by: string): MapStep {
  if (!isOf(step, geo))
    throw new InvalidMapError('the map was drawn for other coordinates: run specmate map again and look at it');
  return { ...step, state: 'confirmed', confirmedBy: by };
}

/** What of the map keeps the brief from being built; what is only to confirm in steps.business is named there. */
export function mapGaps(step: MapStep | undefined, { fields }: Business): string[] {
  if (!step) return [];
  const gaps = (['address', 'geo'] as const)
    .filter((name) => !fields[name])
    .map((name) => `${name} (the map needs it: give it with specmate data, or run specmate map remove)`);
  const geo = fields.geo?.value;
  if (geo && !isOf(step, geo)) gaps.push('map (it was drawn for other coordinates: run specmate map again)');
  else if (step.state !== 'confirmed') gaps.push('map (to confirm: look at it and run specmate map confirm)');
  return gaps;
}

/**
 * Every site with an address has its map (Harvi, 2026-12-31). It does not keep the brief from being built, because the
 * streets come from a public service that may not answer (ADR-0043), but it is said each time until there is one.
 */
export function mapNotice(step: MapStep | undefined, { fields }: Business): string | undefined {
  if (step || fields.address?.state !== 'confirmed') return undefined;
  const steps = [
    ...(fields.geo ? [] : ['give where it is with specmate data set geo <latitude> <longitude>']),
    ...(fields.geo?.state === 'confirmed' ? [] : ['confirm it with specmate data confirm geo']),
    'run specmate map',
  ];
  return `the location has no map: ${steps.join(', ')}`;
}

/**
 * Where Harvi checks the point before confirming it (ADR-0043 point 6): the same coordinates marked on the public map,
 * with its house numbers. A link to open, never requested by the CLI.
 */
export const checkUrl = ({ latitude, longitude }: { latitude: number; longitude: number }): string => {
  const [lat, lng] = [String(latitude), String(longitude)];
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${['18', lat, lng].join('/')}`;
};
