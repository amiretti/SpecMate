// Rule (US-22 FR-007, plan decision 7): every text the CLI writes into the brief fits the template's limit
// (TEXT_LIMITS in templates/site/src/lib/site.ts), so `specmate data` rejects at load time what the build would reject
// later. The CLI counts code points and the template graphemes; a grapheme holds one or more code points, so a CLI cap
// at or under the template's is enough. The template travels to each client repo, which has no CLI, so the check lives
// here, where both exist.
import { describe, expect, it } from 'vitest';
import { ACTIONS as SITE_ACTIONS, TEXT_LIMITS } from '../../../templates/site/src/lib/site.ts';
import { BUSINESS_TEXT_MAX, emptyBusiness, setData } from '../src/domain/business-data.ts';
import { ACTIONS as CLI_ACTIONS, TEXT_MAX } from '../src/domain/business-profile.ts';
import { CONTENT_TEXT_MAX } from '../src/domain/content.ts';

/** Each CLI cap and the template limit of the brief text it becomes. */
const PAIRS = {
  name: 'name',
  tagline: 'tagline',
  about: 'about',
  areaServed: 'areaServed',
  credential: 'credentialValue',
  hoursLabel: 'hoursLabel',
  street: 'street',
  locality: 'locality',
  region: 'region',
  postalCode: 'postalCode',
  country: 'country',
  phoneDisplay: 'phoneDisplay',
} as const satisfies Record<keyof typeof BUSINESS_TEXT_MAX, keyof typeof TEXT_LIMITS>;

/** Each cap of `content propose` (US-25) and the template limit of the brief text it becomes. */
const CONTENT_PAIRS = {
  sectionTitle: 'sectionTitle',
  sectionText: 'sectionBody',
  sectionItem: 'sectionItem',
  teamName: 'teamName',
  teamRole: 'teamRole',
  teamBio: 'teamBio',
  priceConcept: 'priceConcept',
  price: 'price',
  priceDetail: 'priceDetail',
  testimonialText: 'testimonialText',
  authorGiven: 'authorGiven',
  authorFamily: 'authorFamily',
  testimonialContext: 'testimonialContext',
  photoAlt: 'photoAlt',
  galleryCaption: 'galleryCaption',
} as const satisfies Record<keyof typeof CONTENT_TEXT_MAX, keyof typeof TEXT_LIMITS>;

describe('text limits of content propose and the brief schema (US-25)', () => {
  it('every content cap is at or under the template limit of its brief text', () => {
    for (const [cli, template] of Object.entries(CONTENT_PAIRS) as [
      keyof typeof CONTENT_PAIRS,
      keyof typeof TEXT_LIMITS,
    ][]) {
      expect(CONTENT_TEXT_MAX[cli], `${cli} vs TEXT_LIMITS.${template}`).toBeLessThanOrEqual(TEXT_LIMITS[template]);
    }
  });

  it('every content cap has its pair', () => {
    expect(Object.keys(CONTENT_TEXT_MAX).sort()).toEqual(Object.keys(CONTENT_PAIRS).sort());
  });
});

describe('text limits of the CLI and the brief schema', () => {
  it('every CLI cap is at or under the template limit of its brief text', () => {
    for (const [cli, template] of Object.entries(PAIRS) as [keyof typeof PAIRS, keyof typeof TEXT_LIMITS][]) {
      expect(BUSINESS_TEXT_MAX[cli], `${cli} vs TEXT_LIMITS.${template}`).toBeLessThanOrEqual(TEXT_LIMITS[template]);
    }
  });

  it('the differentiator of the profile fits its brief text (US-27)', () => {
    expect(TEXT_MAX).toBeLessThanOrEqual(TEXT_LIMITS.differentiator);
  });

  it('every action of the profile is one the site knows (US-27)', () => {
    expect([...CLI_ACTIONS].sort()).toEqual([...SITE_ACTIONS].sort());
  });

  it('every CLI cap has its pair', () => {
    expect(Object.keys(BUSINESS_TEXT_MAX).sort()).toEqual(Object.keys(PAIRS).sort());
  });

  it.each([
    ['tagline', 120],
    ['areaServed', 80],
  ] as const)('data set %s takes %i characters and rejects one more', (field, max) => {
    // Prose, not a run of one letter: that would look like a secret and be rejected for another reason.
    const prose = (n: number) => `${'Foto de la vidriera, '.repeat(20).slice(0, n - 1)}.`;
    expect(() => setData(emptyBusiness(), field, prose(max))).not.toThrow();
    expect(() => setData(emptyBusiness(), field, prose(max + 1))).toThrow(`longer than ${max} characters`);
  });

  it('a phone display takes 30 characters and rejects one more', () => {
    const display = (n: number) => `+543515550100${'.'.repeat(n - 13)}`;
    expect(() => setData(emptyBusiness(), 'phone', { display: display(30), e164: '+543515550100' })).not.toThrow();
    expect(() => setData(emptyBusiness(), 'phone', { display: display(31), e164: '+543515550100' })).toThrow(
      'longer than 30 characters',
    );
  });
});
