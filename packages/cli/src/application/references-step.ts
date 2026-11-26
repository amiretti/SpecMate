// Use cases of `specmate references` (US-18, ADR-0031 step 10): show the references and record what Harvi adds, removes
// or confirms in steps.references. They are optional, so an empty list is not a lack. No address is ever visited and no
// model is called: an address is text that is validated and saved.
import {
  addReference,
  confirmReference,
  parseReferencesStep,
  type ReferencesStep,
  removeReference,
} from '../domain/references.ts';
import { type InventoryDeps, resolveSite } from './inventory-client-folder.ts';

export interface ReferencesDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  now: () => Date;
}

export interface ReferencesResult {
  step: ReferencesStep;
  /** relevamiento.json that holds steps.references. */
  file: string;
  /** Whether this run wrote steps.references. */
  saved: boolean;
}

export async function showReferences(request: { siteDir: string }, deps: ReferencesDeps): Promise<ReferencesResult> {
  const siteDir = await resolveSite(request.siteDir, deps, 'references');
  const step = parseReferencesStep(await deps.relevamiento.readStep(siteDir, 'references'));
  return { step, file: deps.relevamiento.file(siteDir), saved: false };
}

export type ReferencesChangeRequest = { siteDir: string } & (
  | { action: 'add'; url: string; opinion: string; note?: string }
  | { action: 'remove'; url: string }
  | { action: 'confirm'; url: string }
);

/** Harvi adds, removes or confirms one reference; the date comes from `deps.now` so a test fixes it. */
export async function changeReferences(
  request: ReferencesChangeRequest,
  deps: ReferencesDeps,
): Promise<ReferencesResult> {
  const siteDir = await resolveSite(request.siteDir, deps, 'references');
  const step = parseReferencesStep(await deps.relevamiento.readStep(siteDir, 'references'));
  const by = `Harvi, specmate references ${request.action}, ${deps.now().toISOString().slice(0, 10)}`;
  const next =
    request.action === 'add'
      ? addReference(step, request.url, request.opinion, request.note, by)
      : request.action === 'remove'
        ? removeReference(step, request.url)
        : confirmReference(step, request.url, by);
  await deps.relevamiento.writeStep(siteDir, 'references', next);
  return { step: next, file: deps.relevamiento.file(siteDir), saved: true };
}
