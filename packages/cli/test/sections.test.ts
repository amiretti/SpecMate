// Rules (US-18 FR-002, FR-003, AC-2; plan decisions 2 to 4): the catalog of section types, the table category ->
// suggested sections (a column of CATEGORIES) and the table type -> material the inventory must hold.
import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../src/domain/business-profile.ts';
import { materialFor, SECTION_TYPES, suggestedSections } from '../src/domain/sections.ts';

const inventory = (...files: [string, string][]) => ({
  version: 1,
  summary: { files: files.length, ignored: 0, omitted: 0 },
  missing: [],
  entries: files.map(([path, kind]) => ({ path, kind, detectedKind: kind, notices: [] })),
  omitted: [],
});

const TABLE: [string, string[]][] = [
  ['peluqueria', ['hero', 'services', 'prices', 'gallery', 'team', 'testimonials', 'hours', 'location', 'contact']],
  [
    'estetica',
    ['hero', 'services', 'prices', 'gallery', 'team', 'testimonials', 'faq', 'hours', 'location', 'contact'],
  ],
  ['restaurante', ['hero', 'about', 'gallery', 'prices', 'testimonials', 'hours', 'location', 'contact']],
  ['cafeteria', ['hero', 'about', 'gallery', 'prices', 'hours', 'location', 'contact']],
  ['panaderia', ['hero', 'about', 'gallery', 'prices', 'hours', 'location', 'contact']],
  ['comercio', ['hero', 'services', 'gallery', 'prices', 'about', 'hours', 'location', 'contact']],
  ['ferreteria', ['hero', 'services', 'prices', 'about', 'hours', 'location', 'contact']],
  ['taller-mecanico', ['hero', 'services', 'prices', 'about', 'testimonials', 'faq', 'hours', 'location', 'contact']],
  ['veterinaria', ['hero', 'services', 'team', 'prices', 'faq', 'testimonials', 'hours', 'location', 'contact']],
  ['consultorio-medico', ['hero', 'services', 'team', 'about', 'faq', 'hours', 'location', 'contact']],
  ['odontologia', ['hero', 'services', 'team', 'gallery', 'prices', 'faq', 'hours', 'location', 'contact']],
  ['psicologia', ['hero', 'about', 'services', 'faq', 'hours', 'location', 'contact']],
  ['estudio-juridico', ['hero', 'about', 'services', 'team', 'faq', 'hours', 'location', 'contact']],
  ['estudio-contable', ['hero', 'about', 'services', 'team', 'faq', 'hours', 'location', 'contact']],
  ['gimnasio', ['hero', 'services', 'prices', 'gallery', 'team', 'testimonials', 'hours', 'location', 'contact']],
  ['oficios', ['hero', 'services', 'gallery', 'testimonials', 'faq', 'contact']],
];

describe('catalog and table of sections by category (FR-002, AC-2)', () => {
  it('has the eleven types of ADR-0032 point 4', () => {
    expect([...SECTION_TYPES]).toEqual([
      'hero',
      'services',
      'about',
      'team',
      'gallery',
      'prices',
      'hours',
      'location',
      'testimonials',
      'faq',
      'contact',
    ]);
  });

  it('has exactly the 16 rows of the categories, each with its ordered sections', () => {
    expect(CATEGORIES.map((row) => [row.id, [...row.sections]])).toEqual(TABLE);
  });

  it('only suggests types of the catalog, without repeating one', () => {
    for (const row of CATEGORIES) {
      expect(new Set(row.sections).size).toBe(row.sections.length);
      for (const type of row.sections) expect(SECTION_TYPES).toContain(type);
    }
  });

  it('suggests the row of the category and nothing for "other", an unknown or no category', () => {
    expect(suggestedSections('gimnasio')).toEqual(TABLE[14]?.[1]);
    expect(suggestedSections('other:Kiosco')).toEqual([]);
    expect(suggestedSections('nunca-visto')).toEqual([]);
    expect(suggestedSections(undefined)).toEqual([]);
  });
});

describe('table of material by type (FR-003, FR-006)', () => {
  const ALL = inventory(
    ['fotos/local-1.jpg', 'photo'],
    ['logos/logo.svg', 'logo'],
    ['textos/quienes-somos.txt', 'text'],
    ['precios.txt', 'prices'],
  );

  it('finds, by kind of the inventory, what each type needs', () => {
    expect(materialFor('hero', ALL)).toEqual({
      files: ['fotos/local-1.jpg', 'logos/logo.svg'],
      missing: [],
      fromBusiness: false,
    });
    expect(materialFor('services', ALL).files).toEqual(['textos/quienes-somos.txt', 'precios.txt']);
    expect(materialFor('about', ALL).files).toEqual(['textos/quienes-somos.txt']);
    expect(materialFor('gallery', ALL).files).toEqual(['fotos/local-1.jpg']);
    expect(materialFor('prices', ALL).files).toEqual(['precios.txt']);
  });

  it('lists what is missing, and invents nothing, when the kind is not there', () => {
    const none = inventory(['fotos/local-1.jpg', 'photo']);
    expect(materialFor('prices', none)).toEqual({ files: [], missing: ['prices'], fromBusiness: false });
    expect(materialFor('about', none)).toEqual({ files: [], missing: ['text'], fromBusiness: false });
    expect(materialFor('gallery', inventory())).toEqual({ files: [], missing: ['photo'], fromBusiness: false });
  });

  it('ignores a file that is gone', () => {
    const gone = { ...ALL, entries: ALL.entries.map((e) => (e.kind === 'prices' ? { ...e, status: 'gone' } : e)) };
    expect(materialFor('prices', gone).files).toEqual([]);
  });

  it('needs a file named like the type for team, testimonials and faq, even if there are other texts', () => {
    expect(materialFor('team', ALL)).toEqual({
      files: [],
      missing: ['a file named equipo, team or staff'],
      fromBusiness: false,
    });
    const named = inventory(
      ['textos/Equipo.txt', 'text'],
      ['fotos/staff-1.jpg', 'photo'],
      ['textos/Reseñas de clientes.txt', 'text'],
      ['textos/preguntas frecuentes.md', 'text'],
      ['textos/otro.txt', 'text'],
    );
    expect(materialFor('team', named).files).toEqual(['fotos/staff-1.jpg', 'textos/Equipo.txt']);
    expect(materialFor('testimonials', named).files).toEqual(['textos/Reseñas de clientes.txt']);
    expect(materialFor('faq', named).files).toEqual(['textos/preguntas frecuentes.md']);
    expect(materialFor('faq', ALL).missing).toEqual(['a file named faq or preguntas']);
    expect(materialFor('testimonials', ALL).missing).toEqual(['a file named testimonio, opinion or reseña']);
  });

  it('leaves hours, location and contact to the business data step: not missing, not found', () => {
    for (const type of ['hours', 'location', 'contact'] as const)
      expect(materialFor(type, inventory())).toEqual({ files: [], missing: [], fromBusiness: true });
  });
});
