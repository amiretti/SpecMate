// FICTITIOUS fixture (US-27 AC-1, AC-3, AC-6, AC-7): an invented garage with a confirmed differentiator and main
// action and no cover photo, so its cover shows the drawing of the trade. Built with the tokens of
// test/fixtures/tokens/workshop.json. No person, place or company here is real.
const CONFIRMED = 'fixture: cliente inventado, por correo, 2026-01-01';
const datum = (fields) => ({ ...fields, source: 'fixture: conversación inventada', confirmedBy: CONFIRMED });

export const DIFFERENTIATOR = 'Mandamos el presupuesto por escrito y no cobramos nada que no esté ahí.';
export const COMPOSITION = [
  'hero/Banda',
  'services/Lateral',
  'prices/Tarjetas',
  'about/Clasica',
  'team/Directorio',
  'testimonials/Destacado',
  'hours/Clasica',
  'location/Clasica',
  'contact/Banda',
];

export default {
  $comment: 'FICTITIOUS business invented for the template tests: not a real client.',
  $schemaVersion: 1,
  brief: {
    site: datum({ url: 'https://boxes-inventados.example' }),
    name: datum({ text: 'Boxes del Sur' }),
    tagline: datum({ text: 'Tu auto reparado con presupuesto por escrito' }),
    about: datum({ text: 'Llevamos 14 años en Parque Ficticio y todas las reparaciones tienen seis meses de garantía.' }),
    differentiator: datum({ text: DIFFERENTIATOR }),
    action: datum({ value: 'quote' }),
    contact: {
      phone: datum({ display: '+54 11 0000-0202', e164: '+541100000202' }),
      email: datum({ address: 'turnos@boxes-inventados.example' }),
    },
    address: datum({
      street: 'Bulones 455',
      locality: 'Parque Ficticio',
      region: 'Buenos Aires',
      country: 'Argentina',
    }),
    hours: [datum({ label: 'Sábados', days: ['Saturday'], opens: '08:00', closes: '13:00' })],
    sections: [
      datum({ id: 'servicios', title: 'Servicios', items: ['Frenos', 'Tren delantero', 'Embrague'] }),
      datum({ id: 'garantia', title: 'Garantía', body: 'Todas las reparaciones tienen seis meses de garantía.' }),
    ],
    team: [datum({ name: 'Carla Ríos', role: 'Jefa de taller y mecánica' })],
    prices: [
      datum({ concept: 'Diagnóstico por computadora', price: '$ 25.000', detail: 'Se descuenta si hacés la reparación.' }),
      datum({ concept: 'Cambio de aceite y filtro', price: 'desde $ 48.000' }),
    ],
    testimonials: [
      datum({ text: 'Pagué exactamente lo que decía el presupuesto.', author: { given: 'Pedro', family: 'Sosa' } }),
    ],
    allowedOrigins: [],
  },
};
