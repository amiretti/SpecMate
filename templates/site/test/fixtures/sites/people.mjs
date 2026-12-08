// FICTITIOUS fixture (US-22 AC-1, AC-2, AC-5, AC-10): an invented carpentry shop with a team, prices and testimonials.
// Each list holds one confirmed item and one without confirmedBy, whose texts must reach no file of dist/. Some
// confirmed texts carry markup and entities, which must be published escaped. Every name and quote is invented.
import small from './small.mjs';

const CONFIRMED = 'fixture: cliente inventado, por WhatsApp, 2026-01-01';
const datum = (fields) => ({ ...fields, source: 'fixture: conversación inventada', confirmedBy: CONFIRMED });
const unconfirmed = (fields) => ({ ...fields, source: 'fixture: conversación inventada' });

/** Texts of the unconfirmed items: none may appear in dist/. */
export const HIDDEN = [
  'Integrante sin confirmar',
  'Aprendiz sin confirmar',
  'Concepto sin confirmar',
  '$ 999.999',
  'Testimonio sin confirmar de un cliente inventado.',
  'Nadie Inventado',
];

export default {
  ...small,
  brief: {
    ...small.brief,
    team: [
      datum({
        name: 'Lucía Ferreyra',
        role: 'Carpintera',
        bio: 'Diez años en muebles a medida <script>alert(1)</script> & "detalles".',
      }),
      datum({ name: 'Tomás Ferreyra', role: 'Lustrador' }),
      unconfirmed({ name: 'Integrante sin confirmar', role: 'Aprendiz sin confirmar' }),
    ],
    prices: [
      datum({ concept: 'Mesa de 6 personas', price: 'Desde $ 450.000', detail: 'Roble o paraíso & lustre "mate"' }),
      datum({ concept: 'Silla <b>de roble</b>', price: 'A consultar' }),
      unconfirmed({ concept: 'Concepto sin confirmar', price: '$ 999.999' }),
    ],
    testimonials: [
      datum({
        text: 'Quedó perfecta, <i>justo</i> lo que queríamos & más.',
        author: { given: 'Marta', family: 'García López' },
        context: 'Cliente desde 2020',
      }),
      datum({ text: 'Muy prolijos con los tiempos.', author: { given: 'Ana María' } }),
      unconfirmed({
        text: 'Testimonio sin confirmar de un cliente inventado.',
        author: { given: 'Nadie', family: 'Inventado' },
      }),
    ],
  },
};
