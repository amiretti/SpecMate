// Rules (US-18 FR-011 to FR-013, AC-10 to AC-12; plan decision 8): the shape of steps.references, the validation of an
// address, an opinion and a note before anything is saved, the merge of the same address, and what Harvi confirms.
import { describe, expect, it } from 'vitest';
import {
  addReference,
  confirmReference,
  emptyReferences,
  InvalidReferenceError,
  InvalidReferencesStepError,
  normalizeUrl,
  parseReferencesStep,
  removeReference,
} from '../src/domain/references.ts';

const BY = 'Harvi, specmate references add, 2026-11-26';
const found = (over: Record<string, unknown> = {}) => ({
  url: 'https://otro.com/',
  opinion: 'dislike',
  state: 'found',
  source: 'textos/ideas.txt',
  quote: 'no me gusta https://otro.com/ porque es lento',
  ...over,
});

describe('an address (FR-012)', () => {
  it('keeps the normalized href of an http or https address', () => {
    expect(normalizeUrl('https://Ejemplo.com')).toBe('https://ejemplo.com/');
    expect(normalizeUrl('  http://ejemplo.com/a?b=1#c ')).toBe('http://ejemplo.com/a?b=1#c');
  });

  it.each([
    ['javascript:alert(1)', /^url: .*http or https/],
    ['data:text/html,x', /^url: .*http or https/],
    ['ftp://ejemplo.com/', /^url: .*http or https/],
    ['file:///c:/x', /^url: .*http or https/],
    ['https://user:clave@ejemplo.com/', /^url: .*credentials/],
    ['https://user@ejemplo.com/', /^url: .*credentials/],
    ['no es una url', /^url: .*not a valid address/],
    ['', /^url: .*not a valid address/],
    [`https://ejemplo.com/${'a'.repeat(500)}`, /^url: is longer than 500 characters/],
    ['https://ejemplo.com/\u202ea', /^url: has control or invisible characters/],
  ])('rejects %j naming the field', (raw, message) => {
    expect(() => normalizeUrl(raw)).toThrow(InvalidReferenceError);
    expect(() => normalizeUrl(raw)).toThrow(message);
  });
});

describe('what Harvi loads (FR-011, AC-11)', () => {
  it('stores each reference with its address and opinion, confirmed by her, in order', () => {
    let step = addReference(emptyReferences(), 'https://ejemplo.com', 'like', undefined, BY);
    step = addReference(step, 'https://otro.com/', 'dislike', 'muy lento', BY);
    expect(step).toEqual({
      version: 1,
      items: [
        { url: 'https://ejemplo.com/', opinion: 'like', state: 'confirmed', confirmedBy: BY },
        { url: 'https://otro.com/', opinion: 'dislike', note: 'muy lento', state: 'confirmed', confirmedBy: BY },
      ],
    });
  });

  it('keeps one entry per address, with the last opinion, in the place of the first', () => {
    let step = addReference(emptyReferences(), 'https://ejemplo.com', 'like', 'la nota vieja', BY);
    step = addReference(step, 'https://otro.com/', 'like', undefined, BY);
    step = addReference(step, 'https://EJEMPLO.com/', 'dislike', undefined, BY);
    expect(step.items.map((item) => [item.url, item.opinion, item.note])).toEqual([
      ['https://ejemplo.com/', 'dislike', undefined],
      ['https://otro.com/', 'like', undefined],
    ]);
  });

  it.each([
    ['an opinion outside the set', 'https://a.com/', 'meh', undefined, /^opinion: must be like or dislike/],
    ['a note that is too long', 'https://a.com/', 'like', 'a b '.repeat(51), /^note: is longer than 200 characters/],
    ['an empty note', 'https://a.com/', 'like', '  ', /^note: must not be empty/],
    ['a note with hidden characters', 'https://a.com/', 'like', 'a\u202eb', /^note: has control or invisible/],
    ['a note that looks like a secret', 'https://a.com/', 'like', 'ghp_abcdefghijklmnop', /^note: looks like a secret/],
    ['an address that is not valid', 'javascript:alert(1)', 'like', undefined, /^url: /],
  ])('rejects %s naming the field', (_label, url, opinion, note, message) => {
    expect(() => addReference(emptyReferences(), url, opinion, note, BY)).toThrow(message);
  });

  it('removes a reference by its address, and fails on one that is not there', () => {
    const step = addReference(emptyReferences(), 'https://ejemplo.com', 'like', undefined, BY);
    expect(removeReference(step, 'https://ejemplo.com/').items).toEqual([]);
    expect(() => removeReference(step, 'https://otro.com/')).toThrow(/^url: .* is not in the references/);
  });
});

describe('what an agent proposed (FR-011, D5-B)', () => {
  it('confirms a proposed reference as it is, keeping its source and quote', () => {
    const step = parseReferencesStep({ version: 1, items: [found()] });
    const next = confirmReference(step, 'https://otro.com/', 'Harvi, specmate references confirm, 2026-11-26');
    expect(next.items[0]).toEqual({
      ...found(),
      state: 'confirmed',
      confirmedBy: 'Harvi, specmate references confirm, 2026-11-26',
    });
  });

  it('refuses to confirm one without an opinion, and one that is not there', () => {
    const step = parseReferencesStep({ version: 1, items: [found({ opinion: undefined })] });
    expect(() => confirmReference(step, 'https://otro.com/', BY)).toThrow(/^opinion: .*references <slug> add/);
    expect(() => confirmReference(step, 'https://nada.com/', BY)).toThrow(/^url: .* is not in the references/);
  });

  it('confirming one that is already confirmed changes nothing', () => {
    const step = addReference(emptyReferences(), 'https://ejemplo.com', 'like', undefined, BY);
    expect(confirmReference(step, 'https://ejemplo.com/', 'otro')).toEqual(step);
  });
});

describe('steps.references as saved (FR-012, AC-12)', () => {
  it('reads an absent step as empty', () => {
    expect(parseReferencesStep(undefined)).toEqual(emptyReferences());
  });

  it.each([
    ['not an object', 3, /^steps\.references must be an object/],
    ['another version', { version: 2, items: [] }, /^steps\.references\.version must be 1/],
    ['an unknown key', { version: 1, items: [], x: 1 }, /^steps\.references\.x is not a known key/],
    ['items that are not a list', { version: 1, items: {} }, /^steps\.references\.items must be a list/],
    [
      'a field of more',
      { version: 1, items: [found({ price: 1 })] },
      /^steps\.references\.items\[0\]\.price is not a known key/,
    ],
    [
      'a javascript: address',
      { version: 1, items: [found({ url: 'javascript:alert(1)' })] },
      /^steps\.references\.items\[0\]\.url /,
    ],
    [
      'credentials in the address',
      { version: 1, items: [found({ url: 'https://u:p@a.com/' })] },
      /items\[0\]\.url .*credentials/,
    ],
    [
      'an address that is not normalized',
      { version: 1, items: [found({ url: 'https://A.com' })] },
      /items\[0\]\.url must be the normalized/,
    ],
    [
      'an opinion outside the set',
      { version: 1, items: [found({ opinion: 'meh' })] },
      /items\[0\]\.opinion must be like or dislike/,
    ],
    [
      'a state outside the set',
      { version: 1, items: [found({ state: 'inferred' })] },
      /items\[0\]\.state must be one of: found, confirmed/,
    ],
    ['a long note', { version: 1, items: [found({ note: 'a b '.repeat(60) })] }, /items\[0\]\.note is longer than 200/],
    [
      'a found one without source',
      { version: 1, items: [found({ source: undefined })] },
      /items\[0\]\.source must be text/,
    ],
    [
      'a found one without quote',
      { version: 1, items: [found({ quote: undefined })] },
      /items\[0\]\.quote must be text/,
    ],
    [
      'a confirmed one without confirmedBy',
      { version: 1, items: [found({ state: 'confirmed' })] },
      /items\[0\]\.confirmedBy must be text/,
    ],
    ['the same address twice', { version: 1, items: [found(), found()] }, /items\[1\]\.url appears twice/],
  ])('fails naming the field: %s', (_label, saved, message) => {
    expect(() => parseReferencesStep(saved)).toThrow(InvalidReferencesStepError);
    expect(() => parseReferencesStep(saved)).toThrow(message);
  });
});
