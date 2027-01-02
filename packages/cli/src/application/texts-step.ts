// Use case of `specmate texts` (US-26 FR-001, FR-008; plan decisions 4 and 7): converts every PDF and DOCX of the
// inventory to Markdown for the agent to read. It saves nothing in relevamiento.json: a quote is checked against the
// original, never against these texts. What cannot be converted is said by name and does not stop the rest.
import { DOCUMENT_BYTES, documentsOf } from '../domain/documents.ts';
import { SpecmateError } from '../domain/errors.ts';
import { type InventoryDeps, type InventoryRequest, resolveClientAndSite } from './inventory-client-folder.ts';
import type { DocumentReader, SiteTexts } from './ports.ts';

export interface TextsDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  documents: DocumentReader;
  siteTexts: SiteTexts;
}

export interface TextOfDocument {
  /** The file of the client, as the inventory names it. */
  path: string;
  /** Where its text is, and what it takes; without them, `problem` says why it has none. */
  file?: string;
  bytes?: number;
  problem?: string;
  notices: string[];
}

export interface TextsResult {
  clientDir: string;
  documents: TextOfDocument[];
}

export async function clientTexts(request: InventoryRequest, deps: TextsDeps): Promise<TextsResult> {
  const { clientDir, siteDir } = await resolveClientAndSite(request, deps, 'texts');
  const inventory = await deps.relevamiento.readStep(siteDir, 'inventory');
  if (inventory === undefined)
    throw new SpecmateError(`no inventory in ${deps.relevamiento.file(siteDir)}: run specmate inventory first`);

  const texts: { sha256: string; text: string }[] = [];
  const documents: (TextOfDocument & { sha256?: string })[] = [];
  // One at a time: each may take up to the limit of memory.
  for (const { path, kind } of documentsOf(inventory)) {
    if (kind === undefined) {
      documents.push({ path, problem: 'unsupported-format', notices: [] });
      continue;
    }
    let read: { bytes: Uint8Array; sha256: string };
    try {
      read = await deps.folder.readFile(clientDir, path, DOCUMENT_BYTES);
    } catch (error) {
      if (!(error instanceof SpecmateError)) throw error;
      documents.push({ path, problem: error.message, notices: [] });
      continue;
    }
    const result = await deps.documents.toMarkdown(read.bytes, kind);
    if ('problem' in result) documents.push({ path, problem: result.problem, notices: [] });
    else {
      const text = `${result.text}\n`;
      texts.push({ sha256: read.sha256, text });
      documents.push({
        path,
        sha256: read.sha256,
        bytes: new TextEncoder().encode(text).length,
        notices: result.notices,
      });
    }
  }
  const files = await deps.siteTexts.replace(siteDir, texts);
  return {
    clientDir,
    documents: documents.map(({ sha256, ...document }) => {
      const file = sha256 === undefined ? undefined : files.get(sha256);
      return file === undefined ? document : { ...document, file };
    }),
  };
}
