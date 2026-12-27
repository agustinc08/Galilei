import { crc32, deflate } from 'node:zlib';
import { promisify } from 'node:util';
const compress = promisify(deflate);
/** Poppler -gray -singlefile emits an eight-bit binary Netpbm image.
 * All processing is confined to the rendered copy. Never decode a PDF here. */
export interface GrayPage {
  width: number;
  height: number;
  pixels: Buffer;
}

export function parseGrayPage(bytes: Buffer): GrayPage | undefined {
  const header = /^P5\s+(\d+)\s+(\d+)\s+255(?:\r\n|\n)/u.exec(
    bytes.subarray(0, 64).toString('latin1'),
  );
  if (!header) return;
  const width = Number(header[1]),
    height = Number(header[2]);
  if (
    !width ||
    !height ||
    width * height !== bytes.length - header[0].length ||
    width > 20000 ||
    height > 20000
  )
    return;
  return { width, height, pixels: bytes.subarray(header[0].length) };
}

export function rotatedPage(page: GrayPage, degrees: number) {
  const { width: w, height: h, pixels: p } = page;
  const swap = degrees === 90 || degrees === 270;
  const dest = degrees ? Buffer.allocUnsafe(p.length) : p;
  if (!degrees) return page;
  else if (degrees === 180)
    for (let k = 0; k < p.length; k++) dest[p.length - 1 - k] = p[k];
  else if (swap)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        dest[degrees === 90 ? x * h + h - 1 - y : (w - 1 - x) * h + y] =
          p[y * w + x];
  else throw new RangeError('Unsupported orientation');
  return { width: swap ? h : w, height: swap ? w : h, pixels: dest };
}

function concentration(axis: Uint32Array) {
  let low = axis.length,
    high = 0,
    squares = 0,
    total = 0;
  for (let i = 0; i < axis.length; i++) {
    const count = axis[i];
    if (count < 5) continue;
    low = Math.min(low, i);
    high = i;
    squares += count * count;
    total += count;
  }
  return total ? (squares * (1 + high - low)) / (total * total) : 0;
}

// Small, isolated grey components are common on photocopies. Avoid removing
// fine black punctuation or accented glyphs. Keep the sample and work bounded.
function paleSpecks(page: GrayPage, limit: number) {
  const { pixels: p, width: w, height: h } = page;
  let points = 0;
  for (let y = 1; y < h - limit - 1; y++)
    for (let x = 1; x < w - limit - 1; x++) {
      const i = y * w + x;
      if (p[i] >= 150 || p[i] < 42 || p[i - w] < 150 || p[i - 1] < 150)
        continue;
      let size = 0,
        min = p[i];
      while (size <= limit && p[i + size] < 150) size++;
      if (size > limit || size < 2) continue;
      let depth = 1;
      while (depth <= limit && p[i + depth * w] < 150) depth++;
      if (depth > limit || depth < 2) continue;
      for (let j = 0; j < depth; j++)
        for (let k = 0; k < size; k++) min = Math.min(min, p[i + j * w + k]);
      if (min < 42) continue;
      // Fine edges attached to a stroke are not separate specks.
      for (let j = -1; j <= depth; j++)
        for (let k = -1; k <= size; k++) min = Math.min(min, p[i + j * w + k]);
      if (min < 42) continue;
      if (++points > 85) return points;
    }
  return points;
}
export function characterize(page: GrayPage, dpi: number) {
  const { pixels: p, width: w, height: h } = page;
  const distribution = new Uint32Array(256);
  for (let i = 0; i < p.length; i++) distribution[p[i]]++;
  const quantile = (n: number) => {
    let total = 0;
    for (let i = 0; i < 256; i++) if ((total += distribution[i]) >= n) return i;
    return 255;
  };
  const dark = quantile(Math.max(1, p.length * 0.0005)),
    paper = quantile(p.length * 0.85);
  const threshold = Math.min(170, Math.round((dark + paper) / 2));
  const rows = new Uint32Array(h),
    cols = new Uint32Array(w);
  // Gray rules on top of dense black print can split a single prose block.
  // Count only continuous, long runs, never isolated gray letters or paper.
  let ink = 0,
    weakRun = 0,
    rules = 0;
  for (let y = 0, k = 0; y < h; y++)
    for (let x = 0; x < w; x++, k++) {
      weakRun = x && p[k] >= 80 && p[k] <= 173 ? weakRun + 1 : 0;
      if (weakRun === Math.ceil(dpi / 2)) rules++;
      if (p[k] < threshold) {
        rows[y]++;
        cols[x]++;
        ink++;
      }
    }
  // Clear only nearly solid scanner rails in the outer margin of this derivative.
  for (let x = 0; x < w; x++)
    if ((x < w * 0.07 || x > w * 0.93) && cols[x] > h * 0.94) {
      for (let y = 0; y < h; y++) {
        if (p[y * w + x] < threshold) {
          rows[y]--;
          ink--;
        }
        p[y * w + x] = 255;
      }
      cols[x] = 0;
    }
  const row = concentration(rows),
    col = concentration(cols);
  // A single horizontal line has no inter-line gaps. Its letters can
  // produce stronger column peaks than row peaks, especially for numbers.
  const span = (axis: Uint32Array) => {
    let low = 0,
      high = axis.length - 1,
      discard = ink * 0.015;
    while (low < high && axis[low] <= discard) discard -= axis[low++];
    discard = ink * 0.015;
    while (high > low && axis[high] <= discard) discard -= axis[high--];
    return high - low + 1;
  };
  const inkHeight = span(rows),
    inkWidth = span(cols);
  const sideways =
    inkHeight > inkWidth * 6 ||
    (inkWidth <= inkHeight * 6 && col > 1.5 && col > row * 1.3);
  const noisy =
    dark < 36 &&
    paper >= 195 &&
    paleSpecks(page, Math.ceil((dpi * 2) / 72)) > 85;
  const contrast = paper - dark < 105 && paper - dark > 22 && dark > 110;
  const overlay =
    !noisy && dark < 36 && paper >= 220 && rules >= 2 && rules < dpi / 3;
  return { ink, sideways, noisy, overlay, contrast, dark, paper, row, col };
}

export function enhance(
  page: GrayPage,
  profile: ReturnType<typeof characterize>,
) {
  const { pixels } = page;
  const map = Buffer.alloc(256);
  // Compress weak, isolated background patterns only on clearly bimodal
  // pages. Never threshold faint pages at the same level as dark print.
  const low = profile.noisy ? 25 : profile.dark;
  const high = profile.noisy ? 103 : profile.overlay ? 168 : profile.paper;
  for (let i = 0; i < 256; i++)
    map[i] = Math.min(
      255,
      Math.max(0, Math.round((255 * (i - low)) / (high - low))),
    );
  for (let i = 0; i < pixels.length; i++) pixels[i] = map[pixels[i]];
}

// Encode one disposable grayscale PNG, using filter 0. Piping raw PGM into
// Tesseract creates a second, uncompressed Leptonica temporary on Windows.
export async function encodeGrayPng(page: GrayPage) {
  const { width, height, pixels } = page;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  function chunk(kind: string, data: Buffer) {
    const bytes = Buffer.allocUnsafe(12 + data.length);
    bytes.writeUInt32BE(data.length);
    bytes.write(kind, 4, 'ascii');
    data.copy(bytes, 8);
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
    return bytes;
  }
  const rows = Buffer.allocUnsafe(pixels.length + height);
  for (let y = 0; y < height; y++) {
    rows[y * (width + 1)] = 0;
    pixels.copy(rows, y * (width + 1) + 1, y * width, (y + 1) * width);
  }
  const data = await compress(rows, { level: 1 });
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', data),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
