// Rules (security review of US-18, B2 and B3): a proposed address counts as quoted only at a boundary (so
// "https://good.com.evil.net/" never vouches for "https://good.com"), and the proposed address and quote must not carry
// hidden characters or look like a secret. Clients and sites are invented.
import { afterEach, describe, expect, it } from 'vitest';
import { InvalidProposalError, parseProposal } from '../src/domain/business-profile.ts';
import { quoteHoldsAddress } from '../src/domain/references.ts';
import { type Fixture, makeFixture, SLUG } from './lib/client-fixture.ts';

const SOURCES = new Set(['textos/ideas.txt']);
const hidden = String.fromCharCode(0x202e);
const ref = (over: Record<string, unknown> = {}) => ({
  url: 'https://otro.com',
  opinion: 'dislike',
  source: 'textos/ideas.txt',
  quote: 'no me gusta https://otro.com porque es lento',
  ...over,
});

describe('the address in the quote has a boundary (B2)', () => {
  it.each([
    ['no me gusta https://good.com porque es lento'],
    ['no me gusta https://good.com'],
    ['https://good.com'],
    ['mirá https://good.com. Es lindo'],
    ['mirá https://good.com, y ese otro'],
    ['mirá (https://good.com) y listo'],
    ['mirá <https://good.com> y listo'],
    ['mirá "https://good.com" y listo'],
    ["mirá 'https://good.com' y listo"],
    ['mirá https://good.com.'],
    ['mirá https://good.com\nsiguiente línea'],
    ['https://good.com.evil.net/ y también https://good.com por si acaso'],
  ])('accepts %j', (quote) => {
    expect(quoteHoldsAddress(quote, 'https://good.com')).toBe(true);
  });

  it.each([
    ['no me gusta https://good.com.evil.net/ porque es lento'],
    ['https://good.com.evil.net/'],
    ['https://good.com-evil.net/'],
    ['https://good.com/evil'],
    ['https://good.com:8080/'],
    ['https://good.com?x=1'],
    ['https://good.comx'],
    ['https://good.com@evil.net/'],
    ['no me gusta ese sitio'],
  ])('rejects %j', (quote) => {
    expect(quoteHoldsAddress(quote, 'https://good.com')).toBe(false);
  });
});

describe('the proposed address and quote are checked for hidden characters and secrets (B3)', () => {
  it.each([
    [
      'a quote with hidden characters',
      { quote: `no me gusta ${hidden}https://otro.com` },
      /\.quote has control or invisible characters/,
    ],
  ])('fails the whole proposal naming the field: %s', (_label, over, message) => {
    expect(() => parseProposal({ references: [ref(over)] }, SOURCES)).toThrow(InvalidProposalError);
    expect(() => parseProposal({ references: [ref(over)] }, SOURCES)).toThrow(message);
  });

  it('drops only the reference whose address looks like a secret, naming its index and source, never the address', () => {
    const secret = ref({
      url: 'https://a.com/?t=ghp_abcdefghijklmnop',
      quote: 'ver https://a.com/?t=ghp_abcdefghijklmnop',
    });
    const proposal = parseProposal({ fields: {}, references: [ref(), secret] }, SOURCES);
    expect(proposal.references?.map((r) => r.url)).toEqual(['https://otro.com/']);
    expect(proposal.droppedReferences).toEqual([{ index: 1, source: 'textos/ideas.txt' }]);
    expect(JSON.stringify(proposal)).not.toContain('ghp_');
  });

  it('drops only the reference whose quote looks like a secret, keeping the rest of the proposal', () => {
    const secret = ref({ quote: 'me gusta https://otro.com instagram.com/peluqueriaanaoficial2024' });
    const other = ref({ url: 'https://b.com', quote: 'me gusta https://b.com mucho' });
    const proposal = parseProposal({ fields: {}, references: [secret, other] }, SOURCES);
    expect(proposal.references?.map((r) => r.url)).toEqual(['https://b.com/']);
    expect(proposal.droppedReferences).toEqual([{ index: 0, source: 'textos/ideas.txt' }]);
    expect(JSON.stringify(proposal)).not.toContain('peluqueriaanaoficial2024');
  });

  it('still accepts an ordinary address and quote', () => {
    expect(parseProposal({ references: [ref()] }, SOURCES).references).toHaveLength(1);
  });
});

describe('profile propose and an address that looks like a secret (B3)', () => {
  let fx: Fixture;
  afterEach(async () => {
    await fx?.cleanup();
  });

  it('saves the profile and the other references, drops that one with a notice that does not echo it', async () => {
    const line = 'No me gusta https://otro.com porque es lento. Ver https://a.com/?t=ghp_abcdefghijklmnop';
    fx = await makeFixture({ 'textos/ideas.txt': { kind: 'text', content: `${line}\n` } });
    const res = fx.run(
      ['profile', SLUG, 'propose', ...fx.clients()],
      JSON.stringify({
        fields: { 'business.audience': { value: 'familias', kind: 'inferred', source: 'textos/ideas.txt' } },
        references: [
          {
            url: 'https://a.com/?t=ghp_abcdefghijklmnop',
            source: 'textos/ideas.txt',
            quote: 'Ver https://a.com/?t=ghp_abcdefghijklmnop',
          },
          {
            url: 'https://otro.com',
            opinion: 'dislike',
            source: 'textos/ideas.txt',
            quote: 'No me gusta https://otro.com porque es lento',
          },
        ],
      }),
    );
    expect(res.status).toBe(0);
    expect((await fx.step('profile')).fields['business.audience'].value).toBe('familias');
    const urls = (await fx.step('references')).items.map((item: { url: string }) => item.url);
    expect(urls).toEqual(['https://otro.com/']);
    expect(res.out).toContain(
      'Notice: references[0] (textos/ideas.txt) discarded: the address or its quote looks like a secret',
    );
    expect(res.out).not.toContain('ghp_');
    expect(await fx.raw()).not.toContain('ghp_');
  });
});

describe('profile propose and the boundary (B2)', () => {
  let fx: Fixture;
  afterEach(async () => {
    await fx?.cleanup();
  });

  it('discards https://good.com when the file only has https://good.com.evil.net/', async () => {
    const line = 'No me gusta https://good.com.evil.net/ porque es lento';
    fx = await makeFixture({ 'textos/ideas.txt': { kind: 'text', content: `${line}\n` } });
    const res = fx.run(
      ['profile', SLUG, 'propose', ...fx.clients()],
      JSON.stringify({
        references: [{ url: 'https://good.com', opinion: 'dislike', source: 'textos/ideas.txt', quote: line }],
      }),
    );
    expect(res.status).toBe(0);
    expect(res.out).toContain('references: https://good.com/ discarded: the quote does not contain the address');
    expect(await fx.step('references')).toBeUndefined();
  });
});
