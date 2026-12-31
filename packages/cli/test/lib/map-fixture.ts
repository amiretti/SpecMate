// Invented streets for the tests of `specmate map` (ADR-0043): no real place, no recorded answer. A point is given in
// units of the drawing (1600 x 800, the business at 800,400) and turned into coordinates around an invented place.
export const PLACE = { latitude: -20.5, longitude: 10.25 };
const METERS_PER_UNIT = 1900 / 1600;
const METERS_PER_DEGREE = 111_320;

export type Unit = readonly [number, number];
export type Place = { latitude: number; longitude: number };

export const at = ([x, y]: Unit, place: Place = PLACE) => ({
  lat: place.latitude - ((y - 400) * METERS_PER_UNIT) / METERS_PER_DEGREE,
  lon:
    place.longitude + ((x - 800) * METERS_PER_UNIT) / (METERS_PER_DEGREE * Math.cos((place.latitude * Math.PI) / 180)),
});

export const way = (tags: Record<string, unknown>, points: readonly Unit[], place: Place = PLACE) => ({
  type: 'way',
  id: 1,
  tags,
  geometry: points.map((point) => at(point, place)),
});
export const street = (highway: string, points: readonly Unit[], name?: string, place: Place = PLACE) =>
  way({ highway, ...(name === undefined ? {} : { name }) }, points, place);

export const answer = (elements: readonly unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 0.6, generator: 'invented', elements, ...extra });

/** A small invented neighbourhood: a square, a pond, a railway and streets of the three classes. */
export const TOWN = answer([
  way({ leisure: 'park', name: 'Plaza Inventada' }, [
    [900, 450],
    [1000, 450],
    [1000, 520],
    [900, 520],
    [900, 450],
  ]),
  way({ natural: 'water' }, [
    [300, 100],
    [360, 100],
    [330, 160],
    [300, 100],
  ]),
  way({ railway: 'rail' }, [
    [0, 700],
    [1600, 760],
  ]),
  street(
    'primary',
    [
      [0, 300],
      [1600, 300],
    ],
    'Avenida Inventada',
  ),
  street(
    'tertiary',
    [
      [650, 0],
      [650, 800],
    ],
    'Calle Imaginaria',
  ),
  street(
    'residential',
    [
      [0, 500],
      [1600, 500],
    ],
    'Pasaje Ficticio',
  ),
]);
