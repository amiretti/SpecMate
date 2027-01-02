// Rule (ADR-0044 points 1 and 6; constitution, "Stack y dependencias"): what the CLI runs with is fixed to an exact
// version and has a license of the list. The two that are not on it are let in by name, and no other;
// one more has a license of the list (two clauses) that its package.json writes as plain "BSD".
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const ALLOWED = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'ISC'];
/** Permissive, and accepted package by package in ADR-0044. */
const EXCEPTIONS: Readonly<Record<string, string>> = { pako: '(MIT AND Zlib)', argparse: 'PSF-2.0' };
/** Its LICENSE is the BSD of two clauses: checked below, since its name alone does not say which. */
const NAMED_BSD = 'duck';

type Package = { version: string; license?: string; dependencies?: Record<string, string>; hasInstallScript?: boolean };
const read = async (url: string) => JSON.parse(await readFile(new URL(url, import.meta.url), 'utf8'));
const { dependencies } = (await read('../package.json')) as { dependencies: Record<string, string> };
const { packages } = (await read('../../../package-lock.json')) as { packages: Record<string, Package> };

/** Every package the CLI runs with: its own and the ones those bring, as npm installs them. */
function installed(): Map<string, Package> {
  const found = new Map<string, Package>();
  const visit = (name: string, from: string) => {
    let at = from;
    while (at !== '' && !packages[`${at}/node_modules/${name}`])
      at = at.replace(/(?:^|\/)node_modules\/(?:@[^/]+\/)?[^/]+$|^[^/]+\/[^/]+$/, '');
    const key = at === '' ? `node_modules/${name}` : `${at}/node_modules/${name}`;
    const entry = packages[key];
    if (!entry) throw new Error(`${name} is not in package-lock.json`);
    if (found.has(key)) return;
    found.set(key, entry);
    for (const next of Object.keys(entry.dependencies ?? {})) visit(next, key);
  };
  for (const name of Object.keys(dependencies)) visit(name, 'packages/cli');
  return found;
}

/** Any of the licenses of an "A OR B" is enough. */
const allowed = (name: string, license = '') =>
  EXCEPTIONS[name] === license ||
  (name === NAMED_BSD && license === 'BSD') ||
  license
    .replace(/[()]/g, '')
    .split(' OR ')
    .some((one) => ALLOWED.includes(one));

describe('what the CLI runs with', () => {
  it('is what ADR-0044 decided, each in an exact version', () => {
    expect(Object.keys(dependencies).sort()).toEqual(['jszip', 'mammoth', 'unpdf']);
    for (const version of Object.values(dependencies)) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('has only licenses of the list, and runs nothing when installed', () => {
    const all = [...installed()].map(([key, entry]) => ({
      name: key.split('node_modules/').at(-1) as string,
      ...entry,
    }));
    expect(all.length).toBeGreaterThanOrEqual(20);
    expect(
      all.filter(({ name, license }) => !allowed(name, license)).map(({ name, license }) => `${name}: ${license}`),
    ).toEqual([]);
    expect(all.filter((one) => one.hasInstallScript).map(({ name }) => name)).toEqual([]);
  });

  it('the one that says only "BSD" is the one of two clauses', async () => {
    const text = await readFile(new URL(`../../../node_modules/${NAMED_BSD}/LICENSE`, import.meta.url), 'utf8');
    expect(text).toMatch(/Redistributions of source code/);
    expect(text).toMatch(/Redistributions in binary form/);
    expect(text).not.toMatch(/3\. |endorse|advertising/i);
  });

  it.each([
    ['x', 'GPL-3.0-only', false],
    ['x', '(MIT OR GPL-3.0-or-later)', true],
    ['x', '(MIT AND Zlib)', false],
    ['x', undefined, false],
  ])('the rule, on %s with %s', (name, license, result) => expect(allowed(name, license)).toBe(result));
});
