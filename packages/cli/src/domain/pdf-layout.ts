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
  y: number;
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
/** How much the height of each price over its product may change in a page: what a program rounds, no more. */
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
    // The soft hyphen stays at the end of a line, until the cut words are put together.
    const text = item.text.replace(/\s+/g, ' ').split('\u00AD').map(withoutHidden).join('\u00AD');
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
      if (gap > CELL * height) line.cells.push({ text, x: item.x, y: item.y, right });
      else {
        cell.text += (spaced || gap > SPACE * height ? ' ' : '') + text;
        cell.right = right;
      }
    } else lines.push({ cells: [{ text, x: item.x, y: item.y, right }], y: item.y, height });
    spaced = false;
  }
  for (const line of lines)
    for (const cell of line.cells)
      cell.text = cell.text
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\u00AD(?!$)/g, '');
  return lines;
}

interface Placed {
  cell: Cell;
  line: Line;
}

const heightOf = (a: Placed, b: Placed) => Math.max(a.line.height, b.line.height);
/** How far apart two cells are in height, in letters: of each cell, since a line joins some that are not quite level. */
const apart = (a: Placed, b: Placed) => Math.abs(a.cell.y - b.cell.y) / heightOf(a, b);
/** A row with only texts, two or more: the titles of the columns of a table. */
const isTitles = ({ cells }: Line) => cells.length > 1 && !cells.some(isPrice);

/**
 * The texts over or under a price, in its own column, that may be its product instead of `left`. Not a title: of the
 * prices, or as wide as the product and the price; nor one with another price between them, which it could go with.
 */
const rivals = (price: Placed, left: Cell, all: readonly Placed[]): Placed[] =>
  all.filter(
    (other) =>
      !isPrice(other.cell) &&
      !PRICE_TITLE.test(other.cell.text) &&
      apart(other, price) > SAME_ROW &&
      overlaps(other.cell, price.cell) &&
      !overlaps(other.cell, left) &&
      apart(other, price) <= NEAR &&
      !all.some(
        ({ cell }) =>
          isPrice(cell) && overlaps(cell, price.cell) && (cell.y - price.cell.y) * (cell.y - other.cell.y) < 0,
      ),
  );

/** The product each price of a block goes with, when only one reading of the whole block is possible. */
function productsOf(block: readonly Placed[], all: readonly Placed[], lone: ReadonlySet<Cell>): Cell[] | undefined {
  // One price alone in its column proves nothing: it may be a number inside a text beside it.
  const first = (block[0] as Placed).cell;
  if (block.length === 1 && !all.some(({ cell }) => isPrice(cell) && !lone.has(cell) && overlaps(cell, first)))
    return undefined;
  const products: Cell[] = [];
  for (const price of block) {
    const row = all.filter((other) => other.cell !== price.cell && apart(other, price) <= SAME_ROW);
    const [left, next] = row.filter(({ cell }) => cell.x < price.cell.x).sort((a, b) => b.cell.x - a.cell.x);
    if (!left || isPrice(left.cell) || products.includes(left.cell)) return undefined;
    if (next && overlaps(left.cell, next.cell)) return undefined; // two products at its height
    const after = left.line.cells[left.line.cells.indexOf(left.cell) + 1];
    if (after && isPrice(after)) return undefined; // it already has its price
    // What is at its right may be its product too, unless that one has its own price after it.
    const [right, beyond] = row.filter(({ cell }) => cell.x > price.cell.x).sort((a, b) => a.cell.x - b.cell.x);
    if (right && !isPrice(right.cell) && !(beyond && isPrice(beyond.cell))) return undefined;
    if (rivals(price, left.cell, all).length > 0) return undefined;
    products.push(left.cell);
  }
  return products;
}

/** The prices with no product at their left in their own line, in blocks: one over the other, with no text between. */
function blocksOf(lone: readonly Placed[], all: readonly Placed[]): Placed[][] {
  const blocks: Placed[][] = [];
  for (const price of [...lone].sort((a, b) => b.cell.y - a.cell.y)) {
    const block = blocks.find((prices) => {
      const last = prices.at(-1) as Placed;
      return (
        overlaps(last.cell, price.cell) &&
        !all.some(
          ({ cell }) => !isPrice(cell) && overlaps(cell, price.cell) && cell.y < last.cell.y && cell.y > price.cell.y,
        )
      );
    });
    if (block) block.push(price);
    else blocks.push([price]);
  }
  // A word such as "Consultar", or a number that could be anything, is not a price when it is the only one on its own: the
  // number of the page, a year. Two of them are a list written that way.
  const loose = blocks.filter((block) => block.length === 1 && !block.some(({ cell }) => isSure(cell)));
  return loose.length === 1 ? blocks.filter((block) => block !== loose[0]) : blocks;
}

/**
 * Moves the prices next to their products; gives back, in the order of the document, the ones in doubt. One that
 * cannot be told says that the page is not laid out as this rule thinks: none is moved and all are in doubt.
 */
function matchPrices(lines: readonly Line[]): string[] {
  const all = lines.flatMap((line) => line.cells.map((cell) => ({ cell, line })));
  const starts = new Map(lines.map((line) => [line, line.cells.findIndex((cell) => !isPrice(cell))]));
  /** The text before a price in its own line, if any. */
  const before = ({ cell, line }: Placed) => {
    const start = starts.get(line) as number;
    const at = line.cells.indexOf(cell);
    return start === -1 || at < start ? undefined : line.cells.slice(0, at).findLast((other) => !isPrice(other));
  };
  const prices = all.filter(({ cell }) => isPrice(cell));
  const blocks = blocksOf(
    prices.filter((price) => !before(price)),
    all,
  );
  const lone = new Set(blocks.flat().map(({ cell }) => cell));
  const moves: { price: Placed; product: Cell }[] = [];
  let doubt = false;
  for (const block of blocks) {
    const products = productsOf(block, all, lone);
    if (!products) doubt = true;
    else for (const [i, price] of block.entries()) moves.push({ price, product: products[i] as Cell });
  }
  // A price already beside a text may have come there from the card next to it, when the page is written row by row.
  const pairs = [...moves];
  for (const price of prices) {
    const product = before(price);
    if (!product) continue;
    pairs.push({ price, product });
    doubt ||= rivals(price, product, all).some(({ line }) => !isTitles(line));
  }
  // A text nearer to the price than its product, a little higher or lower, was skipped for being out of its row.
  doubt ||= pairs.some(({ price, product }) =>
    all.some(
      (other) =>
        !isPrice(other.cell) &&
        other.cell.x > product.x &&
        other.cell.x < price.cell.x &&
        !overlaps(other.cell, product) &&
        apart(other, price) <= 1,
    ),
  );
  // Prices with another spacing than the products end up beside one that is not theirs, even if some rows match.
  const offsets = pairs.map(({ price, product }) => (price.cell.y - product.y) / price.line.height);
  doubt ||= Math.max(...offsets) - Math.min(...offsets) > WOBBLE;
  // Then the ones that are beside a text are in doubt too: every price of the page is said.
  if (doubt) return prices.map(({ cell }) => cell.text);
  for (const { price, product } of moves) {
    price.line.cells.splice(price.line.cells.indexOf(price.cell), 1);
    const row = lines.find((line) => line.cells.includes(product)) as Line;
    // After the details of the row that are to the left of the price.
    const next = row.cells.findIndex((cell) => cell.x > price.cell.x);
    row.cells.splice(next === -1 ? row.cells.length : next, 0, price.cell);
  }
  return [];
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
