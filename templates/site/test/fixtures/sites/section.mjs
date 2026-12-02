// FICTITIOUS fixture (US-20 FR-009, AC-9): the invented brief a section variant is verified on, alone
// (scripts/verify-section.mjs). A small business reachable by e-mail, with no address, hours or service area.
const CONFIRMED = 'fixture: cliente inventado, por correo, 2026-01-01';
const datum = (fields) => ({ ...fields, source: 'fixture: conversación inventada', confirmedBy: CONFIRMED });

export default {
  $comment: 'FICTITIOUS business invented for the template tests: not a real client.',
  $schemaVersion: 1,
  brief: {
    exampleNotice: 'Sitio de prueba de la plantilla: el negocio y sus datos son ficticios.',
    site: datum({ url: 'https://taller-sauce.cuenta-inventada.workers.dev' }),
    name: datum({ text: 'Taller Sauce' }),
    tagline: datum({ text: 'Arreglos de muebles de madera, con turno por correo.' }),
    about: datum({ text: 'Somos un taller chico que arregla y restaura muebles de madera. Escribinos y coordinamos.' }),
    contact: { email: datum({ address: 'hola@taller-sauce.example' }) },
    image: { alt: 'Ilustración de un banco de carpintero con herramientas' },
    allowedOrigins: [],
  },
};
