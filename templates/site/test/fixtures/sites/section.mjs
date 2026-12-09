// FICTITIOUS fixture (US-20 FR-009, AC-9; US-23 S2): the invented brief a section variant is verified on, alone
// (scripts/verify-section.mjs). It confirms something for every type of US-23 (two free sections, hours, an address with
// a service area, the three contact channels, a profile and FAQ), so each variant renders its section; the cases
// without a datum are tested on the example variants and the small fixture.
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
    contact: {
      phone: datum({ display: '+54 11 0000-1111', e164: '+541100001111' }),
      whatsapp: datum({ display: '+54 9 11 0000-2222', e164: '+5491100002222' }),
      email: datum({ address: 'hola@taller-sauce.example' }),
    },
    address: datum({
      street: 'Pasaje Inventado 45',
      locality: 'Ciudad de Ejemplo',
      region: 'Provincia Inventada',
      postalCode: 'X0000',
      country: 'AR',
    }),
    areaServed: [datum({ name: 'Barrio Inventado Centro' }), datum({ name: 'Barrio Inventado Oeste' })],
    hours: [
      datum({ label: 'Lunes a viernes', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '18:00' }),
      datum({ label: 'Sábados', days: ['Saturday'], opens: '09:00', closes: '13:00' }),
    ],
    profiles: [datum({ url: 'https://social-uno.example/taller-sauce' })],
    sections: [
      datum({ id: 'restauracion', title: 'Restauración', body: 'Lijamos, reparamos y lustramos muebles de madera maciza.' }),
      datum({ id: 'retapizado', title: 'Retapizado', items: ['Sillas', 'Banquetas', 'Cabeceras'] }),
    ],
    faq: [
      datum({ question: '¿Retiran los muebles?', answer: 'Sí, dentro de la zona de atención y con turno.' }),
      datum({ question: '¿Cuánto tarda un arreglo?', answer: 'Entre una y tres semanas, según el trabajo.' }),
    ],
    image: datum({ alt: 'Ilustración de un banco de carpintero con herramientas' }),
    allowedOrigins: [],
  },
};
