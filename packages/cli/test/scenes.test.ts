// Rules (US-27 FR-007, T015 to T017): the base composition picks the variant where the confirmed content shines, by how
// much there is and how long it is; at most 3 sections of a page move with the scroll and never two in a row, as the
// template's own rule asks (src/lib/rhythm.ts); a section left without a scene takes a still variant.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_SCENES, pickVariants } from '../src/domain/scenes.ts';
import type { SectionType } from '../src/domain/sections.ts';

const LIBRARY = fileURLToPath(new URL('../../../templates/site/src/sections/', import.meta.url));
const available = Object.fromEntries(
  readdirSync(LIBRARY, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => [
      entry.name,
      readdirSync(path.join(LIBRARY, entry.name)).map((file) => file.replace(/\.astro$/, '')),
    ]),
);
const photo = { file: 'x', alt: 'x' };
const people = (n: number, without = 0) => Array.from({ length: n }, (_, i) => (i < without ? {} : { photo }));
const photos = (n: number) => Array.from({ length: n }, () => photo);
const quotes = (n: number, length = 40) => Array.from({ length: n }, () => ({ text: 'á'.repeat(length) }));
const services = (n: number, length = 12) => [{ items: Array.from({ length: n }, () => 'x'.repeat(length)) }];
const pick = (type: SectionType, brief: Record<string, unknown>) =>
  pickVariants(brief, [type], available)[type]?.variant;
const FULL = { team: people(3), gallery: photos(5), testimonials: quotes(4), sections: services(5), prices: [{}] };

describe('the variant that suits the content', () => {
  it.each<[SectionType, string, Record<string, unknown>, string | undefined]>([
    ['team', '2 people with photo', { team: people(2) }, 'Escena'],
    ['team', '6 people with photo', { team: people(6) }, 'Escena'],
    ['team', 'one without', { team: people(3, 1) }, 'Letras'],
    ['team', 'nobody with photo', { team: people(3, 3) }, 'Letras'],
    [
      'team',
      'a bio that fits',
      { team: people(2).map((p) => ({ ...p, role: 'x'.repeat(22), bio: 'x'.repeat(182) })) },
      'Escena',
    ],
    [
      'team',
      'a long bio',
      { team: people(2).map((p) => ({ ...p, role: 'x'.repeat(22), bio: 'x'.repeat(183) })) },
      undefined,
    ],
    ['team', 'one person', { team: people(1) }, undefined],
    ['team', '7 people', { team: people(7) }, undefined],
    ['gallery', '3 photos', { gallery: photos(3) }, 'Escena'],
    ['gallery', '2 photos', { gallery: photos(2) }, undefined],
    ['testimonials', '2 short', { testimonials: quotes(2, 150) }, 'Apilados'],
    ['testimonials', 'a long one', { testimonials: quotes(2, 151) }, 'Carrusel'],
    [
      'testimonials',
      'a long context',
      { testimonials: quotes(2).map((q) => ({ ...q, context: 'x'.repeat(61) })) },
      'Carrusel',
    ],
    ['testimonials', '7', { testimonials: quotes(7) }, 'Carrusel'],
    ['testimonials', 'one', { testimonials: quotes(1) }, undefined],
    ['services', '3 short', { sections: services(3, 48) }, 'Iluminada'],
    ['services', '8 and a note', { sections: [...services(8), { body: 'x' }] }, 'Iluminada'],
    ['services', '2', { sections: services(2) }, undefined],
    ['services', '9', { sections: services(9) }, undefined],
    ['services', 'a long one', { sections: services(3, 49) }, undefined],
    ['services', 'only notes', { sections: [{ body: 'x' }] }, undefined],
    ['services', 'nothing', {}, undefined],
    ['prices', 'any', { prices: [{}] }, 'Tarjetas'],
    ['hours', 'any', FULL, undefined],
  ])('%s, %s', (type, _, brief, variant) => {
    expect(pick(type, brief)).toBe(variant);
  });

  it('says why, and never picks a variant the site does not have', () => {
    expect(pickVariants({ team: people(3, 1) }, ['team'], available).team).toEqual({
      variant: 'Letras',
      reason: 'falta la foto de alguien del equipo',
    });
    expect(pickVariants(FULL, ['team', 'prices'], { team: ['Clasica'] })).toEqual({});
  });
});

describe('the limits are the ones of the template', () => {
  const lib = (file: string) => import(new URL(`../../../templates/site/src/lib/${file}`, import.meta.url).href);

  it('picks a scene for a team only when the section would be one', async () => {
    const { sceneOf } = await lib('team.ts');
    for (const n of [1, 2, 6, 7])
      for (const role of [10, 22, 23, 80])
        for (const bio of [0, 100, 156, 157, 182, 183, 400]) {
          const team = people(n).map((p) => ({ ...p, role: 'x'.repeat(role), bio: 'x'.repeat(bio) }));
          expect([n, role, bio, pick('team', { team }) === 'Escena']).toEqual([
            n,
            role,
            bio,
            sceneOf(team) !== undefined,
          ]);
        }
  });

  it('piles the testimonials only when the section would pile them', async () => {
    const { canPile } = await lib('quotes.ts');
    for (const n of [2, 6, 7])
      for (const length of [150, 151])
        for (const context of [0, 60, 61]) {
          const testimonials = quotes(n, length).map((q) => ({ ...q, context: 'x'.repeat(context) }));
          expect([n, length, context, pick('testimonials', { testimonials }) === 'Apilados']).toEqual([
            n,
            length,
            context,
            canPile(testimonials),
          ]);
        }
  });
});

describe('not everything moves (FR-007)', () => {
  const TYPES: SectionType[] = ['hero', 'services', 'gallery', 'team', 'prices', 'testimonials', 'contact'];
  const scenes = async (types: readonly SectionType[]) => {
    const { scrolls } = await import(new URL('../../../templates/site/src/lib/rhythm.ts', import.meta.url).href);
    const picks = pickVariants(FULL, types, available);
    const keys = types.map((type) => [type, picks[type]?.variant ?? 'Clasica'].join('/'));
    // The template's own rule: it throws when two scenes are next to each other.
    const moving: boolean[] = scrolls(keys);
    return { keys, moving: keys.filter((key, i) => moving[i] && !key.startsWith('hero/')) };
  };

  it('people first: beside them the photos and the words stay still', async () => {
    const { keys, moving } = await scenes(TYPES);
    expect(keys).toEqual([
      'hero/Clasica',
      'services/Iluminada',
      'gallery/Clasica',
      'team/Escena',
      'prices/Tarjetas',
      'testimonials/Apilados',
      'contact/Clasica',
    ]);
    expect(moving).toHaveLength(MAX_SCENES);
  });

  it('testimonials next to a scene go in the carousel, which does not move with the page', async () => {
    const { keys } = await scenes(['hero', 'team', 'testimonials']);
    expect(keys).toEqual(['hero/Clasica', 'team/Escena', 'testimonials/Carrusel']);
  });

  it('in any order there are at most 3, and never two in a row', async () => {
    const rotate = (n: number): SectionType[] => [...TYPES.slice(1 + n), ...TYPES.slice(1, 1 + n)];
    const spread: SectionType[] = ['services', 'hours', 'team', 'about', 'gallery', 'faq', 'testimonials'];
    for (const types of [spread, ...[0, 1, 2, 3, 4, 5].flatMap((n) => [rotate(n), rotate(n).reverse()])])
      expect((await scenes(types)).moving.length).toBeLessThanOrEqual(MAX_SCENES);
    expect((await scenes(spread)).moving).toHaveLength(MAX_SCENES);
  });
});
