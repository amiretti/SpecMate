// The HTML that `mammoth` makes of a DOCX, as Markdown (US-26 FR-003; plan decision 6, ADR-0044 point 4): titles,
// paragraphs, lists, tables and links. Any other tag leaves its text and nothing else. Bold and italics are not written:
// their marks would cut a quote in two. A merged cell is written in every row and column it takes, so that no price is
// left without its product.
import { withoutHidden } from './text-safety.ts';

const TOKEN = /<(\/?)([a-z][a-z0-9]*)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>|([^<]+|<)/gi;
const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const decoded = (text: string) => text.replace(/&(#39|[a-z]+);/g, (whole, name: string) => ENTITIES[name] ?? whole);

/** A table of Word has at most 63 columns; the rows are for a span that is not true. */
const MAX_COLUMNS = 63;
const MAX_ROWS = 1000;
const span = (attributes: string, name: 'colspan' | 'rowspan', max: number) =>
  Math.min(Math.max(Number(new RegExp(`\\s${name}="(\\d+)"`, 'i').exec(attributes)?.[1] ?? 1), 1), max);

interface List {
  ordered: boolean;
  items: number;
}

/** The Markdown, or undefined when it would be longer than `max`: a merged cell can make a small document huge. */
export function htmlToMarkdown(html: string, max = Number.POSITIVE_INFINITY): string | undefined {
  let written = 0;
  const blocks: string[] = [];
  const lists: List[] = [];
  let inline = '';
  /** What goes before the next text: the mark of a title or of an item. */
  let mark = '';
  let inItem = false;
  let listLines: string[] = [];
  let tables = 0;
  let rows: string[][] = [];
  let cell = { columns: 1, rows: 1 };
  /** By column, the merged cells of the rows above that also take the next ones. */
  const merged = new Map<number, { text: string; rows: number }>();
  let link: { address: string; from: number } | undefined;

  const space = () => {
    if (inline !== '' && !/\s$/.test(inline)) inline += ' ';
  };
  const take = () => {
    const text = inline.replace(/[^\S\n]+/g, ' ').trim();
    inline = '';
    return text;
  };
  const endBlock = () => {
    const text = take();
    if (text !== '') blocks.push(mark + text);
    mark = '';
  };
  const endItem = () => {
    const text = take();
    if (inItem && text !== '') listLines.push(mark + text);
    inItem = false;
    mark = '';
  };

  /** Writes the merged cells that come next in the row. */
  const fillMerged = () => {
    const row = rows.at(-1);
    for (let above = row && merged.get(row.length); row && above; above = merged.get(row.length)) {
      above.rows -= 1;
      if (above.rows === 0) merged.delete(row.length);
      row.push(above.text);
      written += above.text.length;
    }
  };
  const endCell = () => {
    const row = rows.at(-1);
    if (!row) return;
    const text = take().replaceAll('|', '\\|');
    fillMerged();
    for (let i = 0; i < cell.columns; i += 1) {
      if (cell.rows > 1) merged.set(row.length, { text, rows: cell.rows - 1 });
      row.push(text);
      written += text.length;
    }
  };

  const open = (tag: string, attributes: string) => {
    if (tag === 'a') {
      const address = decoded(/\shref="([^"]*)"/i.exec(attributes)?.[1] ?? '');
      link = { address: /^(?:https?:|mailto:)/i.test(address) ? address : '', from: inline.length };
    } else if (tag === 'br') inline += tables > 0 || lists.length > 0 ? ' ' : '\n';
    else if (tag === 'table') {
      if (tables === 0) {
        endBlock();
        rows = [];
        merged.clear();
      }
      tables += 1;
    } else if (tables > 0) {
      if (tables === 1 && tag === 'tr') rows.push([]);
      else if (tables === 1 && (tag === 'td' || tag === 'th'))
        cell = { columns: span(attributes, 'colspan', MAX_COLUMNS), rows: span(attributes, 'rowspan', MAX_ROWS) };
      else space();
    } else if (tag === 'ul' || tag === 'ol') {
      if (lists.length > 0) endItem();
      else endBlock();
      lists.push({ ordered: tag === 'ol', items: 0 });
    } else if (tag === 'li') {
      const list = lists.at(-1);
      if (!list) return endBlock();
      list.items += 1;
      inItem = true;
      mark = `${'  '.repeat(lists.length - 1)}${list.ordered ? `${list.items}.` : '-'} `;
    } else if (lists.length > 0) space();
    else if (/^h[1-6]$/.test(tag)) {
      endBlock();
      mark = `${'#'.repeat(Number(tag[1]))} `;
    } else if (tag === 'p') endBlock();
  };

  const close = (tag: string) => {
    if (tag === 'a') {
      if (link?.address && !inline.slice(link.from).includes(link.address)) inline += ` (${link.address})`;
      link = undefined;
    } else if (tag === 'table') {
      tables = Math.max(0, tables - 1);
      if (tables > 0 || rows.length === 0) return;
      const [head, ...rest] = rows.map((row) => `| ${row.join(' | ')} |`);
      const rule = `|${' --- |'.repeat((rows[0] as string[]).length)}`;
      blocks.push([head, rule, ...rest].join('\n'));
      rows = [];
    } else if (tables > 0) {
      if (tables === 1 && (tag === 'td' || tag === 'th')) endCell();
      else if (tables === 1 && tag === 'tr') fillMerged();
      else space();
    } else if (tag === 'ul' || tag === 'ol') {
      endItem();
      lists.pop();
      if (lists.length > 0) return;
      if (listLines.length > 0) blocks.push(listLines.join('\n'));
      listLines = [];
    } else if (tag === 'li' && lists.length > 0) endItem();
    else if (lists.length > 0) space();
    else if (/^(?:p|li|h[1-6])$/.test(tag)) endBlock();
  };

  for (const [, slash, tag, attributes, text] of html.matchAll(TOKEN)) {
    if (text !== undefined) inline += decoded(text);
    else if (slash) close((tag as string).toLowerCase());
    else open((tag as string).toLowerCase(), attributes as string);
    if (written > max) return undefined;
  }
  endBlock();
  const text = blocks.join('\n\n');
  return text.length > max ? undefined : withoutHidden(text);
}
