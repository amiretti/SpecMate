// SiteBrief over the site's own src/lib/site.ts (US-19 plan decision 3, as node-site-tokens.ts does for tokens): the
// brief schema has one definition, in the template, and each client site keeps the one of its template version. The
// module is loaded as is (Node strips its erasable types); it is the site repo of Harvi, reviewed by `security`.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SiteBrief } from '../application/ports.ts';
import { SpecmateError } from '../domain/errors.ts';

export const nodeSiteBrief: SiteBrief = {
  async validate(siteDir, relevamiento) {
    const file = path.join(siteDir, 'src', 'lib', 'site.ts');
    let loaded: { parseRelevamiento?: unknown };
    try {
      loaded = await import(pathToFileURL(file).href);
    } catch (error) {
      throw new SpecmateError(`cannot load ${file}: ${(error as Error).message}`);
    }
    const { parseRelevamiento } = loaded;
    if (typeof parseRelevamiento !== 'function')
      throw new SpecmateError(
        `${file} does not export parseRelevamiento: update it from templates/site/src/lib/site.ts`,
      );
    try {
      parseRelevamiento(relevamiento, { root: siteDir });
    } catch (error) {
      throw new SpecmateError(`the brief does not pass the site schema: ${(error as Error).message}`);
    }
  },
};
