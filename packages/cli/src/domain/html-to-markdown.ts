// The HTML that `mammoth` makes of a DOCX, as Markdown (US-26 FR-003; plan decision 6, ADR-0044 point 4): titles,
// paragraphs, lists, tables and links. Any other tag leaves its text and nothing else. Bold and italics are not written:
// their marks would cut a quote in two.

const TOKEN = /<(\/?)([a-z][a-z0-9]*)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>|([^<]+|<)/gi;
const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const decoded = (text: string) => text.replace(/&(#39|[a-z]+);/g, (whole, name: string) => ENTITIES[name] ?? whole);

interface List {
  ordered: boolean;
  items: number;
}

export function htmlToMarkdown(html: string): string {
  const blocks: string[] = [];
  const lists: List[] = [];
  let inline = '';
  /** What goes before the next text: the mark of a title or of an item. */
  let mark = '';
  let inItem = false;
  let listLines: string[] = [];
  let tables = 0;
  let rows: string[][] = [];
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

  const open = (tag: string, attributes: string) => {
    if (tag === 'a') {
      const address = decoded(/\shref="([^"]*)"/i.exec(attributes)?.[1] ?? '');
      link = { address: /^(?:https?:|mailto:)/i.test(address) ? address : '', from: inline.length };
    } else if (tag === 'br') inline += tables > 0 || lists.length > 0 ? ' ' : '\n';
    else if (tag === 'table') {
      if (tables === 0) {
        endBlock();
        rows = [];
      }
      tables += 1;
    } else if (tables > 0) {
      if (tables === 1 && tag === 'tr') rows.push([]);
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
      if (tables === 1 && (tag === 'td' || tag === 'th')) rows.at(-1)?.push(take());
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
  }
  endBlock();
  return blocks.join('\n\n');
}
