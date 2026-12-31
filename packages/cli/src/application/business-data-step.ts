// Use cases of `specmate data` (US-19, step 5): show the business data as found, inferred and missing, and record what
// Harvi gives, corrects, confirms or marks as not applicable. A value Harvi types is found until he confirms it; the
// category of step 2 decides which credentials are required. No model, no network.

import {
  type Business,
  businessGaps,
  confirmAll,
  confirmData,
  type DataField,
  geoFromText,
  type HoursEntry,
  markNotApplicable,
  parseBusinessStep,
  pickTagline,
  setData,
} from '../domain/business-data.ts';
import { parseProfileStep } from '../domain/business-profile.ts';
import { SpecmateError } from '../domain/errors.ts';
import { type InventoryDeps, resolveSite } from './inventory-client-folder.ts';

export interface DataDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  now: () => Date;
}

export interface DataResult {
  business: Business;
  /** The category confirmed or proposed in step 2, if any. */
  category: string | undefined;
  /** What keeps step 5 from closing (FR-005). */
  gaps: string[];
  file: string;
  saved: boolean;
}

export type DataChange =
  | { action: 'set'; field: DataField; value: unknown }
  | { action: 'geo'; latitude: string; longitude: string }
  | { action: 'confirm'; field: DataField }
  | { action: 'confirm-all' }
  | { action: 'na'; field: DataField }
  | { action: 'pick-tagline' }
  | { action: 'hours-add'; entry: HoursEntry }
  | { action: 'hours-clear' }
  | { action: 'profile-add'; url: string }
  | { action: 'profile-remove'; url: string };

async function load(siteDir: string, deps: DataDeps) {
  const site = await resolveSite(siteDir, deps, 'data');
  const [business, profile] = await Promise.all([
    deps.relevamiento.readStep(site, 'business').then(parseBusinessStep),
    deps.relevamiento.readStep(site, 'profile').then(parseProfileStep),
  ]);
  return { site, business, profile, category: profile.fields['business.category']?.value };
}

const result = (business: Business, category: string | undefined, file: string, saved: boolean): DataResult => ({
  business,
  category,
  gaps: businessGaps(business, category),
  file,
  saved,
});

export async function showData(request: { siteDir: string }, deps: DataDeps): Promise<DataResult> {
  const { site, business, category } = await load(request.siteDir, deps);
  return result(business, category, deps.relevamiento.file(site), false);
}

/** Applies one change of Harvi and saves `steps.business`; fails naming the field, and nothing is written. */
export async function changeData(
  request: { siteDir: string; change: DataChange },
  deps: DataDeps,
): Promise<DataResult> {
  const { site, business, profile, category } = await load(request.siteDir, deps);
  const { change } = request;
  const by = `Harvi, specmate data ${change.action}, ${deps.now().toISOString().slice(0, 10)}`;
  const list = <T>(name: 'hours' | 'profiles') => (business.fields[name]?.value ?? []) as T[];
  let next: Business;
  switch (change.action) {
    case 'set':
      next = setData(business, change.field, change.value, category);
      break;
    case 'geo':
      next = setData(business, 'geo', geoFromText(change.latitude, change.longitude));
      break;
    case 'confirm':
      next = confirmData(business, change.field, by);
      break;
    case 'confirm-all':
      next = confirmAll(business, by);
      break;
    case 'na':
      next = markNotApplicable(business, change.field, by);
      break;
    case 'pick-tagline': {
      const tone = profile.fields['tone.choice'];
      const sample = tone?.state === 'confirmed' ? profile.samples?.[tone.value as 'close'] : undefined;
      if (sample === undefined)
        throw new SpecmateError(
          'tagline: there is no sample to take; confirm the tone with specmate profile, or give one with set',
        );
      next = pickTagline(business, sample, by);
      break;
    }
    case 'hours-add':
      next = setData(business, 'hours', [...list<HoursEntry>('hours'), change.entry]);
      break;
    case 'hours-clear': {
      const { hours: _, ...fields } = business.fields;
      next = { ...business, fields };
      break;
    }
    case 'profile-add':
      next = setData(business, 'profiles', [...list<string>('profiles'), change.url]);
      break;
    case 'profile-remove': {
      // Saved URLs are normalized (`URL.href`); the one Harvi types is compared the same way.
      const target = URL.canParse(change.url) ? new URL(change.url).href : change.url;
      const kept = list<string>('profiles').filter((url) => url !== target);
      if (kept.length === list<string>('profiles').length)
        throw new SpecmateError(`profiles: ${JSON.stringify(change.url)} is not in the list`);
      if (kept.length > 0) next = setData(business, 'profiles', kept);
      else {
        const { profiles: _, ...fields } = business.fields;
        next = { ...business, fields };
      }
      break;
    }
  }
  await deps.relevamiento.writeStep(site, 'business', next);
  return result(next, category, deps.relevamiento.file(site), true);
}
