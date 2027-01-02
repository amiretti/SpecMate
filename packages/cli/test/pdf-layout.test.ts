// Rules (US-26 FR-003 to FR-005 · AC-2, AC-3; plan decision 5): the order of the document is kept, a word cut at the end
// of a line is put together, and a price alone on its line goes with the product at its left, at the same height, or is
// said with its page. What no rule can tell is never guessed. Positions and texts are invented.
import { describe, expect, it } from 'vitest';
import { layoutPages, type TextItem } from '../src/domain/pdf-layout.ts';
import { priceList, silentMistakes } from './lib/price-lists.ts';

/** A piece of text 12 high; its width is 6 per letter. */
const at = (text: string, x: number, y: number): TextItem => ({ text, x, y, width: text.length * 6, height: 12 });
const page = (...items: TextItem[]) => layoutPages([items]);
const lines = (...items: TextItem[]) => page(...items).text.split('\n');
const unmatched = (...prices: string[]) =>
  `page 1: check which product each of these prices belongs to: ${prices.map((price) => `"${price}"`).join(', ')}`;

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
    expect(result).toEqual({ text: 'Corte\nBarba\n$ 1\n$ 2', notices: [unmatched('$ 1', '$ 2')] });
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
    expect(result.notices).toEqual([unmatched('$ 2.100', '$ 3.400')]);
  });

  it('is said when it is the only one of its column, or what is at its left is another price', () => {
    expect(page(at('Un texto cualquiera', 0, 700), at('fin', 0, 600), at('$ 99', 300, 700)).notices).toEqual([
      unmatched('$ 99'),
    ]);
    const sizes = page(
      ...[at('Pizza', 0, 700), at('Fugazza', 0, 680)],
      ...[at('$ 1', 200, 700), at('$ 2', 200, 680), at('$ 3', 300, 700), at('$ 4', 300, 680)],
    );
    expect(sizes.text).not.toContain('Pizza $');
    expect(sizes.notices).toEqual([unmatched('$ 1', '$ 2', '$ 3', '$ 4')]);
  });

  it('two prices that want the same product are both said', () => {
    const both = page(at('Corte', 0, 700), at('Barba', 0, 660), at('$ 1', 300, 704), at('$ 2', 300, 696));
    expect(both).toEqual({ text: 'Corte\nBarba\n$ 1\n$ 2', notices: [unmatched('$ 1', '$ 2')] });
  });

  it('a product that already has its price takes no other', () => {
    const result = page(at('Corte', 0, 700), at('$ 1', 300, 700), at('fin', 0, 600), at('$ 2', 300, 695));
    expect(result).toEqual({ text: 'Corte $ 1\nfin\n$ 2', notices: [unmatched('$ 1', '$ 2')] });
  });

  it('names the page', () => {
    const result = layoutPages([[at('uno', 0, 700)], [at('$ 5', 0, 700)]]);
    expect(result.notices).toEqual([unmatched('$ 5').replace('page 1', 'page 2')]);
  });

  /** Products at x 50 and prices at x 300, each list from 700 down with its own spacing. */
  const lists = (names: string[], down: number, prices: string[], priceDown: number) =>
    page(
      ...names.map((name, i) => at(name, 50, 700 - i * down)),
      ...prices.map((price, i) => at(price, 300, 700 - i * priceDown)),
    );
  const NAMES = ['Corte', 'Barba', 'Color', 'Lavado', 'Peinado', 'Alisado', 'Brushing', 'Permanente'];
  const PRICES = NAMES.map((_, i) => `$ ${i + 1}00`);

  it.each([
    [20, 24],
    [24, 20],
    [18, 21],
    [20, 21],
    [20, 20.4],
  ])('the whole block stays and is said when the spacing is another: %s and %s (qa, B1)', (down, priceDown) => {
    const result = lists(NAMES, down, PRICES, priceDown);
    expect(result).toEqual({ text: [...NAMES, ...PRICES].join('\n'), notices: [unmatched(...PRICES)] });
  });

  it('the spacing may wobble as much as a program rounds it', () => {
    const result = page(at('Corte', 50, 700), at('Barba', 50, 680), at('$ 1', 300, 699.4), at('$ 2', 300, 680.3));
    expect(result).toEqual({ text: 'Corte $ 1\nBarba $ 2', notices: [] });
  });

  it('a price before its name does not go with the product before it (qa, N2)', () => {
    const left = [at('$ 100', 50, 700), at('$ 200', 50, 680), at('Corte', 130, 700), at('Barba', 130, 680)];
    const right = [at('$ 300', 300, 700), at('$ 400', 300, 680), at('Color', 380, 700), at('Peinado', 380, 680)];
    const both = page(...left, ...right);
    expect(both.text).not.toMatch(/(Corte|Barba) \$/);
    expect(both.notices).toEqual([unmatched('$ 100', '$ 200', '$ 300', '$ 400')]);
    // Without the prices at the left nothing tells whether each goes with what is before or after it.
    expect(page(...left.slice(2), ...right).notices).toEqual([unmatched('$ 300', '$ 400')]);
  });

  it('cards one lower than the other, written row by row, are said (qa, N3)', () => {
    const result = page(
      ...[at('Corte', 50, 700), at('$ 100', 50, 680), at('Color', 300, 680), at('Barba', 50, 660)],
      ...[at('$ 300', 300, 660), at('$ 200', 50, 640), at('Peinado', 300, 640), at('$ 400', 300, 620)],
    );
    expect(result.notices).toEqual([unmatched('$ 100', '$ 300', '$ 200', '$ 400')]);
  });

  it('cards with a photo between the name and the price are said (qa, N1)', () => {
    const card = (name: string, price: string, x: number, y: number) => [at(name, x, y), at(price, x, y - 100)];
    const result = page(
      ...[...card('Corte', '$ 100', 50, 800), ...card('Barba', '$ 200', 50, 660), ...card('Alisado', '$ 500', 50, 520)],
      ...[...card('Color', '$ 300', 300, 760), ...card('Peinado', '$ 400', 300, 620)],
    );
    expect(result.text).not.toMatch(/[a-z] \$/);
    expect(result.notices).toEqual([unmatched('$ 100', '$ 200', '$ 500', '$ 300', '$ 400')]);
  });

  it('one price in doubt leaves every price of the page where it was, but not those of another page', () => {
    const list = [at('Corte', 50, 700), at('Barba', 50, 680), at('$ 1', 300, 700), at('$ 2', 300, 680)];
    const result = layoutPages([[...list, at('fin', 50, 400), at('$ 9', 400, 300)], list]);
    expect(result.text).toBe('Corte\nBarba\n$ 1\n$ 2\nfin\n$ 9\n\nCorte $ 1\nBarba $ 2');
    expect(result.notices).toEqual([unmatched('$ 1', '$ 2', '$ 9')]);
  });

  it('a table with its titles, a column of sizes or a note under it is not in doubt', () => {
    const result = page(
      ...[at('Pizza', 50, 720), at('Chica', 200, 720), at('Grande', 300, 720)],
      ...[at('Muzza', 50, 700), at('$ 1', 200, 700), at('$ 2', 300, 700)],
      ...[at('Fugazza', 50, 680), at('$ 3', 200, 680), at('$ 4', 300, 680)],
      at('Los precios no incluyen el envío, ni las bebidas', 50, 660),
    );
    expect(result.notices).toEqual([]);
    expect(result.text).toContain('Muzza $ 1 $ 2\nFugazza $ 3 $ 4');
  });

  it('a price over its name does not go with the card beside it (qa, B1)', () => {
    const result = page(
      ...[at('$ 100', 50, 700), at('Corte', 50, 680), at('$ 200', 50, 640), at('Barba', 50, 620)],
      ...[at('$ 300', 300, 680), at('Color', 300, 660), at('$ 400', 300, 620), at('Peinado', 300, 600)],
    );
    expect(result.text).not.toMatch(/(Corte|Barba) \$/);
    expect(result.notices).toEqual([unmatched('$ 100', '$ 200', '$ 300', '$ 400')]);
  });

  it('a price far under its name does not go with what is beside it (qa, B1)', () => {
    const result = page(
      ...[at('Corte', 50, 700), at('Oferta', 50, 660), at('Barba', 50, 600), at('Promo', 50, 560)],
      ...[at('Color', 300, 700), at('$ 300', 300, 660), at('Lavado', 300, 600), at('$ 400', 300, 560)],
    );
    expect(result.text).not.toMatch(/(Oferta|Promo) \$/);
    expect(result.notices).toEqual([unmatched('$ 300', '$ 400')]);
  });

  it.each([
    ['$ 1.800 + IVA', '$ 900 + IVA'],
    ['$ 1.800 x kg', '$ 900 x kg'],
    ['$ 9.000/mes', '$ 900/mes'],
    ['$ 3.000 (efectivo)', '$ 900 (efectivo)'],
    ['1.800 + IVA', '900 c/u'],
    ['45', '30'],
    ['Consultar', '$ 900'],
    ['$ 1.800', 'A convenir'],
    ['Gratis', '$ 900'],
  ])('with more words is a price too: %s, %s (qa, B2)', (a, b) => {
    expect(lists(['Corte', 'Barba'], 20, [a, b], 20)).toEqual({ text: `Corte ${a}\nBarba ${b}`, notices: [] });
    expect(lists(['Corte', 'Barba'], 20, [a, b], 26).notices).toEqual([unmatched(a, b)]);
  });

  it('a row of prices under a row of products is said, also with a "Consultar" in it (qa, B3)', () => {
    for (const middle of ['Consultar', '$ 200', 'Sin stock']) {
      const result = page(
        ...[at('Corte', 50, 700), at('Barba', 200, 700), at('Color', 350, 700)],
        ...[at('$ 100', 50, 680), at(middle, 200, 680), at('$ 300', 350, 680)],
      );
      expect(result.text).toBe(`Corte Barba Color\n$ 100 ${middle} $ 300`);
      expect(result.notices[0]).toContain('"$ 100"');
    }
  });

  it('a number that is not a price is not said: a page number, a year, a button', () => {
    for (const text of ['12', '1985', 'Consultar'])
      expect(page(at('Un texto', 50, 700), at(text, 300, 40))).toEqual({ text: `Un texto\n${text}`, notices: [] });
    expect(page(at('Un texto', 50, 700), at('1800', 300, 40)).notices).toEqual([unmatched('1800')]);
  });

  it('with two products at its height none is chosen', () => {
    const result = page(
      ...[at('Corte', 50, 705), at('Barba', 50, 695), at('Color', 50, 660), at('$ 1', 300, 700), at('$ 2', 300, 660)],
    );
    expect(result.notices).toEqual([unmatched('$ 1', '$ 2')]);
  });

  it('a word cut in the name of a product is put together and gets its price (qa, O3)', () => {
    const result = page(
      ...[at('Empanada de car-', 50, 700), at('ne picante', 50, 688), at('Pizza', 50, 660)],
      ...[at('$ 100', 300, 700), at('$ 200', 300, 660)],
    );
    expect(result).toEqual({ text: 'Empanada de carne $ 100\npicante\nPizza $ 200', notices: [] });
  });

  it('the notices have a limit, and never carry a long text (security, M2)', () => {
    const many = Array.from({ length: 30 }, (_, i) => at(`$ ${i + 1}`, 300, 800 - i * 20));
    const [notice = ''] = page(...many).notices;
    expect(notice).toContain('"$ 10" and 20 more');
    expect(notice).not.toContain('"$ 11"');
    const pages = layoutPages(Array.from({ length: 30 }, () => [at('$ 5', 0, 700)]));
    expect(pages.notices).toHaveLength(21);
    expect(pages.notices.at(-1)).toBe('and 10 more notices');
    expect(page(at(`$ 5 ${'por favor '.repeat(50)}`, 0, 700)).notices).toEqual([]);
  });

  it('characters that are not seen do not get through (security, B1)', () => {
    expect(page(at('Ho\u202Ela\u200B \u2066\u2062\uFE0F\u3164mundo', 0, 700)).text).toBe('Hola mundo');
    // Nor do they hide a price from the rule, the soft hyphen included.
    expect(page(at('Corte', 0, 700), at('fin', 0, 600), at('$\u00AD100', 300, 650)).notices).toEqual([
      unmatched('$100'),
    ]);
    expect(page(at('Corte', 0, 700), at('fin', 0, 600), at('$\u200B100', 300, 650)).notices).toEqual([
      unmatched('$100'),
    ]);
  });

  it('a price written after a text goes with the one that is nearer on the page (qa, third round)', () => {
    const result = page(at('Corte', 40, 760), at('$ 400', 390, 759), at('Color', 280, 756), at('Barba', 40, 700));
    expect(result.notices).toEqual([unmatched('$ 400')]);
  });

  it('a price beside a text, with another text over it in its column, is said', () => {
    const result = page(at('Color', 300, 680), at('fin', 50, 400), at('Barba', 50, 660), at('$ 300', 300, 660));
    expect(result.notices).toEqual([unmatched('$ 300')]);
  });

  it('in a page in doubt every price is said, also one that could be a year or a word (review, R3-001)', () => {
    const cards = ([a, b, c, d]: readonly [string, string, string, string]) =>
      page(
        ...[at('Corte', 50, 700), at(a, 50, 680), at('Color', 300, 680), at('Barba', 50, 660)],
        ...[at(b, 300, 660), at(c, 50, 640), at('Peinado', 300, 640), at(d, 300, 620)],
      );
    for (const prices of [
      ['1500', '2000', '1800', '2500'],
      ['15', '20', '18', '25'],
      ['$ 1', 'Consultar', '$ 2', '$ 3'],
    ] as const)
      expect(cards(prices).notices).toEqual([unmatched(...prices)]);
    const under = page(at('Corte', 50, 700), at('1991', 50, 680), at('Barba', 50, 620), at('1992', 50, 600));
    expect(under.notices).toEqual([unmatched('1991', '1992')]);
    // The number of the page does not put a clear list in doubt.
    const list = [at('Corte', 50, 700), at('Barba', 50, 680), at('$ 1', 300, 700), at('$ 2', 300, 680)];
    expect(page(...list, at('12', 280, 30))).toEqual({ text: 'Corte $ 1\nBarba $ 2\n12', notices: [] });
    const small = page(at('Color', 300, 680), at('fin', 50, 400), at('Barba', 50, 660), at('2000', 300, 660));
    expect(small.notices).toEqual([unmatched('2000')]);
  });

  it('a block of prices with a text over the first is said', () => {
    const names = [at('Corte', 50, 700), at('Barba', 50, 680)];
    const result = page(...names, at('Color', 300, 720), at('$ 1', 300, 700), at('$ 2', 300, 680));
    expect(result.notices).toEqual([unmatched('$ 1', '$ 2')]);
  });

  it('prices that go further from their product row by row are said, also when each is beside one', () => {
    const rows = NAMES.flatMap((name, i) => [at(name, 50, 700 - i * 20), at(PRICES[i] as string, 300, 700 - i * 24)]);
    expect(page(...rows).notices).toEqual([unmatched(...PRICES)]);
  });

  it('over 5000 lists laid out in every way, none is left with another product and not said (SC-002)', () => {
    const mistakes: string[] = [];
    const clean: Record<string, number> = {};
    for (let seed = 0; seed < 5000; seed += 1) {
      const list = priceList(seed);
      const result = layoutPages([list.items]);
      for (const pair of silentMistakes(list, result)) mistakes.push(`${seed}, ${list.style}: ${pair}`);
      // And the plain ones are not in doubt: a rule that says everything would prove nothing.
      if (list.plain) {
        clean.total = (clean.total ?? 0) + 1;
        if (result.notices.length === 0) {
          clean.sure = (clean.sure ?? 0) + 1;
          // A word, or a number that could be a page, is not taken for a price when it is the only one: it stays where it was.
          for (const [name, price] of list.truth)
            if (/\d/.test(price) && !result.text.split('\n').includes(price))
              expect(`${list.style}: ${result.text}`).toMatch(
                new RegExp(`${name}( con detalle)? ${price.replace('$', '\\$')}`),
              );
        }
      }
    }
    expect(mistakes).toEqual([]);
    expect(clean.total).toBeGreaterThan(150);
    expect((clean.sure as number) / (clean.total as number)).toBeGreaterThan(0.8);
  });
});
