'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { pdf, lines, scanned } = require('./hosted-ocr-quality.cjs');

module.exports = async function intake({ get, post, patch, call, run }) {
  const operator = 'OPERADOR';
  const reviewer = 'REVISOR';
  const base = 'corpus/institutional-ingestions';
  const unit = base + '/{id}';
  await run('missing institutional attachment', () => call('POST /api/' + base + '/upload', operator, 400,
    { test: 'required file', body: {} }));
  await run('absent draft input', () => call('POST /api/' + unit + '/draft', operator, 404,
    { state: 'absent fixture', body: {} }));
  await run('absent OCR source', () => call('POST /api/ocr-human-review/documents/{documentId}/open', reviewer, 404,
    { state: 'absent fixture', body: {} }));
  const upload = async (bytes, key = randomUUID()) => {
    const { data } = await post(base + '/upload', operator, undefined, {}, {
      multipart: (req) => req.set('Idempotency-Key', key).attach('file', bytes,
        { filename: 'Prueba institucional ' + key + '.pdf', contentType: 'application/pdf' }),
    });
    assert.ok(data.documentId && data.id);
    return data;
  };
  const native = (name) => pdf('BT /F 12 Tf 54 682 Td (Sentencia ficticia TEST numero ' + name +
    ' de responsabilidad civil en la sala) Tj ET', '/Font << /F 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const metadata = (number) => ({
    fecha: '2026-05-06', caratula: 'Caso de ejemplo de la Sala TEST ' + number,
    sala: 'Sala Civil TEST', expediente: 'FICTICIO ' + number + '/2026',
  });
  await run('ingestion cancel', async () => {
    const bytes = native('101');
    const key = randomUUID();
    const item = await upload(bytes, key);
    assert.equal((await upload(bytes, key)).id, item.id);
    const params = { id: item.id };
    await get(unit, reviewer, { params });
    const { data } = await post(unit + '/cancel', operator, {}, params);
    assert.equal(data.status, 'CANCELLED');
  });
  await run('ingestion draft', async () => {
    const item = await upload(native('102'));
    const params = { id: item.id };
    await patch(unit + '/metadata', operator, metadata('102'), params);
    const { data } = await post(unit + '/draft', operator, {}, params);
    assert.equal(data.status, 'DRAFT_CREATED');
    assert.equal((await post(unit + '/draft', operator, {}, params)).data.id, item.id);
  });
  await run('ingestion link', async () => {
    const body = metadata('103');
    const { data } = await post('sentencias', 'ADMIN', { ...body, numeroSentencia: 'TEST-INGEST-103' });
    const item = await upload(native('103'));
    const params = { id: item.id };
    const confirmed = await patch(unit + '/metadata', operator, body, params);
    assert.equal(confirmed.data.status, 'MATCH_CANDIDATE');
    const result = await post(unit + '/link', operator, { sentenciaId: String(data.id) }, params);
    assert.equal(result.data.status, 'LINKED');
  });
  await run('OCR correction and reapproval', async () => {
    const original = scanned('clean');
    const scan = await upload(original);
    assert.equal(scan.status, 'OCR_REQUIRED');
    const retry = await post(unit + '/retry-extraction', operator, {}, { id: scan.id });
    assert.equal(retry.data.status, 'OCR_REQUIRED');
    const opened = await post('ocr-human-review/documents/{documentId}/open', reviewer, {}, { documentId: scan.documentId });
    const params = { reviewId: opened.id, pageNumber: 1 };
    const review = 'ocr-human-review/{reviewId}';
    const page = review + '/pages/{pageNumber}/';
    const meta = { params, membership: 'assignee', state: 'in review' };
    const detail = () => get(review, reviewer, meta);
    await post(review + '/assign', reviewer, {}, params);
    await call('GET /api/' + review, 'JURISPRUDENCIA', 403, {
      params, deny: true, membership: 'unassigned', state: 'assigned to reviewer',
    });
    const file = () => get(review + '/file', reviewer, { ...meta, check: (res) => assert.ok(original.equals(res.body)) });
    await file();
    const generated = await post(review + '/ocr', reviewer, {}, params, meta);
    assert.equal(generated.activeRun.pages.length, 1);
    const version = async () => (await detail()).activeRun.pages[0].version;
    const act = async (action, extra = {}) => post(page + action, reviewer, {
      expectedVersion: await version(), ...extra,
    }, params, meta);
    await call('POST /api/' + review + '/approve', reviewer, 409, { params, state: 'unreviewed' });
    await act('reject', { reason: 'OTHER' });
    await act('no-text');
    await act('reopen');
    const stale = await version();
    const correctedText = lines.join('\n') + '\nCorrección sintética revisada.';
    await act('save', { correctedText });
    await call('POST /api/' + page + 'save', reviewer, 409, {
      params, body: { expectedVersion: stale, correctedText: 'Revisión anterior' }, state: 'stale version',
    });
    await act('approve');
    const result = await post(review + '/approve', reviewer, {}, params, meta);
    assert.equal(result.status, 'APPROVED');
    assert.equal(result.publicationChanged, false);
    await act('reopen');
    await act('approve');
    assert.equal((await post(review + '/approve', reviewer, {}, params, meta)).status, 'APPROVED');
    await file();
    console.log('HOSTED_OCR_REVIEW=PASS correction=true stale=409 original_preserved=true');
  });
};
