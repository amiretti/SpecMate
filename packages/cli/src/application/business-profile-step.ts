// Use cases of `specmate profile` (US-17, ADR-0041): show steps 2 to 4, take the proposal an agent made, and record what
// Harvi confirms, corrects or delegates. No model is called here: the proposal arrives as text and is validated whole
// before anything is saved, and the quote of each found value is checked against the client's file (principle V).
import {
  type BusinessCandidate,
  type DataField,
  mergeProposedBusiness,
  parseBusinessStep,
  parseProposedBusiness,
  quoteHoldsValue,
} from '../domain/business-data.ts';
import {
  type Candidate,
  confirmField,
  type FieldName,
  InvalidProposalError,
  mergeProposal,
  type Profile,
  type ProposedField,
  parseProfileStep,
  parseProposal,
  pickField,
  setField,
} from '../domain/business-profile.ts';
import { SpecmateError } from '../domain/errors.ts';
import { extension, filesOfKind } from '../domain/inventory.ts';
import { MAX_QUOTE, quoteIn } from '../domain/quote.ts';
import {
  type DroppedReference,
  mergeProposedReferences,
  type ProposedReference,
  parseReferencesStep,
  quoteHoldsAddress,
  type ReferencesStep,
} from '../domain/references.ts';
import { type InventoryDeps, resolveClientAndSite, resolveSite } from './inventory-client-folder.ts';

export interface ProfileDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  now: () => Date;
}

export interface ProfileResult {
  profile: Profile;
  /** What Harvi should know: a quote that was not found, a field that did not change, a suggestion that is now another. */
  notices: string[];
  /** relevamiento.json that holds steps.profile. */
  file: string;
  /** Whether this run wrote steps.profile. */
  saved: boolean;
}

/** The text of a client file is read whole only up to this size, and only for these extensions (plan decision 4). */
const QUOTE_FILE_BYTES = 1_000_000;
const READABLE_AS_TEXT = new Set(['txt', 'md']);
/** The kinds of file a datum may come from (FR-003). */
const SOURCE_KINDS = ['text', 'brand-manual', 'prices'] as const;

export interface ShowRequest {
  siteDir: string;
  /** When given, the clients root and folder are checked as the other commands check them. */
  client?: { clientsRoot: string; clientDir: string };
}

export async function showProfile(request: ShowRequest, deps: ProfileDeps): Promise<ProfileResult> {
  const siteDir = request.client
    ? (await resolveClientAndSite({ ...request.client, siteDir: request.siteDir }, deps, 'profile')).siteDir
    : await resolveSite(request.siteDir, deps, 'profile');
  const profile = parseProfileStep(await deps.relevamiento.readStep(siteDir, 'profile'));
  return { profile, notices: [], file: deps.relevamiento.file(siteDir), saved: false };
}

const decoder = new TextDecoder('utf-8', { fatal: false });

/** Why a quote cannot be verified in a file of the client, or undefined when it is there (plan decision 4). */
async function quoteProblem(
  source: string,
  quote: string,
  folder: InventoryDeps['folder'],
  clientDir: string,
): Promise<string | undefined> {
  if (!READABLE_AS_TEXT.has(extension(source))) return `${source} cannot be read as text`;
  try {
    const { bytes } = await folder.readFile(clientDir, source, QUOTE_FILE_BYTES);
    return quoteIn(decoder.decode(bytes), quote) ? undefined : `the quote is not in ${source}`;
  } catch (error) {
    return error instanceof SpecmateError ? error.message : `${source} could not be read`;
  }
}

/** The datum as it will be saved: found only when the quote is in a text file of the client, inferred otherwise. */
async function verified(
  name: string,
  field: Pick<ProposedField, 'kind' | 'source' | 'quote'> & { value: string },
  folder: InventoryDeps['folder'],
  clientDir: string,
): Promise<{ candidate: Candidate; notice?: string }> {
  const { value, source, quote } = field;
  if (field.kind === 'inferred' || quote === undefined) return { candidate: { value, state: 'inferred', source } };
  const reason = await quoteProblem(source, quote, folder, clientDir);
  if (reason === undefined) return { candidate: { value, state: 'found', source, quote } };
  return { candidate: { value, state: 'inferred', source }, notice: `${name}: ${reason}; saved as inferred` };
}

/**
 * The references of a proposal that can be kept: the quote must hold the address literally and be in the file. One that
 * cannot is discarded with a notice, never kept as inferred: an address that is not in the text was invented (D5-B).
 */
async function verifiedReferences(
  proposed: readonly ProposedReference[],
  folder: InventoryDeps['folder'],
  clientDir: string,
): Promise<{ kept: ProposedReference[]; notices: string[] }> {
  const kept: ProposedReference[] = [];
  const notices: string[] = [];
  for (const reference of proposed) {
    const reason = quoteHoldsAddress(reference.quote, reference.literal)
      ? await quoteProblem(reference.source, reference.quote, folder, clientDir)
      : 'the quote does not contain the address';
    if (reason === undefined) kept.push(reference);
    else notices.push(`references: ${reference.url} discarded: ${reason}`);
  }
  return { kept, notices };
}

export interface ProposeRequest {
  clientsRoot: string;
  clientDir: string;
  siteDir: string;
  /** What the agent printed, as it came. */
  proposalText: string;
}

export async function proposeProfile(request: ProposeRequest, deps: ProfileDeps): Promise<ProfileResult> {
  const { folder, relevamiento } = deps;
  const { clientDir, siteDir } = await resolveClientAndSite(request, deps, 'profile');
  const file = relevamiento.file(siteDir);
  const inventory = await relevamiento.readStep(siteDir, 'inventory');
  if (inventory === undefined) throw new SpecmateError(`no inventory in ${file}: run specmate inventory first`);
  const sources = new Set(SOURCE_KINDS.flatMap((kind) => filesOfKind(inventory, kind)));
  let given: unknown;
  try {
    given = JSON.parse(request.proposalText);
  } catch (error) {
    throw new SpecmateError(`the proposal is not valid JSON: ${(error as Error).message}`);
  }
  const proposal = parseProposal(given, sources);
  const proposedBusiness =
    proposal.business === undefined
      ? undefined
      : parseProposedBusiness(
          proposal.business,
          sources,
          MAX_QUOTE,
          (at, problem) => new InvalidProposalError(`proposal${at} ${problem}`),
        );
  const saved = parseProfileStep(await relevamiento.readStep(siteDir, 'profile'));
  const candidates: Partial<Record<FieldName, Candidate>> = {};
  const notices: string[] = [];
  for (const [name, field] of Object.entries(proposal.fields) as [FieldName, ProposedField][]) {
    const checked = await verified(name, field, folder, clientDir);
    candidates[name] = checked.candidate;
    if (checked.notice) notices.push(checked.notice);
  }
  const merged = mergeProposal(saved, candidates, proposal.samples);
  const references = await proposedReferences(
    proposal.references,
    proposal.droppedReferences,
    siteDir,
    clientDir,
    deps,
  );
  const business = proposedBusiness ? await businessFrom(proposedBusiness, siteDir, clientDir, deps) : undefined;
  await relevamiento.writeSteps(siteDir, {
    profile: merged.profile,
    ...(references.step ? { references: references.step } : {}),
    ...(business ? { business: business.step } : {}),
  });
  return {
    profile: merged.profile,
    notices: [...notices, ...merged.notices, ...references.notices, ...(business?.notices ?? [])],
    file,
    saved: true,
  };
}

/** Step 5 as proposed, each quote verified, merged into what is saved without touching a confirmed value (FR-003). */
async function businessFrom(
  proposed: ReturnType<typeof parseProposedBusiness>,
  siteDir: string,
  clientDir: string,
  deps: ProfileDeps,
) {
  const candidates: Partial<Record<DataField, BusinessCandidate>> = {};
  const notices: string[] = [];
  for (const [name, field] of Object.entries(proposed) as [DataField, NonNullable<(typeof proposed)[DataField]>][]) {
    if (field.kind === 'found' && field.quote !== undefined && !quoteHoldsValue(name, field.value, field.quote)) {
      candidates[name] = { value: field.value, state: 'inferred', source: field.source };
      notices.push(`${name}: the quote does not contain the value; saved as inferred`);
      continue;
    }
    const checked = await verified(name, { ...field, value: '' }, deps.folder, clientDir);
    const { state, source, quote } = checked.candidate;
    candidates[name] = {
      value: field.value,
      state,
      source: source ?? field.source,
      ...(quote === undefined ? {} : { quote }),
    };
    if (checked.notice) notices.push(checked.notice);
  }
  const saved = parseBusinessStep(await deps.relevamiento.readStep(siteDir, 'business'));
  const merged = mergeProposedBusiness(saved, candidates);
  return { step: merged.business, notices: [...notices, ...merged.notices] };
}

/** The step of references to write with the profile, when the proposal changes it (plan decision 9). */
async function proposedReferences(
  proposed: readonly ProposedReference[] | undefined,
  dropped: readonly DroppedReference[] | undefined,
  siteDir: string,
  clientDir: string,
  deps: ProfileDeps,
): Promise<{ step?: ReferencesStep; notices: string[] }> {
  const droppedNotices = (dropped ?? []).map(
    ({ index, source }) => `references[${index}] (${source}) discarded: the address or its quote looks like a secret`,
  );
  if (!proposed || proposed.length === 0) return { notices: droppedNotices };
  const checked = await verifiedReferences(proposed, deps.folder, clientDir);
  const saved = parseReferencesStep(await deps.relevamiento.readStep(siteDir, 'references'));
  const merged = mergeProposedReferences(saved, checked.kept);
  const notices = [
    ...droppedNotices,
    ...checked.notices,
    ...merged.applied.map(
      ({ url, opinion }) => `references: ${url} proposed as found${opinion ? ` (${opinion})` : ''}`,
    ),
    ...merged.notices,
  ];
  return merged.applied.length > 0 ? { step: merged.step, notices } : { notices };
}

export interface ChangeRequest {
  siteDir: string;
  action: 'set' | 'confirm' | 'pick';
  field: FieldName;
  /** Only for `set`. */
  value?: string;
}

/** Harvi confirms, corrects or delegates one field; the date comes from `deps.now` so a test fixes it. */
export async function changeProfile(request: ChangeRequest, deps: ProfileDeps): Promise<ProfileResult> {
  const siteDir = await resolveSite(request.siteDir, deps, 'profile');
  const profile = parseProfileStep(await deps.relevamiento.readStep(siteDir, 'profile'));
  const by = `Harvi, specmate profile ${request.action}, ${deps.now().toISOString().slice(0, 10)}`;
  const change =
    request.action === 'set'
      ? setField(profile, request.field, request.value ?? '', by)
      : request.action === 'confirm'
        ? confirmField(profile, request.field, by)
        : pickField(profile, request.field, by);
  await deps.relevamiento.writeStep(siteDir, 'profile', change.profile);
  return { profile: change.profile, notices: change.notices, file: deps.relevamiento.file(siteDir), saved: true };
}
