// Rules (US-26 FR-001, FR-003, FR-008 · AC-1, AC-2, AC-4; plan decisions 2 and 3): a PDF or a DOCX becomes Markdown in a
// thread apart, which is cut when it takes too long; what cannot be converted comes back with its reason and never as an
// error. Every document is invented and made here.
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { nodeDocumentReader, nodeDocumentReaderWith } from '../src/infrastructure/node-document-reader.ts';
import { docx, paragraph, pdf, pdfBomb, table } from './lib/documents.ts';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('what converts', () => {
  it('a DOCX, with its titles, its text and its table', async () => {
    const file = await docx(
      paragraph('Precios', 'Heading1') +
        paragraph('Peluquería &amp; barbería') +
        table([
          ['Servicio', 'Precio'],
          ['Corte', '$ 12.500'],
        ]),
    );
    expect(await nodeDocumentReader.toMarkdown(file, 'docx')).toEqual({
      text: '# Precios\n\nPeluquería & barbería\n\n| Servicio | Precio |\n| --- | --- |\n| Corte | $ 12.500 |',
      notices: [],
    });
  });

  it('a PDF in two columns, with a cut word and the prices in a block apart', async () => {
    const file = pdf([
      [
        ...([
          ['Abrimos con un mos-', 50, 700],
          ['trador prestado', 50, 680],
        ] as const),
        ...([
          ['El lava-autos es', 300, 700],
          ['de la familia', 300, 680],
        ] as const),
        ...([
          ['Llave común', 50, 600],
          ['Afilado', 50, 580],
          ['$ 2.100', 300, 600],
          ['$ 3.400', 300, 580],
        ] as const),
      ].map(([text, x, y]) => [text, x, y]),
      [['Última página', 50, 700]],
    ]);
    expect(await nodeDocumentReader.toMarkdown(file, 'pdf')).toEqual({
      text: 'Abrimos con un mostrador\nprestado\nEl lava-autos es\nde la familia\nLlave común $ 2.100\nAfilado $ 3.400\n\nÚltima página',
      notices: [],
    });
  });

  it('a PDF saved by Word, with a table whose detail takes several lines', async () => {
    // Made by Word from an invented list; it carries no name of anybody.
    const file = await readFile(new URL('./fixtures/documents/precios-word.pdf', import.meta.url));
    expect(await nodeDocumentReader.toMarkdown(new Uint8Array(file), 'pdf')).toEqual({
      text: [
        'Lista de precios',
        'Vigente desde marzo. Peluquería Inventada.',
        'Servicio Detalle Precio',
        'Corte y lavado Incluye secado $ 12.500',
        'Color completo Tintura sin amoníaco, con $ 38.900',
        'prueba de alergia 48 horas',
        'antes y retoque de raíz a los',
        '30 días',
        'Peinado para fiestas Desde $ 22.000',
        'Barba Toalla caliente $ 6.800',
      ].join('\n'),
      notices: [],
    });
  });

  it('with a notice when a page has no text', async () => {
    expect(await nodeDocumentReader.toMarkdown(pdf([[['Uno', 50, 700]], []]), 'pdf')).toEqual({
      text: 'Uno',
      notices: ['page 2: it has no text, it may be scanned'],
    });
  });

  it('the bytes it was given are left as they were', async () => {
    const file = pdf([[['Uno', 50, 700]]]);
    const before = file.slice();
    await nodeDocumentReader.toMarkdown(file, 'pdf');
    expect(file).toEqual(before);
  });
});

describe('what does not, with its reason (FR-008, AC-4)', () => {
  const page = [['Uno', 50, 700]] as [string, number, number][];
  it.each([
    ['a PDF without text', async () => pdf([[], []]), 'pdf', 'scanned'],
    ['a DOCX without text', async () => docx(''), 'docx', 'empty'],
    ['a PDF with a password', async () => pdf([page], { locked: true }), 'pdf', 'encrypted'],
    [
      'a DOCX with a password, which Word saves as another format',
      async () => new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]),
      'docx',
      'encrypted',
    ],
    ['a PDF cut short', async () => pdf([page]).slice(0, 60), 'pdf', 'damaged'],
    ['a DOCX cut short', async () => (await docx(paragraph('Uno'))).slice(0, 300), 'docx', 'damaged'],
    ['a ZIP that is not a DOCX', async () => (await docx('')).slice(0, 0), 'docx', 'damaged'],
    ['another file named .pdf', async () => bytes('<html>hola</html>'), 'pdf', 'damaged'],
    ['another file named .docx', async () => bytes('hola'), 'docx', 'damaged'],
  ] as const)('%s', async (_, make, kind, problem) => {
    expect(await nodeDocumentReader.toMarkdown(await make(), kind)).toEqual({ problem });
  });

  it('one past the pages, the text or the size it opens to', async () => {
    const reader = nodeDocumentReaderWith({ pages: 2, textChars: 50, unzippedBytes: 100_000 });
    expect(await reader.toMarkdown(pdf([page, page, page]), 'pdf')).toEqual({ problem: 'too-many-pages' });
    expect(await reader.toMarkdown(pdf([page, page]), 'pdf')).toMatchObject({ text: 'Uno\n\nUno' });
    const long = [['a'.repeat(51), 50, 700]] as [string, number, number][];
    expect(await reader.toMarkdown(pdf([long]), 'pdf')).toEqual({ problem: 'too-large' });
    const bomb = await docx(paragraph('Uno'), { 'word/media/x.xml': 'a'.repeat(200_000) });
    expect(bomb.length).toBeLessThan(10_000);
    expect(await reader.toMarkdown(bomb, 'docx')).toEqual({ problem: 'too-large' });
  });

  it('a small PDF that opens to gigabytes is cut by what the process grows (security, A1)', async () => {
    const reader = nodeDocumentReaderWith({ memoryBytes: 300 * 1024 * 1024 });
    const bomb = pdfBomb(4, 300);
    expect(bomb.length).toBeLessThan(20_000);
    const before = process.memoryUsage().rss;
    expect(await reader.toMarkdown(bomb, 'pdf')).toEqual({ problem: 'too-large' });
    expect(process.memoryUsage().rss - before).toBeLessThan(1024 * 1024 * 1024);
    expect(await reader.toMarkdown(pdf([page]), 'pdf')).toMatchObject({ text: 'Uno' });
  });

  it('a DOCX does not say how it is converted (security, M1)', async () => {
    const styled = await docx(paragraph('Precio real', 'Heading1'), {
      'mammoth/style-map': "p[style-name='heading 1'] => !",
    });
    expect(await nodeDocumentReader.toMarkdown(styled, 'docx')).toMatchObject({ text: '# Precio real' });
  });

  it('a DOCX that grows while it is converted does not take the command with it (security, A2)', async () => {
    const wide = `<w:tc><w:tcPr><w:gridSpan w:val="63"/><w:vMerge w:val="restart"/></w:tcPr>${paragraph('a'.repeat(900_000))}</w:tc>`;
    const below = '<w:tr><w:tc><w:tcPr><w:gridSpan w:val="63"/><w:vMerge/></w:tcPr><w:p/></w:tc></w:tr>';
    const merged = await docx(`<w:tbl><w:tr>${wide}</w:tr>${below.repeat(1000)}</w:tbl>`);
    const long = await docx(paragraph('a'.repeat(50_000_000)));
    for (const file of [merged, long]) {
      expect(file.length).toBeLessThan(100_000);
      expect(await nodeDocumentReader.toMarkdown(file, 'docx')).toEqual({ problem: 'too-large' });
    }
    // Even if the process of the document dies of it: with almost no memory it cannot answer.
    const tiny = nodeDocumentReaderWith({ memoryBytes: 1 });
    expect(await tiny.toMarkdown(long, 'docx')).toEqual({ problem: 'too-large' });
    expect(await nodeDocumentReader.toMarkdown(pdf([page]), 'pdf')).toMatchObject({ text: 'Uno' });
  });

  it('a fault of ours is not blamed on the document', async () => {
    const reader = nodeDocumentReaderWith({}, new URL('./no-existe.ts', import.meta.url));
    await expect(reader.toMarkdown(pdf([page]), 'pdf')).rejects.toThrow('could not start');
  });

  it('one that takes too long is cut, and the next one converts', async () => {
    expect(await nodeDocumentReaderWith({ milliseconds: 1 }).toMarkdown(pdf([page]), 'pdf')).toEqual({
      problem: 'timeout',
    });
    expect(await nodeDocumentReader.toMarkdown(pdf([page]), 'pdf')).toMatchObject({ text: 'Uno' });
  });
});
