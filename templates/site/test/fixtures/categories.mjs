// The section types of each category, copied from CATEGORIES (packages/cli/src/domain/business-profile.ts): the
// template is its own repo and does not import the CLI. They are the compositions the rhythm is tested on (US-27).
const CLOSE = ['hours', 'location', 'contact'];

export const CATEGORIES = {
  peluqueria: ['hero', 'services', 'prices', 'gallery', 'team', 'testimonials', ...CLOSE],
  estetica: ['hero', 'services', 'prices', 'gallery', 'team', 'testimonials', 'faq', ...CLOSE],
  restaurante: ['hero', 'about', 'gallery', 'prices', 'testimonials', ...CLOSE],
  cafeteria: ['hero', 'about', 'gallery', 'prices', ...CLOSE],
  panaderia: ['hero', 'about', 'gallery', 'prices', ...CLOSE],
  comercio: ['hero', 'services', 'gallery', 'prices', 'about', ...CLOSE],
  ferreteria: ['hero', 'services', 'prices', 'about', ...CLOSE],
  'taller-mecanico': ['hero', 'services', 'prices', 'about', 'testimonials', 'faq', ...CLOSE],
  veterinaria: ['hero', 'services', 'team', 'prices', 'faq', 'testimonials', ...CLOSE],
  'consultorio-medico': ['hero', 'services', 'team', 'about', 'faq', ...CLOSE],
  odontologia: ['hero', 'services', 'team', 'gallery', 'prices', 'faq', ...CLOSE],
  psicologia: ['hero', 'about', 'services', 'faq', ...CLOSE],
  'estudio-juridico': ['hero', 'about', 'services', 'team', 'faq', ...CLOSE],
  'estudio-contable': ['hero', 'about', 'services', 'team', 'faq', ...CLOSE],
  gimnasio: ['hero', 'services', 'prices', 'gallery', 'team', 'testimonials', ...CLOSE],
  oficios: ['hero', 'services', 'gallery', 'testimonials', 'faq', 'contact'],
};
