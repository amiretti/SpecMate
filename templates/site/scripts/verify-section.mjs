// Isolated verification of one section variant (US-20 FR-009, AC-9, AC-10; plan decision 7): checks the variant
// against the library rules (test/lib/section-rules.mjs; a finding fails before building), then builds a throwaway copy
// of the template on the invented brief test/fixtures/sites/section.mjs, once with the composition [variant] and once
// without it, and runs check:a11y (axe, contrast included), check:behavior (the real CSP at 360, 768 and 1280 px),
// check:html and check:weight (what the variant adds, at most 30 KB) on the build with it. No client site is built.
// Every line names the variant; the exit code is 0 only when the 4 controls pass.
// An a-medida section of the site (US-25 FR-009; a-medida/<Nombre>) is verified the same way, marked custom: true, with
// the `literal text` rule too and with the invented content CUSTOM_CONTENT (test/fixtures/sites/a-medida.mjs) as
// brief.custom.<Nombre>; the build without it uses the brief without that content. One that renders nothing on it
// cannot be measured, and fails.
// Ubicación is verified over an invented map of the place (ADR-0043; test/fixtures/map/), its most demanding form.
// Usage: node scripts/verify-section.mjs <type>/<Variant> [--from <libraryDir>]   (default: src/sections)
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CUSTOM_TYPE, listEntry, parseComposition } from '../src/lib/sections.ts';
import { MAP_DATA, writeFixtureMap } from '../test/fixtures/map/index.mjs';
import { CUSTOM_CONTENT } from '../test/fixtures/sites/a-medida.mjs';
import { buildSite, root, writeFixture, writeFixturePhotos } from '../test/lib/build.mjs';
import { customFindings } from '../test/lib/section-rules.mjs';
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

/** The <main> of the home page of a build without empty containers: a section changes it when it renders something. */
const mainOf = async (dir) =>
  (await readFile(path.join(dir, 'index.html'), 'utf8'))
    .match(/<main\b[\s\S]*<\/main>/)?.[0]
    .replace(/<div\b[^>]*\bdata-ground=[^>]*>\s*<\/div>/g, '') ?? '';

/** Prints `message` for the variant and ends with exit code 1. */
function fail(name, message) {
  console.error(`verify-section ${name}: ${message}`);
  process.exitCode = 1;
}

async function verify() {
  if (!from) return fail(entry, '--from needs a library folder');
  let parsed;
  try {
    [parsed] = parseComposition([listEntry(entry)]);
  } catch (error) {
    return fail(entry, error.message);
  }
  const { key, type, variant } = parsed;
  const custom = type === CUSTOM_TYPE;
  const file = path.join(from, type, `${variant}.astro`);
  if (!existsSync(file)) return fail(key, `${type}/${variant}.astro does not exist in ${from}`);
  // The library rules first: a variant that styles outside itself fails before anything is built.
  const findings = customFindings(`${type}/${variant}.astro`, await readFile(file, 'utf8'), custom);
  for (const { file: name, line, rule } of findings) console.error(`verify-section ${key}: ${name}:${line} ${rule}`);
  if (findings.length) return fail(key, `FAILED the library rules (${findings.length})`);
  const copy = await templateCopy([key], from);
  try {
    const plain = await writeFixture('section', path.join(copy, 'section.relevamiento.json'));
    await writeFixturePhotos('section', copy);
    if (type === 'location') {
      const relevamiento = JSON.parse(await readFile(plain, 'utf8'));
      Object.assign(relevamiento.brief, MAP_DATA);
      await writeFile(plain, `${JSON.stringify(relevamiento, null, 2)}\n`);
      await writeFixtureMap(copy);
    }
    let data = plain;
    if (custom) {
      // Its content goes only to the build with it: without the section, brief.custom.<Nombre> breaks the build.
      const relevamiento = JSON.parse(await readFile(plain, 'utf8'));
      relevamiento.brief.custom = { [variant]: CUSTOM_CONTENT };
      data = path.join(copy, 'custom.relevamiento.json');
      await writeFile(data, `${JSON.stringify(relevamiento, null, 2)}\n`);
    }
    const out = path.join(copy, 'out-section');
    const baseline = path.join(copy, 'out-baseline');
    for (const [dir, composition, brief] of [
      [out, [listEntry(key)], data],
      [baseline, [], plain],
    ]) {
      const built = buildSite({ data: brief, out: dir, site: copy, composition });
      if (built.status !== 0) {
        console.error(built.output);
        return fail(key, `the build ${composition.length ? 'with' : 'without'} the variant failed`);
      }
    }
    if (custom && (await mainOf(out)) === (await mainOf(baseline)))
      return fail(key, 'renders nothing on the invented brief: there is nothing to measure');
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
