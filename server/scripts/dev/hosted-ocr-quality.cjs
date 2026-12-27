'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const lines = [
  'Resolución de prueba de la Sala A',
  'Expediente 7426/2026 del 17/08/2026',
  'María Peña reclama daños y perjuicios.',
  'Se analiza la responsabilidad civil.',
  'El tribunal resuelve la cuestión.',
];
const sha = (data) => createHash('sha256').update(data).digest('hex');
const normalize = (s) => s.normalize('NFC').toLowerCase().trim().replace(/\s+/gu, ' ');
function errorRate(reference, recognized) {
  let row = Array.from({ length: recognized.length + 1 }, (_, i) => i);
  for (let i = 0; i < reference.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < recognized.length; j++)
      next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + Number(reference[i] !== recognized[j])));
    row = next;
  }
  return row.at(-1) / reference.length;
}

// A one-page test fixture. The scanned variant embeds only a JPEG XObject.
// Cross-reference offsets and stream lengths use single-byte WinAnsi.
function pdf(content, resource, object) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << ' + resource + ' >> /Contents 4 0 R >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream',
    object,
  ];
  const offsets = [];
  let bytes = '%PDF-1.4\n';
  for (const [i, body] of objects.entries()) {
    offsets.push(bytes.length);
    bytes += (i + 1) + ' 0 obj\n' + body + '\nendobj\n';
  }
  const start = bytes.length;
  bytes += 'xref\n0 6\n0000000000 65535 f \n';
  for (const offset of offsets) bytes += String(offset).padStart(10, '0') + ' 00000 n \n';
  return Buffer.from(bytes + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n', 'latin1');
}

function scanned(kind) {
  const columns = kind === 'columns';
  const dpi = kind === 'low-resolution' ? 72 : 216;
  const size = columns ? 11 : kind === 'low-resolution' ? 10 : 17;
  const text = lines.map((line, i) => {
    const x = columns && i > 2 ? 325 : 47;
    return 'BT /F ' + size + ' Tf ' + x + ' ' + (661 - (columns ? i % 3 : i) * 36) + ' Td (' + line + ') Tj ET';
  });
  if (kind === 'stamp') text.push('0.5 G 278 448 109 46 re S BT /F 12 Tf 299 465 Td (TEST) Tj ET');
  if (kind === 'noise') {
    for (let i = 0; i < 850; i++)
      text.push('0.38 g ' + ((i * 313) % 506 + 36) + ' ' + ((i * 71) % 210 + 492) + ' 1.2 1.2 re f');
  }
  const source = pdf(text.join('\n'), '/Font << /F 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const image = execFileSync(process.env.OCR_RENDERER_PATH,
    ['-singlefile', '-jpeg', '-r', String(dpi), '-'], { input: source, maxBuffer: 4 * 1024 * 1024 });
  assert.equal(image.readUInt16BE(0), 0xffd8);
  const transform = kind === 'rotated' ? '0 473 -612 0 612 144' :
    kind === 'tilted' ? '594 31 -40 750 36 4' : '612 0 0 792 0 0';
  return pdf('q ' + transform + ' cm /I Do Q', '/XObject << /I 5 0 R >>',
    '<< /Type /XObject /Subtype /Image /Width ' + dpi * 8.5 + ' /Height ' + dpi * 11 +
    ' /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /DCTDecode /Length ' + image.length +
    ' >>\nstream\n' + image.toString('latin1') + '\nendstream');
}

async function measure(root) {
  const { LocalPdfOcrProcessor } = require('../../dist/src/corpus/document-local-processors');
  const { BasicDocumentTextExtractor } = require('../../dist/src/corpus/document-text-extractor');
  const processor = new LocalPdfOcrProcessor();
  const extractor = new BasicDocumentTextExtractor();
  const samples = [];
  // On the isolated Linux runner, stat fields 16 and 17 include the CPU of
  // waited-for children. Node's process.cpuUsage() excludes both OCR tools.
  const hz = Number(execFileSync('/usr/bin/getconf', ['CLK_TCK'], { encoding: 'utf8' }));
  assert.ok(hz > 0);
  const childCpu = () => {
    const stat = fs.readFileSync('/proc/self/stat','utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/u);
    return (Number(fields[13]) + Number(fields[14])) * 1000 / hz;
  };
  const childMemory = () => {
    const children = fs.readFileSync('/proc/self/task/' + process.pid + '/children', 'utf8').trim().split(/\s+/u);
    let rss = 0;
    for (const pid of children.filter(Boolean)) {
      try {
        const status = fs.readFileSync('/proc/' + pid + '/status','utf8');
        rss += Number(/^VmRSS:\s+(\d+)/mu.exec(status)?.[1] ?? 0) * 1024;
      } catch(error) {
        if (!['ENOENT','ESRCH'].includes(error.code)) throw error;
      }
    }
    return rss;
  };
  const temp = fs.realpathSync(process.env.OCR_TEMP_DIR);
  assert.equal(temp, path.join(root, 'ocr'));
  const expected = normalize(lines.join(' '));
  for (const kind of ['clean', 'low-resolution', 'columns', 'stamp', 'noise', 'tilted', 'rotated']) {
    const data = scanned(kind);
    const hash = sha(data);
    const extraction = await extractor.extract(kind + '.pdf', 'application/pdf', data);
    assert.equal(extraction.status, 'OCR_REQUIRED');
    assert.deepEqual(extraction.ocrRequiredPages, [1]);
    let peakTempBytes = 0;
    let peakRss = 0, peakChildRss = 0;
    const childStart = childCpu();
    const sample = setInterval(() => {
      let bytes = 0;
      for (const file of fs.readdirSync(temp, { recursive: true, withFileTypes: true })) {
        if (file.isFile()) bytes += fs.statSync(path.join(file.parentPath, file.name), { throwIfNoEntry: false })?.size ?? 0;
      }
      peakTempBytes = Math.max(peakTempBytes, bytes);
      peakRss = Math.max(peakRss, process.memoryUsage.rss());
      peakChildRss = Math.max(peakChildRss, childMemory());
    }, 50);
    const start = performance.now();
    const usage = process.cpuUsage();
    let result;
    try {
      result = await processor.processPdf(data, hash, [1], { languages: ['spa'], dpi: 250 });
    } catch (error) {
      if (kind === 'clean' || error.code !== 'OCR_LOW_QUALITY') throw error;
      result = { pages: [{ text: '', confidence: null }], rejected: error.code };
    } finally {
      clearInterval(sample);
    }
    const durationMs = Math.round(performance.now() - start);
    const cpu = process.cpuUsage(usage);
    assert.equal(sha(data), hash);
    assert.equal(result.pages.length, 1);
    const value = normalize(result.pages[0].text);
    const row = {
      kind, rejected: result.rejected ?? null, sha256: hash, originalBytes: data.length, textBytes: Buffer.byteLength(value),
      durationMs, ppm: 60000 / durationMs, nodeCpuMs: (cpu.user + cpu.system) / 1000,
      peakNodeRss: peakRss, peakChildRss, childCpuMs: childCpu() - childStart, peakTempBytes, confidence: result.pages[0].confidence,
      cer: errorRate([...expected], [...value]), wer: errorRate(expected.split(' '), value.split(' ')),
      docket: value.includes('7426/2026'), date: value.includes('17/08/2026'),
      name: value.includes('maría peña'), phrase: value.includes('responsabilidad civil'),
    };
    if (kind === 'clean') fs.writeFileSync(path.join(root, 'ocr-synthetic-text.txt'), value);
    samples.push(row);
    console.log('HOSTED_OCR_QUALITY', JSON.stringify(row));
  }
  assert.deepEqual(fs.readdirSync(temp), []);
  return samples;
}
module.exports = { errorRate, measure, scanned, pdf, lines };
