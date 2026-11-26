// Contract (US-18 AC-14, D7-B): a steps.logo resolved with a file, turned into the shape of brief.logo, passes the
// parseRelevamiento of the site template once the files are copied. The template's validator is imported the way
// src/infrastructure/node-site-tokens.ts imports the template's tokens: the schema has one definition.
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { isLogoResolved, logoForBrief, parseLogoStep } from '../src/domain/logo.ts';
import { type Fixture, makeFixture, SLUG } from './lib/client-fixture.ts';

const EXAMPLE = fileURLToPath(
  new URL('../../../templates/site/src/data/examples/address.relevamiento.json', import.meta.url),
);
// The template's own validator, loaded as is: the schema has one definition (tsc does not follow it: other lib target).
const TEMPLATE_SITE = fileURLToPath(new URL('../../../templates/site/src/lib/site.ts', import.meta.url));
const { parseRelevamiento } = (await import(pathToFileURL(TEMPLATE_SITE).href)) as {
  parseRelevamiento: (input: unknown, options: { root: string }) => { logo?: unknown };
};
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});

async function briefWith(logo: unknown) {
  const example = JSON.parse(await readFile(EXAMPLE, 'utf8'));
  delete example.steps;
  example.brief.logo = logo;
  return example;
}

describe('steps.logo -> brief.logo against the template (AC-14)', () => {
  it('passes parseRelevamiento with the copied files, light and dark, and keeps the alt', async () => {
    fx = await makeFixture({
      'logos/logo.svg': { kind: 'logo', content: SVG },
      'logos/logo-oscuro.png': { kind: 'logo', content: PNG },
    });
    const res = fx.run([
      'logo',
      SLUG,
      'file',
      'logos/logo.svg',
      '--alt',
      'Logo de Peluquería Ana',
      '--dark',
      'logos/logo-oscuro.png',
      ...fx.clients(),
    ]);
    expect(res.status).toBe(0);
    const step = parseLogoStep(await fx.step('logo'));
    expect(isLogoResolved(step)).toBe(true);
    const logo = logoForBrief(step);
    expect(logo).toBeDefined();
    const site = parseRelevamiento(await briefWith(logo), { root: fx.site });
    expect(site.logo).toEqual({
      light: 'src/assets/brand/logo-claro.svg',
      dark: 'src/assets/brand/logo-oscuro.png',
      alt: 'Logo de Peluquería Ana',
    });
  });

  it('passes with the light file alone, and a logo without its copy would not pass', async () => {
    fx = await makeFixture({ 'logos/logo.svg': { kind: 'logo', content: SVG } });
    fx.run(['logo', SLUG, 'file', 'logos/logo.svg', '--alt', 'Logo', ...fx.clients()]);
    const logo = logoForBrief(parseLogoStep(await fx.step('logo')));
    expect(parseRelevamiento(await briefWith(logo), { root: fx.site }).logo).toMatchObject({ alt: 'Logo' });
    const other = await makeFixture({}, {}, 'specmate-nologo-');
    const input = await briefWith(logo);
    try {
      expect(() => parseRelevamiento(input, { root: other.site })).toThrow(/brief.logo.light/);
    } finally {
      await other.cleanup();
    }
  });
});
