// Rules (US-27 T014, ADR-0043 points 2 and 3; data-model.md, "Pedido"): one POST to the fixed address, with the query and
// nothing of the client; no redirect, 30 s and 5 MB at most, counted while reading; every failure is a clear error and
// nothing is retried. The answers come from a server of this machine: no test touches the network. The real request
// options go through, only the address is swapped, by a parameter that production does not give.
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { SpecmateError } from '../src/domain/errors.ts';
import { overpassStreetMapWith, type Send } from '../src/infrastructure/overpass-street-map.ts';

let server: Server | undefined;
afterEach(async () => {
  server?.closeAllConnections();
  await new Promise((done) => (server ? server.close(done) : done(undefined)));
  server = undefined;
});

interface Seen {
  method: string | undefined;
  path: string | undefined;
  headers: IncomingMessage['headers'];
  body: string;
}

async function serve(reply: (res: ServerResponse, req: IncomingMessage) => void, seconds?: number) {
  const seen: Seen[] = [];
  server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    seen.push({ method: req.method, path: req.url, headers: req.headers, body });
    reply(res, req);
  });
  await new Promise<void>((done) => server?.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  const send: Send = (init) => fetch(`http://127.0.0.1:${port}/`, init);
  return { seen, source: overpassStreetMapWith(send, seconds === undefined ? undefined : seconds * 1000) };
}

const QUERY = '[out:json][bbox:-1.000000,2.000000,3.000000,4.000000];way;out geom;';

describe('the request', () => {
  it('is one POST with the query, the name of SpecMate and nothing else', async () => {
    const { seen, source } = await serve((res) => res.end('{"elements":[]}'));
    expect(await source.ask(QUERY)).toBe('{"elements":[]}');
    expect(seen).toHaveLength(1);
    const [request] = seen as [Seen];
    expect(request.method).toBe('POST');
    expect([...new URLSearchParams(request.body)]).toEqual([['data', QUERY]]);
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(request.headers['user-agent']).toBe(['SpecMate', version].join('/'));
    for (const absent of ['cookie', 'authorization', 'referer', 'origin'])
      expect(request.headers).not.toHaveProperty(absent);
  });

  it('reads an answer that comes in pieces, with its accents whole', async () => {
    const bytes = Buffer.from('"Calle Ñandú"');
    const { source } = await serve((res) => {
      res.write(bytes.subarray(0, 8));
      setTimeout(() => res.end(bytes.subarray(8)), 20);
    });
    expect(await source.ask(QUERY)).toBe('"Calle Ñandú"');
  });
});

describe('failures are clear errors, and nothing is retried', () => {
  it.each([
    [429, 'busy'],
    [500, 'busy'],
    [504, 'busy'],
    [400, 'status 400'],
    [404, 'status 404'],
  ])('status %i', async (status, message) => {
    const { seen, source } = await serve((res) => {
      res.statusCode = status;
      res.end('<html>text of the server</html>');
    });
    const failure = await source.ask(QUERY).catch((error) => error);
    expect(failure).toBeInstanceOf(SpecmateError);
    expect(failure.message).toContain(message);
    expect(failure.message).toContain(String(status));
    expect(failure.message).not.toContain('text of the server');
    expect(seen).toHaveLength(1);
  });

  it('a redirect is not followed', async () => {
    const { seen, source } = await serve((res) => {
      res.writeHead(302, { location: '/otro' });
      res.end();
    });
    await expect(source.ask(QUERY)).rejects.toThrow(SpecmateError);
    expect(seen.map((request) => request.path)).toEqual(['/']);
  });

  it('no answer in time, before the headers or in the middle of the body', async () => {
    const silent = await serve(() => undefined, 0.2);
    await expect(silent.source.ask(QUERY)).rejects.toThrow('did not answer in 0.2 s');
    server?.closeAllConnections();
    const half = await serve((res) => void res.write('{"elements":'), 0.2);
    await expect(half.source.ask(QUERY)).rejects.toThrow('did not answer in 0.2 s');
  });

  it('no network', async () => {
    const { source } = await serve(() => undefined);
    server?.closeAllConnections();
    await new Promise((done) => server?.close(done));
    server = undefined;
    const failure = await source.ask(QUERY).catch((error) => error);
    expect(failure).toBeInstanceOf(SpecmateError);
    expect(failure.message).toContain('ECONNREFUSED');
  });

  it('a connection cut in the middle', async () => {
    const { source } = await serve((res) => {
      res.write('{"elements":');
      setTimeout(() => res.destroy(), 20);
    });
    await expect(source.ask(QUERY)).rejects.toThrow(SpecmateError);
  });

  it('more than 5 MB, counted while reading whatever the length it declares', async () => {
    let sent = 0;
    let closed = false;
    const { source } = await serve((res) => {
      const block = Buffer.alloc(256 * 1024, 32);
      const more = () => {
        if (closed || sent > 50 * 1024 * 1024) return;
        sent += block.length;
        res.write(block, () => setImmediate(more));
      };
      res.on('close', () => {
        closed = true;
      });
      more();
    });
    await expect(source.ask(QUERY)).rejects.toThrow('5 MB');
    expect(sent).toBeLessThan(40 * 1024 * 1024);
  });

  it('exactly 5 MB is read', async () => {
    const { source } = await serve((res) => res.end(Buffer.alloc(5 * 1024 * 1024, 32)));
    expect(await source.ask(QUERY)).toHaveLength(5 * 1024 * 1024);
  });

  it('bytes that are not text', async () => {
    const { source } = await serve((res) => res.end(Buffer.from([0x22, 0xff, 0xfe, 0x22])));
    await expect(source.ask(QUERY)).rejects.toThrow('not text');
  });

  it('an empty answer without a body', async () => {
    const { source } = await serve((res) => {
      res.statusCode = 204;
      res.end();
    });
    await expect(source.ask(QUERY)).rejects.toThrow('status 204');
  });
});
