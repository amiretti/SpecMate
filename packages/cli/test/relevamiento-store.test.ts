// Rules (US-15 FR-005, US-18 plan decision 9): the store changes only the steps it is given and replaces the file whole
// and atomically (a temp file in the same folder and a rename), with 2-space JSON, LF and a trailing newline.
// `writeStep` keeps working as before; `writeSteps` writes several steps in that same single replacement.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeRelevamientoStore } from '../src/infrastructure/node-relevamiento-store.ts';

let dir: string;
const file = () => path.join(dir, 'relevamiento.json');
const ORIGINAL = `${JSON.stringify({ $schemaVersion: 1, brief: { name: 'x' }, steps: { inventory: { a: 1 }, other: { keep: true } } }, null, 2)}\n`;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'specmate-store-'));
  await writeFile(file(), ORIGINAL);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});
const read = async () => JSON.parse(await readFile(file(), 'utf8'));

describe('writeStep, as before', () => {
  it('replaces one step, keeps the rest of the file, and leaves no temp file', async () => {
    await nodeRelevamientoStore.writeStep(dir, 'profile', { version: 1, fields: {} });
    const raw = await readFile(file(), 'utf8');
    expect(raw.endsWith('}\n')).toBe(true);
    expect(raw).not.toContain('\r');
    expect(raw).toContain('\n  "steps": {');
    expect(await read()).toEqual({
      $schemaVersion: 1,
      brief: { name: 'x' },
      steps: { inventory: { a: 1 }, other: { keep: true }, profile: { version: 1, fields: {} } },
    });
    expect(await readdir(dir)).toEqual(['relevamiento.json']);
  });

  it('creates steps when the file has none, and fails on a file that is not JSON without touching it', async () => {
    await writeFile(file(), '{"$schemaVersion":1,"brief":{}}');
    await nodeRelevamientoStore.writeStep(dir, 'logo', { version: 1 });
    expect((await read()).steps).toEqual({ logo: { version: 1 } });
    await writeFile(file(), 'no es json');
    await expect(nodeRelevamientoStore.writeStep(dir, 'logo', {})).rejects.toThrow(/is not valid JSON/);
    expect(await readFile(file(), 'utf8')).toBe('no es json');
    expect(await readdir(dir)).toEqual(['relevamiento.json']);
  });
});

describe('writeSteps', () => {
  it('writes every given step at once, keeps the rest, and leaves no temp file', async () => {
    await nodeRelevamientoStore.writeSteps(dir, {
      profile: { version: 1, fields: {} },
      references: { version: 1, items: [] },
    });
    expect(await read()).toEqual({
      $schemaVersion: 1,
      brief: { name: 'x' },
      steps: {
        inventory: { a: 1 },
        other: { keep: true },
        profile: { version: 1, fields: {} },
        references: { version: 1, items: [] },
      },
    });
    const raw = await readFile(file(), 'utf8');
    expect(raw.endsWith('}\n')).toBe(true);
    expect(raw).not.toContain('\r');
    expect(await readdir(dir)).toEqual(['relevamiento.json']);
  });

  it('is the same bytes as writing the steps one at a time', async () => {
    await nodeRelevamientoStore.writeSteps(dir, { profile: { v: 1 }, references: { v: 2 } });
    const together = await readFile(file(), 'utf8');
    await writeFile(file(), ORIGINAL);
    await nodeRelevamientoStore.writeStep(dir, 'profile', { v: 1 });
    await nodeRelevamientoStore.writeStep(dir, 'references', { v: 2 });
    expect(await readFile(file(), 'utf8')).toBe(together);
  });

  it('writes nothing when the file cannot be read or is not valid, and leaves no temp file', async () => {
    await writeFile(file(), 'no es json');
    await expect(nodeRelevamientoStore.writeSteps(dir, { profile: {}, references: {} })).rejects.toThrow(
      /is not valid JSON/,
    );
    expect(await readFile(file(), 'utf8')).toBe('no es json');
    await rm(file());
    await expect(nodeRelevamientoStore.writeSteps(dir, { profile: {} })).rejects.toThrow(/not found/);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe('readBrief and writeBrief (US-19 FR-010)', () => {
  it('reads the brief, replaces it whole, keeps the steps and the other keys, and leaves no temp file', async () => {
    expect(await nodeRelevamientoStore.readBrief(dir)).toEqual({ name: 'x' });
    await nodeRelevamientoStore.writeBrief(dir, { name: { text: 'y' } });
    expect(await read()).toEqual({
      $schemaVersion: 1,
      brief: { name: { text: 'y' } },
      steps: { inventory: { a: 1 }, other: { keep: true } },
    });
    expect(await readdir(dir)).toEqual(['relevamiento.json']);
  });
});
