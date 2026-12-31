// FICTITIOUS fixture (US-20 FR-009, AC-9; US-23 S2): the invented brief a section variant is verified on, alone
// (scripts/verify-section.mjs). It confirms something for every section type (two free sections, hours, an address with
// a service area, the three contact channels, a profile, FAQ, the differentiator and the main action of US-27 and, for US-24, a team with and without photo, a gallery,
// prices and testimonials), so each variant renders its section; the cases without a datum are tested on the example
// variants and the small and people fixtures. Its photos are invented: writeFixturePhotos (test/lib/build.mjs) draws
// PHOTOS into src/assets/photos/ of the copy that is built, so no image is committed.
const CONFIRMED = 'fixture: cliente inventado, por correo, 2026-01-01';
const datum = (fields) => ({ ...fields, source: 'fixture: conversación inventada', confirmedBy: CONFIRMED });

/** The invented photos the brief names: file name in src/assets/photos/ -> [width, height, color]. */
export const PHOTOS = {
  'taller-sauce-julia.jpg': [900, 1200, '#7a3e0c'],
  'taller-sauce-mesa.jpg': [2400, 1600, '#553311'],
  'taller-sauce-silla.jpg': [1200, 1600, '#2a6f4e'],
  'taller-sauce-banco.jpg': [1600, 1067, '#4a4a6a'],
};
const photo = (name) => `src/assets/photos/${name}`;

export default {
  $comment: 'FICTITIOUS business invented for the template tests: not a real client.',
  $schemaVersion: 1,
  brief: {
    exampleNotice: 'Sitio de prueba de la plantilla: el negocio y sus datos son ficticios.',
    site: datum({ url: 'https://taller-sauce.cuenta-inventada.workers.dev' }),
    name: datum({ text: 'Taller Sauce' }),
    tagline: datum({ text: 'Arreglos de muebles de madera, con turno por correo.' }),
    about: datum({ text: 'Somos un taller chico que arregla y restaura muebles de madera. Escribinos y coordinamos.' }),
    differentiator: datum({ text: 'Presupuestamos en el día y retiramos el mueble sin cargo.' }),
    action: datum({ value: 'quote' }),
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
    team: [
      datum({
        name: 'Julia Sauce',
        role: 'Carpintera',
        bio: 'Restaura muebles de madera maciza desde hace quince años.',
        photo: { file: photo('taller-sauce-julia.jpg'), alt: 'Julia lijando la tapa de una mesa en el taller' },
      }),
      datum({ name: 'Ramiro Sauce', role: 'Lustrador' }),
    ],
    gallery: [
      datum({ file: photo('taller-sauce-mesa.jpg'), alt: 'Mesa de roble restaurada', caption: 'Mesa de roble, lustre mate' }),
      datum({ file: photo('taller-sauce-silla.jpg'), alt: 'Silla retapizada en tela verde' }),
      datum({ file: photo('taller-sauce-banco.jpg'), alt: 'Banco de carpintero con herramientas', caption: 'El banco de trabajo' }),
    ],
    prices: [
      datum({ concept: 'Restauración de una silla', price: 'Desde $ 40.000', detail: 'Lijado, encolado y lustre' }),
      datum({ concept: 'Retapizado de banqueta', price: 'Desde $ 25.000' }),
      datum({ concept: 'Presupuesto a domicilio', price: 'Sin cargo', detail: 'Dentro de la zona de atención' }),
    ],
    testimonials: [
      datum({
        text: 'Dejaron la mesa de mi abuela como nueva.',
        author: { given: 'Marta', family: 'Gómez' },
        context: 'Restauración de una mesa',
      }),
      datum({ text: 'Cumplieron con el plazo que nos dieron.', author: { given: 'Ana' } }),
    ],
    image: datum({ file: 'src/assets/photos/vidriera.jpg', alt: 'Ilustración de un banco de carpintero con herramientas' }),
    allowedOrigins: [],
  },
};
