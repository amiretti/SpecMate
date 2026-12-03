// Rule (US-20 FR-009, AC-9, AC-10; ADR-0030): a variant is verified alone on an invented brief, with no client site: it
// passes accessibility (axe, contrast included), behaviour (the real CSP at 360, 768 and 1280 px), HTML and weight; a
// variant with a pair of colours without enough contrast, or with an inline script, fails the control that applies,
// naming the variant. Weight is the HTML + CSS + JS a variant adds to the page without it, at most 30 KB.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { LIMIT, run as weight } from '../scripts/controls/weight.mjs';
import { root } from './lib/build.mjs';
import { fixtureSections } from './lib/template-copy.mjs';

const dirs = [];
/** A build folder holding `files` ({ rel: text }), in a temp dir removed after the run. */
async function build(files) {
  const dir = await mkdtemp(path.join(tmpdir(), 'weight-'));
  dirs.push(dir);
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.join(dir, path.dirname(rel)), { recursive: true });
    await writeFile(path.join(dir, rel), text);
  }
  return dir;
}
after(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));

describe('check:weight', () => {
  it('the limit is 30 KB', () => {
    assert.equal(LIMIT, 30 * 1024);
  });

  it('passes when HTML, CSS and JS grow by exactly the limit; images do not count', async () => {
    const baseline = await build({ 'index.html': '<p>a</p>', '_astro/a.css': 'p{}' });
    const dir = await build({
      'index.html': `<p>a</p>${'x'.repeat(LIMIT - 10)}`,
      '_astro/b.css': 'p{}x'.padEnd(13, 'y'),
      '_astro/photo.webp': 'z'.repeat(LIMIT * 4),
    });
    assert.deepEqual(await weight(dir, { baseline }), { ok: true, violations: [] });
  });

  it('fails one byte over the limit, with the growth of each kind', async () => {
    const baseline = await build({ 'index.html': '<p>a</p>' });
    const dir = await build({
      'index.html': `<p>a</p>${'x'.repeat(LIMIT - 99)}`,
      '_astro/a.css': 'c'.repeat(60),
      '_astro/a.js': 'j'.repeat(40),
    });
    assert.deepEqual(await weight(dir, { baseline }), {
      ok: false,
      violations: [
        `${LIMIT + 1} bytes of HTML, CSS and JS over the page without the section (limit ${LIMIT}): html +${LIMIT - 99}, css +60, js +40`,
      ],
    });
  });

  it('without a baseline it cannot measure, and fails', async () => {
    const dir = await build({ 'index.html': '<p>a</p>' });
    const { ok, violations } = await weight(dir, {});
    assert.equal(ok, false);
    assert.match(violations[0], /could not measure .*: no baseline build/);
  });

  it('the CLI with --baseline and no directory fails instead of measuring the working directory', async () => {
    const dir = await build({ 'index.html': '<p>a</p>' });
    const res = spawnSync(process.execPath, [path.join(root, 'scripts', 'controls', 'weight.mjs'), dir, '--baseline'], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /check:weight FAIL could not measure .*: no baseline build/);
  });

  it('a build without HTML cannot be measured, and fails', async () => {
    const baseline = await build({ 'index.html': '<p>a</p>' });
    const dir = await build({ '_astro/a.css': 'p{}' });
    const { ok, violations } = await weight(dir, { baseline });
    assert.equal(ok, false);
    assert.match(violations[0], /could not measure .*: no HTML pages/);
  });
});

/** Runs scripts/verify-section.mjs as a user would; returns { status, output }. */
function verify(...args) {
  const res = spawnSync(process.execPath, [path.join(root, 'scripts', 'verify-section.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  return { status: res.status, output: `${res.stdout}${res.stderr}` };
}

describe('scripts/verify-section.mjs', { concurrency: false }, () => {
  it('a healthy variant passes a11y, behavior, html and weight on the invented brief (AC-9)', () => {
    const { status, output } = verify('services/Good', '--from', fixtureSections);
    assert.equal(status, 0, output);
    for (const control of ['a11y', 'behavior', 'html', 'weight']) {
      assert.match(output, new RegExp(`verify-section services/Good: check:${control} OK`));
    }
    assert.match(output, /verify-section services\/Good: 4\/4 controls passed/);
  });

  it('a pair of colours without contrast fails check:a11y naming the variant (AC-10)', () => {
    const { status, output } = verify('services/LowContrast', '--from', fixtureSections);
    assert.equal(status, 1, output);
    assert.match(output, /verify-section services\/LowContrast: check:a11y FAIL .*color-contrast/);
    assert.match(output, /verify-section services\/LowContrast: FAILED check:a11y$/m);
  });

  it('an inline script fails check:behavior (the CSP refuses it) naming the variant (AC-10)', () => {
    const { status, output } = verify('services/InlineScript', '--from', fixtureSections);
    assert.equal(status, 1, output);
    assert.match(output, /verify-section services\/InlineScript: check:behavior FAIL .*console error/);
    assert.match(output, /verify-section services\/InlineScript: FAILED check:behavior$/m);
  });

  it('a variant that breaks the library rules fails naming file, line and rule, before building', async () => {
    const from = await build({
      'services/Leaky.astro': `---\nimport './theme.css';\n---\n<section><h2>T</h2></section>\n\n<style is:global>\n  h2 { color: var(--color-text); }\n</style>\n`,
    });
    const { status, output } = verify('services/Leaky', '--from', from);
    assert.equal(status, 1, output);
    assert.match(output, /verify-section services\/Leaky: services\/Leaky\.astro:2 stylesheet import$/m);
    assert.match(output, /verify-section services\/Leaky: services\/Leaky\.astro:6 is:global$/m);
    assert.doesNotMatch(output, /check:/);
  });

  it('a variant that does not exist fails naming it, before building', () => {
    const { status, output } = verify('services/NoExiste', '--from', fixtureSections);
    assert.equal(status, 1, output);
    assert.match(output, /verify-section services\/NoExiste: .*services\/NoExiste\.astro does not exist/);
  });

  it('--from without a folder fails naming the missing argument', () => {
    const { status, output } = verify('services/Good', '--from');
    assert.equal(status, 1, output);
    assert.match(output, /verify-section services\/Good: --from needs a library folder/);
  });

  it('an entry that is not "<type>/<Variant>" fails naming it', () => {
    const { status, output } = verify('servicios/Good');
    assert.equal(status, 1, output);
    assert.match(output, /composition\[0\]: "servicios\/Good" is not "<type>\/<Variant>"/);
  });
});
