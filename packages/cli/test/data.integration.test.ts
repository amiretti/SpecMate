// Rules (US-19 FR-001 to FR-005, FR-007, FR-012 · AC-1, AC-4 to AC-6, AC-8, AC-9; plan "Comandos"): `specmate data <slug>`
// run as a real process. It shows step 5 as found, inferred and missing, saves what Harvi gives in steps.business as
// found, confirms one field or all, marks a credential as not applicable, and a bad value fails naming the field
// without changing a byte of relevamiento.json. Clients are invented.
import { afterEach, describe, expect, it } from 'vitest';
import { type Fixture, makeFixture, profileWith, SLUG } from './lib/client-fixture.ts';

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});
const setup = async (category = 'peluqueria', extra: Record<string, unknown> = {}) => {
  fx = await makeFixture({}, { profile: profileWith(category), ...extra });
  return fx;
};
const data = (...args: string[]) => fx.run(['data', SLUG, ...args]);

describe('showing step 5 (FR-001, AC-1)', () => {
  it('lists what is missing and writes nothing', async () => {
    await setup('psicologia');
    const before = await fx.raw();
    const res = data();
    expect(res.status).toBe(0);
    expect(res.out).toContain('missing: name');
    expect(res.out).toContain('missing: credential:license-number');
    expect(res.out).toContain('Pending: name, tagline, about, imageAlt, credential:license-number, a contact channel');
    expect(await fx.raw()).toBe(before);
  });
});

describe('giving and confirming values (FR-004, FR-007, AC-1, AC-4, AC-9)', () => {
  it('the alt of the hero image is given with data set, found until confirmed (security review M1)', async () => {
    await setup();
    const res = data('set', 'imageAlt', 'Foto inventada de la vidriera');
    expect(res.status).toBe(0);
    expect((await fx.step('business')).fields.imageAlt).toEqual({
      state: 'found',
      value: 'Foto inventada de la vidriera',
      source: 'Harvi',
    });
  });

  it('a value from Harvi is found until confirmed; confirm all confirms it; other steps are kept', async () => {
    await setup();
    expect(data('set', 'name', 'Peluquería Inventada').status).toBe(0);
    expect(data('whatsapp', '+54 351 555-0100', '+543515550100').status).toBe(0);
    expect((await fx.step('business')).fields.name).toEqual({
      state: 'found',
      value: 'Peluquería Inventada',
      source: 'Harvi',
    });
    expect(data('confirm', 'all').status).toBe(0);
    const step = await fx.step('business');
    expect(step.fields.name.state).toBe('confirmed');
    expect(step.fields.whatsapp).toMatchObject({ state: 'confirmed', value: { e164: '+543515550100' } });
    expect(step.fields.name.confirmedBy).toMatch(/^Harvi, specmate data confirm-all, \d{4}-\d{2}-\d{2}$/);
    expect(await fx.step('other')).toEqual({ keep: true });
  });

  it.each([
    [['set', 'email', 'no-es-un-mail'], 'email'],
    [['whatsapp', '351 555', '+543515550100'], 'whatsapp'],
    [['set', 'mapsUrl', 'http://maps.example/x'], 'mapsUrl'],
    [['hours', 'add', 'Semana', 'lun,feriado', '09:00-18:00'], 'hours'],
    [['address', 'Calle Inventada 1', 'Córdoba', ''], 'address'],
  ])('%j fails naming %s and changes nothing (AC-4)', async (args, name) => {
    await setup();
    const before = await fx.raw();
    const res = data(...args);
    expect(res.status).toBe(1);
    expect(res.err).toContain(name);
    expect(await fx.raw()).toBe(before);
  });

  it('changing a confirmed value asks for confirmation again (AC-9)', async () => {
    await setup();
    data('set', 'name', 'Peluquería Inventada');
    data('confirm', 'name');
    data('set', 'name', 'Otro nombre');
    expect((await fx.step('business')).fields.name.state).toBe('found');
    expect(data().out).toContain('name (to confirm)');
  });

  it('hours, address and profiles are saved in the schema shape', async () => {
    await setup();
    expect(data('hours', 'add', 'Semana', 'lun,mar,mié', '09:00-18:00').status).toBe(0);
    expect(data('hours', 'add', 'Domingo', 'dom').status).toBe(0);
    expect(data('address', 'Calle Inventada 1', 'Córdoba', 'AR', '--region', 'Córdoba').status).toBe(0);
    expect(data('profile', 'add', 'https://social.example/inventada').status).toBe(0);
    const { fields } = await fx.step('business');
    expect(fields.hours.value).toEqual([
      { label: 'Semana', days: ['Monday', 'Tuesday', 'Wednesday'], opens: '09:00', closes: '18:00' },
      { label: 'Domingo', days: ['Sunday'] },
    ]);
    expect(fields.address.value).toEqual({
      street: 'Calle Inventada 1',
      locality: 'Córdoba',
      country: 'AR',
      region: 'Córdoba',
    });
    expect(fields.profiles.value).toEqual(['https://social.example/inventada']);
    expect(data('profile', 'remove', 'https://social.example/inventada').status).toBe(0);
    expect((await fx.step('business')).fields.profiles).toBeUndefined();
  });
});

describe('contact channel and credentials (FR-005, AC-5, AC-6)', () => {
  it('without a channel the step stays pending and asks for one', async () => {
    await setup();
    for (const [f, v] of [
      ['name', 'Peluquería Inventada'],
      ['tagline', 'Cortes cerca tuyo'],
      ['about', 'Texto inventado.'],
      ['imageAlt', 'Foto inventada de la vidriera'],
    ])
      data('set', f as string, v as string);
    data('confirm', 'all');
    const res = data();
    expect(res.out).toContain('Pending: a contact channel: phone, whatsapp or email');
  });

  it('a credential the category does not require is refused; "no aplica" closes the one it requires', async () => {
    await setup('psicologia');
    const wrong = data('set', 'credential:bar-registration', 'T 1 F 2');
    expect(wrong.status).toBe(1);
    expect(wrong.err).toContain('credential:bar-registration');
    expect(data('na', 'credential:license-number').status).toBe(0);
    expect((await fx.step('business')).fields['credential:license-number']).toMatchObject({
      state: 'confirmed',
      value: null,
    });
    expect(data().out).not.toContain('credential:license-number (to confirm)');
  });
});

describe('"no sé, elegí vos" for the tagline (D3-A)', () => {
  it('takes the sample of the confirmed tone, delegated', async () => {
    const profile = {
      ...profileWith('peluqueria'),
      samples: { source: 'agent', close: 'Te esperamos cerca', professional: 'Atención cuidada', energetic: '¡Vení!' },
    };
    profile.fields = {
      ...profile.fields,
      'tone.choice': { state: 'confirmed', value: 'close', source: 'table', confirmedBy: 'Harvi', delegated: false },
    } as typeof profile.fields;
    fx = await makeFixture({}, { profile });
    expect(data('pick', 'tagline').status).toBe(0);
    expect((await fx.step('business')).fields.tagline).toMatchObject({
      state: 'confirmed',
      value: 'Te esperamos cerca',
      delegated: true,
    });
  });

  it('without a confirmed tone it fails naming the tagline', async () => {
    await setup();
    const res = data('pick', 'tagline');
    expect(res.status).toBe(1);
    expect(res.err).toContain('tagline');
  });
});

describe('resuming (AC-8)', () => {
  it('a relevamiento without steps.business reads as empty; a second run shows only what is pending', async () => {
    await setup();
    expect(data().status).toBe(0);
    data('set', 'name', 'Peluquería Inventada');
    data('confirm', 'name');
    const res = data();
    expect(res.out).toContain('confirmed: name = Peluquería Inventada');
    expect(res.out).not.toContain('missing: name');
  });
});
