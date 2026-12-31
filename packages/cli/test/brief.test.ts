// Rules (US-19 FR-008 to FR-010; US-25 FR-007, FR-008; T007, T009, T014): the brief is built only with everything
// required confirmed, each datum with its source and who confirmed it, and nothing that is not published in it. Run in
// process, so the coverage of this critical-zone module is measured; brief.integration.test.ts runs the command.
import { describe, expect, it } from 'vitest';
import { type BriefInputs, briefGaps, buildBrief, customGaps, customWithContent } from '../src/domain/brief.ts';
import type { Business, DataValue } from '../src/domain/business-data.ts';
import { FIELD_NAMES, type Profile } from '../src/domain/business-profile.ts';
import { emptyContent } from '../src/domain/content.ts';
import { MAP_FILE, type MapStep } from '../src/domain/map.ts';

const by = 'Harvi';
const sure = <T>(value: T | null, source?: string): DataValue<T> => ({
  state: 'confirmed',
  value,
  confirmedBy: by,
  ...(source ? { source } : {}),
});
const from = (source: string) => ({ source, confirmedBy: by });

const profile = (category = 'restaurante'): Profile => ({
  version: 1,
  fields: Object.fromEntries(
    FIELD_NAMES.map((name) => [
      name,
      sure({ 'business.category': category, 'goal.action': 'quote' }[name as string] ?? 'x', 'info.md'),
    ]),
  ) as Profile['fields'],
});
/** What every brief of these profiles publishes from them (US-27). */
const published = {
  differentiator: { text: 'x', source: 'info.md', confirmedBy: by },
  action: { value: 'quote', source: 'info.md', confirmedBy: by },
};
const business = (fields: Business['fields'] = {}): Business => ({
  version: 1,
  fields: {
    name: sure('Lo de Prueba', 'info.md'),
    tagline: sure('Pastas de verdad'),
    about: sure('Desde 1990.', 'info.md'),
    email: sure('hola@prueba.example', 'info.md'),
    ...fields,
  },
});
const inputs = (change: Partial<BriefInputs> = {}): BriefInputs => ({
  profile: profile(),
  business: business(),
  logo: { version: 1, resolution: 'quote', confirmedBy: by },
  domain: { version: 1, kind: 'workers', confirmedBy: by },
  content: emptyContent(),
  siteUrl: { url: 'https://prueba.harvi-demo.workers.dev' },
  ...change,
});

describe('briefGaps', () => {
  it('is empty with everything confirmed', () => expect(briefGaps(inputs())).toEqual([]));

  it('names what is missing and what is still to confirm', () => {
    const fields: Profile['fields'] = { ...profile().fields };
    delete fields['goal.action'];
    fields['tone.choice'] = { state: 'inferred', value: 'x', source: 'info.md' };
    const gaps = briefGaps(
      inputs({ profile: { version: 1, fields }, logo: undefined, siteUrl: { gap: 'the site URL' } }),
    );
    expect(gaps).toEqual(['goal.action', 'tone.choice (to confirm)', 'logo', 'the site URL']);
  });
});

describe('geo and the map (US-27 T014, ADR-0043)', () => {
  const PLACE = { latitude: -20.5, longitude: 10.25 };
  const address = { street: 'Calle Inventada 1', locality: 'Córdoba', country: 'AR' };
  const placed = () => business({ address: sure(address), geo: sure(PLACE) });
  const map: MapStep = {
    version: 1,
    state: 'confirmed',
    file: MAP_FILE,
    sha256: 'a'.repeat(64),
    ...PLACE,
    fetchedAt: '2026-12-31T10:00:00.000Z',
    confirmedBy: by,
  };

  it('publishes both when they are confirmed, the map from OpenStreetMap', () => {
    const brief = buildBrief(inputs({ business: placed(), map }));
    expect(brief.geo).toEqual({ ...PLACE, ...from('Harvi') });
    // The hash ties the confirmation to the bytes Harvi saw (security review of T014).
    expect(brief.map).toEqual({
      file: 'src/assets/map/ubicacion.svg',
      sha256: 'a'.repeat(64),
      ...from('OpenStreetMap'),
    });
  });

  it('publishes geo without a map', () => {
    const brief = buildBrief(inputs({ business: placed() }));
    expect(brief.geo).toEqual({ ...PLACE, ...from('Harvi') });
    expect(brief).not.toHaveProperty('map');
  });

  it('a map only found, or drawn for other coordinates, is a gap and stops the brief', () => {
    const { confirmedBy: _, ...found } = map;
    for (const [step, gap] of [
      [{ ...found, state: 'found' }, 'map (to confirm'],
      [{ ...map, latitude: 1 }, 'other coordinates'],
    ] as [MapStep, string][]) {
      const change = inputs({ business: placed(), map: step });
      expect(briefGaps(change)).toEqual([expect.stringContaining(gap)]);
      expect(() => buildBrief(change)).toThrow('every gap closed');
    }
  });
});

describe('buildBrief', () => {
  it('refuses to build with a gap open', () =>
    expect(() => buildBrief(inputs({ logo: undefined }))).toThrow('buildBrief needs every gap closed first'));

  it('publishes only the required data when nothing else is confirmed', () => {
    expect(buildBrief(inputs())).toEqual({
      site: { url: 'https://prueba.harvi-demo.workers.dev', source: 'steps.domain: Workers URL', confirmedBy: by },
      name: { text: 'Lo de Prueba', ...from('info.md') },
      tagline: { text: 'Pastas de verdad', ...from('Harvi') },
      about: { text: 'Desde 1990.', ...from('info.md') },
      ...published,
      contact: { email: { address: 'hola@prueba.example', ...from('info.md') } },
      allowedOrigins: [],
    });
  });

  it('publishes every optional datum with its source, and nothing marked as not applicable', () => {
    const phone = { display: '11 5555-0101', e164: '+541155550101' };
    const address = { street: 'Falsa 123', locality: 'Parque Ficticio', country: 'Argentina' };
    const day = { label: 'Lunes', days: ['Monday' as const], opens: '09:00', closes: '18:00' };
    const brief = buildBrief(
      inputs({
        business: business({
          phone: sure(phone, 'info.md'),
          email: sure<string>(null),
          hours: sure([day], 'horarios.txt'),
          address: sure(address, 'info.md'),
          areaServed: sure('Zona sur', 'info.md'),
          mapsUrl: sure('https://maps.app.goo.gl/x', 'info.md'),
          profiles: sure(['https://instagram.com/prueba'], 'info.md'),
        }),
        domain: { version: 1, kind: 'own', origin: 'https://prueba.example', dns: 'harvi', confirmedBy: by },
        siteUrl: { url: 'https://prueba.example' },
        logo: {
          version: 1,
          resolution: 'file',
          alt: 'Lo de Prueba',
          confirmedBy: by,
          light: { source: 'logo.svg', copiedTo: 'src/assets/brand/logo-claro.svg', sha256: 'a'.repeat(64) },
        },
      }),
    );
    expect(brief).toMatchObject({
      site: { source: 'steps.domain: own domain' },
      hours: [{ ...day, ...from('horarios.txt') }],
      address: { ...address, ...from('info.md') },
      areaServed: [{ name: 'Zona sur', ...from('info.md') }],
      mapsUrl: { url: 'https://maps.app.goo.gl/x', ...from('info.md') },
      profiles: [{ url: 'https://instagram.com/prueba', ...from('info.md') }],
      logo: { light: 'src/assets/brand/logo-claro.svg', alt: 'Lo de Prueba', ...from('logo.svg') },
    });
    expect(brief.contact).toEqual({ phone: { ...phone, ...from('info.md') } });
  });

  it('publishes the differentiator and the action with where they came from, and not the rest of the profile (US-27)', () => {
    const own = profile();
    own.fields['business.differentiator'] = { state: 'confirmed', value: 'Por unidad', confirmedBy: by };
    own.fields['goal.action'] = { state: 'confirmed', value: 'visit', source: 'table', confirmedBy: by };
    const brief = buildBrief(inputs({ profile: own }));
    expect(brief.differentiator).toEqual({ text: 'Por unidad', source: 'Harvi', confirmedBy: by });
    expect(brief.action).toEqual({ value: 'visit', source: 'tabla de rubros', confirmedBy: by });
    expect(Object.keys(brief)).not.toEqual(expect.arrayContaining([expect.stringMatching(/category|audience|tone/)]));
  });

  it('publishes the credential the category requires, not one left from another nor one that does not apply', () => {
    const credentials = (value: string | null) =>
      buildBrief(
        inputs({
          profile: profile('psicologia'),
          business: business({
            'credential:license-number': sure(value, 'info.md'),
            'credential:bar-registration': sure('T 1 F 2', 'info.md'),
          }),
        }),
      ).credentials;
    expect(credentials('MN 1234')).toEqual([{ label: 'Matrícula profesional', value: 'MN 1234', ...from('info.md') }]);
    expect(credentials(null)).toBeUndefined();
  });
});

describe('the content of an a-medida section', () => {
  const item = (state: 'found' | 'confirmed') => ({ value: { title: 'Carta', text: 'x' }, source: 'info.md', state });
  const content = { ...emptyContent(), custom: { Carta: item('confirmed'), Vinos: item('found') } };

  it('counts only when it is confirmed', () => expect(customWithContent(content)).toEqual(['Carta']));

  it('is a gap when its section is not in composition.json', () => {
    expect(customGaps(content, ['Carta'])).toEqual([]);
    expect(customGaps(content, [])).toEqual([expect.stringContaining('custom.Carta (a-medida/Carta is not in')]);
  });
});
