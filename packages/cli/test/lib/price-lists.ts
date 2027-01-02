// Invented price lists laid out in many ways, each knowing which price is of which product (US-26 SC-002): tables, blocks
// apart, cards with the price over or under the name, one or more side by side, lower than the other, with another
// spacing for the prices, with products without price, details and a title, and written in the PDF by column, by row or by
// card. Always the same lists: the random numbers have a seed.
import type { TextItem } from '../../src/domain/pdf-layout.ts';

export interface PriceList {
  style: string;
  items: TextItem[];
  /** Product and its price, both unique in the list. */
  truth: [name: string, price: string][];
  /** Each price after its product and at its very height: the list that must come out without a doubt. */
  plain: boolean;
}

/** mulberry32: a small generator with a seed. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STYLES = ['row', 'row-price-first', 'name-over-price', 'price-over-name'] as const;
const ORDERS = ['by column', 'by row', 'by card'] as const;

export function priceList(seed: number): PriceList {
  const random = randomFrom(seed);
  const pick = <T>(values: readonly T[]): T => values[Math.floor(random() * values.length)] as T;
  const style = pick(STYLES);
  const order = pick(ORDERS);
  const groups = pick([1, 2, 2, 3]);
  const inRow = style.startsWith('row');
  // With the sign, without it, and as numbers that could be anything else: a year, a page.
  const write = pick([
    (id: number) => `$ ${id}00`,
    (id: number) => `${id}00`,
    (id: number) => `${id + 10}`,
    (id: number) => `${id + 1990}`,
  ]);
  const truth: [string, string][] = [];
  let plain = style === 'row';
  const placed: { item: TextItem; group: number; column: number; card: number }[] = [];
  for (let group = 0; group < groups; group += 1) {
    // A card alone, without its price, beside another with the price first has no right answer: nobody could tell.
    const count = 2 + Math.floor(random() * 5);
    const x = 40 + group * 240;
    const gap = inRow ? pick([14, 20, 24, 40]) : pick([20, 40, 100]);
    const down = group === 0 ? 0 : pick([0, 0, 10, 20, 30, 40]);
    const step = inRow ? gap : gap + pick([20, 30, 40]);
    const drift = inRow ? pick([0, 0, 0, 1, 2, 4]) : 0;
    const shift = pick([0, 0, 0, 1, 3]);
    if (drift > 0 || shift > 0) plain = false;
    for (let card = 0; card < count; card += 1) {
      const id = truth.length + 1;
      const name = `Producto${'abcdefghijklmnopqrst'[id]}`;
      // Some products have none, and some say it with words.
      const price = pick([...Array(8).fill(write(id)), 'Consultar', '']);
      truth.push([name, price]);
      const top = 780 - down - card * step;
      const first = style === 'row-price-first' || style === 'price-over-name';
      for (const [column, text] of (first ? [price, name] : [name, price]).entries()) {
        const at = inRow
          ? { x: x + column * 110, y: top - (text === price ? card * drift + shift : 0) }
          : { x, y: top - column * gap };
        if (text !== '')
          placed.push({ item: { text, ...at, width: text.length * 6, height: 12 }, group, column, card });
      }
      if (inRow && !first && gap > 20 && pick([false, false, true]))
        placed.push({ item: { text: 'con detalle', x, y: top - 10, width: 66, height: 9 }, group, column: 0, card });
    }
  }
  if (order === 'by column')
    placed.sort((a, b) => a.group - b.group || (inRow ? a.column - b.column : 0) || a.card - b.card);
  if (order === 'by row') placed.sort((a, b) => b.item.y - a.item.y || a.item.x - b.item.x);
  if (pick([false, true]))
    placed.unshift({ item: { text: 'Lista', x: 40, y: 810, width: 60, height: 20 }, group: 0, column: 0, card: 0 });
  return { style: `${style}, ${groups} side by side, ${order}`, items: placed.map(({ item }) => item), truth, plain };
}

/** The prices that the text leaves right after another product, in its line, without a notice that names them. */
export function silentMistakes({ truth }: PriceList, { text, notices }: { text: string; notices: string[] }): string[] {
  const owner = new Map(truth.map(([name, price]) => [price, name]));
  return text
    .split('\n')
    .flatMap((line) =>
      [...line.matchAll(/(Producto\w) ((?:\$ )?\d+)/g)].flatMap(([pair, name, price]) =>
        owner.get(price as string) === name ||
        notices.some((notice) => notice.includes(`"${price}"`) || / and \d+ more$/.test(notice))
          ? []
          : [pair],
      ),
    );
}
