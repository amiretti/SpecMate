// Rules (US-18 FR-011, FR-012; plan decision 9, D5-B): the "references" key of the proposal an agent makes. It is
// validated whole like the rest of the proposal, and merged into steps.references as found, never over a reference
// Harvi confirmed. A proposal without the key is read exactly as before.
import { describe, expect, it } from 'vitest';
import { InvalidProposalError, parseProposal } from '../src/domain/business-profile.ts';
import { emptyReferences, mergeProposedReferences, parseReferencesStep } from '../src/domain/references.ts';

const SOURCES = new Set(['textos/ideas.txt', 'marca/manual.pdf']);
const ref = (over: Record<string, unknown> = {}) => ({
  url: 'https://otro.com',
  opinion: 'dislike',
  source: 'textos/ideas.txt',
  quote: 'no me gusta https://otro.com porque es lento',
  ...over,
});

describe('parseProposal and references (D5-B)', () => {
  it('reads a proposal without references exactly as before', () => {
    const proposal = parseProposal({ fields: {} }, SOURCES);
    expect(proposal).toEqual({ fields: {} });
    expect('references' in proposal).toBe(false);
    expect(() => parseProposal({ nope: 1 }, SOURCES)).toThrow(/proposal\.nope is not a known key/);
  });

  it('accepts references with the normalized address, the literal one for the quote check, and an optional opinion', () => {
    const proposal = parseProposal(
      { references: [ref(), ref({ url: 'https://TERCERO.com/x', opinion: undefined })] },
      SOURCES,
    );
    expect(proposal.references).toEqual([
      {
        url: 'https://otro.com/',
        literal: 'https://otro.com',
        opinion: 'dislike',
        source: 'textos/ideas.txt',
        quote: 'no me gusta https://otro.com porque es lento',
      },
      {
        url: 'https://tercero.com/x',
        literal: 'https://TERCERO.com/x',
        source: 'textos/ideas.txt',
        quote: 'no me gusta https://otro.com porque es lento',
      },
    ]);
  });

  it('accepts an empty list of references', () => {
    expect(parseProposal({ references: [] }, SOURCES).references).toEqual([]);
  });

  it.each([
    ['not a list', { references: {} }, /proposal\.references must be a list/],
    [
      'more than 20',
      { references: Array.from({ length: 21 }, (_, i) => ref({ url: `https://a${i}.com/` })) },
      /proposal\.references has more than 20/,
    ],
    ['not an object', { references: ['https://a.com'] }, /proposal\.references\[0\] must be an object/],
    ['a field of more', { references: [ref({ price: 1 })] }, /proposal\.references\[0\]\.price is not a known key/],
    [
      'a javascript: address',
      { references: [ref({ url: 'javascript:alert(1)' })] },
      /proposal\.references\[0\]\.url must be http or https/,
    ],
    [
      'credentials',
      { references: [ref({ url: 'https://u:p@a.com/' })] },
      /proposal\.references\[0\]\.url must not carry credentials/,
    ],
    ['an address that is not text', { references: [ref({ url: 5 })] }, /proposal\.references\[0\]\.url must be text/],
    [
      'an opinion outside the set',
      { references: [ref({ opinion: 'meh' })] },
      /proposal\.references\[0\]\.opinion must be like or dislike/,
    ],
    [
      'a source outside the inventory kinds',
      { references: [ref({ source: 'fotos/a.jpg' })] },
      /proposal\.references\[0\]\.source "fotos\/a\.jpg" is not a text/,
    ],
    ['no quote', { references: [ref({ quote: undefined })] }, /proposal\.references\[0\]\.quote is required/],
    [
      'a quote that is too long',
      { references: [ref({ quote: 'a '.repeat(200) })] },
      /proposal\.references\[0\]\.quote is longer than 300/,
    ],
  ])('fails the whole proposal naming the field: %s', (_label, input, message) => {
    expect(() => parseProposal(input, SOURCES)).toThrow(InvalidProposalError);
    expect(() => parseProposal(input, SOURCES)).toThrow(message);
  });
});

describe('merging proposed references (FR-011)', () => {
  const proposed = (over: Record<string, unknown> = {}) => ({
    url: 'https://otro.com/',
    opinion: 'dislike' as const,
    source: 'textos/ideas.txt',
    quote: 'no me gusta https://otro.com porque es lento',
    ...over,
  });

  it('adds them as found, with source and quote, and no confirmation', () => {
    const { step, notices } = mergeProposedReferences(emptyReferences(), [proposed()]);
    expect(step.items).toEqual([{ ...proposed(), state: 'found' }]);
    expect(notices).toEqual([]);
  });

  it('updates a found one with the new proposal', () => {
    const first = mergeProposedReferences(emptyReferences(), [proposed()]).step;
    const next = mergeProposedReferences(first, [proposed({ opinion: 'like' })]).step;
    expect(next.items).toEqual([expect.objectContaining({ opinion: 'like', state: 'found' })]);
  });

  it('never changes one that Harvi confirmed, and says so', () => {
    const confirmed = parseReferencesStep({
      version: 1,
      items: [{ url: 'https://otro.com/', opinion: 'like', state: 'confirmed', confirmedBy: 'Harvi, x, 2026-11-26' }],
    });
    const { step, notices } = mergeProposedReferences(confirmed, [proposed()]);
    expect(step).toEqual(confirmed);
    expect(notices).toEqual(['references: https://otro.com/ is already confirmed, the proposal did not change it']);
  });

  it('keeps the same address once when the proposal repeats it', () => {
    const { step } = mergeProposedReferences(emptyReferences(), [proposed(), proposed({ opinion: 'like' })]);
    expect(step.items).toHaveLength(1);
    expect(step.items[0]?.opinion).toBe('like');
  });
});
