// Finds the uses of the network in TypeScript source: `fetch(...)` and the import (static, dynamic or require) of the
// Node modules that open connections. Own implementation, like the architecture rule: one rule, no dependency.
const MODULES = ['http', 'https', 'net', 'dns'];
const SPECIFIER =
  /(?:from\s*|import\s*\(\s*|import\s*|require\s*\(\s*)['"]((?:node:)?(?:http|https|net|dns))(?:\/[^'"]*)?['"]/g;
const FETCH = /(?<![\w$])fetch\s*\(/;

/** What the code uses of the network, in order of appearance, each once: `fetch` or the module as it was written. */
export function networkUses(source: string): string[] {
  const code = source.replace(/^\s*\/\/.*$/gm, '');
  const found: { at: number; name: string }[] = [];
  const fetchAt = code.search(FETCH);
  if (fetchAt !== -1) found.push({ at: fetchAt, name: 'fetch' });
  for (const match of code.matchAll(SPECIFIER)) {
    const name = match[1] as string;
    if (MODULES.includes(name.replace(/^node:/, ''))) found.push({ at: match.index ?? 0, name });
  }
  return [...new Set(found.sort((a, b) => a.at - b.at).map((use) => use.name))];
}
