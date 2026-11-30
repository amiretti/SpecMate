// Rules (US-19 FR-001 to FR-005, FR-007 · AC-1, AC-4 to AC-6, AC-9): step 5 of the relevamiento, the business data.
// Every value is validated before anything is saved, failing with the name of the field; Harvi's own value is found
// until confirmed; changing a confirmed field asks for confirmation again; at least one contact channel and the data
// the category requires (or "no aplica") must be confirmed. Values are invented (constitution XII).
import { describe, expect, it } from 'vitest';
import {
  type Business,
  businessGaps,
  confirmAll,
  confirmData,
  credentialsFor,
  emptyBusiness,
  markNotApplicable,
  parseBusinessStep,
  pickTagline,
  setData,
} from '../src/domain/business-data.ts';
import { SpecmateError } from '../src/domain/errors.ts';

const BY = 'Harvi, specmate data confirm, 2026-12-01';
const PHONE = { display: '+54 351 555-0100', e164: '+543515550100' };

function filled(): Business {
  let b = emptyBusiness();
  b = setData(b, 'name', 'Peluquería Inventada');
  b = setData(b, 'tagline', 'Cortes cerca tuyo');
  b = setData(b, 'about', 'Una peluquería de barrio inventada para los tests.');
  b = setData(b, 'whatsapp', PHONE);
  b = setData(b, 'imageAlt', 'Ilustración inventada de la vidriera');
  return b;
}

const fails = (run: () => unknown, field: string) => {
  expect(run).toThrow(SpecmateError);
  expect(run).toThrow(field);
};

describe('values are validated before saving (FR-004, AC-4)', () => {
  it.each([
    ['phone', { display: '351 555', e164: '+543515550100' }, 'phone'],
    ['phone', { display: '351 555-0100', e164: '543515550100' }, 'phone'],
    ['whatsapp', { display: '1', e164: '+1' }, 'whatsapp'],
    ['email', 'no-es-un-mail', 'email'],
    ['email', 'a@b.com?cc=x', 'email'],
    ['mapsUrl', 'http://maps.example/x', 'mapsUrl'],
    ['mapsUrl', 'https://user:pass@maps.example/x', 'mapsUrl'],
    ['name', '', 'name'],
    ['name', 'x'.repeat(61), 'name'],
    ['tagline', 'x'.repeat(121), 'tagline'],
    ['about', 'x'.repeat(1001), 'about'],
    ['areaServed', 'x'.repeat(281), 'areaServed'],
    ['name', `Peluquería${String.fromCharCode(0x202e)}`, 'name'],
    ['address', { street: 'Calle Inventada 1', locality: '', country: 'AR' }, 'address'],
    ['hours', [{ label: 'Semana', days: ['lunes-ish'] }], 'hours'],
    ['hours', [{ label: 'Semana', days: ['lun'], opens: '09:00' }], 'hours'],
    ['hours', [{ label: 'Semana', days: ['lun'], opens: '25:00', closes: '18:00' }], 'hours'],
    ['profiles', ['https://social.example/a', 'javascript:alert(1)'], 'profiles'],
    ['unknown', 'x', 'unknown'],
    ['credential:invented', 'x', 'credential:invented'],
  ] as const)('%s = %j fails naming the field', (field, value, name) => {
    fails(() => setData(emptyBusiness(), field as never, value as never), name);
  });

  it('keeps valid values as found from Harvi, never confirmed (AC-9)', () => {
    const b = setData(emptyBusiness(), 'email', 'hola@inventada.example');
    expect(b.fields.email).toEqual({ state: 'found', value: 'hola@inventada.example', source: 'Harvi' });
  });

  it('accepts Spanish day names and stores the schema days', () => {
    const b = setData(emptyBusiness(), 'hours', [
      { label: 'Semana', days: ['lun', 'mar', 'mié', 'jue', 'vie'], opens: '09:00', closes: '18:00' },
      { label: 'Domingo', days: ['dom'] },
    ]);
    expect(b.fields.hours?.value).toEqual([
      {
        label: 'Semana',
        days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '09:00',
        closes: '18:00',
      },
      { label: 'Domingo', days: ['Sunday'] },
    ]);
  });
});

describe('at least one contact channel and the required data of the category (FR-005, AC-5, AC-6)', () => {
  it('without a confirmed channel the step has a gap that asks for one', () => {
    let b = emptyBusiness();
    b = setData(b, 'name', 'Peluquería Inventada');
    b = setData(b, 'tagline', 'Cortes cerca tuyo');
    b = setData(b, 'about', 'Texto inventado.');
    b = setData(b, 'imageAlt', 'Ilustración inventada');
    b = confirmAll(b, BY);
    expect(businessGaps(b, 'peluqueria')).toEqual(['a contact channel: phone, whatsapp or email']);
  });

  it('a found channel is not enough: it must be confirmed', () => {
    const b = filled();
    expect(businessGaps(b, 'peluqueria')).toContain('whatsapp (to confirm)');
  });

  it('a regulated category lacks its credential until it is given or marked as not applicable', () => {
    const b = confirmAll(filled(), BY);
    expect(credentialsFor('psicologia')).toEqual(['license-number']);
    expect(businessGaps(b, 'psicologia')).toEqual(['credential:license-number']);
    const given = confirmAll(setData(b, 'credential:license-number', 'MP 0000'), BY);
    expect(businessGaps(given, 'psicologia')).toEqual([]);
    const na = markNotApplicable(b, 'credential:license-number', BY);
    expect(na.fields['credential:license-number']).toMatchObject({ state: 'confirmed', value: null });
    expect(businessGaps(na, 'psicologia')).toEqual([]);
  });

  it('only the credentials of the category can be set', () => {
    fails(
      () => setData(emptyBusiness(), 'credential:bar-registration', 'T 1 F 2', 'psicologia'),
      'credential:bar-registration',
    );
  });

  it('the alt of the hero image is required and confirmed like any other datum (security review M1)', () => {
    const { imageAlt: _, ...rest } = confirmAll(filled(), BY).fields;
    expect(businessGaps({ version: 1, fields: rest }, 'peluqueria')).toEqual(['imageAlt']);
    fails(() => setData(emptyBusiness(), 'imageAlt', 'x'.repeat(281)), 'imageAlt');
  });

  it('a complete step has no gaps', () => {
    expect(businessGaps(confirmAll(filled(), BY), 'peluqueria')).toEqual([]);
  });
});

describe('confirming (FR-007, AC-1, AC-9)', () => {
  it('confirm all confirms every found or inferred field, as it is', () => {
    const b = confirmAll(filled(), BY);
    for (const name of ['name', 'tagline', 'about', 'whatsapp'] as const)
      expect(b.fields[name]).toMatchObject({ state: 'confirmed', confirmedBy: BY, delegated: false });
  });

  it('confirm one leaves the others pending', () => {
    const b = confirmData(filled(), 'name', BY);
    expect(b.fields.name?.state).toBe('confirmed');
    expect(b.fields.tagline?.state).toBe('found');
  });

  it('confirming a missing field fails naming it', () => {
    fails(() => confirmData(emptyBusiness(), 'email', BY), 'email');
  });

  it('changing a confirmed field asks for confirmation again (AC-9)', () => {
    const b = setData(confirmAll(filled(), BY), 'name', 'Otro nombre');
    expect(b.fields.name).toEqual({ state: 'found', value: 'Otro nombre', source: 'Harvi' });
    expect(businessGaps(b, 'peluqueria')).toEqual(['name (to confirm)']);
  });

  it('pick tagline takes the sample of the chosen tone, confirmed and delegated', () => {
    const b = pickTagline(emptyBusiness(), 'La frase en tono cercano', BY);
    expect(b.fields.tagline).toEqual({
      state: 'confirmed',
      value: 'La frase en tono cercano',
      source: 'steps.profile.samples',
      confirmedBy: BY,
      delegated: true,
    });
  });
});

describe('steps.business as saved (FR-001, AC-8)', () => {
  it('an absent step reads as empty', () => {
    expect(parseBusinessStep(undefined)).toEqual(emptyBusiness());
  });

  it('round-trips what was saved', () => {
    const b = markNotApplicable(confirmAll(filled(), BY), 'credential:license-number', BY);
    expect(parseBusinessStep(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });

  it.each([
    [{ version: 2, fields: {} }, 'steps.business.version'],
    [{ version: 1, fields: { name: { state: 'found', value: 'x', extra: 1 } } }, 'extra'],
    [{ version: 1, fields: { email: { state: 'found', value: 'no-mail' } } }, 'email'],
    [{ version: 1, fields: { name: { state: 'confirmed', value: 'x' } } }, 'confirmedBy'],
  ])('a hand-edited step with another shape fails naming the field', (saved, name) => {
    fails(() => parseBusinessStep(saved), name);
  });
});
