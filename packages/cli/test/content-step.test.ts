// Rule (US-25 FR-006; the logo's precedent, logo-step.test.ts): a confirmed photo is staged, then recorded, then put in
// place. A failure before the renames discards the temp files and leaves the old step. A failure in the renames also puts
// the old step back, so the same confirm can be run again. The client folder is only resolved when a photo needs it.
// Ports are faked here to make each step fail and to observe the order. The client is invented (constitution XII).
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { type ContentDeps, content } from '../src/application/content-step.ts';

const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const HASH = createHash('sha256').update(JPG).digest('hex');
const INVENTORY = {
  version: 1,
  summary: { files: 1, ignored: 0, omitted: 0 },
  missing: [],
  entries: [{ path: 'fotos/a.jpg', kind: 'photo', detectedKind: 'photo', sha256: HASH, width: 2000, notices: [] }],
  omitted: [],
};
const SAVED = {
  version: 1,
  cover: [],
  sections: [
    { value: { title: 'Servicios', text: 'Frenos' }, source: 'a.txt', quote: 'arreglo de frenos', state: 'found' },
  ],
  team: [],
  prices: [],
  testimonials: [],
  gallery: [
    { value: {}, source: 'fotos/a.jpg', photo: { file: 'fotos/a.jpg', sha256: HASH, alt: 'El local' }, state: 'found' },
  ],
  custom: {},
};
const COPY = `gallery-${HASH.slice(0, 8)}.jpg`;

/** `writes` says, in order, whether each writeStep works; the ones not listed do. */
function fakes(options: { writes?: boolean[]; commitFails?: boolean } = {}) {
  const calls: string[] = [];
  const writes = [...(options.writes ?? [])];
  let step: unknown = SAVED;
  const deps = {
    now: () => new Date('2026-12-29T00:00:00Z'),
    specmateRoot: async () => 'specmate',
    folder: {
      realPath: async (dir: string) => {
        if (dir.startsWith('clientes')) calls.push('client folder');
        return dir;
      },
      isInside: () => false,
      readFile: async () => ({ bytes: JPG, sha256: HASH }),
    },
    relevamiento: {
      file: () => 'relevamiento.json',
      readStep: async (_dir: string, name: string) => (name === 'inventory' ? INVENTORY : step),
      writeStep: async (_dir: string, _name: string, value: unknown) => {
        calls.push('writeStep');
        if (writes.shift() === false) throw new Error('disk full');
        step = value;
      },
    },
    photos: {
      stage: async (_dir: string, files: { name: string }[]) => {
        calls.push(`stage ${files.map(({ name }) => name).join(',')}`);
        return {
          commit: async () => {
            calls.push('commit');
            if (options.commitFails) throw new Error('EPERM: target is locked');
          },
          discard: async () => void calls.push('discard'),
        };
      },
    },
  } as unknown as ContentDeps;
  return { calls, deps, step: () => step };
}

const confirm = (target: string) => ({
  action: 'confirm' as const,
  target,
  siteDir: 'sitio',
  client: { clientsRoot: 'clientes', clientDir: 'clientes/c' },
});
const steps = (calls: string[]) => calls.filter((call) => call !== 'client folder');

describe('content confirm of a photo, in order', () => {
  it('stages the copy, records the step, and only then puts the copy in place', async () => {
    const { calls, deps } = fakes();
    await content(confirm('gallery1'), deps);
    expect(steps(calls)).toEqual([`stage ${COPY}`, 'writeStep', 'commit']);
  });

  it('discards the staged copy, and puts nothing in place, when the step cannot be written', async () => {
    const { calls, deps, step } = fakes({ writes: [false] });
    await expect(content(confirm('gallery1'), deps)).rejects.toThrow('disk full');
    expect(steps(calls)).toEqual([`stage ${COPY}`, 'writeStep', 'discard']);
    expect(step()).toEqual(SAVED);
  });

  it('when a copy cannot be put in place, nothing stays confirmed and the same confirm can be run again', async () => {
    const failing = fakes({ commitFails: true });
    await expect(content(confirm('gallery1'), failing.deps)).rejects.toThrow(
      /could not be put in place \(EPERM: target is locked\): nothing was confirmed.*again/,
    );
    expect(steps(failing.calls)).toEqual([`stage ${COPY}`, 'writeStep', 'commit', 'discard', 'writeStep']);
    expect(failing.step()).toEqual(SAVED);
  });

  it('when the old step cannot be put back either, it says how to recover', async () => {
    const { deps } = fakes({ commitFails: true, writes: [true, false] });
    await expect(content(confirm('gallery1'), deps)).rejects.toThrow(/remove gallery1 and propose it again/);
  });
});

describe('content confirm of a text', () => {
  it('does not open the client folder, even when its root is known', async () => {
    const { calls, deps } = fakes();
    await content(confirm('sections1'), deps);
    expect(calls).toEqual(['writeStep']);
  });
});
