// FICTITIOUS fixture (US-25 FR-008, AC-8; T008): the invented brief of test/fixtures/sites/section.mjs plus the content
// of the a-medida section of test/fixtures/sections/a-medida/Carta.astro, brief.custom.Carta. scripts/verify-section.mjs
// puts CUSTOM_CONTENT under the name of the a-medida section it verifies; the CLI tests of T009 reuse it.
import section, { PHOTOS } from './section.mjs';

export { PHOTOS };

/** The invented content of an a-medida section: a title and a list, with its source and its confirmation. */
export const CUSTOM_CONTENT = {
  title: 'Carta de maderas',
  items: ['Roble para mesas y bancos', 'Cedro para puertas y marcos', 'Paraíso para sillas'],
  source: 'fixture: conversación inventada',
  confirmedBy: 'fixture: cliente inventado, por correo, 2026-01-01',
};

export default {
  ...section,
  brief: { ...section.brief, custom: { Carta: CUSTOM_CONTENT } },
};
