// The brief, built from the steps of the relevamiento (US-19 FR-008 to FR-010, D1-B). It is built only when everything
// required is confirmed, and every datum carries where it came from and who confirmed it (principle XI). What feeds the
// options and is not published stays in the steps: the category, the audience, the tone, the catalog sections and the
// references; the differentiator and the action are published since US-27. The brief is the whole publishable content: keys no step fills are not copied from the example brief,
// not even the hero image: it is the cover Harvi confirmed in steps.content, or none (US-25 T015).
import { type Business, businessGaps, CREDENTIAL_LABELS, credentialsFor, type DataValue } from './business-data.ts';
import { FIELD_NAMES, type FieldName, type FieldValue, type Profile } from './business-profile.ts';
import { CUSTOM_TYPE } from './composition.ts';
import { type ContentStep, contentForBrief } from './content.ts';
import { isLogoResolved, type LogoStep, logoForBrief } from './logo.ts';
import { type MapStep, mapGaps } from './map.ts';
import type { DomainStep } from './site-domain.ts';

export interface BriefInputs {
  profile: Profile;
  business: Business;
  logo: LogoStep | undefined;
  domain: DomainStep | undefined;
  /** The texts and photos of the sections (US-25): only what is confirmed is published; the rest is not a gap. */
  content: ContentStep;
  /** The map of the location section (ADR-0043), if there is one. */
  map?: MapStep | undefined;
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
  gaps.push(...mapGaps(inputs.map, inputs.business));
  if ('gap' in inputs.siteUrl) gaps.push(inputs.siteUrl.gap);
  return gaps;
}

/** The names of the a-medida sections whose content is confirmed. */
export const customWithContent = (content: ContentStep): string[] =>
  Object.keys(content.custom).filter((name) => content.custom[name]?.state === 'confirmed');

/**
 * Confirmed a-medida content whose section is not in composition.json, `sections`: the site's build fails on it, so it
 * stops the brief (US-25 FR-008). Apart from `briefGaps`, which also stops `compose`, the command that solves this.
 */
export function customGaps(content: ContentStep, sections: readonly string[]): string[] {
  return customWithContent(content)
    .filter((name) => !sections.includes(name))
    .map(
      (name) =>
        `custom.${name} (${[CUSTOM_TYPE, name].join('/')} is not in composition.json: add it with specmate compose and run compose confirm, or remove the content)`,
    );
}

type Sourced = { source: string; confirmedBy: string };
const provenance = (field: Pick<DataValue, 'source' | 'confirmedBy'>): Sourced => ({
  source: field.source === 'table' ? 'tabla de rubros' : (field.source ?? 'Harvi'),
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
  const own = (name: FieldName) => inputs.profile.fields[name] as FieldValue;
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
    // US-27: the only two fields of the profile that are published; both confirmed, or briefGaps would have stopped it.
    differentiator: { text: own('business.differentiator').value, ...provenance(own('business.differentiator')) },
    action: { value: own('goal.action').value, ...provenance(own('goal.action')) },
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
  const geo = confirmed('geo');
  if (geo) brief.geo = { ...(geo.value as object), ...provenance(geo) };
  // Confirmed, of these coordinates and with its address and geo: briefGaps would have stopped it.
  // The hash goes with it: the build refuses other bytes than the ones Harvi confirmed.
  if (inputs.map) {
    const { file, sha256 } = inputs.map;
    brief.map = { file, sha256, ...provenance({ ...inputs.map, source: 'OpenStreetMap' }) };
  }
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
  const logo = logoForBrief(inputs.logo);
  if (logo) brief.logo = logo;
  brief.allowedOrigins = [];
  // The cover, team, gallery, prices, testimonials, free and a-medida sections: only the confirmed ones (US-25 FR-007).
  return { ...brief, ...contentForBrief(inputs.content) };
}
