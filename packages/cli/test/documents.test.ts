// Rules (US-26 FR-001, FR-008; plan decision 7): which files of the inventory are converted, which are plain text and
// which are only said by name. Only the kinds a text comes from count: a logo in PDF is not one.
import { describe, expect, it } from 'vitest';
import { documentsOf, readingOf } from '../src/domain/documents.ts';

describe('how each file is read', () => {
  it.each([
    ['a.txt', 'plain'],
    ['a.MD', 'plain'],
    ['carpeta/Folleto.PDF', 'pdf'],
    ['a.docx', 'docx'],
    ['a.doc', undefined],
    ['a.xlsx', undefined],
    ['sin-extension', undefined],
  ])('%s: %s', (file, reading) => expect(readingOf(file)).toBe(reading));
});

describe('the documents of the inventory', () => {
  const entry = (path: string, kind: string, extra = {}) => ({ path, kind, detectedKind: kind, ...extra });
  it('the texts, the manual and the prices still there, sorted, without the plain ones', () => {
    const inventory = {
      version: 1,
      entries: [
        entry('precios.xlsx', 'prices'),
        entry('manual.pdf', 'brand-manual'),
        entry('b.docx', 'text'),
        entry('a.txt', 'text'),
        entry('logo.pdf', 'logo'),
        entry('viejo.pdf', 'text', { status: 'gone' }),
      ],
    };
    expect(documentsOf(inventory)).toEqual([
      { path: 'b.docx', kind: 'docx' },
      { path: 'manual.pdf', kind: 'pdf' },
      { path: 'precios.xlsx', kind: undefined },
    ]);
  });
});
