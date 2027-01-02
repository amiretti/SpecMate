// The process that converts one document (US-26; plan decision 2). It gets the bytes, the kind and the limits, and
// answers with the Markdown or with the reason. It opens no file and no connection, and does not follow what the document
// links. A thread of its own watches it, since the conversion may not stop to look: past its memory or its time, it dies.
import { Worker } from 'node:worker_threads';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { getDocumentProxy } from 'unpdf';
import type { Converted, DocumentKind, DocumentLimits } from '../domain/documents.ts';
import { htmlToMarkdown } from '../domain/html-to-markdown.ts';
import { layoutPages, type TextItem } from '../domain/pdf-layout.ts';

export interface Job {
  bytes: Uint8Array;
  kind: DocumentKind;
  limits: DocumentLimits;
}

const WATCH_MS = 20;
const { bytes, kind, limits } = await new Promise<Job>((resolve) => {
  process.once('message', resolve);
  process.send?.('ready');
});
new Worker(
  `const { workerData: { memory, milliseconds, every } } = require('node:worker_threads');
const start = Date.now();
setInterval(() => {
  if (process.memoryUsage.rss() > memory || Date.now() - start > milliseconds) process.kill(process.pid, 'SIGKILL');
}, every);`,
  {
    eval: true,
    // The time is the one of whoever asked; this one is for when nobody is left to cut it.
    workerData: {
      memory: process.memoryUsage.rss() + limits.memoryBytes,
      milliseconds: limits.milliseconds * 2,
      every: WATCH_MS,
    },
  },
).unref();

const startsWith = (...head: number[]) => head.every((byte, i) => bytes[i] === byte);
const PDF_HEAD = 1024;

async function fromPdf(): Promise<Converted> {
  if (!Buffer.from(bytes.subarray(0, PDF_HEAD)).includes('%PDF-')) return { problem: 'damaged' };
  let document: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    document = await getDocumentProxy(bytes, { useSystemFonts: false, verbosity: 0 });
  } catch (error) {
    return { problem: (error as Error).name === 'PasswordException' ? 'encrypted' : 'damaged' };
  }
  if (document.numPages > limits.pages) return { problem: 'too-many-pages' };
  const pages: TextItem[][] = [];
  let length = 0;
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const { items } = await page.getTextContent();
    pages.push(
      items.flatMap((item) => {
        if (!('str' in item)) return [];
        length += item.str.length;
        const [, , , , x, y] = item.transform as number[];
        return [{ text: item.str, x: x as number, y: y as number, width: item.width, height: item.height }];
      }),
    );
    if (length > limits.textChars) return { problem: 'too-large' };
  }
  const { text, notices } = layoutPages(pages);
  return text === '' ? { problem: 'scanned' } : { text, notices };
}

/** Whether the files of the ZIP take more than the limit once open, counted while they are read: the ZIP can lie. */
async function opensTooLarge(): Promise<boolean> {
  const zip = await JSZip.loadAsync(bytes);
  let size = 0;
  const passes = (file: JSZip.JSZipObject) =>
    new Promise<boolean>((resolve, reject) => {
      const stream = file.nodeStream();
      stream.on('data', (chunk: Uint8Array) => {
        size += chunk.length;
        if (size <= limits.unzippedBytes) return;
        stream.pause();
        resolve(true);
      });
      stream.on('end', () => resolve(false));
      stream.on('error', reject);
    });
  for (const file of Object.values(zip.files)) if (!file.dir && (await passes(file))) return true;
  return false;
}

async function fromDocx(): Promise<Converted> {
  // With a password Word saves the document inside another format (OLE), not as a ZIP.
  if (startsWith(0xd0, 0xcf, 0x11, 0xe0)) return { problem: 'encrypted' };
  if (await opensTooLarge()) return { problem: 'too-large' };
  // The document does not get to say how it is converted: its own style map could drop or add text.
  const { value } = await mammoth.convertToHtml(
    { buffer: Buffer.from(bytes) },
    {
      convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
      externalFileAccess: false,
      includeEmbeddedStyleMap: false,
    },
  );
  const text = htmlToMarkdown(value, limits.textChars);
  if (text === undefined) return { problem: 'too-large' };
  return text === '' ? { problem: 'empty' } : { text, notices: [] };
}

let result: Converted;
try {
  result = await (kind === 'pdf' ? fromPdf() : fromDocx());
} catch {
  // Whatever the libraries fail on is the document: it is said, and the others go on.
  result = { problem: 'damaged' };
}
process.send?.(result, () => process.exit());
