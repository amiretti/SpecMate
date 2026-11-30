// Rules (US-19 FR-003, FR-012, D3-A; plan "Resumen"): `specmate profile <slug> propose` with the "business" key. The
// reading agent proposes step 5 from the client's texts: a value whose quote is in the file is saved as found, one
// without a verified quote as inferred, never confirmed; a confirmed value is never overwritten; an invalid value fails
// the whole proposal naming the field and nothing is written; steps.profile and steps.business change together.
// Clients are invented.
import { afterEach, describe, expect, it } from 'vitest';
import { type Fixture, makeFixture, SLUG } from './lib/client-fixture.ts';

const ABOUT = 'Somos Peluquería Inventada, una peluquería de barrio. Escribinos al +54 351 555-0100.';
let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});
const setup = async (steps: Record<string, unknown> = {}) => {
  fx = await makeFixture({ 'textos/quienes-somos.txt': { kind: 'text', content: ABOUT } }, steps);
  return fx;
};
const propose = (proposal: unknown) => fx.run(['profile', SLUG, 'propose', ...fx.clients()], JSON.stringify(proposal));
const SOURCE = 'textos/quienes-somos.txt';

describe('proposed business data (FR-003)', () => {
  it('a verified quote is found, an inferred value stays inferred; profile and business are written together', async () => {
    await setup();
    const res = propose({
      fields: {
        'business.category': { value: 'peluqueria', kind: 'found', source: SOURCE, quote: 'una peluquería de barrio' },
      },
      business: {
        name: { value: 'Peluquería Inventada', kind: 'found', source: SOURCE, quote: 'Somos Peluquería Inventada' },
        whatsapp: {
          value: { display: '+54 351 555-0100', e164: '+543515550100' },
          kind: 'found',
          source: SOURCE,
          quote: 'Escribinos al +54 351 555-0100',
        },
        about: { value: 'Una peluquería de barrio.', kind: 'inferred', source: SOURCE },
      },
    });
    expect(res.status).toBe(0);
    expect((await fx.step('profile')).fields['business.category'].state).toBe('found');
    const { fields } = await fx.step('business');
    expect(fields.name).toEqual({
      state: 'found',
      value: 'Peluquería Inventada',
      source: SOURCE,
      quote: 'Somos Peluquería Inventada',
    });
    expect(fields.whatsapp.state).toBe('found');
    expect(fields.about).toEqual({ state: 'inferred', value: 'Una peluquería de barrio.', source: SOURCE });
  });

  it('a quote that is not in the file is saved as inferred, with a notice', async () => {
    await setup();
    const res = propose({
      business: { name: { value: 'Otro Nombre', kind: 'found', source: SOURCE, quote: 'Somos Otro Nombre de verdad' } },
    });
    expect(res.status).toBe(0);
    expect(res.out).toContain('Notice: name: the quote is not in textos/quienes-somos.txt; saved as inferred');
    expect((await fx.step('business')).fields.name).toEqual({
      state: 'inferred',
      value: 'Otro Nombre',
      source: SOURCE,
    });
  });

  it('a quote that does not contain the value saves it as inferred (security review M2)', async () => {
    await setup();
    const res = propose({
      business: {
        whatsapp: {
          value: { display: '+54 351 999-9999', e164: '+543519999999' },
          kind: 'found',
          source: SOURCE,
          quote: 'Escribinos al +54 351 555-0100',
        },
        name: { value: 'Nombre Inventado', kind: 'found', source: SOURCE, quote: 'Somos Peluquería Inventada' },
      },
    });
    expect(res.status).toBe(0);
    expect(res.out).toContain('Notice: whatsapp: the quote does not contain the value; saved as inferred');
    expect(res.out).toContain('Notice: name: the quote does not contain the value; saved as inferred');
    const { fields } = await fx.step('business');
    expect(fields.whatsapp.state).toBe('inferred');
    expect(fields.name).toEqual({ state: 'inferred', value: 'Nombre Inventado', source: SOURCE });
  });

  it('never overwrites a confirmed value', async () => {
    const confirmed = {
      state: 'confirmed',
      value: 'Nombre Confirmado',
      source: 'Harvi',
      confirmedBy: 'Harvi',
      delegated: false,
    };
    await setup({ business: { version: 1, fields: { name: confirmed } } });
    const res = propose({ business: { name: { value: 'Otro', kind: 'inferred', source: SOURCE } } });
    expect(res.status).toBe(0);
    expect(res.out).toContain('Notice: name: already confirmed; the proposal did not change it');
    expect((await fx.step('business')).fields.name).toEqual(confirmed);
  });

  it.each([
    [{ email: { value: 'no-es-un-mail', kind: 'inferred', source: SOURCE } }, 'business["email"].value'],
    [{ name: { value: 'X', kind: 'found', source: SOURCE } }, 'business["name"].quote'],
    [{ name: { value: 'X', kind: 'inferred', source: 'otro.txt' } }, 'business["name"].source'],
    [{ name: { value: 'X', kind: 'inferred', source: SOURCE, extra: 1 } }, 'business["name"].extra'],
    [{ unknown: { value: 'X', kind: 'inferred', source: SOURCE } }, 'business["unknown"]'],
  ])('an invalid proposal fails naming %j and writes nothing', async (business, name) => {
    await setup();
    const before = await fx.raw();
    const res = propose({ business });
    expect(res.status).toBe(1);
    expect(res.err).toContain(name);
    expect(await fx.raw()).toBe(before);
  });

  it('a proposal without business keeps working as before (US-17)', async () => {
    await setup();
    const res = propose({
      fields: {
        'business.category': { value: 'peluqueria', kind: 'found', source: SOURCE, quote: 'una peluquería de barrio' },
      },
    });
    expect(res.status).toBe(0);
    expect(await fx.step('business')).toBeUndefined();
  });
});
