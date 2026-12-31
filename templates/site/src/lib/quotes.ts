// How a testimonial is set when it is read one at a time (testimonials/Apilados and testimonials/Carrusel; US-27 T017):
// the shorter it is, the larger, so it always fits its panel.

/** The size of a text, by its length. */
export const quoteSize = (text: string): 'l' | 'm' | 's' => {
  const { length } = [...text];
  return length <= 70 ? 'l' : length <= 150 ? 'm' : 's';
};

/** What is said of the author, in the two lines a panel has for it. */
const CONTEXT_MAX = 60;

/** They pile up only when each one fits a screen: 2 to 6, none of them long. */
export const canPile = (quotes: ReadonlyArray<{ text: string; context?: string | undefined }>): boolean =>
  quotes.length >= 2 &&
  quotes.length <= 6 &&
  quotes.every(({ text, context = '' }) => quoteSize(text) !== 's' && [...context].length <= CONTEXT_MAX);
