// A fake client, folder and site for the integration tests of the relevamiento steps (US-18). Everything is invented and
// lives in the system temp dir (constitution XII); `specmate` runs `src/cli/index.ts` as a real process.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../../src/cli/index.ts', import.meta.url));

export const SLUG = 'cliente-inventado';

export function specmate(args: string[], cwd: string, input?: string, env: Record<string, string | undefined> = {}) {
  const base = { ...process.env };
  delete base.SPECMATE_CLIENTS_DIR;
  const res = spawnSync(process.execPath, [entry, ...args], {
    cwd,
    env: { ...base, ...env },
    encoding: 'utf8',
    ...(input === undefined ? {} : { input }),
  });
  return { status: res.status, out: res.stdout, err: res.stderr };
}

export interface FakeFile {
  kind: string;
  /** When given the file is written in the client folder and the entry carries its sha256. */
  content?: string | Uint8Array;
}

export interface Fixture {
  work: string;
  /** Root of the client folders. */
  clientsRoot: string;
  folder: string;
  /** Where the sites live (the cwd of every command). */
  sites: string;
  site: string;
  raw: () => Promise<string>;
  json: () => Promise<{ steps: Record<string, unknown>; brief?: unknown }>;
  // biome-ignore lint/suspicious/noExplicitAny: a test helper over invented JSON, read with the shape each test expects
  step: (name: string) => Promise<any>;
  /** Runs `specmate <args>` from the sites dir. */
  run: (args: string[], input?: string) => ReturnType<typeof specmate>;
  clients: () => string[];
  cleanup: () => Promise<void>;
}

export async function makeFixture(
  files: Record<string, FakeFile>,
  steps: Record<string, unknown> = {},
  prefix = 'specmate-steps-',
): Promise<Fixture> {
  const work = await mkdtemp(path.join(tmpdir(), prefix));
  const clientsRoot = path.join(work, 'clientes');
  const folder = path.join(clientsRoot, SLUG);
  const sites = path.join(work, 'sitios');
  const site = path.join(sites, SLUG);
  await mkdir(folder, { recursive: true });
  await mkdir(site, { recursive: true });
  const entries = [];
  for (const [file, { kind, content }] of Object.entries(files)) {
    let sha256: string | undefined;
    if (content !== undefined) {
      await mkdir(path.dirname(path.join(folder, file)), { recursive: true });
      await writeFile(path.join(folder, file), content);
      sha256 = createHash('sha256').update(content).digest('hex');
    }
    entries.push({ path: file, kind, detectedKind: kind, ...(sha256 ? { sha256 } : {}), notices: [] });
  }
  const relevamiento = path.join(site, 'relevamiento.json');
  await writeFile(
    relevamiento,
    `${JSON.stringify(
      {
        $schemaVersion: 1,
        $comment: 'Invented client for a test.',
        brief: {},
        steps: {
          other: { keep: true },
          inventory: {
            version: 1,
            summary: { files: entries.length, ignored: 0, omitted: 0 },
            missing: [],
            entries,
            omitted: [],
          },
          ...steps,
        },
      },
      null,
      2,
    )}\n`,
  );
  const raw = () => readFile(relevamiento, 'utf8');
  const json = async () => JSON.parse(await raw());
  return {
    work,
    clientsRoot,
    folder,
    sites,
    site,
    raw,
    json,
    step: async (name) => (await json()).steps[name],
    run: (args, input) => specmate(args, sites, input),
    clients: () => ['--clients', clientsRoot],
    cleanup: () => rm(work, { recursive: true, force: true }),
  };
}

/** `steps.profile` with the category confirmed (or not). */
export const profileWith = (category: string, state: 'confirmed' | 'inferred' = 'confirmed') => ({
  version: 1,
  fields: {
    'business.category': {
      state,
      value: category,
      source: 'textos/a.txt',
      ...(state === 'confirmed' ? { confirmedBy: 'Harvi, specmate profile set, 2026-11-25', delegated: false } : {}),
    },
  },
});
