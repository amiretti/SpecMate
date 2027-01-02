// Rules (US-27 T014, ADR-0043; data-model.md, "Mapa de Ubicación"): the query carries only a box of coordinates; the
// answer is somebody else's JSON and is checked whole; the drawing has the business exactly at 800,400, is cut to the
// view, holds only the closed list of the contract and is the same bytes for the same answer; the names are few, near
// the point, apart from each other and off the pin. Places and streets are invented (constitution XII).
import { describe, expect, it } from 'vitest';
import { type Business, confirmAll, emptyBusiness, setData } from '../src/domain/business-data.ts';
import {
  checkUrl,
  confirmMap,
  drawMap,
  InvalidMapError,
  MAP_FILE,
  type MapStep,
  mapGaps,
  mapNotice,
  parseMapStep,
  placeOf,
  streetsQuery,
} from '../src/domain/map.ts';
import { contractProblems, labelsOf, namesOf, pathOf } from './lib/map-contract.ts';
import { answer, PLACE, street, TOWN, type Unit, way } from './lib/map-fixture.ts';

const draw = (elements: readonly unknown[]) => drawMap(PLACE, answer(elements)).svg;
const across: Unit[] = [
  [0, 300],
  [1600, 300],
];
const ROAD = street('residential', across);

describe('the query', () => {
  const box = (query: string) => {
    const found = /\[bbox:([^\]]*)\]/.exec(query)?.[1]?.split(',').map(Number);
    return found as [number, number, number, number];
  };

  it('asks for the box around the point, about 1,900 x 950 m, and nothing else of the client', () => {
    const query = streetsQuery(PLACE);
    const [south, west, north, east] = box(query);
    expect((south + north) / 2).toBeCloseTo(PLACE.latitude, 5);
    expect((west + east) / 2).toBeCloseTo(PLACE.longitude, 5);
    const meters = 111_320;
    expect((north - south) * meters).toBeGreaterThan(950);
    expect((north - south) * meters).toBeLessThan(1100);
    const width = (east - west) * meters * Math.cos((PLACE.latitude * Math.PI) / 180);
    expect(width).toBeGreaterThan(1900);
    expect(width).toBeLessThan(2050);
    expect(query).toContain('[out:json]');
    expect(query).toContain('out geom');
  });

  it('works in the northern hemisphere and next to the equator, always with plain decimals', () => {
    for (const place of [
      { latitude: 60.1, longitude: -20.2 },
      { latitude: 0, longitude: 0 },
    ]) {
      const query = streetsQuery(place);
      const [south, west, north, east] = box(query);
      expect(south).toBeLessThan(north);
      expect(west).toBeLessThan(east);
      expect(/\[bbox:([^\]]*)\]/.exec(query)?.[1]).toMatch(/^-?\d+\.\d{6}(,-?\d+\.\d{6}){3}$/);
    }
  });

  it.each([
    { latitude: 90, longitude: 0 },
    { latitude: -90, longitude: 0 },
    { latitude: 10, longitude: 180 },
    { latitude: 10, longitude: -180 },
  ])('at the limit of the coordinates there is no box: %j fails before any request', (place) => {
    expect(() => streetsQuery(place)).toThrow(InvalidMapError);
    expect(() => drawMap(place, TOWN)).toThrow('geo');
  });
});

describe('the answer is data of somebody else', () => {
  const point = { lat: PLACE.latitude, lon: PLACE.longitude };
  const line = [point, { lat: PLACE.latitude, lon: PLACE.longitude + 0.001 }];
  it.each<[string, string]>([
    ['no JSON', '<html>busy</html>'],
    ['a list', '[]'],
    ['null', 'null'],
    ['no elements', '{}'],
    ['elements that are not a list', '{"elements":{}}'],
    ['an element that is not an object', answer(['x'])],
    ['an element that is not a way', answer([{ type: 'node', lat: 1, lon: 1 }])],
    ['tags that are not an object', answer([{ type: 'way', tags: 'x', geometry: line }])],
    ['a tag that is not text', answer([{ type: 'way', tags: { highway: 'primary', name: 7 }, geometry: line }])],
    ['a way without geometry', answer([{ type: 'way', tags: { highway: 'primary' } }])],
    ['a point that is not an object', answer([{ type: 'way', tags: {}, geometry: [point, null] }])],
    ['a coordinate that is text', answer([{ type: 'way', tags: {}, geometry: [point, { lat: '1', lon: 1 }] }])],
    ['a latitude out of range', answer([{ type: 'way', tags: {}, geometry: [point, { lat: 91, lon: 1 }] }])],
    ['a longitude out of range', answer([{ type: 'way', tags: {}, geometry: [point, { lat: 1, lon: -181 }] }])],
    ['too many elements', answer(Array.from({ length: 5001 }, () => ({ type: 'way', geometry: [] })))],
    ['a way with too many points', answer([{ type: 'way', geometry: Array.from({ length: 2001 }, () => point) }])],
    [
      'too many points in all',
      answer(Array.from({ length: 26 }, () => ({ type: 'way', geometry: Array.from({ length: 2000 }, () => point) }))),
    ],
  ])('%s is refused', (_, text) => {
    expect(() => drawMap(PLACE, text)).toThrow(InvalidMapError);
    expect(() => drawMap(PLACE, text)).toThrow('the answer');
  });

  it('an answer cut short by the service (a remark) is refused, not drawn by half', () => {
    const cut = answer([ROAD], { remark: 'runtime error: Query timed out' });
    expect(() => drawMap(PLACE, cut)).toThrow('did not finish');
  });

  it.each<[string, unknown[]]>([
    ['nothing', []],
    [
      'only a park',
      [
        way({ leisure: 'park' }, [
          [700, 300],
          [900, 300],
          [900, 500],
          [700, 300],
        ]),
      ],
    ],
    [
      'a street out of the view',
      [
        street('residential', [
          [3000, 300],
          [3000, 500],
        ]),
      ],
    ],
    ['a kind of way that is not drawn', [street('footway', across)]],
    ['a way with one point', [street('residential', [[800, 300]])]],
    [
      'a street smaller than a unit',
      [
        street('residential', [
          [700, 300],
          [700.1, 300],
        ]),
      ],
    ],
  ])('%s: there are no streets, and it says so', (_, elements) => {
    expect(() => draw(elements)).toThrow('no streets');
  });
});

describe('the drawing', () => {
  it('holds the closed list of the contract, in order', () => {
    const { svg, names } = drawMap(PLACE, TOWN);
    expect(contractProblems(svg)).toEqual([]);
    expect([...svg.matchAll(/class="([a-z]+)"/g)].map((match) => match[1])).toEqual([
      'park',
      'water',
      'rail',
      'minor',
      'mid',
      'major',
      'names',
    ]);
    expect(names).toEqual(namesOf(svg));
    expect(names).toEqual(['Av. Inventada', 'Calle Imaginaria', 'Pasaje Ficticio']);
  });

  it('what has no data is not there', () => {
    const svg = draw([ROAD]);
    expect(contractProblems(svg)).toEqual([]);
    for (const absent of ['park', 'water', 'rail', 'mid', 'major', 'names']) expect(svg).not.toContain(`"${absent}"`);
  });

  it.each([
    ['south', PLACE],
    ['north', { latitude: 60.1, longitude: -20.2 }],
  ])('the point is exactly at 800,400 (%s), north up and east to the right', (_, place) => {
    const lines: Unit[][] = [
      [
        [800, 400],
        [1000, 400],
      ],
      [
        [800, 400],
        [800, 200],
      ],
    ];
    const { svg } = drawMap(place, answer(lines.map((points) => street('residential', points, undefined, place))));
    expect(pathOf(svg, 'minor')).toBe('M800,400l200 0M800,400l0-200');
  });

  it('is the same bytes for the same answer', () => {
    expect(drawMap(PLACE, TOWN)).toEqual(drawMap(PLACE, TOWN));
  });

  it('cuts a street to the view with a margin, and a street that leaves and comes back is two lines', () => {
    expect(
      pathOf(
        draw([
          street('primary', [
            [-9000, 300],
            [9000, 300],
          ]),
        ]),
        'major',
      ),
    ).toBe('M-40,300l1680 0');
    const back = street('primary', [
      [100, 700],
      [100, 1000],
      [300, 1000],
      [300, 700],
    ]);
    expect(pathOf(draw([back]), 'major')).toBe('M100,700l0 140M300,840l0-140');
  });

  it('cuts an area to the view and keeps it closed', () => {
    const lake = way({ natural: 'water' }, [
      [1500, 700],
      [2500, 700],
      [2500, 1700],
      [1500, 1700],
      [1500, 700],
    ]);
    expect(pathOf(draw([ROAD, lake]), 'water')).toBe('M1500,700l140 0l0 140l-140 0z');
    const whole = way({ natural: 'water' }, [
      [-900, -900],
      [2500, -900],
      [2500, 1700],
      [-900, 1700],
      [-900, -900],
    ]);
    expect(pathOf(draw([ROAD, whole]), 'water')?.match(/l/g)).toHaveLength(3);
  });

  it('a closed way keeps its shape: neither a square nor a roundabout collapses to a line', () => {
    const square: Unit[] = [
      [900, 450],
      [1000, 450],
      [1000, 520],
      [900, 520],
      [900, 450],
    ];
    expect(pathOf(draw([ROAD, way({ leisure: 'park' }, square)]), 'park')).toBe('M900,450l100 0l0 70l-100 0z');
    expect(pathOf(draw([street('residential', square)]), 'minor')).toBe('M900,450l100 0l0 70l-100 0l0-70');
  });

  it('an area that is not closed, or that is too small to see, is not drawn', () => {
    const open = way({ leisure: 'park' }, [
      [900, 450],
      [1000, 450],
      [1000, 520],
    ]);
    const tiny = way({ leisure: 'park' }, [
      [900, 450],
      [900.2, 450],
      [900.2, 450.2],
      [900, 450],
    ]);
    const out = way({ leisure: 'park' }, [
      [2900, 450],
      [3000, 450],
      [3000, 520],
      [2900, 450],
    ]);
    expect(pathOf(draw([ROAD, open, tiny, out]), 'park')).toBeUndefined();
  });

  it('simplifies: a point that barely leaves the line goes, one that does stays', () => {
    expect(
      pathOf(
        draw([
          street('primary', [
            [100, 300],
            [200, 301],
            [300, 300],
          ]),
        ]),
        'major',
      ),
    ).toBe('M100,300l200 0');
    expect(
      pathOf(
        draw([
          street('primary', [
            [100, 300],
            [200, 310],
            [300, 300],
          ]),
        ]),
        'major',
      ),
    ).toBe('M100,300l100 10l100-10');
  });

  it.each([
    ['motorway', 'major'],
    ['trunk_link', 'major'],
    ['primary', 'major'],
    ['secondary', 'mid'],
    ['tertiary_link', 'mid'],
    ['residential', 'minor'],
    ['living_street', 'minor'],
    ['unclassified', 'minor'],
    ['pedestrian', 'minor'],
  ])('%s is %s', (highway, name) => {
    expect(pathOf(draw([street(highway, across)]), name)).toBe('M0,300l1600 0');
  });

  it('a drawing over 40 KB is simplified more; one that still does not fit is an error', () => {
    const zigzag = (height: number, count: number) =>
      Array.from({ length: count }, (_, row) =>
        street(
          'residential',
          Array.from({ length: 400 }, (__, i): Unit => [i * 4, 10 + row * 25 + (i % 2) * height]),
        ),
      );
    const svg = draw([...zigzag(2.5, 25), ROAD]);
    expect(contractProblems(svg)).toEqual([]);
    expect(() => draw(zigzag(20, 30))).toThrow('40 KB');
  });
});

describe('the names', () => {
  // Below the pin, where a long name has room.
  const below: Unit[] = [
    [0, 500],
    [1600, 500],
  ];
  const named = (name: string) => namesOf(draw([street('primary', below, name)]));

  it('are escaped, never code', () => {
    const svg = draw([street('primary', across, '<script>alert(1)</script>')]);
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(svg).not.toContain('<script');
    expect(contractProblems(svg)).toEqual([]);
    const and = draw([street('primary', across, 'Pérez & Hijos &lt;')]);
    expect(and).toContain('Pérez &amp; Hijos &amp;lt;');
    expect(contractProblems(and)).toEqual([]);
  });

  const char = (code: number) => String.fromCodePoint(code);
  it.each([
    ['bidi', `Calle ${char(0x202e)}atreiba`],
    ['a zero width space', `Calle${char(0x200b)}Uno`],
    ['a soft hyphen', `Calle${char(0xad)}Uno`],
    ['a tag character', `Calle Uno${char(0xe0041)}`],
    ['a line break', 'Calle\nUno'],
    ['a control character', `Calle${char(0x1b)}[31m`],
    ['half a character', `Calle ${char(0xd800)}`],
    ['more than 40 characters', 'x'.repeat(41)],
    ['nothing', '   '],
    ['no letter nor number', '---'],
  ])('with %s the street is drawn without its name', (_, name) => {
    const svg = draw([street('primary', below, name)]);
    expect(namesOf(svg)).toEqual([]);
    expect(pathOf(svg, 'major')).toBeDefined();
  });

  it('take up to 40 characters, one space between words, and "Avenida" shortened', () => {
    expect(named('x'.repeat(40))).toEqual(['x'.repeat(40)]);
    expect(named('  Calle   Uno ')).toEqual(['Calle Uno']);
    expect(named('Avenida Inventada')).toEqual(['Av. Inventada']);
  });

  it('are at most 7, the more important streets first, each once, apart from each other', () => {
    const grid = [
      ...Array.from({ length: 14 }, (_, i) =>
        street(
          'residential',
          [
            [620 + i * 40, 0],
            [620 + i * 40, 800],
          ],
          `Chica ${i}`,
        ),
      ),
      street('secondary', across, 'Mediana'),
      street(
        'primary',
        [
          [0, 500],
          [800, 500],
        ],
        'Grande',
      ),
      street(
        'primary',
        [
          [800, 500],
          [1600, 500],
        ],
        'Grande',
      ),
    ];
    const svg = draw(grid);
    const names = namesOf(svg);
    expect(names.length).toBeGreaterThan(3);
    expect(names.length).toBeLessThanOrEqual(7);
    // After the one the business is on, which is the nearest.
    expect(names[0]).toMatch(/^Chica/);
    expect(names.slice(1, 3)).toEqual(['Grande', 'Mediana']);
    expect(new Set(names).size).toBe(names.length);
    const labels = labelsOf(svg);
    for (const [i, a] of labels.entries())
      for (const b of labels.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(120);
  });

  it('there are never more than 7, even with room for more', () => {
    const short = Array.from({ length: 24 }, (_, i): unknown => {
      const [x, y] = [600 + (i % 6) * 125, 215 + Math.floor(i / 6) * 122];
      return street(
        'primary',
        [
          [x - 20, y],
          [x + 20, y],
        ],
        `C${i}`,
      );
    });
    expect(namesOf(draw(short))).toHaveLength(7);
  });

  it('stay in the part a phone shows, near the point: a far street is not named', () => {
    const svg = draw([
      street(
        'primary',
        [
          [0, 100],
          [1600, 100],
        ],
        'Lejana',
      ),
      street('residential', across, 'Cercana'),
    ]);
    expect(labelsOf(svg).map(({ text }) => text)).toEqual(['Cercana']);
    for (const { x, y } of labelsOf(svg)) {
      expect(Math.abs(x - 800)).toBeLessThan(428);
      expect(Math.abs(y - 400)).toBeLessThan(200);
    }
  });

  it('the street the business is on goes before any other, however small it is (Harvi, 2026-12-31)', () => {
    const own = street(
      'residential',
      [
        [800, 100],
        [800, 780],
      ],
      'La propia',
    );
    const avenue = street(
      'primary',
      [
        [600, 560],
        [1200, 560],
      ],
      'Avenida Grande',
    );
    const next = street(
      'residential',
      [
        [900, 100],
        [900, 780],
      ],
      'La de al lado',
    );
    expect(namesOf(draw([avenue, next, own]))[0]).toBe('La propia');
  });

  it('between two streets of the same class the nearer one goes first', () => {
    const far = street(
      'residential',
      [
        [0, 580],
        [1600, 580],
      ],
      'Lejos',
    );
    const near = street(
      'residential',
      [
        [0, 450],
        [1600, 450],
      ],
      'Cerca',
    );
    expect(namesOf(draw([far, near]))[0]).toBe('Cerca');
  });

  it('do not cover the pin: on a street that passes under it the name moves along', () => {
    const [label] = labelsOf(
      draw([
        street(
          'primary',
          [
            [0, 380],
            [1600, 380],
          ],
          'Avenida Inventada',
        ),
      ]),
    );
    expect(Math.abs((label?.x ?? 800) - 800)).toBeGreaterThan(75);
    const under = street(
      'primary',
      [
        [760, 380],
        [840, 380],
      ],
      'Debajo',
    );
    expect(namesOf(draw([under]))).toEqual([]);
  });

  it('need a stretch of street to lie on', () => {
    expect(
      namesOf(
        draw([
          street(
            'primary',
            [
              [900, 300],
              [930, 300],
            ],
            'Una calle con nombre largo',
          ),
        ]),
      ),
    ).toEqual([]);
  });

  it('read from left to right whatever the direction of the way', () => {
    const angle = (points: Unit[]) => labelsOf(draw([street('primary', points, 'Calle Uno')]))[0]?.angle;
    expect(
      angle([
        [1200, 300],
        [600, 300],
      ]),
    ).toBe(0);
    expect(
      angle([
        [600, 300],
        [1200, 300],
      ]),
    ).toBe(0);
    expect(
      angle([
        [1100, 550],
        [900, 350],
      ]),
    ).toBe(45);
    expect(
      angle([
        [900, 550],
        [900, 250],
      ]),
    ).toBe(90);
    expect(
      angle([
        [900, 250],
        [900, 550],
      ]),
    ).toBe(90);
    expect(
      angle([
        [1100, 250],
        [900, 450],
      ]),
    ).toBe(-45);
  });

  it('two streets at the same distance are always in the same order', () => {
    const above = street('residential', across, 'Beta');
    const below = street(
      'residential',
      [
        [0, 500],
        [1600, 500],
      ],
      'Alfa',
    );
    const same = street('residential', across, 'Alfa');
    expect(namesOf(draw([above, below]))).toEqual(namesOf(draw([below, above])));
    expect(namesOf(draw([above, same]))[0]).toBe('Alfa');
    expect(namesOf(draw([same, above]))[0]).toBe('Alfa');
    const twice = street('residential', across, 'Alfa');
    expect(namesOf(draw([same, twice, above]))[0]).toBe('Alfa');
  });
});

const SHA = 'a'.repeat(64);
const FOUND: MapStep = {
  version: 1,
  state: 'found',
  file: MAP_FILE,
  sha256: SHA,
  ...PLACE,
  fetchedAt: '2026-12-31T10:00:00.000Z',
};
const SURE: MapStep = { ...FOUND, state: 'confirmed', confirmedBy: 'Harvi' };
const ADDRESS = { street: 'Calle Inventada 1', locality: 'Córdoba', country: 'AR' };
const withPlace = () => setData(setData(emptyBusiness(), 'address', ADDRESS), 'geo', PLACE);
const ready = (): Business => confirmAll(withPlace(), 'Harvi');

describe('steps.map as saved', () => {
  it('reads what was saved, and nothing when there is none', () => {
    expect(parseMapStep(undefined)).toBeUndefined();
    for (const step of [FOUND, SURE]) expect(parseMapStep(JSON.parse(JSON.stringify(step)))).toEqual(step);
  });

  it.each<[unknown, string]>([
    ['x', 'steps.map must'],
    [{ ...FOUND, version: 2 }, 'steps.map.version'],
    [{ ...FOUND, extra: 1 }, 'steps.map.extra'],
    [{ ...FOUND, state: 'inferred' }, 'steps.map.state'],
    [{ ...FOUND, file: '../otro.svg' }, 'steps.map.file'],
    [{ ...FOUND, sha256: 'x' }, 'steps.map.sha256'],
    [{ ...FOUND, sha256: 7 }, 'steps.map.sha256'],
    [{ ...FOUND, latitude: 91 }, 'steps.map.latitude'],
    [{ ...FOUND, longitude: '1' }, 'steps.map.longitude'],
    [{ ...FOUND, fetchedAt: 'ayer' }, 'steps.map.fetchedAt'],
    [{ ...FOUND, fetchedAt: 7 }, 'steps.map.fetchedAt'],
    [{ ...SURE, confirmedBy: undefined }, 'steps.map.confirmedBy'],
    [{ ...SURE, confirmedBy: '' }, 'steps.map.confirmedBy'],
    [{ ...FOUND, confirmedBy: 'Harvi' }, 'steps.map.confirmedBy'],
  ])('%j fails naming the field', (saved, where) => {
    expect(() => parseMapStep(saved)).toThrow(InvalidMapError);
    expect(() => parseMapStep(saved)).toThrow(where);
  });
});

describe('the place of the map', () => {
  it('is the confirmed coordinates of a business with a confirmed address', () => {
    expect(placeOf(ready())).toEqual(PLACE);
  });

  it('without them, or not confirmed, it fails naming each one', () => {
    expect(() => placeOf(emptyBusiness())).toThrow('address (missing), geo (missing)');
    expect(() => placeOf(withPlace())).toThrow('address (to confirm), geo (to confirm)');
  });

  it('confirming is for the map of these coordinates only', () => {
    expect(confirmMap(FOUND, PLACE, 'Harvi')).toEqual(SURE);
    for (const moved of [
      { ...PLACE, latitude: 1 },
      { ...PLACE, longitude: 1 },
    ])
      expect(() => confirmMap(FOUND, moved, 'Harvi')).toThrow('other coordinates');
  });
});

describe('what of the map keeps the brief from being built', () => {
  it('nothing without a map, nor with one confirmed for these coordinates', () => {
    expect(mapGaps(undefined, emptyBusiness())).toEqual([]);
    expect(mapGaps(SURE, ready())).toEqual([]);
  });

  it('a site with an address and no map says so, and what to do; it is not a gap (Harvi: every site has its map)', () => {
    const { fields } = ready();
    const { geo, ...withoutGeo } = fields;
    expect(mapNotice(undefined, ready())).toBe('the location has no map: run specmate map');
    expect(mapNotice(undefined, { ...ready(), fields: withoutGeo })).toBe(
      'the location has no map: give where it is with specmate data set geo <latitude> <longitude>, confirm it with specmate data confirm geo, run specmate map',
    );
    const toConfirm = { ...fields, geo: { ...(geo as NonNullable<typeof geo>), state: 'found' as const } };
    expect(mapNotice(undefined, { ...ready(), fields: toConfirm })).toBe(
      'the location has no map: confirm it with specmate data confirm geo, run specmate map',
    );
    expect(mapNotice(FOUND, ready())).toBeUndefined();
    expect(mapNotice(undefined, emptyBusiness())).toBeUndefined();
  });

  it('names what is missing', () => {
    expect(mapGaps(FOUND, ready())).toEqual([expect.stringContaining('map (to confirm')]);
    expect(mapGaps(SURE, emptyBusiness())).toEqual([
      expect.stringContaining('address (the map needs it'),
      expect.stringContaining('geo (the map needs it'),
    ]);
    const moved = setData(ready(), 'geo', { ...PLACE, latitude: 1 });
    expect(mapGaps(SURE, moved)).toEqual([expect.stringMatching(/^map .*other coordinates.*specmate map/)]);
  });
});

describe('where to look before confirming (ADR-0043 point 6)', () => {
  it('is the exact point, marked on the public map: a wrong pin shows there, with its house numbers', () => {
    expect(checkUrl({ latitude: -34.5, longitude: 58.25 })).toBe(
      'https://www.openstreetmap.org/?mlat=-34.5&mlon=58.25#map=18/-34.5/58.25',
    );
  });
});
