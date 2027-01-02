// Rules (US-26 FR-003 to FR-005 · AC-2, AC-3; plan decision 5): the order of the document is kept, a word cut at the end
// of a line is put together, and a price alone on its line goes with the product at its left, at the same height, or is
// said with its page. What no rule can tell is never guessed. Positions and texts are invented.
import { describe, expect, it } from 'vitest';
import { layoutPages, type TextItem } from '../src/domain/pdf-layout.ts';

/** A piece of text 12 high; its width is 6 per letter. */
const at = (text: string, x: number, y: number): TextItem => ({ text, x, y, width: text.length * 6, height: 12 });
const page = (...items: TextItem[]) => layoutPages([items]);
const lines = (...items: TextItem[]) => page(...items).text.split('\n');
const unmatched = (price: string, n = 1) => `page ${n}: "${price}" is alone: check which product it belongs to`;

describe('lines and order', () => {
  it('pieces at the same height are one line, with a space only where there is a gap', () => {
    expect(lines(at('Ho', 0, 700), at('la', 12, 700), at('mundo', 30, 700), at('Chau', 0, 680))).toEqual([
      'Hola mundo',
      'Chau',
    ]);
  });

  it('a piece that is only a space separates', () => {
    expect(lines(at('Hola', 0, 700), at(' ', 24, 700), at('mundo', 25, 700))).toEqual(['Hola mundo']);
  });

  it('two columns are read one after the other, as the document has them', () => {
    expect(lines(at('uno', 0, 700), at('dos', 0, 680), at('tres', 300, 700), at('cuatro', 300, 680))).toEqual([
      'uno',
      'dos',
      'tres',
      'cuatro',
    ]);
  });

  it('pages are apart, and one without text is said when others have it', () => {
    const result = layoutPages([[at('uno', 0, 700)], [], [at('tres', 0, 700)]]);
    expect(result).toEqual({ text: 'uno\n\ntres', notices: ['page 2: it has no text, it may be scanned'] });
  });

  it('a document without any text is empty, with no notice per page', () => {
    expect(layoutPages([[], [at('  ', 0, 700)]])).toEqual({ text: '', notices: [] });
  });
});

describe('a word cut at the end of a line (FR-004, AC-2)', () => {
  it('is put together', () => {
    expect(lines(at('con un mos-', 0, 700), at('trador prestado', 0, 680))).toEqual(['con un mostrador', 'prestado']);
  });

  it('keeps its hyphen when it is written with it elsewhere', () => {
    expect(
      lines(at('El lava-autos abre', 0, 700), at('todo el año. Un lava-', 0, 680), at('autos de barrio', 0, 660)),
    ).toEqual(['El lava-autos abre', 'todo el año. Un lava-autos', 'de barrio']);
  });

  it('is left as it is before a capital letter, a number, or after a loose hyphen', () => {
    for (const [end, start] of [
      ['Buenos-', 'Aires'],
      ['cod-', '12'],
      ['abierto -', 'cerrado'],
    ] as const)
      expect(lines(at(end, 0, 700), at(start, 0, 680))).toEqual([end, start]);
  });

  it('loses a soft hyphen, and takes the next line whole when it is one word', () => {
    expect(lines(at('pelu\u00AD', 0, 700), at('quería', 0, 680), at('fin', 0, 660))).toEqual(['peluquería', 'fin']);
  });
});

describe('a price alone on its line (FR-005, AC-3)', () => {
  it('goes with the product at the same height, when products and prices are in two blocks', () => {
    const result = page(
      at('Empanada de carne', 50, 741),
      at('Pizza muzzarella', 50, 718),
      at('Flan casero', 50, 697),
      at('$ 1.800', 213, 741),
      at('$ 11.200', 213, 718),
      at('$ 4.500', 213, 697),
    );
    expect(result).toEqual({
      text: 'Empanada de carne $ 1.800\nPizza muzzarella $ 11.200\nFlan casero $ 4.500',
      notices: [],
    });
  });

  it.each([
    ['1.800', '11.200'],
    ['1800', '900'],
    ['1.800,50', '900,00'],
    ['Desde $ 1.800', 'U$S 20'],
    ['ARS 1800', '900 pesos'],
    ['$1800.-', '$ 900 c/u'],
  ])('is a price without the sign, or written another way: %s, %s', (a, b) => {
    const result = page(at('Corte', 0, 700), at('Barba', 0, 680), at(a, 300, 700), at(b, 300, 680));
    expect(result).toEqual({ text: `Corte ${a}\nBarba ${b}`, notices: [] });
  });

  it('a title as wide as both blocks is not a product', () => {
    const result = page(
      { text: 'Carta inventada', x: 0, y: 730, width: 330, height: 24 },
      ...[at('Empanada', 0, 700), at('Pizza', 0, 680), at('$ 10', 300, 700), at('$ 20', 300, 680)],
    );
    expect(result).toEqual({ text: 'Carta inventada\nEmpanada $ 10\nPizza $ 20', notices: [] });
  });

  it('a title over the prices is not a product', () => {
    const result = page(
      at('Servicio', 0, 720),
      at('Corte', 0, 700),
      at('Barba', 0, 680),
      at('Precio', 300, 720),
      at('$ 10', 300, 700),
      at('$ 20', 300, 680),
    );
    expect(result).toEqual({ text: 'Servicio\nCorte $ 10\nBarba $ 20\nPrecio', notices: [] });
  });

  it('in a row whose detail takes several lines, goes up to its row', () => {
    const result = page(
      at('Corte', 0, 720),
      at('Incluye secado', 120, 720),
      at('$ 10', 300, 720),
      at('Color', 0, 700),
      at('Tintura, con', 120, 700),
      at('prueba antes', 120, 686),
      at('$ 30', 300, 700),
    );
    expect(result).toEqual({
      text: 'Corte Incluye secado $ 10\nColor Tintura, con $ 30\nprueba antes',
      notices: [],
    });
  });

  it('in two pairs of columns, each goes with its own', () => {
    const result = page(
      ...[at('Corte', 0, 700), at('Barba', 0, 680), at('$ 1', 100, 700), at('$ 2', 100, 680)],
      ...[at('Color', 300, 700), at('Peinado', 300, 680), at('$ 3', 400, 700), at('$ 4', 400, 680)],
    );
    expect(result).toEqual({ text: 'Corte $ 1\nBarba $ 2\nColor $ 3\nPeinado $ 4', notices: [] });
  });

  it('with the prices of a row together, each goes with the product at its left', () => {
    const result = page(
      ...[at('Corte', 0, 700), at('Color', 300, 700), at('$ 1', 100, 700), at('$ 3', 400, 700)],
      ...[at('Barba', 0, 680), at('Peinado', 300, 680), at('$ 2', 100, 680), at('$ 4', 400, 680)],
    );
    expect(result.text).toBe('Corte $ 1 Color $ 3\nBarba $ 2 Peinado $ 4');
  });

  it('is said and not moved when the heights do not match', () => {
    const result = page(at('Corte', 0, 700), at('Barba', 0, 680), at('$ 1', 300, 650), at('$ 2', 300, 630));
    expect(result).toEqual({ text: 'Corte\nBarba\n$ 1\n$ 2', notices: [unmatched('$ 1'), unmatched('$ 2')] });
  });

  it('is said and not moved under another product, even with a text at its left at the same height', () => {
    const result = page(
      ...[
        at('Una historia de', 0, 700),
        at('cuarenta años de', 0, 680),
        at('trabajo', 0, 660),
        at('en el barrio', 0, 640),
      ],
      ...[at('Llave común', 300, 700), at('$ 2.100', 300, 680), at('Afilado', 300, 660), at('$ 3.400', 300, 640)],
    );
    expect(result.text).not.toMatch(/(años de|barrio) \$/);
    expect(result.notices).toEqual([unmatched('$ 2.100'), unmatched('$ 3.400')]);
  });

  it('is said when it is the only one of its column, or what is at its left is another price', () => {
    expect(page(at('Un texto cualquiera', 0, 700), at('fin', 0, 600), at('$ 99', 300, 700)).notices).toEqual([
      unmatched('$ 99'),
    ]);
    const sizes = page(
      ...[at('Pizza', 0, 700), at('Fugazza', 0, 680)],
      ...[at('$ 1', 200, 700), at('$ 2', 200, 680), at('$ 3', 300, 700), at('$ 4', 300, 680)],
    );
    expect(sizes.text.split('\n').slice(0, 2)).toEqual(['Pizza $ 1', 'Fugazza $ 2']);
    expect(sizes.notices).toEqual([unmatched('$ 3'), unmatched('$ 4')]);
  });

  it('two prices that want the same product are both said', () => {
    const both = page(at('Corte', 0, 700), at('Barba', 0, 660), at('$ 1', 300, 704), at('$ 2', 300, 696));
    expect(both).toEqual({ text: 'Corte\nBarba\n$ 1\n$ 2', notices: [unmatched('$ 1'), unmatched('$ 2')] });
  });

  it('a product that already has its price takes no other', () => {
    const result = page(at('Corte', 0, 700), at('$ 1', 300, 700), at('fin', 0, 600), at('$ 2', 300, 695));
    expect(result).toEqual({ text: 'Corte $ 1\nfin\n$ 2', notices: [unmatched('$ 2')] });
  });

  it('names the page', () => {
    const result = layoutPages([[at('uno', 0, 700)], [at('$ 5', 0, 700)]]);
    expect(result.notices).toEqual([unmatched('$ 5', 2)]);
  });
});
