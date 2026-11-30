// Use cases of `specmate sections` (US-18, ADR-0031 step 6): show the suggestion of the category with what the inventory
// holds and lacks, and record what Harvi confirms, removes, orders or delegates in steps.sections. The tables decide;
// no model is called and no content is invented (ADR-0041, principle XI).
import { parseProfileStep } from '../domain/business-profile.ts';
import { SpecmateError } from '../domain/errors.ts';
import {
  confirmSections,
  orderSections,
  parseSectionsStep,
  pickSections,
  removeSection,
  type SectionsStep,
  type SectionsView,
  viewSections,
} from '../domain/sections.ts';
import { type InventoryDeps, resolveClientAndSite, resolveSite } from './inventory-client-folder.ts';

export interface SectionsDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  now: () => Date;
}

export interface SectionsResult extends SectionsView {
  /** relevamiento.json that holds steps.sections. */
  file: string;
  /** Whether this run wrote steps.sections. */
  saved: boolean;
}

export interface SectionsShowRequest {
  siteDir: string;
  /** When given, the clients root and folder are checked as the other commands check them. */
  client?: { clientsRoot: string; clientDir: string };
}

/** The inventory, the confirmed category and the saved step of a site. */
async function load(siteDir: string, deps: SectionsDeps) {
  const { relevamiento } = deps;
  const inventory = await relevamiento.readStep(siteDir, 'inventory');
  if (inventory === undefined)
    throw new SpecmateError(`no inventory in ${relevamiento.file(siteDir)}: run specmate inventory first`);
  const field = parseProfileStep(await relevamiento.readStep(siteDir, 'profile')).fields['business.category'];
  const category = field?.state === 'confirmed' ? field.value : undefined;
  const step = parseSectionsStep(await relevamiento.readStep(siteDir, 'sections'));
  return { inventory, category, step };
}

export async function showSections(request: SectionsShowRequest, deps: SectionsDeps): Promise<SectionsResult> {
  const siteDir = request.client
    ? (await resolveClientAndSite({ ...request.client, siteDir: request.siteDir }, deps, 'sections')).siteDir
    : await resolveSite(request.siteDir, deps, 'sections');
  const { inventory, category, step } = await load(siteDir, deps);
  return { ...viewSections(step, category, inventory), file: deps.relevamiento.file(siteDir), saved: false };
}

export type SectionsChangeRequest = { siteDir: string } & (
  | { action: 'confirm'; types: readonly string[] }
  | { action: 'remove'; type: string }
  | { action: 'order'; types: readonly string[] }
  | { action: 'pick' }
);

/** Harvi confirms, removes, orders or delegates; the date comes from `deps.now` so a test fixes it. */
export async function changeSections(request: SectionsChangeRequest, deps: SectionsDeps): Promise<SectionsResult> {
  const siteDir = await resolveSite(request.siteDir, deps, 'sections');
  const { inventory, category, step } = await load(siteDir, deps);
  const by = `Harvi, specmate sections ${request.action}, ${deps.now().toISOString().slice(0, 10)}`;
  let next: SectionsStep;
  switch (request.action) {
    case 'confirm':
      next = confirmSections(step, request.types, inventory, category, by);
      break;
    case 'remove':
      next = removeSection(step, request.type);
      break;
    case 'order':
      next = orderSections(step, request.types);
      break;
    case 'pick':
      next = pickSections(step, category, inventory, by);
      break;
  }
  await deps.relevamiento.writeStep(siteDir, 'sections', next);
  return { ...viewSections(next, category, inventory), file: deps.relevamiento.file(siteDir), saved: true };
}
