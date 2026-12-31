// Use cases of `specmate compose` (US-25 FR-001 to FR-003, ADR-0032 points 1, 3 and 5; contracts/cli.md): the base
// composition from the table, the agent's variant changes (stdin, validated whole), and Harvi's confirmations and
// adjustments, saved in steps.composition. Only `confirm` writes composition.json, from the base and what is confirmed.
// Which sections have data comes from the brief the steps give now, built in memory and read with the site's own
// schema (plan decision 4); no model is called (ADR-0041).
import { briefGaps, buildBrief, customWithContent } from '../domain/brief.ts';
import { parseProfileStep } from '../domain/business-profile.ts';
import {
  type BaseComposition,
  baseComposition,
  type CompositionEntry,
  type CompositionStep,
  compositionFile,
  confirmChanges,
  drawingFor,
  effectiveComposition,
  orderComposition,
  parseCompositionStep,
  proposeChanges,
  removeFromComposition,
  requireData,
  requireFiles,
  type Suggestion,
  sectionName,
  setVariant,
  suggestions,
  type VariantChange,
  withBase,
} from '../domain/composition.ts';
import { SpecmateError } from '../domain/errors.ts';
import { pickVariants } from '../domain/scenes.ts';
import { parseSectionsStep, type SectionType } from '../domain/sections.ts';
import { briefInputs } from './brief-step.ts';
import { type InventoryDeps, resolveSite } from './inventory-client-folder.ts';
import type { SiteComposition } from './ports.ts';

export interface ComposeDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  siteComposition: SiteComposition;
  now: () => Date;
}

export interface ComposeResult {
  /** The composition as it would be written now, in order. */
  entries: CompositionEntry[];
  /** Changes proposed by the agent and not confirmed yet. */
  proposed: VariantChange[];
  /** What the table would pick today for a section Harvi chose before: her choice stays, and is not hidden. */
  suggested: Suggestion[];
  /** Confirmed sections left out for lack of confirmed data. */
  missing: SectionType[];
  /**
   * The sections of the base changed: the order and the changes of a section that left are dropped. When `saved` is
   * false (show) nothing was dropped yet: the next command that saves does it.
   */
  reset: boolean;
  /** relevamiento.json, and composition.json when it was written. */
  file: string;
  saved: boolean;
  written?: string;
}

export type ComposeRequest = { siteDir: string; slug: string; subdomain: string | undefined } & (
  | { action: 'show' }
  | { action: 'propose'; proposalText: string }
  | { action: 'set'; type: string; variant: string }
  | { action: 'order'; types: readonly string[] }
  | { action: 'remove'; type: string }
  | { action: 'confirm'; target: string }
);

/** The base of the table, the saved step brought up to it, and what the site's library and brief allow. */
async function load(site: string, request: ComposeRequest, deps: ComposeDeps) {
  const inputs = await briefInputs(site, request.slug, request.subdomain, deps);
  const gaps = briefGaps(inputs);
  if (gaps.length > 0)
    throw new SpecmateError(`the brief is not ready, so the sections with data are unknown: ${gaps.join(', ')}`);
  const brief = buildBrief(inputs);
  const withData = new Set(await deps.siteComposition.typesWithData(site, { $schemaVersion: 1, brief }));
  const hasData = (type: SectionType) => withData.has(type);
  const [sections, profile, saved, variants, drawings] = await Promise.all([
    deps.relevamiento.readStep(site, 'sections').then(parseSectionsStep),
    deps.relevamiento.readStep(site, 'profile').then(parseProfileStep),
    deps.relevamiento.readStep(site, 'composition').then(parseCompositionStep),
    deps.siteComposition.variants(site),
    deps.siteComposition.drawings(site),
  ]);
  const action = profile.fields['goal.action'];
  const types = sections.sections.map((s) => s.type);
  const base: BaseComposition = baseComposition(
    types,
    action?.state === 'confirmed' ? (action.value as Parameters<typeof baseComposition>[1]) : undefined,
    hasData,
    pickVariants(brief, types.filter(hasData), variants),
  );
  const { step, reset } = withBase(saved, base);
  const withContent = customWithContent(inputs.content);
  return {
    step,
    reset,
    missing: base.missing,
    variants,
    drawing: drawingFor(profile.fields['business.category']?.value, drawings),
    hasData,
    hasContent: (name: string) => withContent.includes(name),
  };
}

/** Two sections in a row that move with the scroll would fail the build: said now, by the site's own rule (US-27 FR-007). */
async function requireStill(site: string, entries: readonly CompositionEntry[], deps: ComposeDeps): Promise<void> {
  const problem = await deps.siteComposition.scrollProblem(
    site,
    entries.map((entry) => [entry.type, entry.variant].join('/')),
  );
  if (problem !== undefined) throw new SpecmateError(`compose: ${problem}`);
}

function parseProposal(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new SpecmateError(`the proposal is not valid JSON: ${(error as Error).message}`);
  }
}

export async function compose(request: ComposeRequest, deps: ComposeDeps): Promise<ComposeResult> {
  const site = await resolveSite(request.siteDir, deps, 'compose');
  const { step, reset, missing, variants, drawing, hasData, hasContent } = await load(site, request, deps);
  const by = `Harvi, specmate compose ${request.action}, ${deps.now().toISOString().slice(0, 10)}`;
  let next: CompositionStep = step;
  let written: string | undefined;
  switch (request.action) {
    case 'show':
      break;
    case 'propose':
      next = proposeChanges(step, parseProposal(request.proposalText), variants);
      break;
    case 'set':
      next = setVariant(step, request.type, request.variant, variants, by);
      break;
    case 'order':
      next = orderComposition(step, request.types);
      break;
    case 'remove':
      next = removeFromComposition(step, request.type);
      break;
    case 'confirm': {
      const pending = step.changes.some(
        (c) => c.state === 'found' && (request.target === 'all' || sectionName(c) === request.target),
      );
      if (pending || request.target !== 'all') next = confirmChanges(step, request.target, by);
      requireData(effectiveComposition(next), hasData, hasContent);
      requireFiles(effectiveComposition(next), variants);
      await requireStill(site, effectiveComposition(next), deps);
      break;
    }
  }
  // composition.json first: when it cannot be written, the step is not saved either, so confirm is all or nothing.
  if (request.action === 'confirm') {
    await deps.siteComposition.write(site, compositionFile(effectiveComposition(next), drawing));
    written = deps.siteComposition.file(site);
  }
  const saved = request.action !== 'show';
  if (saved) {
    try {
      await deps.relevamiento.writeStep(site, 'composition', next);
    } catch (error) {
      if (written === undefined) throw error;
      // The build already reads the new composition.json: say so, and how to bring the step in line with it.
      throw new SpecmateError(
        `${written} was written, but steps.composition could not be saved (${(error as Error).message}): run specmate compose confirm again`,
      );
    }
  }
  return {
    entries: effectiveComposition(next),
    proposed: next.changes.filter((c) => c.state === 'found'),
    suggested: suggestions(next),
    missing,
    reset,
    file: deps.relevamiento.file(site),
    saved,
    ...(written ? { written } : {}),
  };
}
