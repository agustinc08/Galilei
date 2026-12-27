'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { pdf, lines, scanned } = require('./hosted-ocr-quality.cjs');

module.exports = async function intake({ get, post, patch, call, run }) {
  // Only the first actor is the uploader. An assigned reviewer is
  // independently authenticated and may have a different global role.
  for (const [operator, reviewer, suffix] of [
    ['OPERADOR', 'REVISOR', '1'],
    ['ADMIN', 'ADMIN', '2'],
    ['JURISPRUDENCIA', 'JURISPRUDENCIA', '3'],
    ['OPERADOR', 'OPERADOR', '4'],
  ]) {
    await run('intake and review ' + reviewer, () => exercise(operator, reviewer, suffix));
  }

  async function exercise(operator, reviewer, suffix) {
    const base = 'corpus/institutional-ingestions';
    const unit = base + '/{id}';
    if (suffix === '1')
      await run('missing institutional attachment', () =>
        call('POST /api/' + base + '/upload', operator, 400, { test: 'required file', body: {} }),
      );
    if (suffix === '1')
      await run('absent draft input', () =>
        call('POST /api/' + unit + '/draft', operator, 404, { state: 'absent fixture', body: {} }),
      );
    if (suffix === '1')
      await run('absent OCR source', () =>
        call('POST /api/ocr-human-review/documents/{documentId}/open', reviewer, 404, {
          state: 'absent fixture',
          body: {},
        }),
      );
    const upload = async (bytes, key = randomUUID()) => {
      const { data } = await post(
        base + '/upload',
        operator,
        undefined,
        {},
        {
          multipart: (req) =>
            req
              .set('Idempotency-Key', key)
              .attach('file', bytes, {
                filename: 'Prueba institucional ' + key + '.pdf',
                contentType: 'application/pdf',
              }),
        },
      );
      assert.ok(data.documentId && data.id);
      return data;
    };
    const native = (name) =>
      pdf(
        'BT /F 12 Tf 54 682 Td (Sentencia ficticia TEST numero ' +
          name +
          ' de responsabilidad civil en la sala) Tj ET',
        '/Font << /F 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      );
    const metadata = (number) => ({
      fecha: '2026-05-06',
      caratula: 'Caso de ejemplo de la Sala TEST ' + number,
      sala: 'Sala Civil TEST',
      expediente: 'FICTICIO ' + number + '/2026',
    });
    if (suffix !== '4')
      await run('ingestion cancel', async () => {
        const bytes = native(suffix + '01');
        const key = randomUUID();
        const item = await upload(bytes, key);
        assert.equal((await upload(bytes, key)).id, item.id);
        const params = { id: item.id };
        await get(unit, reviewer, { params });
        if (operator !== reviewer) await get(unit, operator, { params });
        const { data } = await post(unit + '/cancel', operator, {}, params);
        assert.equal(data.status, 'CANCELLED');
      });
    if (suffix !== '4')
      await run('ingestion draft', async () => {
        const item = await upload(native(suffix + '02'));
        const params = { id: item.id };
        await patch(unit + '/metadata', operator, metadata(suffix + '02'), params);
        const { data } = await post(unit + '/draft', operator, {}, params);
        assert.equal(data.status, 'DRAFT_CREATED');
        assert.equal((await post(unit + '/draft', operator, {}, params)).data.id, item.id);
      });
    if (suffix !== '4')
      await run('ingestion link', async () => {
        const body = metadata(suffix + '03');
        const { data } = await post('sentencias', 'ADMIN', {
          ...body,
          numeroSentencia: 'TEST-INGEST-' + suffix + '03',
        });
        const item = await upload(native(suffix + '03'));
        const params = { id: item.id };
        const confirmed = await patch(unit + '/metadata', operator, body, params);
        assert.equal(confirmed.data.status, 'MATCH_CANDIDATE');
        const result = await post(unit + '/link', operator, { sentenciaId: String(data.id) }, params);
        assert.equal(result.data.status, 'LINKED');
      });
    await run('OCR correction and reapproval', async () => {
      const original = Buffer.concat([scanned('clean'), Buffer.from('\n% OCR TEST ' + suffix + '\n')]);
      const scan = await upload(original);
      assert.equal(scan.status, 'OCR_REQUIRED');
      const retry = await post(unit + '/retry-extraction', operator, {}, { id: scan.id });
      assert.equal(retry.data.status, 'OCR_REQUIRED');
      const opened = await post(
        'ocr-human-review/documents/{documentId}/open',
        reviewer,
        {},
        { documentId: scan.documentId },
      );
      const params = { reviewId: opened.id, pageNumber: 1 };
      const review = 'ocr-human-review/{reviewId}';
      const page = review + '/pages/{pageNumber}/';
      const meta = { params, membership: 'assignee', state: 'in review' };
      const detail = () => get(review, reviewer, meta);
      await post(review + '/assign', reviewer, {}, params);
      await call('GET /api/' + review, reviewer === 'JURISPRUDENCIA' ? 'REVISOR' : 'JURISPRUDENCIA', 403, {
        params,
        deny: true,
        membership: 'unassigned',
        state: 'assigned to reviewer',
      });
      const file = () =>
        get(review + '/file', reviewer, { ...meta, check: (res) => assert.ok(original.equals(res.body)) });
      await file();
      const generated = await post(review + '/ocr', reviewer, {}, params, meta);
      assert.equal(generated.activeRun.pages.length, 1);
      const version = async () => (await detail()).activeRun.pages[0].version;
      const act = async (action, extra = {}) =>
        post(
          page + action,
          reviewer,
          {
            expectedVersion: await version(),
            ...extra,
          },
          params,
          meta,
        );
      await call('POST /api/' + review + '/approve', reviewer, 409, { params, state: 'unreviewed' });
      await act('reject', { reason: 'OTHER' });
      await act('no-text');
      await act('reopen');
      const stale = await version();
      const correctedText = lines.join('\n') + '\nCorrección sintética revisada.';
      await act('save', { correctedText });
      await call('POST /api/' + page + 'save', reviewer, 409, {
        params,
        body: { expectedVersion: stale, correctedText: 'Revisión anterior' },
        state: 'stale version',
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
  }
};
