// DocumentReader over a process of its own (US-26; plan decisions 2 and 3, ADR-0044 point 3): the document is not trusted,
// so each is converted in another process, without the environment variables of this one (Windows always adds a few of
// its own) and with a cap of time and memory. A thread
// is not enough: when a document exhausts the memory, Node ends the whole process, and here that is only its own
// (security review of US-26, A2). What the libraries print is not shown.
import { fork } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DocumentReader } from '../application/ports.ts';
import { type Converted, DOCUMENT_LIMITS, type DocumentLimits } from '../domain/documents.ts';

const HEAP_MB = 512;
// The file next to this one, in TypeScript in src/ and built in dist/.
const WORKER = new URL(`./document-worker${path.extname(import.meta.url)}`, import.meta.url);

export function nodeDocumentReaderWith(limits: Partial<DocumentLimits>, worker = WORKER): DocumentReader {
  const all = { ...DOCUMENT_LIMITS, ...limits };
  return {
    toMarkdown(bytes, kind) {
      return new Promise<Converted>((resolve, reject) => {
        const child = fork(fileURLToPath(worker), [], {
          env: {},
          execArgv: [...process.execArgv, `--max-old-space-size=${HEAP_MB}`],
          serialization: 'advanced',
          stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        });
        let started = false;
        let result: Converted | undefined;
        const timer = setTimeout(() => {
          result ??= { problem: 'timeout' };
          child.kill('SIGKILL');
        }, all.milliseconds);
        child.on('message', (message) => {
          if (started) {
            result ??= message as Converted;
            return;
          }
          started = true;
          // A copy: the bytes of the caller may be a piece of a much larger buffer. One that is already dead is an exit.
          child.send({ bytes: bytes.slice(), kind, limits: all }, () => undefined);
        });
        child.once('error', reject);
        // Its memory is back before the next document starts. One that dies without an answer ran out of it: whatever
        // else a document does wrong, the process answers.
        child.once('exit', () => {
          clearTimeout(timer);
          if (result) resolve(result);
          else if (started) resolve({ problem: 'too-large' });
          else reject(new Error('the process that converts documents could not start'));
        });
      });
    },
  };
}

export const nodeDocumentReader: DocumentReader = nodeDocumentReaderWith({});
