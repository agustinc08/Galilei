import { inflateSync } from 'node:zlib';
import { readLayout, readingQuality, selectReading } from './ocr-layout';
import {
  characterize,
  encodeGrayPng,
  parseGrayPage,
  rotatedPage,
} from './ocr-raster';

describe('Reading order in derivative OCR images', () => {
  it('corrects parallel prose even when the engine has high confidence', () => {
    const text = [
      'Primera fila leída',
      'Nuevo párrafo separado',
      'Segunda fila leída',
      'Última línea separada',
    ];
    const rows = text.flatMap((s, i) =>
      s
        .split(' ')
        .map((w, j) =>
          [
            '5',
            1,
            1,
            1,
            1 + Math.floor(i / 2),
            i * 3 + j,
            (i % 2) * 350 + j * 60,
            10 + Math.floor(i / 2) * 40,
            55,
            18,
            99,
            w,
          ].join('\t'),
        ),
    );
    const reading = readLayout(rows.join('\n'));
    expect(reading).toMatchObject({
      confidence: 99,
      columns: 2,
      text: [text[0], text[2], text[1], text[3]].join('\n'),
    });
    const table = readLayout(
      rows.map((r) => r.replace(/\p{L}+$/u, '351')).join('\n'),
    );
    expect(table.columns).toBe(1);
    expect(table.text.split('\n')).toHaveLength(2);
  });
  it('caps attempts and preserves coverage when a short alternative scores highly', async () => {
    const first = {
      rotation: 0,
      text: 'acta original completa',
      score: 80,
      confidence: 80,
      retry: false,
    };
    const second = { ...first, text: 'acta', score: 99 };
    const read = jest
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    expect(await selectReading(false, read)).toBe(first);
    expect(read.mock.calls).toEqual([
      [0, 4],
      [0, 11],
    ]);
    const retry = jest
      .fn()
      .mockResolvedValueOnce({ ...first, retry: true })
      .mockResolvedValueOnce({ ...first, score: 90, rotation: 270 });
    expect((await selectReading(true, retry)).rotation).toBe(270);
    expect(retry.mock.calls).toEqual([
      [90, 4],
      [270, 4],
    ]);
  });

  it.each([null, 83.9, 88.3, 89.99])(
    'warns about uncertain copies without discarding their reading (%s)',
    (confidence) => {
      expect(
        readingQuality({ text: 'Se admite la petición', confidence }),
      ).toMatchObject({ review: true, retry: false });
    },
  );
  it('flags incoherent and low confidence readings for retry', () => {
    expect(
      readingQuality({ text: 'qpr jkl tgf frt mhj!', confidence: 99 }).retry,
    ).toBe(true);
    expect(
      readingQuality({ text: 'Texto de prueba', confidence: 45 }).review,
    ).toBe(true);
    expect(
      readingQuality({ text: 'Expediente 1314/2026', confidence: 97 }).retry,
    ).toBe(false);
  });
  it('bounds and validates gray input without eating initial whitespace pixels', () => {
    const pgm = Buffer.from('P5\n2 3\n255\n\nabcde');
    const page = parseGrayPage(pgm)!;
    expect(page.pixels[0]).toBe(10);
    expect(parseGrayPage(pgm.subarray(0, -1))).toBeUndefined();
    expect(parseGrayPage(Buffer.from('P5\n8000000 1\n255\n'))).toBeUndefined();
    expect(rotatedPage(page, 90).pixels.toString()).toBe('db\neca');
    expect(rotatedPage(rotatedPage(page, 90), 270)).toEqual(page);
    expect(rotatedPage(rotatedPage(page, 180), 180)).toEqual(page);
    expect(() => rotatedPage(page, 10)).toThrow(RangeError);
    expect(
      characterize(
        { width: 100, height: 100, pixels: Buffer.alloc(10000, 255) },
        250,
      ).ink,
    ).toBe(0);
  });
  it('does not turn a single horizontal line of narrow glyphs sideways', () => {
    const page = {
      width: 800,
      height: 1000,
      pixels: Buffer.alloc(800000, 255),
    };
    for (let y = 100; y < 125; y++)
      for (let x = 100; x < 680; x += 12)
        page.pixels.fill(0, y * 800 + x, y * 800 + x + 3);
    expect(characterize(page, 250).sideways).toBe(false);
    expect(characterize(rotatedPage(page, 90), 250).sideways).toBe(true);
  });
  it('limits gray rule enhancement to high-contrast pages with long overprinted strokes', () => {
    const gray = {
      width: 280,
      height: 90,
      pixels: Buffer.alloc(280 * 90, 255),
    };
    gray.pixels.fill(124, 4 * 280, 6 * 280);
    expect(characterize(gray, 250).overlay).toBe(false);
    gray.pixels.fill(0, 11 * 280, 13 * 280);
    expect(characterize(gray, 250).overlay).toBe(true);
    gray.pixels.fill(255, 4 * 280, 6 * 280);
    expect(characterize(gray, 250).overlay).toBe(false);
  });
  it('keeps every raw pixel in the compressed derivative', async () => {
    const png = await encodeGrayPng({
      width: 3,
      height: 2,
      pixels: Buffer.from([1, 2, 3, 4, 5, 6]),
    });
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(inflateSync(png.subarray(41, 41 + png.readUint32BE(33)))).toEqual(
      Buffer.from([0, 1, 2, 3, 0, 4, 5, 6]),
    );
  });
});
