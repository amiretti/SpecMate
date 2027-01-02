// Which files of the client hold text, and how each is read (US-26; plan decisions 3 and 7, ADR-0044): a .txt or .md as
// it is, a PDF or a DOCX converted, and the rest said by name so that Harvi asks for another format.
import { extension, filesOfKind, type Kind } from './inventory.ts';

/** The kinds of file a text or a datum may come from (US-17 FR-003). */
export const SOURCE_KINDS: readonly Kind[] = ['text', 'brand-manual', 'prices'];

export type DocumentKind = 'pdf' | 'docx';

/** Why a file could not be converted. */
export type Problem =
  | 'scanned'
  | 'empty'
  | 'encrypted'
  | 'damaged'
  | 'too-large'
  | 'too-many-pages'
  | 'timeout'
  | 'unsupported-format';

export type Converted = { text: string; notices: string[] } | { problem: Problem };

export interface DocumentLimits {
  pages: number;
  milliseconds: number;
  /** Length of the text that comes out. */
  textChars: number;
  /** A DOCX is a ZIP: what all its files take once open. */
  unzippedBytes: number;
  /** What the whole process may grow while it converts one. */
  memoryBytes: number;
}
export const DOCUMENT_LIMITS: DocumentLimits = {
  pages: 300,
  milliseconds: 20_000,
  textChars: 1_000_000,
  unzippedBytes: 100 * 1024 * 1024,
  memoryBytes: 1024 * 1024 * 1024,
};
/** The largest document read: the one of the inventory (LIMITS.fileBytes). */
export const DOCUMENT_BYTES = 50 * 1024 * 1024;

const PLAIN = new Set(['txt', 'md']);

/** How the text of a file is read: as it is, converted, or in no way. */
export function readingOf(file: string): 'plain' | DocumentKind | undefined {
  const ext = extension(file);
  if (PLAIN.has(ext)) return 'plain';
  return ext === 'pdf' || ext === 'docx' ? ext : undefined;
}

/** The files of the inventory with text that is not plain, in its order: the list `specmate texts` numbers. */
export function documentsOf(inventory: unknown): { path: string; kind: DocumentKind | undefined }[] {
  const files = new Set(SOURCE_KINDS.flatMap((kind) => filesOfKind(inventory, kind)));
  return [...files].sort().flatMap((path) => {
    const kind = readingOf(path);
    return kind === 'plain' ? [] : [{ path, kind }];
  });
}
