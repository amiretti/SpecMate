// Rule (security review of US-18, M2): the logo is staged, then recorded, then put in place. Both copies are written as
// temp files first; the step is written after; the renames come last. Any failure before the renames discards the temps
// and leaves the old files and the old step as they were. Ports are faked here to observe the order.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { type LogoDeps, setLogoFile } from '../src/application/logo-step.ts';

const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
const HASH = createHash('sha256').update(SVG).digest('hex');
const INVENTORY = {
  version: 1,
  summary: { files: 1, ignored: 0, omitted: 0 },
  missing: [],
  entries: [{ path: 'logos/logo.svg', kind: 'logo', detectedKind: 'logo', sha256: HASH, notices: [] }],
  omitted: [],
};

function fakes(options: { stageFails?: boolean; writeStepFails?: boolean }) {
  const calls: string[] = [];
  const deps = {
    now: () => new Date('2026-11-26T00:00:00Z'),
    specmateRoot: async () => 'specmate',
    folder: {
      realPath: async (dir: string) => dir,
      isInside: () => false,
      readFile: async () => ({ bytes: SVG, sha256: HASH }),
    },
    relevamiento: {
      file: () => 'relevamiento.json',
      readStep: async (_dir: string, name: string) => (name === 'inventory' ? INVENTORY : undefined),
      writeStep: async () => {
        calls.push('writeStep');
        if (options.writeStepFails) throw new Error('disk full');
      },
    },
    brand: {
      stage: async (_dir: string, files: { name: string }[]) => {
        calls.push(`stage ${files.map((file) => file.name).join(',')}`);
        if (options.stageFails) throw new Error('cannot stage');
        return {
          commit: async () => void calls.push('commit'),
          discard: async () => void calls.push('discard'),
        };
      },
    },
  } as unknown as LogoDeps;
  return { calls, deps };
}

const request = { clientsRoot: 'clientes', clientDir: 'clientes/c', siteDir: 'sitio', light: '1', alt: 'Logo' };

describe('setLogoFile, in order (M2)', () => {
  it('stages the copies, records the step, and only then puts the copies in place', async () => {
    const { calls, deps } = fakes({});
    await setLogoFile(request, deps);
    expect(calls).toEqual(['stage logo-claro.svg', 'writeStep', 'commit']);
  });

  it('discards the staged copies, and puts nothing in place, when the step cannot be written', async () => {
    const { calls, deps } = fakes({ writeStepFails: true });
    await expect(setLogoFile(request, deps)).rejects.toThrow('disk full');
    expect(calls).toEqual(['stage logo-claro.svg', 'writeStep', 'discard']);
  });

  it('records nothing when the copies cannot be staged', async () => {
    const { calls, deps } = fakes({ stageFails: true });
    await expect(setLogoFile(request, deps)).rejects.toThrow('cannot stage');
    expect(calls).toEqual(['stage logo-claro.svg']);
  });
});
