// Rules (US-18 FR-001, FR-004 to FR-006, FR-013, AC-1 to AC-4; plan "Comandos" and decision 5): `specmate sections <slug>`
// run as a real process. It shows the suggestion of the category with what is found and what is missing, records what
// Harvi confirms, removes, orders or delegates in steps.sections, and invents nothing. Clients are invented.
import { afterEach, describe, expect, it } from 'vitest';
import { type FakeFile, type Fixture, makeFixture, profileWith, SLUG } from './lib/client-fixture.ts';

const FILES: Record<string, FakeFile> = {
  'fotos/local-1.jpg': { kind: 'photo' },
  'precios.txt': { kind: 'prices' },
  'textos/quienes-somos.txt': { kind: 'text' },
};

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});
const setup = async (category: string | null = 'peluqueria', files = FILES) => {
  fx = await makeFixture(files, category ? { profile: profileWith(category) } : {});
  return fx;
};
const sections = (...args: string[]) => fx.run(['sections', SLUG, ...args]);

describe('showing the sections (FR-001, FR-003, FR-006, AC-1)', () => {
  it('lists the sections of the category with what is found and what is missing, and writes nothing', async () => {
    await setup();
    const before = await fx.raw();
    const res = sections();
    expect(res.status).toBe(0);
    expect(res.out).toContain('Category: peluqueria');
    expect(res.out).toMatch(/inferí: hero\n {4}found: fotos\/local-1\.jpg/);
    expect(res.out).toMatch(/inferí: prices\n {4}found: precios\.txt/);
    expect(res.out).toMatch(/inferí: team\n {4}missing: a file named equipo, team or staff/);
    expect(res.out).toMatch(/inferí: testimonials\n {4}missing: a file named testimonio, opinion or reseña/);
    expect(res.out).toMatch(/inferí: hours\n {4}from the business step/);
    expect(res.out).not.toMatch(/missing: .*hours/);
    expect(res.out).toContain('Confirmed: nothing yet');
    expect(await fx.raw()).toBe(before);
  });

  it('with "other" or no confirmed category there is no suggestion, the catalog is offered and nothing fails', async () => {
    for (const category of ['other:Kiosco', null]) {
      await setup(category);
      const res = sections();
      expect(res.status).toBe(0);
      expect(res.err).toBe('');
      expect(res.out).toContain('no suggestion');
      expect(res.out).toContain(
        'Catalog: hero, services, about, team, gallery, prices, hours, location, testimonials, faq, contact',
      );
      expect(res.out).not.toContain('inferí:');
      await fx.cleanup();
    }
  });

  it('does not suggest from a category that is only inferred', async () => {
    fx = await makeFixture(FILES, { profile: profileWith('peluqueria', 'inferred') });
    const res = sections();
    expect(res.status).toBe(0);
    expect(res.out).toContain('business.category is not confirmed');
    expect(res.out).not.toContain('inferí:');
  });

  it('shows a file name with its control and invisible characters escaped', async () => {
    await setup('peluqueria', { 'fotos/a‮b.jpg': { kind: 'photo' } });
    const res = sections();
    expect(res.out).toContain('fotos/a\\u202eb.jpg');
    expect(res.out).not.toContain('‮');
  });

  it('fails, writing nothing, when the site has no inventory', async () => {
    await setup();
    const json = await fx.json();
    delete json.steps.inventory;
    const { writeFile } = await import('node:fs/promises');
    await writeFile(`${fx.site}/relevamiento.json`, JSON.stringify(json));
    const before = await fx.raw();
    const res = sections();
    expect(res.status).toBe(1);
    expect(res.err).toContain('run specmate inventory first');
    expect(await fx.raw()).toBe(before);
  });
});

describe('confirming sections (FR-004, FR-005, AC-3)', () => {
  it('records type, order, what is found and what is missing, without inventing content', async () => {
    await setup();
    const res = sections('confirm', 'gallery', 'team');
    expect(res.status).toBe(0);
    expect(res.out).toContain('confirmed: gallery');
    expect(res.out).toContain('Saved in');
    const step = await fx.step('sections');
    expect(step).toEqual({
      version: 1,
      category: 'peluqueria',
      sections: [
        {
          type: 'gallery',
          missing: [],
          files: ['fotos/local-1.jpg'],
          confirmedBy: expect.stringMatching(/^Harvi, specmate sections confirm, \d{4}-\d{2}-\d{2}$/),
          delegated: false,
        },
        {
          type: 'team',
          missing: ['a file named equipo, team or staff'],
          files: [],
          confirmedBy: expect.stringMatching(/^Harvi, specmate sections confirm, \d{4}-\d{2}-\d{2}$/),
          delegated: false,
        },
      ],
    });
    expect((await fx.json()).steps.other).toEqual({ keep: true });
    expect(sections().out).toMatch(/confirmed: team[^\n]*\n {4}missing: a file named equipo, team or staff/);
  });

  it('confirms a type of the catalog that the category does not suggest, and a type again in its place', async () => {
    await setup();
    sections('confirm', 'faq', 'gallery');
    expect(sections('confirm', 'faq').status).toBe(0);
    expect(sections('confirm', 'about').status).toBe(0);
    const types = (await fx.step('sections')).sections.map((s: { type: string }) => s.type);
    expect(types).toEqual(['faq', 'gallery', 'about']);
  });

  it('rejects a type outside the catalog naming the field, and changes nothing', async () => {
    await setup();
    sections('confirm', 'gallery');
    const before = await fx.raw();
    const res = sections('confirm', 'gallery', 'carrusel');
    expect(res.status).toBe(1);
    expect(res.err).toContain('section: "carrusel" is not one of: hero, services');
    expect(await fx.raw()).toBe(before);
  });

  it('works as "no sé, elegí vos" with pick: takes the whole suggestion, delegated', async () => {
    await setup();
    const res = sections('pick');
    expect(res.status).toBe(0);
    const step = await fx.step('sections');
    expect(step.sections.map((s: { type: string }) => s.type)).toEqual([
      'hero',
      'services',
      'prices',
      'gallery',
      'team',
      'testimonials',
      'hours',
      'location',
      'contact',
    ]);
    expect(step.sections.every((s: { delegated: boolean }) => s.delegated)).toBe(true);
    expect(step.sections[0].confirmedBy).toMatch(/^Harvi, specmate sections pick, \d{4}-\d{2}-\d{2}$/);
    expect(res.out).toContain('delegated');
  });

  it('pick does not replace what Harvi confirmed herself', async () => {
    await setup();
    sections('confirm', 'team');
    sections('pick');
    const step = await fx.step('sections');
    expect(step.sections[0]).toMatchObject({ type: 'team', delegated: false });
    expect(step.sections.filter((s: { type: string }) => s.type === 'team')).toHaveLength(1);
  });

  it('pick with no suggestion fails and changes nothing', async () => {
    await setup('other:Kiosco');
    const before = await fx.raw();
    const res = sections('pick');
    expect(res.status).toBe(1);
    expect(res.err).toContain('there is no suggestion to take');
    expect(await fx.raw()).toBe(before);
  });
});

describe('changing the category, removing and ordering (FR-004, AC-4)', () => {
  it('keeps the confirmed sections when the category changes and says the new one suggests others', async () => {
    await setup();
    sections('confirm', 'gallery', 'team');
    expect(fx.run(['profile', SLUG, 'set', 'business.category', 'restaurante']).status).toBe(0);
    const res = sections();
    expect(res.status).toBe(0);
    expect(res.out).toContain('the category changed from peluqueria to restaurante');
    expect(res.out).toContain('your confirmed sections are kept');
    expect(res.out).toContain('confirmed: gallery');
    expect(res.out).toContain('confirmed: team');
    expect((await fx.step('sections')).sections).toHaveLength(2);
  });

  it('removes a confirmed section, and fails on one that is not confirmed', async () => {
    await setup();
    sections('confirm', 'gallery', 'team');
    expect(sections('remove', 'gallery').status).toBe(0);
    expect((await fx.step('sections')).sections.map((s: { type: string }) => s.type)).toEqual(['team']);
    const before = await fx.raw();
    const res = sections('remove', 'gallery');
    expect(res.status).toBe(1);
    expect(res.err).toContain('gallery is not confirmed');
    expect(await fx.raw()).toBe(before);
  });

  it('orders the confirmed sections, and rejects a list that is not exactly them', async () => {
    await setup();
    sections('confirm', 'gallery', 'team', 'prices');
    expect(sections('order', 'prices,gallery,team').status).toBe(0);
    expect((await fx.step('sections')).sections.map((s: { type: string }) => s.type)).toEqual([
      'prices',
      'gallery',
      'team',
    ]);
    const before = await fx.raw();
    for (const list of ['prices,gallery', 'prices,gallery,team,faq', 'prices,prices,gallery', 'prices,gallery,hero']) {
      const res = sections('order', list);
      expect(res.status).toBe(1);
      expect(res.err).toContain('the order must list exactly the confirmed sections');
      expect(await fx.raw()).toBe(before);
    }
  });
});

describe('usage and the commands it touches (exit 2)', () => {
  it('rejects an unknown subcommand, missing arguments and --clients where it is not read', async () => {
    await setup();
    const before = await fx.raw();
    for (const args of [['bogus'], ['confirm'], ['remove'], ['order'], ['pick', 'x'], ['remove', 'a', 'b']]) {
      const res = sections(...args);
      expect(res.status, args.join(' ')).toBe(2);
      expect(res.err).toContain('Usage: specmate');
    }
    expect(sections('confirm', 'gallery', ...fx.clients()).status).toBe(2);
    expect(await fx.raw()).toBe(before);
  });

  it('shows the three new steps in --help and keeps the rest of the usage', async () => {
    await setup();
    const res = fx.run(['--help']);
    expect(res.status).toBe(0);
    expect(res.out).toContain('specmate sections <slug>');
    expect(res.out).toContain('specmate new <slug>');
    expect(res.out).toContain('specmate profile <slug> [propose]');
  });

  it('keeps rejecting an option that belongs to another command, with exit 2', async () => {
    await setup();
    const res = fx.run(['inventory', SLUG, '--dark', 'x', ...fx.clients()]);
    expect(res.status).toBe(2);
    const profile = fx.run(['profile', SLUG, '--note', 'x']);
    expect(profile.status).toBe(2);
  });
});
