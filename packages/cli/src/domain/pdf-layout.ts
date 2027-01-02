// The text of a PDF as a person reads it (US-26 FR-003 to FR-005; plan decision 5). The order is the one of the document;
// over it, two rules put together what the page shows together: a word cut at the end of a line, and the prices that the
// designer left in a block of their own. A block of prices moves whole or not at all: one row that does not match is
// enough to leave it where it was and say it, with its page (qa and security reviews of US-26).
import { withoutHidden } from './text-safety.ts';

/** A piece of text of a page, in the order of the document. `y` grows upwards, as in a PDF. */
export interface TextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Cell {
  text: string;
  x: number;
  right: number;
}

interface Line {
  cells: Cell[];
  y: number;
  height: number;
}

/** In heights of the letter: how far two pieces can be and still be at the same height, one word, or one column. */
const SAME_ROW = 0.5;
const SPACE = 0.2;
const CELL = 1.5;
/** How much the distance between each price and its product may change in a block: what a program rounds, no more. */
const WOBBLE = 0.15;
/** How far up or down, in heights, a text in the column of a price may be its product. */
const NEAR = 5;

/** The longest text that is still a price, with what goes with it ("$ 1.800 + IVA"); also, what a notice shows. */
const PRICE_CHARS = 40;
const NOTICE_PRICES = 10;
const NOTICES = 20;

const SINCE = String.raw`(?:(?:desde|hasta|a partir de|solo)\s+)?`;
const WITH_SIGN = new RegExp(
  String.raw`^${SINCE}(?:(?:u\$s|us\$|ars|usd|eur|\$|€)\s*\d|\d[\d.,]*\s*(?:usd|ars|eur|pesos|\$|€)(?![\p{L}\d]))`,
  'iu',
);
const WITH_WORDS = /^(?:a )?(?:consultar|convenir|cotizar|gratis|sin (?:cargo|costo)|s\/c)(?![\p{L}\d])/iu;
const BARE = new RegExp(
  String.raw`^${SINCE}(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{2}|\d{2,6})(?:\s*[.,]?-)?(?:\s*(?:\+.*|c/u|/.*|x\s.*|por\s.*|\(.*))?$`,
  'i',
);
/** A number that is a page, a year or a street as easily as a price, unless there are others in its column. */
const ANY_NUMBER = /^(?:\d{1,2}|(?:19|20)\d{2})$/;
const PRICE_TITLE = /^(?:precios?|valor(?:es)?|importes?|tarifas?)$/i;

const isPrice = ({ text }: Cell) =>
  text.length <= PRICE_CHARS && (WITH_SIGN.test(text) || WITH_WORDS.test(text) || BARE.test(text));
/** Whether the text says it is a price even when it is alone. */
const isSure = ({ text }: Cell) => !WITH_WORDS.test(text) && !ANY_NUMBER.test(text);
const overlaps = (a: Cell, b: Cell) => a.x < b.right && b.x < a.right;
const sameRow = (a: Line, b: Line) => Math.abs(a.y - b.y) <= SAME_ROW * Math.max(a.height, b.height);

function toLines(items: readonly TextItem[]): Line[] {
  const lines: Line[] = [];
  let spaced = false;
  for (const item of items) {
    const text = item.text.replace(/\s+/g, ' ');
    if (text.trim() === '') {
      spaced = true;
      continue;
    }
    const line = lines.at(-1);
    const cell = line?.cells.at(-1);
    const gap = cell ? item.x - cell.right : 0;
    const height = Math.max(item.height, 1);
    const right = item.x + item.width;
    if (line && cell && gap > -height && sameRow(line, { cells: [], y: item.y, height })) {
      if (gap > CELL * height) line.cells.push({ text, x: item.x, right });
      else {
        cell.text += (spaced || gap > SPACE * height ? ' ' : '') + text;
        cell.right = right;
      }
    } else lines.push({ cells: [{ text, x: item.x, right }], y: item.y, height });
    spaced = false;
  }
  for (const line of lines) for (const cell of line.cells) cell.text = cell.text.replace(/\s+/g, ' ').trim();
  return lines;
}

interface Placed {
  cell: Cell;
  line: Line;
}

/** The product each price of a block goes with, when only one reading of the whole block is possible. */
function productsOf(block: readonly Placed[], all: readonly Placed[]): Cell[] | undefined {
  // One price alone in its column proves nothing: it may be a number inside a text beside it.
  const column = all.filter(({ cell }) => isPrice(cell) && overlaps(cell, (block[0] as Placed).cell));
  if (column.length < 2) return undefined;
  const products: Cell[] = [];
  const offsets: number[] = [];
  for (const price of block) {
    const height = (other: Placed) => Math.max(other.line.height, price.line.height);
    const row = all
      .filter(({ cell, line }) => cell !== price.cell && sameRow(line, price.line) && cell.x < price.cell.x)
      .sort((a, b) => b.cell.x - a.cell.x);
    const [left, next] = row;
    if (!left || isPrice(left.cell) || products.includes(left.cell)) return undefined;
    if (next && overlaps(left.cell, next.cell)) return undefined; // two products at its height
    const after = left.line.cells[left.line.cells.indexOf(left.cell) + 1];
    if (after && isPrice(after)) return undefined; // it already has its price
    // A text over or under the price may be its product, unless it is a title: of the prices, or as wide as both blocks.
    const own = all.some(
      (other) =>
        !isPrice(other.cell) &&
        !sameRow(other.line, price.line) &&
        overlaps(other.cell, price.cell) &&
        !overlaps(other.cell, left.cell) &&
        !PRICE_TITLE.test(other.cell.text) &&
        Math.abs(other.line.y - price.line.y) <= NEAR * height(other) &&
        // Another price between them is the one that text could go with.
        !column.some(({ line }) => (line.y - price.line.y) * (line.y - other.line.y) < 0),
    );
    if (own) return undefined;
    products.push(left.cell);
    offsets.push((price.line.y - left.line.y) / height(left));
  }
  return Math.max(...offsets) - Math.min(...offsets) <= WOBBLE ? products : undefined;
}

/** The prices with no product at their left in their own line, in blocks: one over the other, with no text between. */
function loneBlocks(lines: readonly Line[], all: readonly Placed[]): Placed[][] {
  const lone = lines.flatMap((line) => {
    const text = line.cells.findIndex((cell) => !isPrice(cell));
    return line.cells.slice(0, text === -1 ? undefined : text).map((cell) => ({ cell, line }));
  });
  const blocks: Placed[][] = [];
  for (const price of lone.sort((a, b) => b.line.y - a.line.y)) {
    const block = blocks.find((prices) => {
      const last = prices.at(-1) as Placed;
      return (
        overlaps(last.cell, price.cell) &&
        !all.some(
          ({ cell, line }) =>
            !isPrice(cell) && overlaps(cell, price.cell) && line.y < last.line.y && line.y > price.line.y,
        )
      );
    });
    if (block) block.push(price);
    else blocks.push([price]);
  }
  // A word such as "Consultar", or a number that could be anything, is a price only among others.
  return blocks.filter((block) => block.length > 1 || block.some(({ cell }) => isSure(cell)));
}

/** Moves the prices next to their products; gives back, in the order of the document, the ones it could not tell. */
function matchPrices(lines: readonly Line[]): string[] {
  const all = lines.flatMap((line) => line.cells.map((cell) => ({ cell, line })));
  const unmatched = new Set<Cell>();
  const moves: { price: Placed; product: Cell }[] = [];
  for (const block of loneBlocks(lines, all)) {
    const products = productsOf(block, all);
    for (const [i, price] of block.entries()) {
      if (products) moves.push({ price, product: products[i] as Cell });
      else unmatched.add(price.cell);
    }
  }
  for (const { price, product } of moves) {
    price.line.cells.splice(price.line.cells.indexOf(price.cell), 1);
    const row = lines.find((line) => line.cells.includes(product)) as Line;
    // After the details of the row that are to the left of the price.
    const next = row.cells.findIndex((cell) => cell.x > price.cell.x);
    row.cells.splice(next === -1 ? row.cells.length : next, 0, price.cell);
  }
  return all.filter(({ cell }) => unmatched.has(cell)).map(({ cell }) => cell.text);
}

const CUT = /(\p{L}+)(-|\u00AD)$/u;
const textOf = (line: Line) => line.cells.map((cell) => cell.text).join(' ');

/** Puts together the words cut at the end of a line; one written with its hyphen elsewhere in the document keeps it. */
function joinCutWords(lines: readonly Line[], document: string): void {
  for (const [i, line] of lines.entries()) {
    const last = lines[i - 1]?.cells.at(-1);
    const first = line.cells[0];
    const cut = last && CUT.exec(last.text);
    const start = first && /^(\p{Ll}\p{L}*)\S*/u.exec(first.text);
    if (!cut || !start) continue;
    const keeps = cut[2] === '-' && document.includes(`${cut[1]}-${start[1]}`.toLowerCase());
    last.text = (keeps ? last.text : last.text.slice(0, -1)) + start[0];
    first.text = first.text.slice(start[0].length).trim();
    if (first.text === '') line.cells.shift();
  }
}

export function layoutPages(pages: readonly (readonly TextItem[])[]): { text: string; notices: string[] } {
  const laid = pages.map(toLines);
  if (laid.every((lines) => lines.length === 0)) return { text: '', notices: [] };
  const document = laid.flat().map(textOf).join('\n').toLowerCase();
  const notices = laid.flatMap((lines, i) => {
    if (lines.length === 0) return `page ${i + 1}: it has no text, it may be scanned`;
    joinCutWords(lines, document);
    const prices = matchPrices(lines).map((price) => `"${price}"`);
    if (prices.length === 0) return [];
    const more = prices.length > NOTICE_PRICES ? ` and ${prices.length - NOTICE_PRICES} more` : '';
    const shown = prices.slice(0, NOTICE_PRICES).join(', ');
    return `page ${i + 1}: check which product each of these prices belongs to: ${shown}${more}`;
  });
  if (notices.length > NOTICES) notices.splice(NOTICES, notices.length, `and ${notices.length - NOTICES} more notices`);
  const text = laid
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.map(textOf).filter((line) => line !== ''))
    .map((lines) => lines.join('\n'))
    .join('\n\n');
  return { text: withoutHidden(text), notices };
}
