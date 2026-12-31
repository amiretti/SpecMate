// Rules (US-25 FR-001, FR-003, AC-2; plan decisions 1, 2 and 4; data-model.md steps.composition; T003): the base
// composition comes from a table, without a model: the confirmed sections in their order, without the ones that have
// no confirmed data (they are missing, nothing is invented), and the variant of each type from the table by
// goal.action ("quote" -> contact/Banda, "book" -> hero/Centrada), Clasica otherwise, each with its reason. An agent
// proposes variant changes, validated whole: a type outside the composition, a variant without a file, an empty or
// too long reason fail naming the field and nothing changes. Harvi confirms, sets, orders and removes.
import { describe, expect, it } from 'vitest';
import {
  baseComposition,
  type CompositionStep,
  compositionFile,
  confirmChanges,
  customSections,
  drawingFor,
  effectiveComposition,
  emptyComposition,
  orderComposition,
  parseCompositionStep,
  proposeChanges,
  removeFromComposition,
  requireData,
  requireFiles,
  setVariant,
  teamScene,
  withBase,
} from '../src/domain/composition.ts';
import type { SectionType } from '../src/domain/sections.ts';

const RESTAURANTE: SectionType[] = [
  'hero',
  'about',
  'gallery',
  'prices',
  'testimonials',
  'hours',
  'location',
  'contact',
];
const all = () => true;
const AVAILABLE = {
  hero: ['Banda', 'Centrada', 'Clasica'],
  about: ['Clasica', 'Columnas', 'Tarjeta'],
  gallery: ['Cinta', 'Clasica', 'Mosaico'],
  prices: ['Carta', 'Clasica', 'Tarjetas'],
  hours: ['Clasica', 'Franja', 'Tarjetas'],
  location: ['Clasica', 'Lateral', 'Panel'],
  contact: ['Banda', 'Clasica', 'Filas'],
  testimonials: ['Clasica', 'Destacado', 'Tarjetas'],
};
const BY = 'Harvi, specmate compose confirm, 2026-12-13';
const keys = (step: CompositionStep) => effectiveComposition(step).map((e) => `${e.type}/${e.variant}`);
const started = (sections = RESTAURANTE, action: Parameters<typeof baseComposition>[1] = 'book') =>
  withBase(emptyComposition(), baseComposition(sections, action, all)).step;

describe('the base composition: a table, without a model (FR-001, decision 1)', () => {
  it('keeps the confirmed sections in order, Clasica with its reason', () => {
    const base = baseComposition(RESTAURANTE, 'visit', all);
    expect(base.missing).toEqual([]);
    expect(base.entries.map((e) => `${e.type}/${e.variant}`)).toEqual(RESTAURANTE.map((t) => `${t}/Clasica`));
    for (const entry of base.entries) expect(entry.reason).toBe('variante base');
  });

  it('"book" takes hero/Centrada and "quote" contact/Banda, with the objective as reason', () => {
    const book = baseComposition(RESTAURANTE, 'book', all).entries;
    expect(book.find((e) => e.type === 'hero')).toEqual({
      type: 'hero',
      variant: 'Centrada',
      reason: 'objetivo: turno',
    });
    const quote = baseComposition(RESTAURANTE, 'quote', all).entries;
    expect(quote.find((e) => e.type === 'contact')).toEqual({
      type: 'contact',
      variant: 'Banda',
      reason: 'objetivo: presupuesto',
    });
    expect(quote.find((e) => e.type === 'hero')?.variant).toBe('Clasica');
  });

  it('the table variant applies only when its type is in the composition', () => {
    const base = baseComposition(['about', 'contact'], 'book', all);
    expect(base.entries.map((e) => `${e.type}/${e.variant}`)).toEqual(['about/Clasica', 'contact/Clasica']);
  });

  it('without a confirmed action every variant is Clasica', () => {
    expect(baseComposition(RESTAURANTE, undefined, all).entries.every((e) => e.variant === 'Clasica')).toBe(true);
  });

  it('gives the team its scene when it can shine: 2 to 6 people and a site that has it; with letters if a photo is missing', () => {
    const photo = { file: 'x', alt: 'x' };
    const team = (n: number, without = 0) => Array.from({ length: n }, (_, i) => (i < without ? {} : { photo }));
    const library = ['Clasica', 'Escena', 'Letras'];
    const variant = (...args: Parameters<typeof teamScene>) => teamScene(...args)?.variant;
    expect([2, 6].map((n) => variant(team(n), library))).toEqual(['Escena', 'Escena']);
    expect([1, 7].map((n) => variant(team(n), library))).toEqual([undefined, undefined]);
    expect([1, 7].map((n) => variant(team(n, n), library))).toEqual([undefined, undefined]);
    expect(teamScene(team(3, 1), library)).toEqual({
      variant: 'Letras',
      reason: 'falta la foto de alguien del equipo',
    });
    expect(variant(team(3, 3), library)).toBe('Letras');
    expect(variant(team(3), ['Clasica'])).toBe(undefined);
    expect(variant(team(3, 1), ['Clasica', 'Escena'])).toBe(undefined);
    expect(variant(undefined, undefined)).toBe(undefined);
    const entry = (scene?: ReturnType<typeof teamScene>) =>
      baseComposition(['hero', 'team'], 'visit', all, scene).entries[1];
    expect(entry(teamScene(team(2), library))).toEqual({
      type: 'team',
      variant: 'Escena',
      reason: 'todo el equipo tiene foto',
    });
    expect(entry(undefined)?.variant).toBe('Clasica');
  });

  it('a section without confirmed data does not enter: it is missing (edge case of the spec)', () => {
    const base = baseComposition(RESTAURANTE, 'book', (type) => type !== 'testimonials' && type !== 'gallery');
    expect(base.entries.map((e) => e.type)).toEqual(['hero', 'about', 'prices', 'hours', 'location', 'contact']);
    expect(base.missing).toEqual(['gallery', 'testimonials']);
  });
});

describe('an agent proposes variant changes, validated whole (FR-001 option C, decision 2, AC-2)', () => {
  const propose = (payload: unknown, step = started()) => proposeChanges(step, payload, AVAILABLE);

  it('a valid change stays found until Harvi confirms it', () => {
    const step = propose({ changes: [{ type: 'gallery', variant: 'Cinta', reason: '6 fotos: una tira luce más' }] });
    expect(step.changes).toEqual([
      { type: 'gallery', variant: 'Cinta', reason: '6 fotos: una tira luce más', state: 'found' },
    ]);
    expect(keys(step)).toContain('gallery/Clasica');
    const confirmed = confirmChanges(step, 'all', BY);
    expect(keys(confirmed)).toContain('gallery/Cinta');
    expect(effectiveComposition(confirmed).find((e) => e.type === 'gallery')?.reason).toBe(
      '6 fotos: una tira luce más',
    );
  });

  const rejects = (payload: unknown, message: string) => {
    const before = started();
    expect(() => propose(payload, before)).toThrow(message);
    expect(before).toEqual(started());
  };

  it('a type outside the composition fails naming it', () => {
    rejects(
      { changes: [{ type: 'team', variant: 'Clasica', reason: 'r' }] },
      'compose: changes[0].type "team" is not in the composition (hero, about, gallery, prices, testimonials, hours, location, contact)',
    );
    rejects(
      { changes: [{ type: 'servicios', variant: 'Clasica', reason: 'r' }] },
      'compose: changes[0].type "servicios" is not in the composition',
    );
  });

  it('a variant without a file fails naming it', () => {
    rejects(
      { changes: [{ type: 'gallery', variant: 'NoExiste', reason: 'r' }] },
      'compose: changes[0].variant "NoExiste" has no file src/sections/gallery/NoExiste.astro',
    );
    rejects(
      { changes: [{ type: 'gallery', variant: '../hero/Banda', reason: 'r' }] },
      'compose: changes[0].variant "../hero/Banda" is not a component name',
    );
  });

  it('the reason is required, from 1 to 200 visible characters, without hidden characters', () => {
    rejects({ changes: [{ type: 'gallery', variant: 'Cinta' }] }, 'compose: changes[0].reason must be text');
    rejects(
      { changes: [{ type: 'gallery', variant: 'Cinta', reason: '  ' }] },
      'compose: changes[0].reason has 0 visible characters (from 1 to 200)',
    );
    rejects(
      { changes: [{ type: 'gallery', variant: 'Cinta', reason: 'a'.repeat(201) }] },
      'compose: changes[0].reason has 201 visible characters (from 1 to 200)',
    );
    rejects(
      { changes: [{ type: 'gallery', variant: 'Cinta', reason: `a${String.fromCharCode(0x202e)}b` }] },
      'compose: changes[0].reason',
    );
    expect(() => propose({ changes: [{ type: 'gallery', variant: 'Cinta', reason: '👍'.repeat(200) }] })).not.toThrow();
  });

  it('one invalid change rejects the whole proposal', () => {
    rejects(
      {
        changes: [
          { type: 'gallery', variant: 'Cinta', reason: 'ok' },
          { type: 'hero', variant: 'NoExiste', reason: 'r' },
        ],
      },
      'compose: changes[1].variant "NoExiste"',
    );
  });

  it('the shape is checked: an object with a non-empty list, known keys, one change per type', () => {
    rejects([], 'compose: the proposal must be an object with "changes"');
    rejects({ changes: [] }, 'compose: changes must list at least one change');
    rejects({ changes: [], extra: 1 }, 'compose: "extra" is not a known key');
    rejects({ changes: ['gallery'] }, 'compose: changes[0] must be an object');
    rejects(
      { changes: [{ type: 'gallery', variant: 'Cinta', reason: 'r', color: 'red' }] },
      'compose: changes[0].color is not a known key',
    );
    rejects(
      {
        changes: [
          { type: 'gallery', variant: 'Cinta', reason: 'r' },
          { type: 'gallery', variant: 'Mosaico', reason: 'r' },
        ],
      },
      'compose: changes[1].type "gallery" appears twice',
    );
  });

  it('a new proposal replaces the found one and keeps the confirmed until it is confirmed', () => {
    const first = confirmChanges(propose({ changes: [{ type: 'gallery', variant: 'Cinta', reason: 'a' }] }), 'all', BY);
    const second = propose({ changes: [{ type: 'gallery', variant: 'Mosaico', reason: 'b' }] }, first);
    expect(keys(second)).toContain('gallery/Cinta');
    expect(second.changes.filter((c) => c.type === 'gallery').map((c) => c.state)).toEqual(['confirmed', 'found']);
    expect(keys(confirmChanges(second, 'gallery', BY))).toContain('gallery/Mosaico');
  });
});

describe('Harvi adjusts the composition (ADR-0032 point 5)', () => {
  it('set confirms a variant at once', () => {
    const step = setVariant(started(), 'gallery', 'Mosaico', AVAILABLE, BY);
    expect(keys(step)).toContain('gallery/Mosaico');
    expect(step.changes).toEqual([
      { type: 'gallery', variant: 'Mosaico', reason: 'elegida por Harvi', state: 'confirmed', by: BY },
    ]);
    expect(() => setVariant(started(), 'gallery', 'NoExiste', AVAILABLE, BY)).toThrow(
      'compose: variant "NoExiste" has no file src/sections/gallery/NoExiste.astro',
    );
    expect(() => setVariant(started(), 'team', 'Clasica', AVAILABLE, BY)).toThrow(
      'compose: type "team" is not in the composition',
    );
  });

  it('order lists exactly the sections of the composition, each once', () => {
    const order = ['contact', 'hero', 'about', 'gallery', 'prices', 'testimonials', 'hours', 'location'];
    expect(keys(orderComposition(started(), order))[0]).toBe('contact/Clasica');
    expect(() => orderComposition(started(), ['hero', 'contact'])).toThrow(
      'compose: the order must list exactly the sections of the composition (hero, about, gallery, prices, testimonials, hours, location, contact), each once',
    );
    expect(() => orderComposition(started(), [...order.slice(1), 'hero'])).toThrow('each once');
  });

  it('remove takes a section out, and order then lists the rest', () => {
    const step = removeFromComposition(started(), 'testimonials');
    expect(keys(step)).not.toContain('testimonials/Clasica');
    expect(() => orderComposition(step, RESTAURANTE)).toThrow('each once');
    expect(() => removeFromComposition(step, 'testimonials')).toThrow(
      'compose: "testimonials" is not in the composition',
    );
    const only = removeFromComposition(started(['hero', 'contact']), 'hero');
    expect(() => removeFromComposition(only, 'contact')).toThrow('compose: a composition keeps at least one section');
  });

  it('confirm with nothing found fails naming the type', () => {
    expect(() => confirmChanges(started(), 'gallery', BY)).toThrow('compose: no proposed change for "gallery"');
    expect(() => confirmChanges(started(), 'all', BY)).toThrow('compose: no proposed change to confirm');
  });
});

describe('the composition file and its checks (FR-002, FR-003, AC-2)', () => {
  it('writes { $schemaVersion: 1, sections: [{ key, reason }] } in order', () => {
    expect(compositionFile(effectiveComposition(started(['hero', 'contact'], 'quote')))).toEqual({
      $schemaVersion: 1,
      sections: [
        { key: 'hero/Clasica', reason: 'variante base' },
        { key: 'contact/Banda', reason: 'objetivo: presupuesto' },
      ],
    });
  });

  it('carries the drawing of the trade only when the site has its file (US-27)', () => {
    const entries = effectiveComposition(started(['hero', 'contact'], 'quote'));
    expect(drawingFor('taller-mecanico', ['restaurante', 'taller-mecanico'])).toBe('taller-mecanico');
    expect(drawingFor('taller-mecanico', [])).toBeUndefined();
    expect(drawingFor('other:taller-mecanico', ['taller-mecanico'])).toBeUndefined();
    expect(drawingFor(undefined, ['taller-mecanico'])).toBeUndefined();
    expect(compositionFile(entries, 'taller-mecanico')).toEqual({
      ...compositionFile(entries),
      drawing: 'taller-mecanico',
    });
    expect(Object.keys(compositionFile(entries))).toEqual(['$schemaVersion', 'sections']);
  });

  it('every variant must have its file in the site library, base variants included', () => {
    const entries = effectiveComposition(started());
    expect(() => requireFiles(entries, AVAILABLE)).not.toThrow();
    const { hero: _, ...noHero } = AVAILABLE;
    expect(() => requireFiles(entries, noHero)).toThrow(
      'compose: "hero/Centrada" has no file src/sections/hero/Centrada.astro: add it to the site or set another variant',
    );
  });

  it('a section without confirmed data fails naming it, and a repeated type too', () => {
    const entries = effectiveComposition(started());
    expect(() => requireData(entries, (type) => type !== 'prices')).toThrow(
      'compose: "prices" has no confirmed data in the brief: confirm it or remove the section',
    );
    expect(() => requireData([...entries, entries[0] as (typeof entries)[0]], all)).toThrow(
      'compose: "hero" appears twice in the composition',
    );
    expect(() => requireData(entries, all)).not.toThrow();
  });
});

describe('the base follows the relevamiento (data-model.md)', () => {
  it('when the sections change, the order is dropped and the changes of a type that left too', () => {
    let step = confirmChanges(
      proposeChanges(started(), { changes: [{ type: 'gallery', variant: 'Cinta', reason: 'r' }] }, AVAILABLE),
      'all',
      BY,
    );
    step = setVariant(step, 'hero', 'Banda', AVAILABLE, BY);
    step = removeFromComposition(step, 'prices');
    const next = withBase(
      step,
      baseComposition(
        RESTAURANTE.filter((t) => t !== 'gallery'),
        'book',
        all,
      ),
    );
    expect(next.reset).toBe(true);
    expect(next.step.order).toBeUndefined();
    expect(next.step.changes.map((c) => c.type)).toEqual(['hero']);
    expect(keys(next.step)).toContain('prices/Clasica');
  });

  it('when the base is the same, nothing is reset', () => {
    const step = removeFromComposition(started(), 'prices');
    const next = withBase(step, baseComposition(RESTAURANTE, 'book', all));
    expect(next.reset).toBe(false);
    expect(next.step).toEqual(step);
  });

  it('a new variant of the table updates the base without dropping the order', () => {
    const step = removeFromComposition(started(), 'prices');
    const next = withBase(step, baseComposition(RESTAURANTE, 'quote', all));
    expect(next.reset).toBe(false);
    expect(keys(next.step)).toContain('contact/Banda');
    expect(keys(next.step)).toContain('hero/Clasica');
    expect(keys(next.step)).not.toContain('prices/Clasica');
  });
});

describe('steps.composition as saved', () => {
  it('round-trips', () => {
    const step = confirmChanges(
      proposeChanges(started(), { changes: [{ type: 'gallery', variant: 'Cinta', reason: 'r' }] }, AVAILABLE),
      'all',
      BY,
    );
    expect(parseCompositionStep(JSON.parse(JSON.stringify(removeFromComposition(step, 'hours'))))).toEqual(
      removeFromComposition(step, 'hours'),
    );
    expect(parseCompositionStep(undefined)).toEqual(emptyComposition());
  });

  it('fails naming the field with another shape', () => {
    expect(() => parseCompositionStep([])).toThrow('steps.composition must be an object');
    expect(() => parseCompositionStep({ version: 2, base: [], changes: [] })).toThrow(
      'steps.composition.version must be 1',
    );
    expect(() => parseCompositionStep({ version: 1, base: [], changes: [], x: 1 })).toThrow(
      'steps.composition.x is not a known key',
    );
    expect(() => parseCompositionStep({ version: 1, base: [{ key: 'nope', reason: 'r' }], changes: [] })).toThrow(
      'steps.composition.base[0].key',
    );
    expect(() =>
      parseCompositionStep({
        version: 1,
        base: [],
        changes: [{ type: 'hero', variant: 'Banda', reason: 'r', state: 'maybe' }],
      }),
    ).toThrow('steps.composition.changes[0].state must be found or confirmed');
    expect(() => parseCompositionStep({ version: 1, base: [], changes: [], order: ['nope'] })).toThrow(
      'steps.composition.order[0]',
    );
    const step = (extra: Record<string, unknown>) => ({ version: 1, base: [], changes: [], ...extra });
    const change = { type: 'hero', variant: 'Banda', reason: 'r', state: 'found' };
    for (const [given, message] of [
      [step({ base: {} }), 'steps.composition.base must be a list'],
      [step({ changes: {} }), 'steps.composition.changes must be a list'],
      [step({ order: 'hero' }), 'steps.composition.order must be a list'],
      [step({ base: ['hero/Clasica'] }), 'steps.composition.base[0] must be an object'],
      [step({ base: [{ key: 'hero/Clasica', reason: '' }] }), 'steps.composition.base[0].reason must be text'],
      [step({ base: [{ key: 'heroe/Clasica', reason: 'r' }] }), 'steps.composition.base[0].key'],
      [step({ changes: ['hero'] }), 'steps.composition.changes[0] must be an object'],
      [step({ changes: [{ ...change, at: 'x' }] }), 'steps.composition.changes[0].at is not a known key'],
      [
        step({ changes: [{ ...change, variant: 'banda' }] }),
        'steps.composition.changes[0].variant must be a component name',
      ],
      [step({ changes: [{ ...change, type: 'heroe' }] }), 'steps.composition.changes[0].type must be one of'],
      [step({ changes: [{ ...change, by: '' }] }), 'steps.composition.changes[0].by must be text'],
    ] as const)
      expect(() => parseCompositionStep(given), message).toThrow(message);
  });

  it('a saved order naming a type the base lacks is skipped, not rendered', () => {
    const saved = parseCompositionStep({
      version: 1,
      base: [{ key: 'hero/Clasica', reason: 'variante base' }],
      changes: [],
      order: ['contact', 'hero'],
    });
    expect(keys(saved)).toEqual(['hero/Clasica']);
  });

  it('a type with no folder of variants has none to set', () => {
    const { hours: _, ...withoutHours } = AVAILABLE;
    expect(() => setVariant(started(), 'hours', 'Franja', withoutHours, BY)).toThrow(
      'compose: variant "Franja" has no file src/sections/hours/Franja.astro',
    );
  });
});

describe('an a-medida section (US-25 FR-008, AC-8; T009): several may enter, each by its own name', () => {
  const WITH_CUSTOM = { ...AVAILABLE, 'a-medida': ['Carta', 'Mapa'] };
  const SMALL: SectionType[] = ['hero', 'contact'];
  const proposal = (variant: string) => ({
    changes: [{ type: 'a-medida', variant, reason: 'la biblioteca no tiene una carta de vinos' }],
  });
  const withCarta = () => setVariant(started(SMALL), 'a-medida', 'Carta', WITH_CUSTOM, BY);

  it('proposed it is named but not yet in the composition; confirmed it enters last and is marked custom', () => {
    const proposed = proposeChanges(started(SMALL), proposal('Carta'), WITH_CUSTOM);
    expect(customSections(proposed)).toEqual(['Carta']);
    expect(keys(proposed)).toEqual(['hero/Centrada', 'contact/Clasica']);
    const confirmed = confirmChanges(proposed, 'a-medida/Carta', BY);
    expect(keys(confirmed)).toEqual(['hero/Centrada', 'contact/Clasica', 'a-medida/Carta']);
    expect(compositionFile(effectiveComposition(confirmed)).sections).toEqual([
      { key: 'hero/Centrada', reason: 'objetivo: turno' },
      { key: 'contact/Clasica', reason: 'variante base' },
      { key: 'a-medida/Carta', reason: 'la biblioteca no tiene una carta de vinos', custom: true },
    ]);
    expect(parseCompositionStep(JSON.parse(JSON.stringify(confirmed)))).toEqual(confirmed);
  });

  it('two names live together, and proposing one again keeps the other', () => {
    const both = setVariant(withCarta(), 'a-medida', 'Mapa', WITH_CUSTOM, BY);
    expect(keys(both).slice(2)).toEqual(['a-medida/Carta', 'a-medida/Mapa']);
    const again = proposeChanges(both, proposal('Carta'), WITH_CUSTOM);
    expect(customSections(again)).toEqual(['Carta', 'Mapa']);
    expect(keys(again)).toEqual(keys(both));
  });

  it('a name without a file fails naming it, and the same name twice in a proposal too', () => {
    expect(() => setVariant(started(SMALL), 'a-medida', 'Otra', WITH_CUSTOM, BY)).toThrow(
      'compose: variant "Otra" has no file src/sections/a-medida/Otra.astro',
    );
    const twice = { changes: [...proposal('Carta').changes, ...proposal('Carta').changes] };
    expect(() => proposeChanges(started(SMALL), twice, WITH_CUSTOM)).toThrow(
      'compose: changes[1].type "a-medida/Carta" appears twice',
    );
  });

  it('order places it by its key, also after one was added to a saved order', () => {
    const ordered = orderComposition(withCarta(), ['hero', 'a-medida/Carta', 'contact']);
    expect(keys(ordered)).toEqual(['hero/Centrada', 'a-medida/Carta', 'contact/Clasica']);
    expect(parseCompositionStep(JSON.parse(JSON.stringify(ordered)))).toEqual(ordered);
    const added = setVariant(ordered, 'a-medida', 'Mapa', WITH_CUSTOM, BY);
    expect(keys(added)).toEqual(['hero/Centrada', 'a-medida/Carta', 'contact/Clasica', 'a-medida/Mapa']);
    expect(() => orderComposition(withCarta(), ['hero', 'contact'])).toThrow('hero, contact, a-medida/Carta');
  });

  it('remove takes it out, proposed or confirmed, with or without a saved order', () => {
    const proposed = proposeChanges(started(SMALL), proposal('Carta'), WITH_CUSTOM);
    expect(removeFromComposition(proposed, 'a-medida/Carta')).toEqual(started(SMALL));
    expect(removeFromComposition(withCarta(), 'a-medida/Carta')).toEqual(started(SMALL));
    const ordered = orderComposition(withCarta(), ['a-medida/Carta', 'hero', 'contact']);
    const removed = removeFromComposition(ordered, 'a-medida/Carta');
    expect(keys(removed)).toEqual(['hero/Centrada', 'contact/Clasica']);
    expect(customSections(removed)).toEqual([]);
    expect(() => removeFromComposition(removed, 'a-medida/Carta')).toThrow(
      '"a-medida/Carta" is not in the composition',
    );
  });

  it('it cannot be left as nothing: the last section stays', () => {
    const alone = removeFromComposition(removeFromComposition(withCarta(), 'hero'), 'contact');
    expect(keys(alone)).toEqual(['a-medida/Carta']);
    expect(() => removeFromComposition(alone, 'a-medida/Carta')).toThrow('keeps at least one section');
  });

  it('it stays when the sections of the relevamiento change', () => {
    const { step } = withBase(withCarta(), baseComposition(['hero', 'about'], 'book', all));
    expect(keys(step)).toEqual(['hero/Centrada', 'about/Clasica', 'a-medida/Carta']);
  });

  it('before writing it needs its own confirmed content', () => {
    const entries = effectiveComposition(withCarta());
    expect(() => requireData(entries, all, (name) => name === 'Carta')).not.toThrow();
    expect(() => requireData(entries, all, () => false)).toThrow(
      'compose: "a-medida/Carta" has no confirmed content: propose custom.Carta with specmate content',
    );
    expect(() => requireData(entries, all)).toThrow('"a-medida/Carta" has no confirmed content');
    expect(() => requireFiles(entries, AVAILABLE)).toThrow('"a-medida/Carta" has no file');
  });

  it('a saved order naming one that is no longer there is skipped; a malformed key fails', () => {
    const saved = {
      version: 1,
      base: [{ key: 'hero/Clasica', reason: 'r' }],
      changes: [],
      order: ['a-medida/Carta', 'hero'],
    };
    expect(keys(parseCompositionStep(saved))).toEqual(['hero/Clasica']);
    expect(() => parseCompositionStep({ ...saved, order: ['a-medida/carta'] })).toThrow('steps.composition.order[0]');
    expect(() => parseCompositionStep({ ...saved, base: [{ key: 'a-medida/Carta', reason: 'r' }] })).toThrow(
      'steps.composition.base[0].key',
    );
  });
});
