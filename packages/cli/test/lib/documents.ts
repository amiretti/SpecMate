// Invented PDF and DOCX files for the tests (US-26), made here so that no binary has to be trusted. The PDF has one
// font and each text at a given position; the DOCX is the least that Word would open.
import { deflateSync } from 'node:zlib';
import JSZip from 'jszip';

export type Placed = [text: string, x: number, y: number];

/** The bytes of a PDF with these objects, the first being its catalog. */
function assemble(objects: readonly string[], trailer = ''): Uint8Array {
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${trailer} >>\nstartxref\n${start}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(file, 'latin1'));
}
const FONT = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
const PAGE = '/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> >>';

/**
 * A PDF with a page per list of texts. With `locked`, it asks for a password that nobody has; with `link`, each page
 * links that address and has a second content that would be read from it.
 */
export function pdf(pages: readonly (readonly Placed[])[], { locked = false, link = '' } = {}): Uint8Array {
  const escaped = (text: string) => text.replace(/[\\()]/g, '\\$&');
  const step = link ? 3 : 2;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * step} 0 R`).join(' ')}] >>`,
    FONT,
  ];
  for (const [i, texts] of pages.entries()) {
    const body = texts.map(([text, x, y]) => `BT /F 12 Tf ${x} ${y} Td (${escaped(text)}) Tj ET`).join('\n');
    const at = 5 + i * step;
    const annotation = `/Annots [<< /Type /Annot /Subtype /Link /Rect [0 0 9 9] /A << /S /URI /URI (${link}) >> >>]`;
    objects.push(
      `<< ${PAGE} /Contents [${at} 0 R${link ? ` ${at + 1} 0 R` : ''}] ${link ? annotation : ''} >>`,
      `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
      ...(link ? [`<< /Length 0 /F << /FS /URL /F (${link}) >> >>\nstream\n\nendstream`] : []),
    );
  }
  const key = '00'.repeat(32);
  return assemble(
    objects,
    locked ? ` /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${key}> /U <${key}> >> /ID [<00> <00>]` : '',
  );
}

/** A PDF of a few KB whose page opens to `streams` times `megabytes` of spaces, compressed twice. */
export function pdfBomb(streams: number, megabytes: number): Uint8Array {
  const body = deflateSync(deflateSync(Buffer.alloc(megabytes * 1024 * 1024, ' '), { level: 9 })).toString('latin1');
  return assemble([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [4 0 R] >>',
    FONT,
    `<< ${PAGE} /Contents [${'5 0 R '.repeat(streams)}] >>`,
    `<< /Length ${body.length} /Filter [/FlateDecode /FlateDecode] >>\nstream\n${body}\nendstream`,
  ]);
}

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export const paragraph = (text: string, style?: string) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
export const table = (rows: readonly (readonly string[])[]) =>
  `<w:tbl>${rows.map((row) => `<w:tr>${row.map((cell) => `<w:tc>${paragraph(cell)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;

/** A DOCX with that body and, if given, other files inside the package. */
export async function docx(body: string, extra: Record<string, string | Uint8Array> = {}): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="r1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    'word/styles.xml',
    `<w:styles xmlns:w="${WORD}"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`,
  );
  zip.file('word/document.xml', `<w:document xmlns:w="${WORD}"><w:body>${body}</w:body></w:document>`);
  for (const [name, content] of Object.entries(extra)) zip.file(name, content);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
