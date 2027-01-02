// The text of a PDF as a person reads it (US-26 FR-003 to FR-005; plan decision 5). The order is the one of the document;
// over it, two rules put together what the page shows together: a word cut at the end of a line, and a price that the
// designer left in a block of its own. A price that could be of another product is never moved: it is said, with its page.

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
/** How far up, in heights, the text that a price could be under is looked for. */
const ABOVE = 2.5;

const AMOUNT = String.raw`(?:(?:u\$s|us\$|ars|usd|eur|\$|€)\s*\d[\d.,]*|\d[\d.,]*\s*(?:usd|ars|eur|pesos|\$|€)|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{2}|\d{3,6})`;
const PRICE = new RegExp(
  String.raw`^(?:(?:desde|hasta|a partir de)\s+)?${AMOUNT}(?:\s*[.,]?-)?(?:\s*(?:c/u|por\s+\S+))?$`,
  'i',
);
const PRICE_TITLE = /^(?:precios?|valor(?:es)?|importes?|tarifas?)$/i;

const isPrice = (cell: Cell) => PRICE.test(cell.text);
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

/** The cell a lone price belongs to, when only one reading is possible. */
function productOf(price: Cell, row: Line, lines: readonly Line[]): Cell | undefined {
  const all = lines.flatMap((line) => line.cells.map((cell) => ({ cell, line })));
  // One price alone in its column proves nothing: it may be a number inside a text beside it.
  if (!all.some(({ cell }) => cell !== price && isPrice(cell) && overlaps(cell, price))) return undefined;
  const over = all
    .filter(({ cell, line }) => line.y > row.y && !sameRow(line, row) && overlaps(cell, price))
    .filter(({ line }) => line.y - row.y <= ABOVE * Math.max(line.height, row.height))
    .sort((a, b) => a.line.y - b.line.y)[0]?.cell;
  const left = all
    .filter(({ cell, line }) => cell !== price && sameRow(line, row) && cell.x < price.x)
    .sort((a, b) => b.cell.x - a.cell.x)[0];
  if (!left || isPrice(left.cell)) return undefined;
  // A text over the price may be its product, unless it is a title: of the prices, or as wide as both blocks.
  if (over && !isPrice(over) && !PRICE_TITLE.test(over.text) && !overlaps(over, left.cell)) return undefined;
  const next = left.line.cells[left.line.cells.indexOf(left.cell) + 1];
  return next && isPrice(next) ? undefined : left.cell; // it already has its price
}

/** Moves each price that is alone on its line next to its product; gives back the ones whose product cannot be told. */
function matchPrices(lines: Line[]): string[] {
  const lone = lines
    .filter((line) => line.cells.every(isPrice))
    .flatMap((line) => line.cells.map((price) => ({ price, line, product: productOf(price, line, lines) })));
  const unmatched: string[] = [];
  for (const { price, line, product } of lone) {
    if (!product || lone.filter((other) => other.product === product).length > 1) {
      unmatched.push(price.text);
      continue;
    }
    line.cells.splice(line.cells.indexOf(price), 1);
    const row = lines.find((other) => other.cells.includes(product)) as Line;
    // After the details of the row that are to the left of the price.
    const next = row.cells.findIndex((cell) => cell.x > price.x);
    row.cells.splice(next === -1 ? row.cells.length : next, 0, price);
  }
  return unmatched;
}

const CUT = /(\p{L}+)(-|\u00AD)$/u;

/** Puts together the words cut at the end of a line; one written with its hyphen elsewhere in the document keeps it. */
function joinCutWords(lines: readonly string[], document: string): string[] {
  const joined: string[] = [];
  for (let line of lines) {
    const last = joined.at(-1) ?? '';
    const cut = CUT.exec(last);
    const start = /^(\p{Ll}\p{L}*)\S*/u.exec(line);
    if (cut && start) {
      const keeps = cut[2] === '-' && document.includes(`${cut[1]}-${start[1]}`.toLowerCase());
      joined[joined.length - 1] = (keeps ? last : last.slice(0, -1)) + start[0];
      line = line.slice(start[0].length).trim();
      if (line === '') continue;
    }
    joined.push(line);
  }
  return joined.map((line) => line.replace(/\u00AD/g, ''));
}

export function layoutPages(pages: readonly (readonly TextItem[])[]): { text: string; notices: string[] } {
  const notices: string[] = [];
  const laid = pages.map((items, i) => {
    const lines = toLines(items);
    for (const price of matchPrices(lines))
      notices.push(`page ${i + 1}: "${price}" is alone: check which product it belongs to`);
    return lines.filter((line) => line.cells.length > 0).map((line) => line.cells.map((cell) => cell.text).join(' '));
  });
  if (laid.every((lines) => lines.length === 0)) return { text: '', notices: [] };
  laid.forEach((lines, i) => {
    if (lines.length === 0) notices.push(`page ${i + 1}: it has no text, it may be scanned`);
  });
  const document = laid.flat().join('\n').toLowerCase();
  const text = laid
    .filter((lines) => lines.length > 0)
    .map((lines) => joinCutWords(lines, document).join('\n'))
    .join('\n\n');
  return { text, notices };
}
