import { personalFilename } from './personal-document-lifecycle';

describe('personal display filename', () => {
  it('preserves the extension, accents, internal spaces and non-BMP characters', () => {
    expect(
      personalFilename('  Pen\u0303a 📁  2026.pdf  ', 'Antes.PDF'),
    ).toEqual({
      filename: 'Peña 📁  2026.PDF',
      title: 'Peña 📁  2026',
    });
    const boundary = '📁'.repeat(251) + '.txt';
    expect(personalFilename(boundary, 'abc.txt').filename).toEqual(boundary);
  });
  it.each([
    '../acta.pdf',
    'otra.doc',
    'Archivo.pdf.exe',
    'nul\0.pdf',
    '  .pdf',
    'a\\b.pdf',
    'a\u202e.pdf',
    'a'.repeat(252) + '.pdf',
  ])('rejects unsafe or mismatched names %#', (value) => {
    expect(() => personalFilename(value, 'Informe.pdf')).toThrow();
  });
});
