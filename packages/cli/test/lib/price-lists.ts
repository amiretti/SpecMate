// Invented price lists laid out in many ways, each knowing which price is of which product (US-26 SC-002): tables, blocks
// apart, cards with the price over or under the name, one or more side by side, lower than the other or with another
// spacing, and written in the PDF by column, by row or by card. Always the same lists: the random numbers have a seed.
import type { TextItem } from '../../src/domain/pdf-layout.ts';

export interface PriceList {
  style: string;
  items: TextItem[];
  /** Product and its price, both unique in the list. */
  truth: [name: string, price: string][];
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
  const truth: [string, string][] = [];
  const placed: { item: TextItem; group: number; column: number; card: number }[] = [];
  for (let group = 0; group < groups; group += 1) {
    const count = 1 + Math.floor(random() * 5);
    const x = 40 + group * 240;
    const gap = inRow ? pick([14, 20, 24, 40]) : pick([20, 40, 100]);
    const down = group === 0 ? 0 : pick([0, 0, 10, 20, 30, 40]);
    const step = inRow ? gap : gap + pick([20, 30, 40]);
    for (let card = 0; card < count; card += 1) {
      const id = truth.length + 1;
      const name = `Producto${'abcdefghijklmnopqrst'[id]}`;
      const price = `$ ${id}00`;
      truth.push([name, price]);
      const top = 780 - down - card * step;
      const first = style === 'row-price-first' || style === 'price-over-name';
      for (const [column, text] of (first ? [price, name] : [name, price]).entries()) {
        const at = inRow ? { x: x + column * 110, y: top } : { x, y: top - column * gap };
        placed.push({ item: { text, ...at, width: text.length * 6, height: 12 }, group, column, card });
      }
    }
  }
  if (order === 'by column')
    placed.sort((a, b) => a.group - b.group || (inRow ? a.column - b.column : 0) || a.card - b.card);
  if (order === 'by row') placed.sort((a, b) => b.item.y - a.item.y || a.item.x - b.item.x);
  return { style: `${style}, ${groups} side by side, ${order}`, items: placed.map(({ item }) => item), truth };
}

/** The prices that the text leaves right after another product, in its line, without a notice that names them. */
export function silentMistakes({ truth }: PriceList, { text, notices }: { text: string; notices: string[] }): string[] {
  const owner = new Map(truth.map(([name, price]) => [price, name]));
  return text
    .split('\n')
    .flatMap((line) =>
      [...line.matchAll(/(Producto\w) (\$ \d+)/g)].flatMap(([pair, name, price]) =>
        owner.get(price as string) === name ||
        notices.some((notice) => notice.includes(`"${price}"`) || / and \d+ more$/.test(notice))
          ? []
          : [pair],
      ),
    );
}
