// StreetSource over the public Overpass API of OpenStreetMap (US-27 T014, ADR-0043): the only connection of the CLI.
// One address, written here and nowhere else, always over HTTPS; test/no-network.test.ts checks that this file cannot
// reach another one and that no other file of src/ opens a connection. A redirect is an error, there is a limit of time
// and one of size, counted while reading (the length a server declares is not trusted), and nothing is retried: it is
// a public service with a quota. The answer is returned as text; the domain checks it.
import type { StreetSource } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';

const ENDPOINT = 'https://overpass-api.de/api/interpreter';
// The version of package.json; test/overpass-street-map.test.ts keeps them equal.
const USER_AGENT = 'SpecMate/0.0.0';
const TIMEOUT_MS = 30_000;
const MAX_MB = 5;

/** Sends the request; it does not choose the address. */
export type Send = (init: RequestInit) => Promise<Response>;

const again = 'nothing was changed; try again later';

async function readText(response: Response): Promise<string> {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  // Leaving the loop with an error cancels the body, and with it the connection.
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_MB * 1024 * 1024)
      throw new SpecmateError(`the answer of the street service is larger than ${MAX_MB} MB: ${again}`);
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** Only the tests give other parameters: production uses `overpassStreetMap`. */
export const overpassStreetMapWith = (send: Send, timeoutMs = TIMEOUT_MS): StreetSource => ({
  async ask(query) {
    try {
      const response = await send({
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        body: new URLSearchParams({ data: query }),
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        const busy = response.status === 429 || response.status >= 500;
        throw new SpecmateError(
          `the street service ${busy ? 'is busy or down' : 'refused the request'} (status ${response.status}): ${again}`,
        );
      }
      return await readText(response);
    } catch (error) {
      if (error instanceof SpecmateError) throw error;
      const { name, code, cause, message } = error as Error & { code?: string; cause?: Error & { code?: string } };
      if (name === 'TimeoutError')
        throw new SpecmateError(`the street service did not answer in ${timeoutMs / 1000} s: ${again}`);
      if (code === 'ERR_ENCODING_INVALID_ENCODED_DATA')
        throw new SpecmateError(`the answer of the street service is not text: ${again}`);
      throw new SpecmateError(
        `cannot reach the street service (${cause?.code ?? cause?.message ?? message}): ${again}`,
      );
    }
  },
});

export const overpassStreetMap: StreetSource = overpassStreetMapWith((init) => fetch(ENDPOINT, init));
