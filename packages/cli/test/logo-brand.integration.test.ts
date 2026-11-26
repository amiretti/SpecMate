// Rules (security review of US-18, M2 and B1): a failure while copying the logo leaves the old copy and the old
// steps.logo as they were, with no temp file; the brand folder is never created through a link that leaves the site.
import { mkdir, mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { type Fixture, makeFixture, SLUG } from './lib/client-fixture.ts';

const OLD = '<svg xmlns="http://www.w3.org/2000/svg" id="old"/>';
const NEW = '<svg xmlns="http://www.w3.org/2000/svg" id="new"/>';
const DARK = '<svg xmlns="http://www.w3.org/2000/svg" id="dark"/>';
const FILES = {
  'logos/viejo.svg': { kind: 'logo', content: OLD },
  'logos/oscuro.svg': { kind: 'logo', content: DARK },
  'logos/nuevo.svg': { kind: 'logo', content: NEW },
};

let fx: Fixture;
let outside: string | undefined;
afterEach(async () => {
  await fx?.cleanup();
  if (outside) await rm(outside, { recursive: true, force: true });
  outside = undefined;
});
const fileLogo = (...args: string[]) => fx.run(['logo', SLUG, 'file', ...args, ...fx.clients()]);
const brand = () => path.join(fx.site, 'src', 'assets', 'brand');

describe('a failure while copying (M2)', () => {
  it('leaves the old light file, the old step and no temp file when the dark copy cannot be written', async () => {
    fx = await makeFixture(FILES);
    expect(fileLogo('1', '--alt', 'Viejo').status).toBe(0);
    const stepBefore = await fx.step('logo');
    const rawBefore = await fx.raw();
    expect(await readFile(path.join(brand(), 'logo-claro.svg'), 'utf8')).toBe(OLD);
    await mkdir(path.join(brand(), 'logo-oscuro.svg'));
    const res = fileLogo('3', '--alt', 'Nuevo', '--dark', '2');
    expect(res.status).toBe(1);
    expect(res.err).toContain('logo-oscuro.svg');
    expect(await readFile(path.join(brand(), 'logo-claro.svg'), 'utf8')).toBe(OLD);
    expect(await fx.step('logo')).toEqual(stepBefore);
    expect(await fx.raw()).toBe(rawBefore);
    expect((await readdir(brand())).sort()).toEqual(['logo-claro.svg', 'logo-oscuro.svg']);
  });
});

describe('the brand folder and links (B1)', () => {
  it('refuses a src that is a link out of the site, and creates nothing outside', async () => {
    fx = await makeFixture(FILES);
    outside = await mkdtemp(path.join(tmpdir(), 'specmate-outside-'));
    try {
      await symlink(outside, path.join(fx.site, 'src'), 'junction');
    } catch {
      return; // no permission to create links on this machine
    }
    const before = await fx.raw();
    const res = fileLogo('1', '--alt', 'A');
    expect(res.status).toBe(1);
    expect(res.err).toMatch(/link/);
    expect(await readdir(outside)).toEqual([]);
    expect(await fx.raw()).toBe(before);
  });

  it('refuses an assets folder that is a link, and creates nothing behind it', async () => {
    fx = await makeFixture(FILES);
    outside = await mkdtemp(path.join(tmpdir(), 'specmate-outside-'));
    await mkdir(path.join(fx.site, 'src'));
    try {
      await symlink(outside, path.join(fx.site, 'src', 'assets'), 'junction');
    } catch {
      return;
    }
    const res = fileLogo('1', '--alt', 'A');
    expect(res.status).toBe(1);
    expect(await readdir(outside)).toEqual([]);
  });
});
