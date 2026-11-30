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
];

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
