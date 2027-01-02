// Ports of the use cases (ADR-0034): everything external enters through these. Paths are opaque strings here;
// only infrastructure builds them with node:path.

import type { Converted, DocumentKind } from '../domain/documents.ts';

/** The folder where a client repo is assembled and then published. */
export interface RepoWorkspace {
  exists(dir: string): Promise<boolean>;
  /** Creates an empty staging dir next to `target` (same parent, so publishing is a rename) and returns its path. */
  createStaging(target: string): Promise<string>;
  /** Copies exactly `files` (paths relative to `from`, separated by "/") from `from` into `to`; refuses any entry that
   * is not a regular file (a symlink, a submodule). */
  copyTemplate(from: string, to: string, files: readonly string[]): Promise<void>;
  /** Sets the root `name` of `package.json` and `package-lock.json` in `dir`. */
  renamePackage(dir: string, name: string): Promise<void>;
  /** Moves `staging` to `target`; fails with TargetExistsError if `target` appeared meanwhile. */
  publish(staging: string, target: string): Promise<void>;
  /** Removes `dir` and everything in it. */
  discard(dir: string): Promise<void>;
}

export interface Git {
  /**
   * Files under `dir` committed in HEAD that exist on disk, relative to `dir`, separated by "/", sorted. Ignored,
   * untracked and staged-but-uncommitted files are never listed. Fails if `dir` is not inside a git repo with a commit.
   */
  trackedFiles(dir: string): Promise<string[]>;
  /** `git init` in `dir` and one commit with every file, authored by the user's git identity. */
  initAndCommit(dir: string, message: string): Promise<void>;
}

export interface TemplateSource {
  /** Path of `templates/site`; fails if it cannot be found. */
  locate(): Promise<string>;
}

/** One entry met while walking a client folder; `path` is relative to the folder, separated by "/". */
export type FolderEntry =
  | { type: 'file'; path: string; depth: number; size: number }
  | { type: 'directory'; path: string; depth: number }
  /** A folder `skipDirectory` refused: neither walked nor listed. */
  | { type: 'skipped'; path: string; depth: number }
  /** A symlink or a Windows junction, wherever it points: never followed (US-15 FR-009). */
  | { type: 'link'; path: string; depth: number }
  /** A socket, a device or anything that is not a file, a folder or a link. */
  | { type: 'other'; path: string; depth: number }
  /** A folder below the root that could not be listed. */
  | { type: 'unreadable'; path: string; depth: number };

/** The client folder, read only (US-15 FR-008): nothing here writes, moves or deletes. */
export interface ClientFolder {
  /** Real path of `dir` with every link resolved; fails with a SpecmateError if it does not exist or is not a folder. */
  realPath(dir: string): Promise<string>;
  /** Whether `child` is `parent` or lies below it; both are real paths. */
  isInside(parent: string, child: string): boolean;
  /**
   * Walks `root` depth first, children sorted by name, without following any link. Stopping the iteration stops the
   * walk. Fails with a SpecmateError if `root` itself cannot be read.
   */
  walk(root: string, skipDirectory: (name: string) => boolean): AsyncIterable<FolderEntry>;
  /** Up to `bytes` leading bytes of a file. */
  readHead(root: string, file: string, bytes: number): Promise<Uint8Array>;
  /** SHA-256 in hex of a file, reading at most `maxBytes`. */
  sha256(root: string, file: string, maxBytes: number): Promise<string>;
  /**
   * A whole small file and its SHA-256 (US-16). Fails with a SpecmateError if it is larger than `maxBytes`, if any
   * part of its path is a link, or if it lies outside `root` (a real path).
   */
  readFile(root: string, file: string, maxBytes: number): Promise<{ bytes: Uint8Array; sha256: string }>;
}

/** `relevamiento.json` at the root of a client site (US-14), seen only through its steps (`steps.<name>`, ADR-0031). */
export interface RelevamientoStore {
  /** Path of the file in `siteDir`, for messages. */
  file(siteDir: string): string;
  /** `steps.<name>` as saved (unvalidated), or undefined; fails naming the file if it is missing or not JSON. */
  readStep(siteDir: string, name: StepName): Promise<unknown>;
  /**
   * Replaces `steps.<name>` and keeps every other byte of meaning; the file is replaced atomically. An undefined value
   * removes the step.
   */
  writeStep(siteDir: string, name: StepName, value: unknown): Promise<void>;
  /** Replaces several steps in one atomic replacement of the file: all of them change or none does. */
  writeSteps(siteDir: string, steps: Partial<Record<StepName, unknown>>): Promise<void>;
  /** `brief` as saved (unvalidated), or undefined (US-19). */
  readBrief(siteDir: string): Promise<unknown>;
  /** Replaces `brief` and keeps the steps and every other key; the file is replaced atomically (US-19 FR-010). */
  writeBrief(siteDir: string, brief: unknown): Promise<void>;
}

/** The brief schema of a client site, taken from the site's own `src/lib/site.ts` (US-19 plan decision 3). */
export interface SiteBrief {
  /** Runs the site's `parseRelevamiento` on a whole relevamiento; throws a SpecmateError with its message. */
  validate(siteDir: string, relevamiento: unknown): Promise<void>;
}

export type StepName =
  | 'inventory'
  | 'tokens'
  | 'profile'
  | 'sections'
  | 'logo'
  | 'references'
  | 'business'
  | 'domain'
  | 'composition'
  | 'content'
  | 'map';

/** The token contract of a client site, taken from the site's own `src/lib/tokens.ts` (US-16 plan decision 1). */
export interface SiteContract {
  /** Every token the contract requires, by dotted path, in contract order. */
  paths: readonly string[];
  /** The site's own check of a whole tokens.json; throws naming the offending token. */
  check(tokens: unknown): void;
}

export interface SiteTokens {
  /** Loads the contract from `siteDir`; fails with a SpecmateError if the site does not have it. */
  contract(siteDir: string): Promise<SiteContract>;
  /** Path of the site's `src/data/tokens.json`, for messages. */
  file(siteDir: string): string;
  /** Replaces the site's `src/data/tokens.json` atomically. */
  write(siteDir: string, tokens: unknown): Promise<void>;
}

/** Logo copies written as temp files, not yet in place (security review of US-18, M2). */
export interface StagedBrand {
  /** Puts every staged copy in place, with a rename each. */
  commit(): Promise<void>;
  /** Removes the staged temp files; the old copies are left as they were. */
  discard(): Promise<void>;
}

/** The brand folder of a client site, `src/assets/brand/` (US-18 plan decision 7): where the chosen logo is copied. */
export interface SiteBrand {
  /**
   * Writes each file as a temp file in the site's `src/assets/brand/`, creating that folder level by level and refusing
   * any link. Each `name` is `logo-claro.<ext>` or `logo-oscuro.<ext>`, nothing else, and its target must be absent or a
   * regular file. If anything fails the temp files already written are removed and nothing else changes.
   */
  stage(siteDir: string, files: readonly { name: string; bytes: Uint8Array }[]): Promise<StagedBrand>;
}

/** Photo copies written as temp files, not yet in place (US-25, as the logo: security review of US-18, M2). */
export interface StagedPhotos {
  /** Puts every staged copy in place, with a rename each. */
  commit(): Promise<void>;
  /** Removes the staged temp files; the old copies are left as they were. */
  discard(): Promise<void>;
}

/** The photos folder of a client site, `src/assets/photos/` (US-25 FR-006): where a confirmed photo is copied. */
export interface SitePhotos {
  /**
   * Writes each file as a temp file in the site's `src/assets/photos/`, creating that folder level by level and refusing
   * any link. Each `name` is `team-<8 hex>.<ext>` or `gallery-<8 hex>.<ext>` (png, jpg, jpeg or webp), nothing else, and
   * its target must be absent or a regular file. If anything fails the temp files already written are removed.
   */
  stage(siteDir: string, files: readonly { name: string; bytes: Uint8Array }[]): Promise<StagedPhotos>;
  /** Deletes the copy `name` from the site's `src/assets/photos/`; an absent one is fine, a link or a folder is refused. */
  remove(siteDir: string, name: string): Promise<void>;
}

/** The streets of a place, from outside (ADR-0043): the only thing the CLI ever asks to somebody else. */
export interface StreetSource {
  /**
   * Sends `query` once, and nothing else, and returns the text of the answer, unchecked. Fails with a SpecmateError if
   * the service is busy, down or unreachable, takes too long, redirects or answers more than the limit.
   */
  ask(query: string): Promise<string>;
}

/** The map written as a temp file, not yet in place. */
export interface StagedMap {
  /** SHA-256 in hex of the file. */
  sha256: string;
  /** Puts it in place, with a rename. */
  commit(): Promise<void>;
  /** Removes the temp file; the old map is left as it was. */
  discard(): Promise<void>;
}

/** The map of a client site, `src/assets/map/ubicacion.svg` (ADR-0043). */
export interface SiteMap {
  /** Path of the map in `siteDir`, for messages. */
  file(siteDir: string): string;
  /**
   * Writes the map as a temp file in its folder, creating it level by level and refusing any link; what is in its place
   * must be absent or a regular file.
   */
  stage(siteDir: string, svg: string): Promise<StagedMap>;
  /** Deletes the map and tells whether there was one; a link or a folder in its place is refused. */
  remove(siteDir: string): Promise<boolean>;
}

/** The section library and composition.json of a client site (US-25 FR-001 to FR-003). */
export interface SiteComposition {
  /** Path of composition.json in `siteDir`, for messages. */
  file(siteDir: string): string;
  /** The variants in the site's src/sections/, by type: the names of its <type>/<Variant>.astro files. */
  variants(siteDir: string): Promise<Record<string, string[]>>;
  /** The drawings in the site's src/assets/drawings/: names without .svg; none without the folder (US-27). */
  drawings(siteDir: string): Promise<string[]>;
  /**
   * The section types with confirmed data in `relevamiento`, by the site's own parseRelevamiento and hasSection;
   * throws a SpecmateError with the schema's message when the brief does not pass it.
   */
  typesWithData(siteDir: string, relevamiento: unknown): Promise<string[]>;
  /** What the site's own src/lib/rhythm.ts says against the sections that move, by key and in order; undefined if nothing. */
  scrollProblem(siteDir: string, keys: readonly string[]): Promise<string | undefined>;
  /** The names of the a-medida sections in composition.json; none without the file. Fails if it cannot be read. */
  customSections(siteDir: string): Promise<string[]>;
  /** Replaces composition.json atomically; never writes through a link. */
  write(siteDir: string, composition: unknown): Promise<void>;
}

/** Reads the text of a document of the client (US-26, ADR-0044): in this machine, without network nor model. */
export interface DocumentReader {
  /** Never fails because of the document: what cannot be converted comes back with its reason. */
  toMarkdown(bytes: Uint8Array, kind: DocumentKind): Promise<Converted>;
}

/** The converted texts of a client site, `.specmate/texts/` (US-26 FR-009): only for the agent to read, never in git. */
export interface SiteTexts {
  /**
   * Leaves exactly these texts, each in `<sha256 of its original>.md`, and removes the ones of earlier runs. Refuses any
   * link on the way. Returns the path of each, by its hash.
   */
  replace(siteDir: string, texts: readonly { sha256: string; text: string }[]): Promise<Map<string, string>>;
}
