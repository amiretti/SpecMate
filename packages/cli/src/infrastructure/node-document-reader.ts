// DocumentReader over a worker thread (US-26; plan decisions 2 and 3, ADR-0044 point 3): the document is not trusted, so
// each is converted in a thread of its own, without the environment variables, and cut when its time or its memory is
// over. The limit of a thread only counts the objects of JavaScript, not the buffers a PDF opens to, so what the whole
// process grows is watched from here. What the libraries print is not shown.
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { DocumentReader } from '../application/ports.ts';
import { type Converted, DOCUMENT_LIMITS, type DocumentLimits } from '../domain/documents.ts';

const HEAP_MB = 512;
const WATCH_MS = 20;
// The same file next to this one, in TypeScript in src/ and built in dist/.
const WORKER = new URL(`./document-worker${path.extname(import.meta.url)}`, import.meta.url);

export function nodeDocumentReaderWith(limits: Partial<DocumentLimits>): DocumentReader {
  const all = { ...DOCUMENT_LIMITS, ...limits };
  return {
    toMarkdown(bytes, kind) {
      // A copy: the thread takes it over, and the one of the caller may be a piece of a larger buffer.
      const copy = bytes.slice();
      return new Promise<Converted>((resolve, reject) => {
        const worker = new Worker(WORKER, {
          workerData: { bytes: copy, kind, limits: all },
          transferList: [copy.buffer],
          env: {},
          stdout: true,
          stderr: true,
          resourceLimits: { maxOldGenerationSizeMb: HEAP_MB },
        });
        const before = process.memoryUsage.rss();
        // Only the first answer counts: stopping the thread is also an exit. It is waited for, so that its memory is back
        // before the next document starts.
        let over = false;
        const stop = (then: () => void) => {
          if (over) return;
          over = true;
          clearTimeout(timer);
          clearInterval(watch);
          void worker.terminate().then(then);
        };
        const end = (result: Converted) => stop(() => resolve(result));
        const timer = setTimeout(() => end({ problem: 'timeout' }), all.milliseconds);
        const watch = setInterval(() => {
          if (process.memoryUsage.rss() - before > all.memoryBytes) end({ problem: 'too-large' });
        }, WATCH_MS);
        worker.once('message', end);
        worker.once('error', (error) => {
          // The worker answers for the document: an error here is the memory, or a fault of ours that must be seen.
          if ((error as NodeJS.ErrnoException).code === 'ERR_WORKER_OUT_OF_MEMORY')
            return end({ problem: 'too-large' });
          stop(() => reject(error));
        });
        worker.once('exit', () => end({ problem: 'damaged' }));
      });
    },
  };
}

export const nodeDocumentReader: DocumentReader = nodeDocumentReaderWith({});
