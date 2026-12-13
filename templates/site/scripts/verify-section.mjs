// Isolated verification of one section variant (US-20 FR-009, AC-9, AC-10; plan decision 7): checks the variant
// against the library rules (test/lib/section-rules.mjs; a finding fails before building), then builds a throwaway copy
// of the template on the invented brief test/fixtures/sites/section.mjs, once with the composition [variant] and once
// without it, and runs check:a11y (axe, contrast included), check:behavior (the real CSP at 360, 768 and 1280 px),
// check:html and check:weight (what the variant adds, at most 30 KB) on the build with it. No client site is built.
// Every line names the variant; the exit code is 0 only when the 4 controls pass.
// Usage: node scripts/verify-section.mjs <type>/<Variant> [--from <libraryDir>]   (default: src/sections)
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseComposition } from '../src/lib/sections.ts';
import { buildSite, root, writeFixture, writeFixturePhotos } from '../test/lib/build.mjs';
import { variantFindings } from '../test/lib/section-rules.mjs';
import { removeCopy, templateCopy } from '../test/lib/template-copy.mjs';
import { run as a11y } from './controls/a11y.mjs';
import { run as behavior } from './controls/behavior.mjs';
import { run as html } from './controls/html.mjs';
import { run as weight } from './controls/weight.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--from');
const fromValue = at === -1 ? path.join(root, 'src', 'sections') : args[at + 1];
const from = fromValue && !fromValue.startsWith('--') ? path.resolve(fromValue) : undefined;
const entry = (at === -1 ? args : [...args.slice(0, at), ...args.slice(at + 2)])[0] ?? '';

/** Prints `message` for the variant and ends with exit code 1. */
function fail(name, message) {
  console.error(`verify-section ${name}: ${message}`);
  process.exitCode = 1;
}

async function verify() {
  if (!from) return fail(entry, '--from needs a library folder');
  let key;
  let type;
  let variant;
  try {
    [{ key, type, variant }] = parseComposition([entry]);
  } catch (error) {
    return fail(entry, error.message);
  }
  const file = path.join(from, type, `${variant}.astro`);
  if (!existsSync(file)) return fail(key, `${type}/${variant}.astro does not exist in ${from}`);
  // The library rules first: a variant that styles outside itself fails before anything is built.
  const findings = variantFindings(`${type}/${variant}.astro`, await readFile(file, 'utf8'));
  for (const { file: name, line, rule } of findings) console.error(`verify-section ${key}: ${name}:${line} ${rule}`);
  if (findings.length) return fail(key, `FAILED the library rules (${findings.length})`);
  const copy = await templateCopy([key], from);
  try {
    const data = await writeFixture('section', path.join(copy, 'section.relevamiento.json'));
    await writeFixturePhotos('section', copy);
    const out = path.join(copy, 'out-section');
    const baseline = path.join(copy, 'out-baseline');
    for (const [dir, composition] of [
      [out, [key]],
      [baseline, []],
    ]) {
      const built = buildSite({ data, out: dir, site: copy, composition });
      if (built.status !== 0) {
        console.error(built.output);
        return fail(key, `the build ${composition.length ? 'with' : 'without'} the variant failed`);
      }
    }
    const controls = {
      a11y: () => a11y(out),
      behavior: () => behavior(out),
      html: () => html(out),
      weight: () => weight(out, { baseline }),
    };
    const failed = [];
    for (const [name, control] of Object.entries(controls)) {
      const { ok, violations } = await control();
      for (const v of violations) console.error(`verify-section ${key}: check:${name} FAIL ${v}`);
      if (ok) console.log(`verify-section ${key}: check:${name} OK`);
      else failed.push(name);
    }
    const total = Object.keys(controls).length;
    if (failed.length === 0) console.log(`verify-section ${key}: ${total}/${total} controls passed`);
    else fail(key, `FAILED ${failed.map((name) => `check:${name}`).join(', ')}`);
  } finally {
    await removeCopy(copy);
  }
}

await verify();
