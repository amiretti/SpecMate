// Rules (US-26 FR-003, AC-1; plan decision 6): the HTML of a DOCX becomes Markdown with a closed list of tags. What is
// inside an unknown tag is kept as text; the marks that would cut a quote in two are not written. Texts are invented.
import { describe, expect, it } from 'vitest';
import { htmlToMarkdown } from '../src/domain/html-to-markdown.ts';

describe('the HTML of a DOCX as Markdown', () => {
  it.each([
    ['titles', '<h1>Uno</h1><h2>Dos</h2><h6>Seis</h6>', '# Uno\n\n## Dos\n\n###### Seis'],
    ['paragraphs', '<p>Uno</p><p></p><p>Dos</p>', 'Uno\n\nDos'],
    ['no bold nor italics', '<p>Con <strong>mucha</strong> <em>paciencia</em>.</p>', 'Con mucha paciencia.'],
    ['a list', '<ul><li>Uno</li><li>Dos</li></ul><p>Fin</p>', '- Uno\n- Dos\n\nFin'],
    ['a numbered list', '<ol><li>Uno</li><li>Dos</li></ol>', '1. Uno\n2. Dos'],
    ['a list in a list', '<ul><li>Uno<ol><li>Once</li></ol></li><li>Dos</li></ul>', '- Uno\n  1. Once\n- Dos'],
    ['paragraphs in an item', '<ul><li><p>Uno</p><p>y más</p></li></ul>', '- Uno y más'],
    ['a line break', '<p>Uno<br />Dos</p>', 'Uno\nDos'],
    [
      'entities',
      '<p>Pan &amp; queso &lt;1 kg&gt; &quot;rico&quot; &#39;ya&#39; &amp;lt;</p>',
      'Pan & queso <1 kg> "rico" \'ya\' &lt;',
    ],
    ['no images', '<p>Uno<img src="data:image/png;base64,AAAA" alt="x" /></p>', 'Uno'],
    ['the text of an unknown tag', '<p><blink>Uno</blink></p>', 'Uno'],
    ['loose text', 'Uno', 'Uno'],
    ['an entity it does not know', '<p>&raro; &amp;</p>', '&raro; &'],
    ['an item without its list', '<li>Uno</li>', 'Uno'],
    ['an empty list, and an item with nothing', '<ul></ul><ul><li></li><li>Dos</li></ul>', '- Dos'],
    [
      'an empty table, and a cell without its row, whose text is not lost',
      '<table></table><table><td>x</td></table><p>Fin</p>',
      'x\n\nFin',
    ],
    ['a table with an empty row', '<table><tr></tr><tr><td>a</td></tr></table>', '|  |\n|\n| a |'],
    [
      'a break in an item and in a cell',
      '<ul><li>a<br />b</li></ul><table><tr><td>c<br />d</td></tr></table>',
      '- a b\n\n| c d |\n| --- |',
    ],
    ['a closing without its opening', '</table></ul></a><p>Uno</p>', 'Uno'],
    ['nothing', '', ''],
  ])('%s', (_, html, markdown) => expect(htmlToMarkdown(html)).toBe(markdown));

  it('a table, with a line per row, an empty cell and one with several paragraphs', () => {
    const html =
      '<table><thead><tr><th><p>Servicio</p></th><th><p>Precio</p></th></tr></thead><tbody><tr><td><p>Corte</p><p>y lavado</p></td>' +
      '<td><p>$ 12</p></td></tr><tr><td></td><td><p>$ 5</p></td></tr></tbody></table><p>Fin</p>';
    expect(htmlToMarkdown(html)).toBe(
      '| Servicio | Precio |\n| --- | --- |\n| Corte y lavado | $ 12 |\n|  | $ 5 |\n\nFin',
    );
  });

  it('a table or a list in a cell stays in the cell', () => {
    const html =
      '<table><tr><td><table><tr><td><p>a</p></td><td><p>b</p></td></tr></table></td><td><ul><li>c</li><li>d</li></ul></td></tr></table>';
    expect(htmlToMarkdown(html)).toBe('| a b | c d |\n| --- | --- |');
  });

  it('a merged cell is said in every row and column it takes, so no price loses its product (qa, B4)', () => {
    const cell = (text: string, span = '') => `<td${span}><p>${text}</p></td>`;
    const table = (...rows: string[]) =>
      htmlToMarkdown(`<table>${rows.map((row) => `<tr>${row}</tr>`).join('')}</table>`);
    expect(
      table(
        cell('Color', ' rowspan="2"') + cell('Corto') + cell('$ 100'),
        cell('Largo') + cell('$ 200'),
        cell('Corte') + cell('Único') + cell('$ 50'),
      ),
    ).toBe('| Color | Corto | $ 100 |\n| --- | --- | --- |\n| Color | Largo | $ 200 |\n| Corte | Único | $ 50 |');
    expect(
      table(
        cell('') + cell('Chico') + cell('Grande') + cell('Extra'),
        cell('Lavado') + cell('$ 100', ' colspan="2"') + cell('$ 300'),
      ),
    ).toContain('| Lavado | $ 100 | $ 100 | $ 300 |');
    expect(
      table(cell('Corte') + cell('Efectivo', ' rowspan="2"') + cell('$ 1'), cell('Barba') + cell('$ 2')),
    ).toContain('| Barba | Efectivo | $ 2 |');
    // At the end of the row, both at once, and a span that is not true.
    expect(table(cell('a') + cell('b', ' colspan="2" rowspan="2"'), cell('c'))).toContain('| c | b | b |');
    expect(table(cell('a', ' colspan="0" rowspan="999999999"'), cell('b'))?.split('\n')).toHaveLength(3);
    expect(table(cell('a', ' colspan="999999999"'))?.length).toBeLessThan(2000);
  });

  it('stops when it has written more than it may, counting the cells it repeats (security, A2)', () => {
    const cell = `<td colspan="10" rowspan="10"><p>${'a'.repeat(100)}</p></td>`;
    const html = `<table><tr>${cell}</tr>${'<tr></tr>'.repeat(9)}</table>`;
    expect(htmlToMarkdown(html, 5000)).toBeUndefined();
    expect(htmlToMarkdown(html, 50_000)).toContain('aaa');
    expect(htmlToMarkdown(`<p>${'a'.repeat(100)}</p>`, 99)).toBeUndefined();
  });

  it('a bar inside a cell does not make another cell (qa, O4)', () => {
    expect(htmlToMarkdown('<table><tr><td>a|b</td></tr></table><p>a|b</p>')).toBe('| a\\|b |\n| --- |\n\na|b');
  });

  it('characters that are not seen do not get through (security, B1)', () => {
    expect(htmlToMarkdown('<p>Ho\u202Ela\u200B \u{E0041}\u2062\uFE0F\u3164mundo</p>')).toBe('Hola mundo');
  });

  it('a link keeps its address, only of the web or mail, and once', () => {
    expect(htmlToMarkdown('<p>Mirá <a href="https://a.example/?x=1&amp;y=2">este sitio</a>.</p>')).toBe(
      'Mirá este sitio (https://a.example/?x=1&y=2).',
    );
    expect(htmlToMarkdown('<p><a href="https://a.example/">https://a.example/</a></p>')).toBe('https://a.example/');
    expect(htmlToMarkdown('<p><a href="mailto:a@b.example">Escribinos</a></p>')).toBe(
      'Escribinos (mailto:a@b.example)',
    );
    for (const href of ['#nota-1', 'javascript:alert(1)', 'file:///c:/x'])
      expect(htmlToMarkdown(`<p><a href="${href}">Ver</a></p>`)).toBe('Ver');
    expect(htmlToMarkdown('<p><a id="x"></a>Uno</p>')).toBe('Uno');
  });
});
