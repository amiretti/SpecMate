// Control "Peso" (US-20 FR-009, ADR-0030): the HTML + CSS + JS a section variant adds to the page, measured as the
// bytes of those files in a build with the variant minus the same bytes in a build without it (the baseline).
// Threshold: at most 30 KB (30 720 bytes). Images are not counted: dist-assets already caps them at 250 KB.
// A control that cannot measure (no baseline, no HTML) fails, never passes (constitution VI).
// Usage: node scripts/controls/weight.mjs <buildDir> --baseline <buildDirWithoutTheSection>
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles } from '../../test/lib/scan.mjs';

export const LIMIT = 30 * 1024;
const KINDS = { '.html': 'html', '.css': 'css', '.js': 'js', '.mjs': 'js' };

/** Bytes of HTML, CSS and JS in a build, per kind. */
async function measure(dir) {
  const bytes = { html: 0, css: 0, js: 0 };
  for (const file of await listFiles(dir)) {
    const kind = KINDS[path.extname(file)];
    if (kind) bytes[kind] += (await stat(file)).size;
  }
  if (bytes.html === 0) throw new Error(`no HTML pages in ${dir}`);
  return bytes;
}

/** @returns {Promise<{ ok: boolean, violations: string[] }>} */
export async function run(dir, { baseline } = {}) {
  let growth;
  try {
    if (!baseline) throw new Error('no baseline build to compare with');
    const [withSection, without] = await Promise.all([measure(dir), measure(baseline)]);
    growth = Object.fromEntries(Object.keys(withSection).map((kind) => [kind, withSection[kind] - without[kind]]));
  } catch (error) {
    return { ok: false, violations: [`could not measure ${dir}: ${error.message}`] };
  }
  const total = growth.html + growth.css + growth.js;
  if (total <= LIMIT) return { ok: true, violations: [] };
  const parts = Object.entries(growth).map(([kind, n]) => `${kind} ${n < 0 ? '' : '+'}${n}`);
  return {
    ok: false,
    violations: [
      `${total} bytes of HTML, CSS and JS over the page without the section (limit ${LIMIT}): ${parts.join(', ')}`,
    ],
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--baseline');
  // A --baseline without a directory leaves no baseline, so the control fails instead of measuring the cwd.
  const value = at === -1 ? undefined : args[at + 1];
  const baseline = value && !value.startsWith('--') ? path.resolve(value) : undefined;
  const rest = at === -1 ? args : [...args.slice(0, at), ...args.slice(at + 2)];
  const dir = path.resolve(rest[0] ?? 'dist');
  const { ok, violations } = await run(dir, { baseline });
  for (const v of violations) console.error(`check:weight FAIL ${v}`);
  console.log(
    ok ? `check:weight OK: at most ${LIMIT} bytes of HTML, CSS and JS added` : 'check:weight: over the limit',
  );
  process.exitCode = ok ? 0 : 1;
}
