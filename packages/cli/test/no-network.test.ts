// Rule (US-18 FR-012, AC-13; plan decision 8): the CLI never opens a connection. A reference is saved, never visited
// (ADR-0041, principle V), so no file under src/ may use fetch or import the network modules of Node.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { networkUses } from './lib/no-network.ts';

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

describe('the rule, on the real code', () => {
  it('no file under src/ uses fetch or the network modules of Node', async () => {
    const files = await sources(src);
    expect(files.length).toBeGreaterThan(10);
    const problems: string[] = [];
    for (const file of files)
      for (const use of networkUses(await readFile(file, 'utf8')))
        problems.push(`${path.relative(src, file)}: uses ${use}`);
    expect(problems).toEqual([]);
  });
});
