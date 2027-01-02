// Finds the uses of the network, or of a way to reach it, in TypeScript source: `fetch` (called or not), `WebSocket`
// and the import (static, dynamic or require) of the Node modules and packages that open connections or start
// processes. Own implementation, like the architecture rule: one rule, no dependency.
const MODULES = ['http', 'https', 'http2', 'net', 'dns', 'tls', 'dgram', 'undici', 'child_process'];
const SPECIFIER = new RegExp(
  String.raw`(?:from\s*|import\s*\(\s*|import\s*|require\s*\(\s*)['"]((?:node:)?(?:${MODULES.join('|')}))(?:/[^'"]*)?['"]`,
  'g',
);
const IDENTIFIERS: [string, RegExp][] = [
  ['fetch', /(?<![\w$])fetch(?![\w$])/],
  ['WebSocket', /(?<![\w$])WebSocket(?![\w$])/],
  ['EventSource', /(?<![\w$])EventSource(?![\w$])/],
  ['XMLHttpRequest', /(?<![\w$])XMLHttpRequest(?![\w$])/],
  ['sendBeacon', /(?<![\w$])sendBeacon(?![\w$])/],
  ['getBuiltinModule', /(?<![\w$])getBuiltinModule(?![\w$])/],
];

/** Every module from outside src/ its files may import: whatever is not here is a way out until it is looked at. */
const BUILTINS = new Set([
  'node:child_process',
  'node:crypto',
  'node:fs',
  'node:fs/promises',
  'node:path',
  'node:url',
  'node:util',
]);
/** The files that load the modules of the client's site, by the path of the file and nothing else. */
const SITE_LOADERS = new Set([
  'infrastructure/node-site-brief.ts',
  'infrastructure/node-site-composition.ts',
  'infrastructure/node-site-tokens.ts',
]);

/** What only the conversion of documents may import (US-26, ADR-0044): its thread, and in it the three libraries. */
const DOCUMENT_MODULES: Readonly<Record<string, readonly string[]>> = {
  'infrastructure/node-document-reader.ts': ['node:worker_threads'],
  'infrastructure/document-worker.ts': ['node:worker_threads', 'jszip', 'mammoth', 'unpdf'],
};

/** The modules from outside that are not on the list, and the imports whose module is not written in the code. */
function otherModules(name: string, source: string): string[] {
  const code = source.replace(/^\s*\/\/.*$/gm, '');
  const written = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
  const found = [...code.matchAll(written)].map((match) => match[2] as string);
  const others = found.filter(
    (module) => !module.startsWith('.') && !BUILTINS.has(module) && !DOCUMENT_MODULES[name]?.includes(module),
  );
  const site = SITE_LOADERS.has(name) ? /\bimport\s*\(\s*pathToFileURL\(file\)\.href\s*\)/g : /(?!)/g;
  if (/\bimport\s*\(\s*(?!['"])/.test(code.replace(site, ''))) others.push('import(…)');
  return others;
}

/** What the code uses, in order of appearance, each once: the identifier or the module as it was written. */
export function networkUses(source: string): string[] {
  const code = source.replace(/^\s*\/\/.*$/gm, '');
  const found: { at: number; name: string }[] = [];
  for (const [name, pattern] of IDENTIFIERS) {
    const at = code.search(pattern);
    if (at !== -1) found.push({ at, name });
  }
  for (const match of code.matchAll(SPECIFIER)) found.push({ at: match.index ?? 0, name: match[1] as string });
  return [...new Set(found.sort((a, b) => a.at - b.at).map((use) => use.name))];
}

/** What each file under src/ may use, and nothing else: the local git, and the one connection of the CLI (ADR-0043). */
const ALLOWED: Readonly<Record<string, string>> = {
  'infrastructure/git-cli.ts': 'node:child_process',
  'infrastructure/overpass-street-map.ts': 'fetch',
};
export const STREET_MAP = 'infrastructure/overpass-street-map.ts';
export const STREET_MAP_ENDPOINT = 'https://overpass-api.de/api/interpreter';

/** The uses of the network in a file, by its path under src/ with "/", that it is not allowed. */
export const forbiddenUses = (name: string, source: string): string[] => [
  ...new Set([...networkUses(source).filter((use) => ALLOWED[name] !== use), ...otherModules(name, source)]),
];

/** Why the street map adapter could reach another host than its own; [] when it cannot. */
export function endpointProblems(source: string): string[] {
  const code = source.replace(/^\s*\/\/.*$/gm, '');
  const problems: string[] = [];
  const addresses = code.match(/[a-z][a-z0-9+.-]*:\/\/[^'"`\s]*/gi) ?? [];
  if (addresses.length !== 1 || !code.includes(`const ENDPOINT = '${STREET_MAP_ENDPOINT}';`))
    problems.push(`its only address must be ENDPOINT, ${STREET_MAP_ENDPOINT}; it has: ${addresses.join(', ')}`);
  // Every mention of it is a call to the constant: it is not passed around, renamed nor given another address.
  const uses = code.match(/(?<![\w$])fetch(?![\w$])/g)?.length ?? 0;
  const calls = code.match(/(?<![\w$.])fetch\(ENDPOINT,/g)?.length ?? 0;
  if (uses !== 1 || calls !== 1) problems.push('must call fetch(ENDPOINT, ...) once and use it nowhere else');
  if (!code.includes("redirect: 'error'")) problems.push("must refuse redirects (redirect: 'error')");
  if (/(?<![\w$])(?:process|globalThis|eval|Function|import\s*\(|require)(?![\w$])/.test(code))
    problems.push('must not read the environment nor load code');
  for (const [, from] of code.matchAll(/from\s*'([^']+)'/g))
    if (!['../application/ports.ts', '../domain/errors.ts'].includes(from as string))
      problems.push(`must not import ${from}`);
  return problems;
}
