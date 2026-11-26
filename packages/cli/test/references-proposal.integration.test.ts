// Rules (US-18 FR-011, FR-012, FR-013; plan decision 9, D5-B): `specmate profile <slug> propose` with the "references" key.
// The agent's text is data: an address is kept only if its quote holds it literally and is in the client's file; the
// proposal is validated whole; steps.profile and steps.references are written together; a confirmed reference is never
// changed. A proposal without references behaves as in US-17. Clients are invented.
import { afterEach, describe, expect, it } from 'vitest';
import { type Fixture, makeFixture, SLUG } from './lib/client-fixture.ts';

const IDEAS =
  'Notas del dueño.\nNo me gusta https://otro.com porque es lento y pesado.\nMe encanta https://lindo.com/ por limpio.\n';
let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});
const setup = async (steps: Record<string, unknown> = {}) => {
  fx = await makeFixture(
    {
      'textos/ideas.txt': { kind: 'text', content: IDEAS },
      'textos/quienes-somos.txt': { kind: 'text', content: 'Somos una peluquería de barrio, desde 1998.' },
      'fotos/a.jpg': { kind: 'photo', content: 'x' },
      'marca/manual.pdf': { kind: 'brand-manual', content: '%PDF No me gusta https://otro.com porque es lento' },
    },
    steps,
  );
  return fx;
};
const propose = (proposal: unknown) => fx.run(['profile', SLUG, 'propose', ...fx.clients()], JSON.stringify(proposal));

const OTRO = {
  url: 'https://otro.com',
  opinion: 'dislike',
  source: 'textos/ideas.txt',
  quote: 'No me gusta https://otro.com porque es lento',
};
const LINDO = {
  url: 'https://lindo.com/',
  opinion: 'like',
  source: 'textos/ideas.txt',
  quote: 'Me encanta https://lindo.com/ por limpio',
};
const FIELDS = {
  'business.category': {
    value: 'peluqueria',
    kind: 'found',
    source: 'textos/quienes-somos.txt',
    quote: 'Somos una peluquería de barrio',
  },
};

describe('proposed references with a verified quote (D5-B)', () => {
  it('saves them as found with source and quote, together with the profile, and asks to confirm', async () => {
    await setup();
    const res = propose({ fields: FIELDS, references: [OTRO, LINDO] });
    expect(res.status).toBe(0);
    expect(res.out).toContain('Notice: references: https://otro.com/ proposed as found (dislike)');
    expect(res.out).toContain('Notice: references: https://lindo.com/ proposed as found (like)');
    expect((await fx.step('profile')).fields['business.category'].state).toBe('found');
    expect(await fx.step('references')).toEqual({
      version: 1,
      items: [
        { url: 'https://otro.com/', opinion: 'dislike', state: 'found', source: OTRO.source, quote: OTRO.quote },
        { url: 'https://lindo.com/', opinion: 'like', state: 'found', source: LINDO.source, quote: LINDO.quote },
      ],
    });
    expect((await fx.json()).steps.other).toEqual({ keep: true });
    const shown = fx.run(['references', SLUG]);
    expect(shown.out).toContain('To confirm: https://otro.com/, https://lindo.com/');
  });

  it('works with references alone, and an empty list changes nothing in steps.references', async () => {
    await setup();
    expect(propose({ references: [LINDO] }).status).toBe(0);
    expect((await fx.step('references')).items).toHaveLength(1);
    await fx.cleanup();
    await setup();
    expect(propose({ references: [] }).status).toBe(0);
    expect(await fx.step('references')).toBeUndefined();
  });

  it.each([
    [
      'a quote that does not hold the address',
      { ...OTRO, quote: 'No me gusta ese sitio porque es lento' },
      /quote does not contain the address/,
    ],
    [
      'a quote that is not in the file',
      { ...OTRO, quote: 'No me gusta https://otro.com y nadie lo escribió' },
      /the quote is not in textos\/ideas\.txt/,
    ],
    [
      'a source that cannot be read as text',
      { ...OTRO, source: 'marca/manual.pdf' },
      /marca\/manual\.pdf cannot be read as text/,
    ],
  ])('discards %s with a notice, and does not keep it as inferred', async (_label, proposed, message) => {
    await setup();
    const res = propose({ fields: {}, references: [proposed] });
    expect(res.status).toBe(0);
    expect(res.out).toMatch(/Notice: references: https:\/\/otro\.com\/ discarded/);
    expect(res.out).toMatch(message);
    expect(await fx.step('references')).toBeUndefined();
  });

  it('keeps the good ones and discards the bad one', async () => {
    await setup();
    const res = propose({ references: [{ ...OTRO, quote: 'No me gusta ese sitio porque es lento' }, LINDO] });
    expect(res.status).toBe(0);
    expect((await fx.step('references')).items.map((i: { url: string }) => i.url)).toEqual(['https://lindo.com/']);
  });

  it('never changes a reference Harvi confirmed, and replaces one that was only found', async () => {
    await setup({
      references: {
        version: 1,
        items: [
          {
            url: 'https://otro.com/',
            opinion: 'like',
            state: 'confirmed',
            confirmedBy: 'Harvi, specmate references add, 2026-11-25',
          },
          {
            url: 'https://lindo.com/',
            opinion: 'dislike',
            state: 'found',
            source: 'textos/ideas.txt',
            quote: 'una frase vieja de la carpeta',
          },
        ],
      },
    });
    const res = propose({ references: [OTRO, LINDO] });
    expect(res.status).toBe(0);
    expect(res.out).toContain('references: https://otro.com/ is already confirmed, the proposal did not change it');
    expect((await fx.step('references')).items).toEqual([
      {
        url: 'https://otro.com/',
        opinion: 'like',
        state: 'confirmed',
        confirmedBy: 'Harvi, specmate references add, 2026-11-25',
      },
      { url: 'https://lindo.com/', opinion: 'like', state: 'found', source: LINDO.source, quote: LINDO.quote },
    ]);
  });

  it('shows a quote with control characters escaped', async () => {
    await setup();
    const res = propose({ references: [LINDO] });
    expect(res.out).not.toContain('‮');
  });
});

describe('an invalid proposal is rejected whole (FR-012)', () => {
  it.each([
    ['a javascript: address', { references: [{ ...OTRO, url: 'javascript:alert(1)' }] }, 'proposal.references[0].url'],
    ['embedded credentials', { references: [{ ...OTRO, url: 'https://u:p@otro.com/' }] }, 'proposal.references[0].url'],
    ['an opinion outside the set', { references: [{ ...OTRO, opinion: 'quizas' }] }, 'proposal.references[0].opinion'],
    ['a field of more', { references: [{ ...OTRO, precio: 1 }] }, 'proposal.references[0].precio'],
    [
      'a source that is not text',
      { references: [{ ...OTRO, source: 'fotos/a.jpg' }] },
      'proposal.references[0].source',
    ],
    ['more than 20', { references: Array.from({ length: 21 }, () => OTRO) }, 'proposal.references'],
    ['references that are not a list', { references: 'https://otro.com' }, 'proposal.references'],
  ])('with %s nothing is saved, not even the rest of the proposal', async (_label, extra, field) => {
    await setup();
    const before = await fx.raw();
    const res = propose({ fields: FIELDS, ...extra });
    expect(res.status).toBe(1);
    expect(res.err).toContain(field);
    expect(await fx.raw()).toBe(before);
  });
});

describe('a proposal without references, as in US-17', () => {
  it('writes only steps.profile and prints nothing about references', async () => {
    await setup();
    const res = propose({ fields: FIELDS });
    expect(res.status).toBe(0);
    expect(res.out).not.toMatch(/references/i);
    expect(await fx.step('references')).toBeUndefined();
    expect((await fx.step('profile')).fields['business.category'].value).toBe('peluqueria');
  });

  it('names references among the keys it accepts, and keeps rejecting the others', async () => {
    await setup();
    const res = propose({ nope: 1 });
    expect(res.status).toBe(1);
    expect(res.err).toContain('proposal.nope is not a known key (allowed: fields, samples, references)');
    const help = fx.run(['--help']);
    expect(help.out).toContain('samples and references');
  });
});
