// How a testimonial is set when it is read one at a time (testimonials/Apilados and testimonials/Carrusel; US-27 T017):
// the shorter it is, the larger, so it always fits its panel.

/** The size of a text, by its length. */
export const quoteSize = (text: string): 'l' | 'm' | 's' => {
  const { length } = [...text];
  return length <= 70 ? 'l' : length <= 150 ? 'm' : 's';
};

/** They pile up only when each one fits a screen: 2 to 6, none of them long. */
export const canPile = (texts: readonly string[]): boolean =>
  texts.length >= 2 && texts.length <= 6 && texts.every((text) => quoteSize(text) !== 's');
