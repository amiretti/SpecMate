// Rule (US-18 FR-012, AC-13; plan decision 8; ADR-0043): the CLI opens no connection but one. A reference is saved, never
// visited (ADR-0041, principle V), so no file under src/ may use fetch or import the network modules of Node, except
// the adapter that asks OpenStreetMap for the streets of the map, which can reach one fixed host and no other.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { endpointProblems, forbiddenUses, networkUses, STREET_MAP } from './lib/no-network.ts';

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

async function sources(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await sources(full)));
    else if (entry.name.endsWith('.ts')) found.push(full);
  }
  return found;
}

describe('the rule, on invented code', () => {
  it.each([
    ["const r = await fetch('https://a.com');", 'fetch'],
    ['await globalThis.fetch(url);', 'fetch'],
    ["import https from 'node:https';", 'node:https'],
    ["import { get } from 'node:http';", 'node:http'],
    ["import http from 'http';", 'http'],
    ["import net from 'node:net';", 'node:net'],
    ["import { lookup } from 'node:dns/promises';", 'node:dns'],
    ["const dns = await import('node:dns');", 'node:dns'],
    ["const { request } = require('https');", 'https'],
    ["import tls from 'node:tls';", 'node:tls'],
    ["import http2 from 'node:http2';", 'node:http2'],
    ["import dgram from 'node:dgram';", 'node:dgram'],
    ["import { request } from 'undici';", 'undici'],
    ['const socket = new WebSocket(address);', 'WebSocket'],
    ["import { spawn } from 'node:child_process';", 'node:child_process'],
    ["import cp from 'child_process';", 'child_process'],
    ['const get = fetch;', 'fetch'],
    ['const get = globalThis.fetch;', 'fetch'],
    ['export { fetch as load };', 'fetch'],
  ])('finds %s', (code, what) => {
    expect(networkUses(code)).toEqual([what]);
  });

  it.each([
    ["import path from 'node:path';"],
    ['// we never call fetch(url) here'],
    ["const message = 'the network is never used';"],
    ['const prefetch = 1; const fetched = prefetch;'],
    ["import { hostname } from './hostname.ts';"],
  ])('does not flag %s', (code) => {
    expect(networkUses(code)).toEqual([]);
  });
});

describe('the two exceptions, on invented code', () => {
  const FETCH = "const r = await fetch('https://a.example');";
  const SPAWN = "import { spawn } from 'node:child_process';";

  it('only the street map adapter may use fetch, and only git-cli may start a process', () => {
    expect(forbiddenUses(STREET_MAP, FETCH)).toEqual([]);
    expect(forbiddenUses('infrastructure/git-cli.ts', SPAWN)).toEqual([]);
    for (const name of ['infrastructure/git-cli.ts', 'infrastructure/other.ts', 'domain/map.ts', 'cli/main.ts'])
      expect(forbiddenUses(name, FETCH), name).toEqual(['fetch']);
    for (const name of [STREET_MAP, 'infrastructure/other.ts'])
      expect(forbiddenUses(name, SPAWN), name).toEqual(['node:child_process']);
    expect(forbiddenUses(STREET_MAP, "import https from 'node:https'; new WebSocket(x);")).toHaveLength(2);
  });

  const GOOD = `import type { StreetSource } from '../application/ports.ts';
const ENDPOINT = 'https://overpass-api.de/api/interpreter';
const send = (init) => fetch(ENDPOINT, { ...init, redirect: 'error' });`;

  it('accepts the one host', () => expect(endpointProblems(GOOD)).toEqual([]));

  it.each([
    ['another host', GOOD.replace('overpass-api.de', 'otro.example')],
    ['plain http', GOOD.replace('https:', 'http:')],
    ['a second address', `${GOOD}\nconst other = 'https://otro.example/';`],
    ['an address from outside', GOOD.replace('fetch(ENDPOINT,', 'fetch(url,')],
    ['a second request', `${GOOD}\nfetch(other);`],
    ['the function handed over', `${GOOD}\nexport const get = fetch;`],
    ['redirects', GOOD.replace("redirect: 'error'", "redirect: 'follow'")],
    ['the environment', `${GOOD}\nconst host = process.env.OVERPASS;`],
    ['another module', `${GOOD}\nimport { host } from './config.ts';`],
  ])('fails on %s', (_, code) => {
    expect(endpointProblems(code)).not.toEqual([]);
  });
});

describe('no other way around (security review of T014)', () => {
  it.each([
    ["process.getBuiltinModule('node:https')", 'getBuiltinModule'],
    ["import { createRequire as make } from 'node:module';", 'node:module'],
    ['await import(`node:https`);', 'import(…)'],
    ['await import(name);', 'import(…)'],
    ["new EventSource('x');", 'EventSource'],
    ['navigator.sendBeacon(x);', 'sendBeacon'],
    ["import got from 'got';", 'got'],
    ["const got = await import('got');", 'got'],
    ["import inspector from 'node:inspector';", 'node:inspector'],
  ])('finds %s', (code, what) => expect(forbiddenUses('domain/x.ts', code)).toContain(what));

  it('lets only the conversion of documents have a process and its libraries (US-26)', () => {
    const [reader, worker] = ['infrastructure/node-document-reader.ts', 'infrastructure/document-worker.ts'];
    expect(forbiddenUses(reader, "import { fork } from 'node:child_process';")).toEqual([]);
    expect(forbiddenUses(worker, "import { fork } from 'node:child_process';")).toEqual(['node:child_process']);
    expect(forbiddenUses(reader, "import { getDocumentProxy } from 'unpdf';")).toEqual(['unpdf']);
    for (const module of ['node:worker_threads', 'jszip', 'mammoth', 'unpdf']) {
      expect(forbiddenUses(worker, `import x from '${module}';`)).toEqual([]);
      expect(forbiddenUses('application/texts-step.ts', `import x from '${module}';`)).toEqual([module]);
    }
    expect(forbiddenUses(worker, "import got from 'got'; fetch(x);")).toEqual(['fetch', 'got']);
  });

  it('lets a file load the modules of the site only where it is known to', () => {
    const code = 'loaded = await import(pathToFileURL(file).href);';
    expect(forbiddenUses('infrastructure/node-site-tokens.ts', code)).toEqual([]);
    expect(forbiddenUses('infrastructure/node-site-tokens.ts', 'await import(name);')).toEqual(['import(…)']);
    expect(forbiddenUses('domain/x.ts', code)).toEqual(['import(…)']);
  });
});

describe('the rule, on the real code', () => {
  it('no file under src/ uses fetch or the network modules of Node, but the two exceptions', async () => {
    const files = await sources(src);
    expect(files.length).toBeGreaterThan(10);
    const problems: string[] = [];
    for (const file of files) {
      const name = path.relative(src, file).split(path.sep).join('/');
      for (const use of forbiddenUses(name, await readFile(file, 'utf8'))) problems.push(`${name}: uses ${use}`);
    }
    expect(problems).toEqual([]);
  });

  it('the street map adapter can only reach its own host', async () => {
    expect(endpointProblems(await readFile(path.join(src, ...STREET_MAP.split('/')), 'utf8'))).toEqual([]);
  });

  it('nothing under src/ replaces how the adapter sends its request: that is for the tests', async () => {
    const users: string[] = [];
    for (const file of await sources(src))
      if ((await readFile(file, 'utf8')).includes('overpassStreetMapWith')) users.push(path.basename(file));
    expect(users).toEqual([path.basename(STREET_MAP)]);
  });
});
