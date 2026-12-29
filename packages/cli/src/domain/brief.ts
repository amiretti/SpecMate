// The brief, built from the steps of the relevamiento (US-19 FR-008 to FR-010, D1-B). It is built only when everything
// required is confirmed, and every datum carries where it came from and who confirmed it (principle XI). What feeds the
// options and is not published stays in the steps: the category, the action, the tone, the catalog sections and the
// references. The brief is the whole publishable content: keys no step fills are not copied from the example brief,
// not even the image alt, which step 5 confirms like any other published text (security review M1).
import { type Business, businessGaps, CREDENTIAL_LABELS, credentialsFor, type DataValue } from './business-data.ts';
import { FIELD_NAMES, type Profile } from './business-profile.ts';
import { type CompositionStep, CUSTOM_TYPE, effectiveComposition } from './composition.ts';
import { type ContentStep, contentForBrief } from './content.ts';
import { isLogoResolved, type LogoStep, logoForBrief } from './logo.ts';
import type { DomainStep } from './site-domain.ts';

export interface BriefInputs {
  profile: Profile;
  business: Business;
  logo: LogoStep | undefined;
  domain: DomainStep | undefined;
  /** The texts and photos of the sections (US-25): only what is confirmed is published; the rest is not a gap. */
  content: ContentStep;
  /** The site URL step 12 gives, or what is missing to know it. */
  siteUrl: { url: string } | { gap: string };
}

/** Everything that keeps the brief from being built, by name; empty when it can be built (FR-008, AC-2). */
export function briefGaps(inputs: BriefInputs): string[] {
  const gaps: string[] = [];
  for (const name of FIELD_NAMES) {
    const field = inputs.profile.fields[name];
    if (!field) gaps.push(name);
    else if (field.state !== 'confirmed') gaps.push(`${name} (to confirm)`);
  }
  if (!isLogoResolved(inputs.logo)) gaps.push('logo');
  const category = inputs.profile.fields['business.category']?.value;
  gaps.push(...businessGaps(inputs.business, category));
  if ('gap' in inputs.siteUrl) gaps.push(inputs.siteUrl.gap);
  return gaps;
}

/** The names of the a-medida sections whose content is confirmed. */
export const customWithContent = (content: ContentStep): string[] =>
  Object.keys(content.custom).filter((name) => content.custom[name]?.state === 'confirmed');

/**
 * Confirmed a-medida content whose section is not confirmed in the composition: the site's build fails on it, so it
 * stops the brief (US-25 FR-008). Apart from `briefGaps`, which also stops `compose`, the command that solves this.
 */
export function customGaps(content: ContentStep, composition: CompositionStep): string[] {
  const sections = effectiveComposition(composition)
    .filter((entry) => entry.type === CUSTOM_TYPE)
    .map((entry) => entry.variant);
  return customWithContent(content)
    .filter((name) => !sections.includes(name))
    .map(
      (name) =>
        `custom.${name} (its section ${[CUSTOM_TYPE, name].join('/')} is not confirmed in the composition: confirm it with specmate compose, or remove the content)`,
    );
}

type Sourced = { source: string; confirmedBy: string };
const provenance = (field: DataValue): Sourced => ({
  source: field.source ?? 'Harvi',
  confirmedBy: field.confirmedBy as string,
});

/** The brief as the site schema reads it (spec 008). Call it only when `briefGaps` is empty. */
export function buildBrief(inputs: BriefInputs): Record<string, unknown> {
  if (briefGaps(inputs).length > 0) throw new Error('buildBrief needs every gap closed first');
  const fields = inputs.business.fields as Record<string, DataValue | undefined>;
  const confirmed = (name: string) => {
    const field = fields[name];
    return field?.state === 'confirmed' && field.value !== null ? field : undefined;
  };
  const text = (name: string) => {
    const field = confirmed(name) as DataValue;
    return { text: field.value as string, ...provenance(field) };
  };
  const domain = inputs.domain as DomainStep;
  const brief: Record<string, unknown> = {
    site: {
      url: (inputs.siteUrl as { url: string }).url,
      source: domain.kind === 'own' ? 'steps.domain: own domain' : 'steps.domain: Workers URL',
      confirmedBy: domain.confirmedBy,
    },
    name: text('name'),
    tagline: text('tagline'),
    about: text('about'),
  };
  const contact: Record<string, unknown> = {};
  for (const channel of ['phone', 'whatsapp'] as const) {
    const field = confirmed(channel);
    if (field) contact[channel] = { ...(field.value as object), ...provenance(field) };
  }
  const email = confirmed('email');
  if (email) contact.email = { address: email.value, ...provenance(email) };
  brief.contact = contact;
  const hours = confirmed('hours');
  if (hours) brief.hours = (hours.value as object[]).map((entry) => ({ ...entry, ...provenance(hours) }));
  const address = confirmed('address');
  if (address) brief.address = { ...(address.value as object), ...provenance(address) };
  const area = confirmed('areaServed');
  if (area) brief.areaServed = [{ name: area.value, ...provenance(area) }];
  const maps = confirmed('mapsUrl');
  if (maps) brief.mapsUrl = { url: maps.value, ...provenance(maps) };
  const profiles = confirmed('profiles');
  if (profiles) brief.profiles = (profiles.value as string[]).map((url) => ({ url, ...provenance(profiles) }));
  // Only the credentials the confirmed category requires: one left from an earlier category is not published (B1).
  const required = credentialsFor(inputs.profile.fields['business.category']?.value);
  const credentials = Object.keys(fields)
    .filter((name) => name.startsWith('credential:') && required.includes(name.slice('credential:'.length)))
    .flatMap((name) => {
      const field = confirmed(name);
      const label = CREDENTIAL_LABELS[name.slice('credential:'.length)];
      return field && label ? [{ label, value: field.value, ...provenance(field) }] : [];
    });
  if (credentials.length > 0) brief.credentials = credentials;
  const logo = inputs.logo ? logoForBrief(inputs.logo) : undefined;
  if (logo) brief.logo = logo;
  // The alt is published, so it carries its provenance like any other datum (US-22 FR-009).
  const alt = confirmed('imageAlt') as DataValue;
  brief.image = { alt: alt.value, ...provenance(alt) };
  brief.allowedOrigins = [];
  // Team, gallery, prices, testimonials, free and a-medida sections: only the confirmed ones (US-25 FR-007).
  return { ...brief, ...contentForBrief(inputs.content) };
}
