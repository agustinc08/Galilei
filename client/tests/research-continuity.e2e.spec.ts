import { expect, test, type Page, type Route } from '@playwright/test';
import { expectCompatiblePage, expectPdfViewer, expectsNativePdf } from './pdf-viewer-assertions';
import {
  canonicalPublicSearchPath,
  publicSearchPathFromSaved,
  publicSearchStateFromUrl,
} from '../src/lib/research-continuity';

const DEMO_RESULT = {
  id: 77,
  sentenciaId: 77,
  slugPublico: 'fallo-demo-ninez',
  numeroSumario: '9001',
  numeroSentencia: '12/2024',
  fecha: '2024-06-03T12:00:00.000Z',
  sala: 'C',
  magistrados: 'Dra. Núñez',
  tipoFallo: 'Sentencia',
  expediente: 'CIV 10/2024',
  caratula: 'María Núñez c/ Peña',
  actor: 'María Núñez',
  demandado: 'Peña',
  tema: 'Responsabilidad civil',
  textoSumario: 'Daño y responsabilidad civil en un caso de prueba.',
  esFalloCorpus: false,
  highlights: [],
  tienePdf: false,
  pdfDisponible: false,
  archivoPdfId: null,
  score: 1,
  criterioPrincipal: null,
  matchInfo: {},
  matchedFields: [],
};

const ADMIN = {
  id: 7,
  nombre: 'QA',
  apellido: 'Sintético',
  email: 'research-qa@example.invalid',
  activo: true,
  rol: { id: 1, nombre: 'ADMIN' },
};

type MockCollection = { id: number; nombre: string; itemCount: number; updatedAt: string };
type MockCollectionItem = { id: number; nota: string | null; sentencia: { id: number; slugPublico: string; caratula: string; numeroSentencia: string; expediente: string; sala: string; fecha: string; tipoFallo: string } };
type MockCitationCandidate = {
  id: number;
  sourceSentenceId: number;
  targetSentenceId: number | null;
  rawCitation: string;
  normalizedIdentifier: string;
  identifierType: string;
  status: string;
  extractionMethod: string;
  page: number | null;
  sourceSentence: { id: number; slugPublico: string; caratula: string; expediente: string; sala: string; fecha: string };
  targetSentence: { id: number; slugPublico: string; caratula: string; expediente: string; sala: string; fecha: string } | null;
};

function makePublicSentence() {
  return {
    id: 77,
    slugPublico: DEMO_RESULT.slugPublico,
    numeroSentencia: DEMO_RESULT.numeroSentencia,
    sala: DEMO_RESULT.sala,
    fecha: DEMO_RESULT.fecha,
    expediente: DEMO_RESULT.expediente,
    caratula: DEMO_RESULT.caratula,
    actor: DEMO_RESULT.actor,
    demandado: DEMO_RESULT.demandado,
    cita: {
      citaBreve: 'María Núñez c/ Peña, Sala C, 3/6/2024',
      citaCompleta: 'María Núñez c/ Peña, Sala C, 3/6/2024, Expte. CIV 10/2024, Sentencia 12/2024',
      citaCopiable: 'María Núñez c/ Peña, Sala C, 3/6/2024, Expte. CIV 10/2024, Sentencia 12/2024',
    },
    archivosPdf: [],
    sumarios: [{ id: 9001, tema: 'Responsabilidad civil', texto: DEMO_RESULT.textoSumario }],
  };
}

function makePublicDocument() {
  return {
    sentencia: {
      id: 77,
      slugPublico: DEMO_RESULT.slugPublico,
      numeroSentencia: DEMO_RESULT.numeroSentencia,
      tipoFallo: DEMO_RESULT.tipoFallo,
      sala: DEMO_RESULT.sala,
      fecha: DEMO_RESULT.fecha,
      expediente: DEMO_RESULT.expediente,
      tribunalOrigen: 'Cámara Nacional de Apelaciones en lo Civil',
      actor: DEMO_RESULT.actor,
      demandado: DEMO_RESULT.demandado,
      caratula: DEMO_RESULT.caratula,
      magistrados: DEMO_RESULT.magistrados,
      anonimizado: true,
    },
    cita: makePublicSentence().cita,
    sumarios: [],
    citasFallo: [],
    referenciasNormativas: [],
    referenciasJurisprudenciales: [],
    referenciasDoctrinarias: [],
    resumen: null,
    resena: null,
    archivosPdf: [{ id: 77, nombreArchivo: 'fallo-demo.pdf', nombreOriginal: 'fallo-demo.pdf', mimeType: 'application/pdf' }],
  };
}

function makePdfFixture(pageTexts: string[]) {
  const pageCount = Math.max(1, pageTexts.length);
  const escapePdfText = (text: string) => text
    .replace(/\\/gu, '\\\\')
    .replace(/\(/gu, '\\(')
    .replace(/\)/gu, '\\)');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${Array.from({ length: pageCount }, (_, index) => `${index + 3} 0 R`).join(' ')}] /Count ${pageCount} >>`,
    ...Array.from({ length: pageCount }, (_, index) => {
      const contentId = pageCount + 4 + index;
      const fontId = pageCount + 3;
      return `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`;
    }),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...Array.from({ length: pageCount }, (_, index) => {
      const escaped = escapePdfText(pageTexts[index] ?? '');
      const stream = escaped ? `BT /F1 18 Tf 72 700 Td (${escaped}) Tj ET` : '';
      return `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`;
    }),
  ];
  let pdf = '%PDF-1.4\n%research-continuity local PDF fixture\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

function makeEvolutionFixture() {
  return {
    judgments: [
      {
        slug: 'qa-old', caratula: 'Caso temprano', cita: 'Caso temprano, Sala A, 02/04/2018, Expte. CIV 30/2020',
        numeroSentencia: '10/2018', tipoFallo: 'Sentencia', sala: 'A', decisionDate: '2018-04-02T00:00:00.000Z',
        dateStatus: 'AVAILABLE', year: 2018, expediente: 'CIV 30/2020', hasPdf: true, sumarioCount: 2,
        verifiedCitesCount: 1, verifiedCitedByCount: 0,
      },
      {
        slug: 'qa-other-year', caratula: 'Caso mismo número, otro año', cita: 'Caso mismo número, otro año, Sala B, 03/05/2021, Expte. CIV 30/2021',
        numeroSentencia: '12/2021', tipoFallo: 'Sentencia', sala: 'B', decisionDate: '2021-05-03T00:00:00.000Z',
        dateStatus: 'AVAILABLE', year: 2021, expediente: 'CIV 30/2021', hasPdf: false, sumarioCount: 0,
        verifiedCitesCount: 0, verifiedCitedByCount: 0,
      },
      {
        slug: 'qa-new', caratula: 'Caso posterior', cita: 'Caso posterior, Sala C, 10/06/2022, Expte. CIV 40/2022',
        numeroSentencia: '20/2022', tipoFallo: 'Sentencia', sala: 'C', decisionDate: '2022-06-10T00:00:00.000Z',
        dateStatus: 'AVAILABLE', year: 2022, expediente: 'CIV 40/2022', hasPdf: true, sumarioCount: 1,
        verifiedCitesCount: 1, verifiedCitedByCount: 0,
      },
      {
        slug: 'qa-undated', caratula: 'Caso sin fecha', cita: 'Caso sin fecha, Expte. CIV 30 - 2020',
        numeroSentencia: null, tipoFallo: 'Sentencia', sala: null, decisionDate: null,
        dateStatus: 'UNAVAILABLE', year: null, expediente: 'CIV 30 - 2020', hasPdf: false, sumarioCount: 0,
        verifiedCitesCount: 0, verifiedCitedByCount: 0,
      },
    ],
    verifiedCitationEdges: [{
      type: 'VERIFIED_CITATION', sourceSlug: 'qa-new', targetSlug: 'qa-old',
      evidence: 'CNCiv., Sala A', page: 4,
    }],
    sameExpedienteGroups: [{
      type: 'SAME_EXPEDIENTE', expediente: 'CIV 30/2020', slugs: ['qa-old', 'qa-undated'],
    }],
    omittedCount: 0,
    truncatedCitationEvidence: false,
  };
}

async function installApiMocks(
  page: Page,
  authenticated = false,
  roleName = ADMIN.rol.nombre,
  options: { seedNovelties?: boolean; waitForNoveltyResponse?: Promise<void>; failNovelties?: boolean; failExport?: boolean; pageAwareCorpusResult?: boolean; pageAwarePublicPdf?: boolean; internalCitationResult?: boolean } = {},
) {
  const authenticatedUser = { ...ADMIN, rol: { ...ADMIN.rol, nombre: roleName } };
  const favorites = new Set<number>();
  const saved: Array<Record<string, unknown>> = [];
  const collections: MockCollection[] = [];
  const collectionItems = new Map<number, MockCollectionItem[]>();
  const citationCandidates: MockCitationCandidate[] = [];
  const calls: Array<{ method: string; path: string; search: string; body?: unknown }> = [];
  if (options.seedNovelties) {
    saved.push({
      id: 55,
      usuarioId: ADMIN.id,
      nombre: 'Responsabilidad civil',
      queryJson: {
        kind: 'consulta-publica',
        version: 1,
        state: { q: 'responsabilidad civil' },
      },
      lastViewedAt: '2026-10-01T00:00:00.000Z',
      lastEvaluatedAt: '2026-10-26T12:00:00.000Z',
      lastNewCount: 1,
      noveltyAvailable: true,
      alertasActivas: true,
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-26T12:00:00.000Z',
    });
  }

  if (authenticated) {
    await page.addInitScript((user) => {
      localStorage.setItem('jurisprudencia_token', 'synthetic-e2e-token');
      localStorage.setItem('jurisprudencia_user', JSON.stringify(user));
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as Window & { __researchClipboard?: string }).__researchClipboard = text;
          },
        },
      });
    }, authenticatedUser);
  } else {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as Window & { __researchClipboard?: string }).__researchClipboard = text;
          },
        },
      });
    });
  }

  await page.route('**/public/busqueda/sugerencias*', async (route) => {
    await route.fulfill({ json: { data: [] } });
  });

  await page.route('**/api/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/u, '');
    const method = request.method();
    let body: unknown;
    try { body = request.postDataJSON(); } catch { body = undefined; }
    calls.push({ method, path, search: url.search, body });

    if (path === '/auth/me' && method === 'GET') return route.fulfill({ json: authenticatedUser });
    if (path === '/public/busqueda' && method === 'GET') {
      const result = options.pageAwarePublicPdf
        ? { ...DEMO_RESULT, tienePdf: true, pdfDisponible: true, archivoPdfId: 77 }
        : DEMO_RESULT;
      return route.fulfill({ json: {
        data: [result],
        meta: {
          total: 1,
          page: Number(url.searchParams.get('page') ?? '1'),
          pageSize: Number(url.searchParams.get('pageSize') ?? '25'),
          pageCount: 1,
          facets: {
            salas: [{ value: 'Sala H', count: 8, filterValues: ['H', 'Sala H'] }],
            years: [{ value: 2024, count: 7 }],
          },
        },
      } });
    }
    if (path === '/public/busqueda/interpretacion' && method === 'GET') {
      return route.fulfill({ json: { data: { summary: 'La consulta busca desde el inicio de cada palabra.', notes: 'Las tildes se toleran; ñ se mantiene distinta de n.' } } });
    }
    if (path === '/busqueda/avanzada' && method === 'GET' && options.internalCitationResult) {
      return route.fulfill({ json: {
        data: [{
          sentencia: {
            id: 77,
            slugPublico: DEMO_RESULT.slugPublico,
            caratula: DEMO_RESULT.caratula,
            numeroSentencia: DEMO_RESULT.numeroSentencia,
            tipoFallo: DEMO_RESULT.tipoFallo,
            sala: DEMO_RESULT.sala,
            fecha: DEMO_RESULT.fecha,
            expediente: DEMO_RESULT.expediente,
            publicado: true,
            activo: true,
            destacada: false,
            tienePdf: true,
            pdfDisponible: true,
            archivoPdfId: 77,
            resumenPublicado: true,
          },
          cantidadSumarios: 1,
          cantidadPdfs: 1,
          resumenBreve: 'Responsabilidad civil en el caso sintético.',
          relevancia: 1,
          score: 1,
          criterioPrincipal: null,
          fragmentos: [],
          highlights: [],
          matchInfo: { exactPhraseMatches: 0, termMatches: 1, matchedFields: ['caratula'], directMatches: 1, synonymMatches: 0 },
          matchedFields: ['caratula'],
          sumariosRelevantes: [],
        }],
        meta: { total: 1, page: 1, pageSize: 10, pageCount: 1, hasMore: false, sortUsed: 'relevancia' },
      } });
    }
    if (path === '/busqueda/avanzada' && method === 'GET' && options.pageAwareCorpusResult) {
      return route.fulfill({ json: {
        data: [],
        meta: {
          total: 0,
          page: Number(url.searchParams.get('page') ?? '1'),
          pageSize: Number(url.searchParams.get('pageSize') ?? '10'),
          pageCount: 1,
          sortUsed: 'relevancia',
          facets: { salas: [], years: [] },
        },
        federated: {
          total: 1,
          totalExact: true,
          hasMore: false,
          page: 1,
          pageSize: 10,
          results: [{
            id: 'corpus-ocr-qa-1',
            sourceSystem: 'CORPUS',
            sourceType: 'DOCUMENTO',
            sourceId: 'corpus-doc-qa-1',
            title: 'Fallo OCR aprobado de prueba',
            subtitle: null,
            date: '2024-06-03T00:00:00.000Z',
            snippet: 'La Cámara examinó responsabilidad objetiva y reparó daños; revisó sobreobjetiva, objetivamente. <img src=x onerror="window.__ocrSnippetXss=true">',
            matchedFields: ['approvedPageText'],
            score: 1,
            metadata: { matchSource: 'OCR_APPROVED', pageNumber: 50 },
            visibility: 'INTERNAL',
            document: { href: null, mimeType: 'application/pdf' },
          }],
        },
      } });
    }
    if (path === '/public/busqueda/temas') return route.fulfill({ json: { data: [] } });
    if (path === '/public/sentencias/recientes') {
      return route.fulfill({ json: { data: [{ id: 78, slugPublico: 'incorporado-recientemente', caratula: 'Fallo incorporado recientemente', expediente: 'CIV 1/2011', sala: 'B', fecha: '2011-02-01T00:00:00.000Z' }] } });
    }
    if (path === '/public/sentencias/mas-recientes') {
      return route.fulfill({ json: { data: [{ id: 79, slugPublico: 'decision-reciente', caratula: 'Fallo con decisión reciente', expediente: 'CIV 2/2025', sala: 'A', fecha: '2025-06-01T00:00:00.000Z' }] } });
    }
    if (path === '/catalogos/salas') return route.fulfill({ json: { data: [{ id: 1, nombre: 'C', activo: true }, { id: 2, nombre: 'Sala H', activo: true }] } });
    if (path.startsWith('/catalogos/')) return route.fulfill({ json: { data: [] } });
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}` && method === 'GET') {
      return route.fulfill({ json: { data: makePublicSentence() } });
    }
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}/documento` && method === 'GET') {
      return route.fulfill({ json: { data: makePublicDocument() } });
    }
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}/pdf` && method === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: makePdfFixture([
        'responsabilidad civil responsabilidad civil',
        'responsabilidad civil',
      ]) });
    }
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}/coincidencias` && method === 'GET') {
      return route.fulfill({ json: { data: {
        status: 'MATCHES',
        total: 2,
        returned: 2,
        exactTotalKnown: true,
        truncated: false,
        matches: [
          { pageNumber: 2, context: 'La responsabilidad civil surge del accidente probado.', textKind: 'NATIVE' },
          { pageNumber: 2, context: 'Se analiza nuevamente la responsabilidad civil.', textKind: 'NATIVE' },
        ],
      } } });
    }
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}/estructura` && method === 'GET') {
      return route.fulfill({ json: { data: { status: 'NO_STRUCTURE', sections: [] } } });
    }
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}/cita` && method === 'GET') {
      return route.fulfill({ json: { data: { citaConPagina: 'María Núñez c/ Peña, Sala C, p. 1' } } });
    }
    if (path === '/sentencias/77/cita' && method === 'GET') {
      return route.fulfill({ json: { data: { citaCopiable: 'María Núñez c/ Peña, Sala C, 3/6/2024, Expte. CIV 10/2024, Sentencia 12/2024' } } });
    }
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}/relaciones-verificadas` && method === 'GET') {
      return route.fulfill({ json: { data: [{
        type: 'CITES',
        status: 'VERIFIED',
        rawCitation: 'Expte. CIV 90/2018',
        page: null,
        judgment: { id: 88, slugPublico: 'antecedente-civil', caratula: 'Antecedente civil', numeroSentencia: '20/2018', expediente: 'CIV 90/2018', sala: 'A', fecha: '2018-03-02T00:00:00.000Z' },
      }] } });
    }
    if (path === `/public/sentencias/${DEMO_RESULT.slugPublico}/mismo-expediente` && method === 'GET') {
      return route.fulfill({ json: {
        data: [{ id: 89, slugPublico: 'mismo-expediente', caratula: 'Otra decisión del mismo expediente', numeroSentencia: '14/2025', sala: 'B', fecha: '2025-02-01T00:00:00.000Z', expediente: DEMO_RESULT.expediente, tipoFallo: 'Sentencia' }],
        total: 1,
        limit: 10,
        hasMore: false,
      } });
    }
    if (path === '/favoritos' && method === 'GET') {
      return route.fulfill({ json: { data: [...favorites].map((sentenciaId) => ({ sentenciaId })) } });
    }
    const favoriteMatch = path.match(/^\/favoritos\/(\d+)$/u);
    if (favoriteMatch && method === 'POST') {
      favorites.add(Number(favoriteMatch[1]));
      return route.fulfill({ status: 201, json: { data: { sentenciaId: Number(favoriteMatch[1]) } } });
    }
    if (favoriteMatch && method === 'DELETE') {
      favorites.delete(Number(favoriteMatch[1]));
      return route.fulfill({ json: { data: { deleted: true } } });
    }
    if (path === '/busquedas-guardadas' && method === 'GET') {
      return route.fulfill({ json: { data: saved } });
    }
    const noveltyMatch = path.match(/^\/busquedas-guardadas\/(\d+)\/novedades$/u);
    if (noveltyMatch && method === 'GET') {
      await options.waitForNoveltyResponse;
      if (options.failNovelties) {
        return route.fulfill({ status: 503, json: { message: 'Search offline' } });
      }
      return route.fulfill({ json: {
        data: [{ id: 79, slugPublico: 'novedad-civil', caratula: 'Fallo civil incorporado recientemente', numeroSentencia: '9/2026', sala: 'A', fecha: '2019-04-01T00:00:00.000Z', expediente: 'CIV 9/2019', tipoFallo: 'Sentencia' }],
        meta: {
          total: 1,
          page: Number(url.searchParams.get('page') ?? '1'),
          pageSize: 25,
          pageCount: 1,
          hasMore: false,
          baselineEstablished: false,
          lastViewedAt: '2026-10-01T00:00:00.000Z',
          evaluatedAt: url.searchParams.get('evaluatedAt') ?? '2026-10-26T12:00:00.000Z',
        },
      } });
    }
    const noveltyViewedMatch = path.match(/^\/busquedas-guardadas\/(\d+)\/novedades\/vistas$/u);
    if (noveltyViewedMatch && method === 'POST') {
      const search = saved.find((item) => item.id === Number(noveltyViewedMatch[1]));
      if (search) {
        search.lastNewCount = 0;
        search.noveltyAvailable = true;
      }
      return route.fulfill({ json: { data: { viewed: true, newCount: 0 } } });
    }
    if (path === '/busquedas-guardadas' && method === 'POST') {
      saved.push({
        id: 1,
        usuarioId: ADMIN.id,
        ...(body as Record<string, unknown>),
        createdAt: '2026-10-25T12:00:00.000Z',
        updatedAt: '2026-10-25T12:00:00.000Z',
      });
      return route.fulfill({ status: 201, json: { data: saved[saved.length - 1] } });
    }
    if (path === '/research/citation-candidates' && method === 'GET') {
      const pending = citationCandidates.filter((candidate) => candidate.status === 'DETECTED_CANDIDATE');
      return route.fulfill({ json: { data: pending, meta: { total: pending.length, pageSize: 100 } } });
    }
    const extractCitationMatch = path.match(/^\/research\/citation-candidates\/(\d+)\/extract$/u);
    if (extractCitationMatch && method === 'POST') {
      const sourceSentenceId = Number(extractCitationMatch[1]);
      if (!citationCandidates.some((candidate) => candidate.sourceSentenceId === sourceSentenceId)) {
        citationCandidates.push({
          id: citationCandidates.length + 1,
          sourceSentenceId,
          targetSentenceId: 88,
          rawCitation: 'Expte. CIV 90/2018',
          normalizedIdentifier: 'CIV90/2018',
          identifierType: 'EXPEDIENTE',
          status: 'DETECTED_CANDIDATE',
          extractionMethod: 'explicit-case-identifier-v1',
          page: null,
          sourceSentence: { id: sourceSentenceId, slugPublico: DEMO_RESULT.slugPublico, caratula: DEMO_RESULT.caratula, expediente: DEMO_RESULT.expediente, sala: DEMO_RESULT.sala, fecha: DEMO_RESULT.fecha },
          targetSentence: { id: 88, slugPublico: 'antecedente-civil', caratula: 'Antecedente civil', expediente: 'CIV 90/2018', sala: 'A', fecha: '2018-03-02T00:00:00.000Z' },
        });
      }
      return route.fulfill({ status: 201, json: { data: { created: 1 } } });
    }
    const reviewCitationMatch = path.match(/^\/research\/citation-candidates\/(\d+)\/review$/u);
    if (reviewCitationMatch && method === 'PATCH') {
      const candidate = citationCandidates.find((item) => item.id === Number(reviewCitationMatch[1]));
      if (candidate) candidate.status = String((body as Record<string, unknown>).status ?? candidate.status);
      return route.fulfill({ json: { data: candidate } });
    }
    if (path === '/research/collections' && method === 'GET') {
      return route.fulfill({ json: { data: collections } });
    }
    if (path === '/research/collections' && method === 'POST') {
      const collection: MockCollection = {
        id: collections.length + 1,
        nombre: String((body as Record<string, unknown>).nombre ?? ''),
        itemCount: 0,
        updatedAt: '2026-10-25T12:00:00.000Z',
      };
      collections.push(collection);
      collectionItems.set(collection.id, []);
      return route.fulfill({ status: 201, json: { data: collection } });
    }
    const exportMatch = path.match(/^\/research\/collections\/(\d+)\/export$/u);
    if (exportMatch && method === 'POST') {
      if (options.failExport) {
        return route.fulfill({ status: 500, json: { message: 'internal error' } });
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
      return route.fulfill({
        status: 200,
        contentType: 'application/zip',
        body: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
      });
    }
    const collectionItemsMatch = path.match(/^\/research\/collections\/(\d+)\/items(?:\/(\d+))?(?:\/note)?$/u);
    const collectionMatch = path.match(/^\/research\/collections\/(\d+)$/u);
    if (collectionMatch && method === 'GET') {
      const id = Number(collectionMatch[1]);
      const collection = collections.find((item) => item.id === id);
      if (!collection) return route.fulfill({ status: 404, json: { message: 'not found' } });
      return route.fulfill({ json: { data: { ...collection, items: collectionItems.get(id) ?? [] }, meta: { total: (collectionItems.get(id) ?? []).length, page: 1, pageSize: 25, pageCount: 1 } } });
    }
    if (collectionMatch && method === 'PATCH') {
      const collection = collections.find((item) => item.id === Number(collectionMatch[1]));
      if (!collection) return route.fulfill({ status: 404, json: { message: 'not found' } });
      collection.nombre = String((body as Record<string, unknown>).nombre ?? collection.nombre);
      return route.fulfill({ json: { data: collection } });
    }
    if (collectionMatch && method === 'DELETE') {
      const id = Number(collectionMatch[1]);
      const index = collections.findIndex((item) => item.id === id);
      if (index >= 0) collections.splice(index, 1);
      collectionItems.delete(id);
      return route.fulfill({ json: { data: { deleted: true } } });
    }
    if (collectionItemsMatch && method === 'POST' && collectionItemsMatch[2]) {
      const id = Number(collectionItemsMatch[1]);
      const items = collectionItems.get(id) ?? [];
      const alreadyAdded = items.some((item) => item.sentencia.id === Number(collectionItemsMatch[2]));
      if (!alreadyAdded) items.push({ id: items.length + 1, nota: null, sentencia: { id: 77, slugPublico: DEMO_RESULT.slugPublico, caratula: DEMO_RESULT.caratula, numeroSentencia: DEMO_RESULT.numeroSentencia, expediente: DEMO_RESULT.expediente, sala: DEMO_RESULT.sala, fecha: DEMO_RESULT.fecha, tipoFallo: DEMO_RESULT.tipoFallo } });
      collectionItems.set(id, items);
      const collection = collections.find((item) => item.id === id);
      if (collection) collection.itemCount = items.length;
      return route.fulfill({ status: 201, json: { data: { added: !alreadyAdded }, added: !alreadyAdded } });
    }
    if (collectionItemsMatch && method === 'PATCH' && collectionItemsMatch[2]) {
      const items = collectionItems.get(Number(collectionItemsMatch[1])) ?? [];
      const item = items.find((entry) => entry.id === Number(collectionItemsMatch[2]));
      if (item) item.nota = String((body as Record<string, unknown>).nota ?? '');
      return route.fulfill({ json: { data: { id: item?.id, nota: item?.nota } } });
    }
    if (collectionItemsMatch && method === 'DELETE' && collectionItemsMatch[2]) {
      const id = Number(collectionItemsMatch[1]);
      const items = collectionItems.get(id) ?? [];
      const itemIndex = items.findIndex((entry) => entry.id === Number(collectionItemsMatch[2]));
      if (itemIndex >= 0) items.splice(itemIndex, 1);
      return route.fulfill({ json: { data: { deleted: true } } });
    }
    return route.fulfill({ status: 404, json: { message: `Unmocked test API: ${method} ${path}` } });
  });

  await page.route('**/api/public/busqueda/sugerencias**', async (route) => {
    await route.fulfill({ json: { data: [] } });
  });

  return { calls };
}

test('public search state is canonical and a copied deep link preserves query, filters, sort and page', async ({ page }) => {
  const input = new URLSearchParams('q=responsabilidad%20civil&sala=C&sortBy=fecha&sortOrder=asc&page=3&pageSize=10&operador=AND&unknown=omit');
  expect(canonicalPublicSearchPath(input)).toBe('/consulta?q=responsabilidad+civil&sala=C&sortBy=fecha&sortOrder=asc&page=3&pageSize=10');
  expect(publicSearchStateFromUrl(input)).toMatchObject({ q: 'responsabilidad civil', sala: 'C', page: 3, pageSize: 10 });
  expect(publicSearchPathFromSaved({
    kind: 'consulta-publica', version: 1,
    state: { q: 'responsabilidad civil', sala: 'C', sortBy: 'fecha', sortOrder: 'asc', page: 3, pageSize: 10 },
  })).toContain('page=3');
  expect(publicSearchPathFromSaved({ kind: 'legacy', state: {} })).toBeNull();

  const salaAliases = new URLSearchParams('q=civil&salas=A&salas=Sala+A');
  expect(canonicalPublicSearchPath(salaAliases)).toBe('/consulta?q=civil&salas=A&salas=Sala+A');
  expect(publicSearchStateFromUrl(salaAliases)).toMatchObject({ salas: ['A', 'Sala A'] });
  expect(publicSearchPathFromSaved({
    kind: 'consulta-publica', version: 1, state: { q: 'civil', salas: ['A', 'Sala A'] },
  })).toBe('/consulta?q=civil&salas=A&salas=Sala+A');

  await installApiMocks(page);
  await page.goto('/consulta?q=responsabilidad%20civil&sala=C&sortBy=fecha&sortOrder=asc&page=3&pageSize=10');
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('responsabilidad civil');
  await expect(page.getByRole('button', { name: 'Guardar favorito' })).toHaveCount(0);
  await expect(page.getByLabel('Filtros activos')).toContainText('Sala: Sala C');
  await page.reload();
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('responsabilidad civil');
  await expect(page.getByLabel('Filtros activos')).toContainText('Sala: Sala C');
  await expect(page.getByRole('button', { name: 'Copiar enlace de búsqueda' })).toBeVisible();
  const explanation = page.locator('details').filter({ has: page.getByText('Cómo se interpreta esta búsqueda') });
  await explanation.locator('summary').click();
  await expect(explanation).toContainText('desde el inicio de cada palabra');
  await page.getByRole('button', { name: 'Consejos de búsqueda' }).click();
  const searchHelp = page.getByRole('region', { name: 'Consejos de búsqueda' });
  await expect(searchHelp).toContainText('La ñ es distinta de la n');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Consejos de búsqueda', exact: true }).click();
  await expect(searchHelp).toBeHidden();
  await page.getByRole('button', { name: 'Copiar enlace de búsqueda' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Enlace de búsqueda copiado' })).toBeVisible();
  const copied = await page.evaluate(() => (window as Window & { __researchClipboard?: string }).__researchClipboard);
  expect(copied).toContain('/consulta?q=responsabilidad+civil&sala=C');
  expect(copied).toContain('sortBy=fecha');
  expect(copied).toContain('page=3');

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => { throw new Error('permission denied'); } },
    });
    document.execCommand = () => false;
  });
  await page.getByRole('button', { name: 'Copiar enlace de búsqueda' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'no permitió copiar' })).toBeVisible();

  await page.getByRole('link', { name: 'Ver sumario', exact: true }).click();
  await expect(page).toHaveURL(/\/consulta\/sentencia\/fallo-demo-ninez/u);
  await expect(page.getByRole('heading', { name: 'María Núñez c/ Peña', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('responsabilidad civil');
  await expect(page.getByLabel('Filtros activos')).toContainText('Sala: Sala C');
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'María Núñez c/ Peña', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('responsabilidad civil');
  await page.getByRole('link', { name: 'Ver sumario', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'María Núñez c/ Peña', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Volver a resultados' }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/consulta');
  const returnedSearch = new URL(page.url()).searchParams;
  expect(returnedSearch.get('q')).toBe('responsabilidad civil');
  expect(returnedSearch.get('sala')).toBe('C');
  expect(returnedSearch.get('sortBy')).toBe('fecha');
  expect(returnedSearch.get('sortOrder')).toBe('asc');
  expect(returnedSearch.get('page')).toBe('3');
  expect(returnedSearch.get('pageSize')).toBe('10');
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('responsabilidad civil');
  await expect(page.getByLabel('Filtros activos')).toContainText('Sala: Sala C');
});

test('public result locates an exact PDF page and preserves the query in the viewer', async ({ page }) => {
  const { calls } = await installApiMocks(page, false, ADMIN.rol.nombre, { pageAwarePublicPdf: true });
  await page.goto('/consulta?q=responsabilidad%20civil&page=1&pageSize=10&sala=C&sortBy=fecha&sortOrder=asc');
  await expect(page.getByRole('button', { name: 'Localizar en el PDF', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Localizar en el PDF', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('2 coincidencias en el PDF');
  await expect(page.getByRole('status')).toContainText('La responsabilidad civil surge del accidente probado.');
  await expect(page.getByRole('button', { name: 'Ir a página PDF 2', exact: true })).toBeVisible();
  expect(calls.some((call) => call.path === `/public/sentencias/${DEMO_RESULT.slugPublico}/coincidencias`
    && call.method === 'GET'
    && new URLSearchParams(call.search).get('q') === 'responsabilidad civil')).toBe(true);

  await page.getByRole('button', { name: 'Ir a página PDF 2', exact: true }).click();
  await expect(page).toHaveURL(/\/fallos\/fallo-demo-ninez\?/u);
  const viewerUrl = new URL(page.url());
  expect(viewerUrl.searchParams.get('page')).toBe('2');
  expect(viewerUrl.searchParams.get('q')).toBe('responsabilidad civil');
  const returnTo = viewerUrl.searchParams.get('returnTo');
  expect(returnTo).not.toBeNull();
  const returnUrl = new URL(returnTo!, page.url());
  expect(returnUrl.pathname).toBe('/consulta');
  expect(returnUrl.searchParams.get('q')).toBe('responsabilidad civil');
  expect(returnUrl.searchParams.get('sala')).toBe('C');
  expect(returnUrl.searchParams.get('sortBy')).toBe('fecha');
  expect(returnUrl.searchParams.get('sortOrder')).toBe('asc');
  expect(returnUrl.searchParams.get('page')).toBe('1');
  expect(returnUrl.searchParams.get('pageSize')).toBe('10');
  await expect(page.getByRole('spinbutton', { name: 'Página', exact: true })).toHaveValue('2');
  await expect(page.getByRole('button', { name: 'Cerrar búsqueda', exact: true })).toBeVisible();
  await expect(page.getByLabel('Buscar en este fallo')).toHaveValue('responsabilidad civil');
  await page.getByRole('link', { name: 'Volver a resultados' }).click();
  await expect(page).toHaveURL(/\/consulta\?/u);
  const returnedSearch = new URL(page.url()).searchParams;
  expect(returnedSearch.get('q')).toBe('responsabilidad civil');
  expect(returnedSearch.get('sala')).toBe('C');
  expect(returnedSearch.get('sortBy')).toBe('fecha');
  expect(returnedSearch.get('sortOrder')).toBe('asc');
  expect(returnedSearch.get('page')).toBe('1');
  expect(returnedSearch.get('pageSize')).toBe('10');
});

test('internal jurisprudence search copies the authoritative citation from the API', async ({ page }) => {
  const { calls } = await installApiMocks(page, true, 'JURISPRUDENCIA', { internalCitationResult: true });
  await page.goto('/busqueda-avanzada');
  await page.getByLabel('Buscar jurisprudencia').fill('responsabilidad civil');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText('María Núñez c/ Peña', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Copiar cita', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cita copiada', exact: true })).toBeVisible();
  expect(calls.some((call) => call.path === '/sentencias/77/cita' && call.method === 'GET')).toBe(true);
  expect(await page.evaluate(() => (window as Window & { __researchClipboard?: string }).__researchClipboard)).toBe(
    'María Núñez c/ Peña, Sala C, 3/6/2024, Expte. CIV 10/2024, Sentencia 12/2024',
  );
});

test('Jurisprudencia can open saved searches from the authenticated shell', async ({ page }) => {
  const { calls } = await installApiMocks(page, true, 'JURISPRUDENCIA');
  await page.goto('/galilei');

  const savedSearchLink = page.getByRole('link', { name: 'Búsquedas guardadas', exact: true });
  await expect(savedSearchLink).toBeVisible();
  await savedSearchLink.click();
  await expect(page).toHaveURL(/\/busquedas-guardadas$/u);
  await expect(page.getByRole('heading', { name: 'Búsquedas guardadas', exact: true })).toBeVisible();
  expect(calls.some((call) => call.path === '/busquedas-guardadas' && call.method === 'GET')).toBe(true);
});

test('reader roles cannot open saved searches by direct URL', async ({ page }) => {
  const { calls } = await installApiMocks(page, true, 'LECTOR');
  await page.goto('/busquedas-guardadas');

  await expect(page.getByRole('alert').getByText('No autorizado', { exact: true })).toBeVisible();
  expect(calls.some((call) => call.path === '/busquedas-guardadas')).toBe(false);
});

test('public Sala filter submits the canonical value accepted by the search API', async ({ page }) => {
  const { calls } = await installApiMocks(page);
  await page.goto('/consulta?q=responsabilidad%20civil');
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('responsabilidad civil');
  await page.getByRole('button', { name: 'Más filtros', exact: true }).click();
  await page.getByRole('combobox', { name: 'Sala', exact: true }).selectOption({ label: 'Sala H' });
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();

  await expect.poll(() => new URL(page.url()).searchParams.get('sala')).toBe('H');
  await expect.poll(() => new URLSearchParams(calls.filter((call) => call.path === '/public/busqueda').at(-1)?.search).get('sala')).toBe('H');
  const searchCall = calls.filter((call) => call.path === '/public/busqueda').at(-1);
  expect(new URLSearchParams(searchCall?.search).get('sala')).toBe('H');
  await expect(page.getByLabel('Filtros activos')).toContainText('Sala: Sala H');
});

test('authorized researcher can favorite results, copy an authoritative citation and save/reopen the query', async ({ page }) => {
  const { calls } = await installApiMocks(page, true);
  await page.goto('/consulta?q=da%C3%B1o&tema=Responsabilidad%20civil&sortBy=relevancia&sortOrder=desc&page=2&pageSize=25');
  const openResultActions = async () => {
    await page.locator('article').first().getByText('Más acciones', { exact: true }).click();
  };
  await openResultActions();
  await expect(page.getByRole('button', { name: 'Guardar favorito' })).toBeVisible();

  await page.getByRole('button', { name: 'Guardar favorito' }).click();
  await expect(page.getByRole('button', { name: 'Quitar favorito' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar favorito' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Quitar favorito' }).click();
  await expect(page.getByRole('button', { name: 'Guardar favorito' })).toBeVisible();
  expect(calls.filter((call) => call.path === '/favoritos/77' && call.method === 'POST')).toHaveLength(1);
  expect(calls.filter((call) => call.path === '/favoritos/77' && call.method === 'DELETE')).toHaveLength(1);

  await page.getByRole('button', { name: 'Guardar favorito' }).click();
  await expect(page.getByRole('button', { name: 'Quitar favorito' })).toBeVisible();
  await page.getByRole('link', { name: 'Ver sumario', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'María Núñez c/ Peña', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Volver a resultados' }).click();
  await openResultActions();
  await expect(page.getByRole('button', { name: 'Quitar favorito' })).toBeVisible();
  expect(calls.filter((call) => call.path === '/favoritos/77' && call.method === 'POST')).toHaveLength(2);

  await page.getByRole('button', { name: 'Copiar cita' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cita y enlace de Jurisprudencia Civil copiados' })).toBeVisible();
  const citation = await page.evaluate(() => (window as Window & { __researchClipboard?: string }).__researchClipboard);
  expect(citation).toContain('María Núñez c/ Peña, Sala C');
  expect(citation).toContain(`Fuente: Jurisprudencia Civil — ${new URL(page.url()).origin}/consulta/sentencia/fallo-demo-ninez`);

  const saveTrigger = page.getByRole('button', { name: 'Guardar búsqueda', exact: true });
  const saveSearchDialog = page.getByRole('dialog', { name: 'Guardar búsqueda' });
  await saveTrigger.click();
  await expect(saveSearchDialog.getByLabel('Nombre')).toBeFocused();
  expect(await saveSearchDialog.evaluate((dialog) => {
    const form = dialog.querySelector('form')!.getBoundingClientRect();
    const overlay = dialog.getBoundingClientRect();
    return dialog.matches(':modal') && overlay.width >= document.documentElement.clientWidth &&
      overlay.height >= innerHeight && Math.abs(form.x + form.width / 2 - overlay.width / 2) < 2 &&
      Math.abs(form.y + form.height / 2 - innerHeight / 2) < 2;
  })).toBe(true);
  await page.keyboard.press('Escape');
  await expect(saveSearchDialog).toHaveCount(0);
  await expect(saveTrigger).toBeFocused();
  await saveTrigger.click();
  await saveSearchDialog.getByLabel('Nombre').fill('Daño civil');
  await expect(page.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Búsqueda guardada en tu cuenta' })).toBeVisible();
  const saveCall = calls.find((call) => call.path === '/busquedas-guardadas' && call.method === 'POST');
  expect(saveCall?.body).toMatchObject({
    nombre: 'Daño civil',
    queryJson: {
      kind: 'consulta-publica',
      version: 1,
      state: { q: 'daño', tema: 'Responsabilidad civil', page: 2, pageSize: 25 },
    },
  });
  expect(JSON.stringify(saveCall?.body)).not.toContain('results');

  await page.goto('/busquedas-guardadas');
  await expect(page.getByRole('button', { name: 'Ejecutar' })).toBeVisible();
  await page.getByRole('button', { name: 'Ejecutar' }).click();
  await expect(page).toHaveURL(/\/consulta\?q=da%C3%B1o&tema=Responsabilidad\+civil&sortBy=relevancia&sortOrder=desc&page=2&pageSize=25/u);
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('daño');
});

test('public facets preserve the query while separating decision date from recent incorporation', async ({ page }) => {
  const { calls } = await installApiMocks(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/consulta?q=responsabilidad%20civil&page=4');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg');
  expect((await page.request.get('/favicon.svg')).status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Filtrar estos resultados' })).toBeVisible();
  const firstResult = page.getByRole('link', { name: 'María Núñez c/ Peña', exact: true }).first();
  await expect(firstResult).toBeInViewport();
  const facetsToggle = page.getByRole('button', { name: /Mostrar filtros/u });
  await expect(facetsToggle).toHaveAttribute('aria-expanded', 'false');
  await facetsToggle.click();
  await expect(page.getByRole('button', { name: 'Sala H (8)' })).toBeVisible();
  await page.getByRole('button', { name: 'Sala H (8)' }).click();
  await expect.poll(() => new URL(page.url()).searchParams.getAll('salas')).toEqual(['H', 'Sala H']);
  expect(new URL(page.url()).searchParams.get('sala')).toBeNull();
  await page.reload();
  await expect(page.getByLabel('Filtros activos')).toContainText('Sala: Sala H');
  const salaSearchCall = calls.filter((call) => call.path === '/public/busqueda').at(-1);
  expect(new URLSearchParams(salaSearchCall?.search).getAll('salas')).toEqual(['H', 'Sala H']);
  await page.getByRole('button', { name: /Mostrar filtros/u }).click();
  await page.getByRole('button', { name: '2024 (7)' }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('anio')).toBe('2024');
  expect(new URL(page.url()).searchParams.get('q')).toBe('responsabilidad civil');
  expect(new URL(page.url()).searchParams.get('page')).toBe('1');

  await expect(page.getByText('Fallo con decisión reciente')).toBeHidden();
  await page.getByText('Fallos incorporados recientemente').click();
  await expect(page.getByText('Fallo incorporado recientemente')).toBeVisible();
  await page.getByText('Fallos más recientes por fecha de decisión').click();
  await expect(page.getByText('Fallo con decisión reciente')).toBeVisible();
  await expect(page.getByText('Ordenados por la fecha del fallo, no por la fecha en que se incorporó al sistema.')).toBeVisible();
});

test('public judgment exposes only the verified relationship response', async ({ page }) => {
  await installApiMocks(page);
  await page.goto(`/fallos/${DEMO_RESULT.slugPublico}`);
  const citations = page.getByText('Citas verificadas');
  await expect(citations).toBeVisible();
  await expect(page.getByRole('link', { name: /Este fallo cita a: Antecedente civil/u })).toBeVisible();
  const citationSummary = page.getByText('Relación verificada por revisión editorial');
  await expect(citationSummary).toContainText('Expte. CIV 90/2018');
});

test('collection access does not imply favorite permissions for a reader role', async ({ page }) => {
  const { calls } = await installApiMocks(page, true, 'LECTOR');
  await page.goto(`/fallos/${DEMO_RESULT.slugPublico}`);
  await expect(page.getByRole('button', { name: 'Agregar a colección' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar favorito' })).toHaveCount(0);
  expect(calls.some((call) => call.path === '/favoritos' && call.method === 'GET')).toBe(false);
});

test('citation review route denies a reader before requesting the reviewer queue', async ({ page }) => {
  const { calls } = await installApiMocks(page, true, 'LECTOR');
  await page.goto('/citas-pendientes', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('alert')).toContainText('No autorizado');
  expect(calls.some((call) => call.path === '/research/citation-candidates')).toBe(false);
});

test('citation candidates stay unpublished until a reviewer explicitly verifies them', async ({ page }) => {
  const { calls } = await installApiMocks(page, true);
  await page.goto('/citas-pendientes');
  await page.getByLabel('Detectar citas de un fallo específico').fill('77');
  await page.getByRole('button', { name: 'Detectar candidatas' }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 candidatas nuevas' })).toBeVisible();
  await expect(page.getByText('Candidata sin verificar')).toBeVisible();
  await expect(page.getByText('Expte. CIV 90/2018')).toBeVisible();
  await page.getByRole('button', { name: 'Verificar relación' }).click();
  await expect(page.getByText('No hay citas pendientes')).toBeVisible();
  expect(calls.some((call) => call.path === '/research/citation-candidates/77/extract' && call.method === 'POST')).toBe(true);
  expect(calls.some((call) => call.path === '/research/citation-candidates/1/review' && call.method === 'PATCH' && (call.body as { status?: string })?.status === 'VERIFIED')).toBe(true);
});

test('collection and citation research tools fit narrow and desktop viewports', async ({ page }) => {
  await installApiMocks(page, true);
  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/colecciones');
    await expect(page.getByRole('heading', { name: 'Mis colecciones' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.goto('/citas-pendientes');
    await expect(page.getByRole('heading', { name: 'Revisión de citas' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('page-aware Corpus results highlight the positive phrase safely and keep the OCR page link', async ({ page }) => {
  const { calls } = await installApiMocks(page, true, 'JURISPRUDENCIA', { pageAwareCorpusResult: true });
  await page.goto('/busqueda-avanzada');
  await page.getByLabel('Buscar jurisprudencia').fill('"responsabilidad objetíva" NOT daños');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const result = page.getByRole('region', { name: 'Documentos del Corpus' });
  await expect(result).toBeVisible();
  await expect(result.getByLabel('Texto proveniente de OCR revisado por una persona')).toHaveText('OCR revisado');
  await expect(result.locator('mark')).toHaveCount(1);
  await expect(result.locator('mark')).toHaveText('responsabilidad objetiva');
  await expect(result).toContainText('<img src=x onerror="window.__ocrSnippetXss=true">');
  await expect(result.locator('img, script')).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { __ocrSnippetXss?: boolean }).__ocrSnippetXss)).toBeUndefined();
  await expect(result.getByText('Página física 50')).toBeVisible();
  await expect(result.getByRole('link', { name: 'Abrir Fallo OCR aprobado de prueba en página 50' })).toHaveAttribute('href', /page=50/u);
  expect(calls.some((call) => call.path === '/busqueda/avanzada' && call.method === 'GET' && call.search.includes('q=%22responsabilidad'))).toBe(true);

  const query = page.getByLabel('Buscar jurisprudencia');
  await query.fill('objetiva');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(result.locator('mark')).toHaveCount(2);
  expect(await result.locator('mark').allTextContents()).toEqual(['objetiva', 'objetiva']);
  await query.fill('"objetiva"');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(result.locator('mark')).toHaveCount(1);
  await expect(result.locator('mark')).toHaveText('objetiva');

  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    await expect(result.getByRole('link', { name: 'Abrir Fallo OCR aprobado de prueba en página 50' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('in-document search counts local PDF matches and navigates to the matching page', async ({ page }) => {
  await installApiMocks(page);
  await page.goto(`/consulta/sentencia/${DEMO_RESULT.slugPublico}/documento?q=responsabilidad%20civil`);
  const searchRegion = page.getByRole('region', { name: 'Buscar dentro del fallo' });
  await expect(searchRegion).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cerrar búsqueda', exact: true })).toBeVisible();
  await expect(page.getByLabel('Buscar en este fallo')).toHaveValue('responsabilidad civil');
  const searchButton = page.getByRole('button', { name: 'Buscar', exact: true });
  await expect(searchButton).toBeEnabled();
  const status = searchRegion.getByRole('status');
  await expect(status).toHaveText('1 de 3 · Página 1');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(status).toHaveText('2 de 3 · Página 1');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(status).toHaveText('3 de 3 · Página 2');
  const result = await expectPdfViewer(page, 2, 'responsabilidad civil');
  if (result.native) await expect(result.viewer).toHaveAttribute('src', /page=2/u);
  else await expect(result.viewer.locator('mark.bjc-pdf-match-current')).toHaveText('responsabilidad civil');
  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(status).toHaveText('2 de 3 · Página 1');
  await page.getByRole('button', { name: 'Limpiar' }).click();
  await expect(status).toContainText('La búsqueda se procesa en este dispositivo.');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('fallo-demo.pdf');
});

test('public PDF page and zoom changes remount the embedded browser viewer or repaint the compatible page', async ({ page }) => {
  await installApiMocks(page);
  await page.goto(`/consulta/sentencia/${DEMO_RESULT.slugPublico}/documento`);

  const pageControl = page.getByRole('spinbutton', { name: 'Página' });
  await expect(pageControl).toBeEnabled();
  await expect(pageControl).toHaveValue('1');

  if (await expectsNativePdf(page)) {
    const initialFrame = await page.locator('iframe').elementHandle();
    expect(initialFrame).not.toBeNull();
    await pageControl.fill('2');
    await expect(page.locator('iframe')).toHaveAttribute('src', /#page=2/u);
    await expect.poll(() => initialFrame!.evaluate((frame) => frame.isConnected)).toBe(false);

    const pageTwoFrame = await page.locator('iframe').elementHandle();
    expect(pageTwoFrame).not.toBeNull();
    const zoom = page.getByLabel('Zoom');
    await zoom.selectOption('100');
    await expect(page.locator('iframe')).toHaveAttribute('src', /zoom=100/u);
    await expect.poll(() => pageTwoFrame!.evaluate((frame) => frame.isConnected)).toBe(false);
  } else {
    const first = await expectCompatiblePage(page, 1, 'responsabilidad civil responsabilidad civil');
    const firstCanvas = await first.canvas.elementHandle();
    expect(firstCanvas).not.toBeNull();
    await pageControl.fill('2');
    const second = await expectCompatiblePage(page, 2, 'responsabilidad civil');
    await expect.poll(() => firstCanvas!.evaluate((canvas) => canvas.isConnected)).toBe(false);
    const nextCanvas = await second.canvas.elementHandle();
    expect(nextCanvas).not.toBeNull();
    await page.getByLabel('Zoom').selectOption('100');
    await expect.poll(() => nextCanvas!.evaluate((canvas) => canvas.isConnected)).toBe(false);
    await expectCompatiblePage(page, 2, 'responsabilidad civil');
    await expect(page.getByLabel('Zoom')).toHaveValue('100');
  }
});

test('in-document search reports a scanned PDF with no searchable text', async ({ page }) => {
  await installApiMocks(page);
  await page.route(`**/api/public/sentencias/${DEMO_RESULT.slugPublico}/pdf`, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/pdf', body: makePdfFixture(['']) });
  });
  await page.goto(`/consulta/sentencia/${DEMO_RESULT.slugPublico}/documento`);
  await page.getByRole('button', { name: 'Buscar dentro del fallo' }).click();
  await expect(page.getByText('No hay texto disponible para buscar dentro de este PDF.')).toBeVisible();
});

test('in-document search extracts a 50-page PDF once and jumps to the matching page', async ({ page }) => {
  await installApiMocks(page);
  const pages = Array.from({ length: 50 }, (_, index) => index === 49
    ? 'responsabilidad civil en la ultima pagina'
    : `Contenido juridico sintetico de la pagina ${index + 1}`);
  await page.route(`**/api/public/sentencias/${DEMO_RESULT.slugPublico}/pdf`, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/pdf', body: makePdfFixture(pages) });
  });
  await page.goto(`/consulta/sentencia/${DEMO_RESULT.slugPublico}/documento`);
  await page.getByRole('button', { name: 'Buscar dentro del fallo' }).click();
  await page.getByLabel('Buscar en este fallo').fill('responsabilidad civil');
  const searchButton = page.getByRole('button', { name: 'Buscar', exact: true });
  await expect(searchButton).toBeEnabled();
  const status = page.getByRole('region', { name: 'Buscar dentro del fallo' }).getByRole('status');
  await searchButton.click();
  await expect(status).toHaveText('1 de 1 · Página 50');
  const result = await expectPdfViewer(page, 50, pages[49]);
  if (result.native) await expect(result.viewer).toHaveAttribute('src', /page=50/u);
  else await expect(result.viewer.locator('mark.bjc-pdf-match-current')).toHaveText('responsabilidad civil');
});

test('public PDF deep links normalize malformed and out-of-range pages without PDF.js errors', async ({ page }) => {
  await installApiMocks(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  const cases = [
    { suffix: '?page=999', expected: '2' },
    { suffix: '?page=0', expected: '1' },
    { suffix: '?page=-1', expected: '1' },
    { suffix: '?page=abc', expected: '1' },
    { suffix: '?page=', expected: '1' },
    { suffix: '?page=1.5', expected: '1' },
    { suffix: '', expected: '1' },
    { suffix: '?page=1', expected: '1' },
    { suffix: '?page=2', expected: '2' },
  ];

  for (const { suffix, expected } of cases) {
    await page.goto(`/consulta/sentencia/${DEMO_RESULT.slugPublico}/documento${suffix}`);
    await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBe(expected);
    const { native, viewer } = await expectPdfViewer(page, Number(expected),
      expected === '1' ? 'responsabilidad civil responsabilidad civil' : 'responsabilidad civil');
    await expect(viewer).toBeVisible();
    if (!native) {
      await expect(viewer.locator('.react-pdf__Page')).toHaveAttribute('data-page-number', expected);
    } else if (expected === '1') {
      await expect(viewer).not.toHaveAttribute('src', /#page=/u);
    } else {
      await expect(viewer).toHaveAttribute('src', new RegExp(`#page=${expected}(?:&|$)`, 'u'));
    }
  }

  expect(errors).toEqual([]);
});

test('Corpus PDF deep links normalize before React-PDF requests an invalid page', async ({ page }) => {
  await installApiMocks(page, true);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.route('**/api/corpus/documents/77**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/structure')) {
      return route.fulfill({ json: { data: { status: 'NO_STRUCTURE', sections: [] } } });
    }
    return route.fulfill({ json: {
      id: '77',
      title: 'QA PDF de dos páginas',
      status: 'READY',
      source: { code: 'QA' },
      file: { filename: 'qa.pdf', pageCount: 2, mimeType: 'application/pdf' },
      extraction: { status: 'EXTRACTED', extractor: 'QA', extractorVersion: '1', extractedAt: '2026-10-26T00:00:00.000Z', pageCount: 2 },
    } });
  });
  await page.route('**/api/corpus/documents/77/file**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/pdf', body: makePdfFixture(['Pagina uno', 'Pagina dos']) });
  });
  await page.route('**/api/corpus/curation/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/collections') || path.endsWith('/topics') || path.endsWith('/tags')) {
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ json: {
      editorialStatus: 'NO_REVIEWED', metadata: null, visibility: 'INTERNAL', anonymizationStatus: 'NOT_REQUIRED',
      associations: [], classifications: [], digestoCollections: [], digestoTopics: [], digestoTags: [], linkedSentencias: [], history: [],
    } });
  });

  const cases = [
    { suffix: '?page=999', expected: '2' },
    { suffix: '?page=0', expected: '1' },
    { suffix: '?page=-1', expected: '1' },
    { suffix: '?page=abc', expected: '1' },
    { suffix: '?page=', expected: '1' },
    { suffix: '?page=1.5', expected: '1' },
    { suffix: '', expected: '1' },
    { suffix: '?page=1', expected: '1' },
    { suffix: '?page=2', expected: '2' },
  ];

  for (const { suffix, expected } of cases) {
    await page.goto(`/corpus/77${suffix}`);
    await expect(page.getByText('Estado editorial: Sin revisar')).toBeVisible();
    await expect(page.getByText('Sin sentencias vinculadas ni asociaciones pendientes.')).toBeVisible();
    await expect(page.getByText('Sin sugerencias para este documento.')).toBeVisible();
    await expect(page.getByText('Acceso: Interno · Anonimización: No requerida')).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBe(expected);
    await expect(
      page.getByRole('spinbutton', { name: 'Página' }),
    ).toHaveValue(expected);
  }

  expect(errors).toEqual([]);
});

test('public Search results can be added to the compact evolution tray', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/consulta?q=responsabilidad%20civil');
  await page.locator('article').first().getByText('Más acciones', { exact: true }).click();
  const addButton = page.getByRole('button', { name: 'Añadir a evolución' }).first();
  await expect(addButton).toBeVisible();
  await addButton.click();
  await expect(page.getByRole('complementary', { name: 'Fallos seleccionados para evolución' })).toContainText('1 de 50 fallos');
  await expect(page.getByRole('link', { name: 'Abrir evolución' })).toBeVisible();
});

test('evolution workspace orders dates, separates undated cases and shows only directed verified evidence', async ({ page }) => {
  await installApiMocks(page, true);
  const evolution = makeEvolutionFixture();
  await page.route('**/api/research/evolution/resolve', async (route) => {
    await route.fulfill({ json: { data: evolution } });
  });
  await page.route('**/api/research/comparisons/resolve**', async (route) => {
    const compared = evolution.judgments.filter((item) => ['qa-old', 'qa-new'].includes(item.slug));
    await route.fulfill({ json: { data: {
      judgments: compared.map((item) => ({
        slug: item.slug, caratula: item.caratula, numeroSentencia: item.numeroSentencia, tipoFallo: item.tipoFallo,
        sala: item.sala, fecha: item.decisionDate, expediente: item.expediente, tribunalOrigen: null, objeto: null,
        actor: null, demandado: null, magistrados: null, juez: null, resenaEditorial: null, resumenAi: null,
        resumenAiFuente: null, sumarios: [], hasPdf: item.hasPdf, verifiedCitesCount: item.verifiedCitesCount,
        verifiedCitedByCount: item.verifiedCitedByCount, sameExpedienteAs: [],
      })),
      verifiedCrossCitations: [],
    } } });
  });
  await page.route('**/api/research/comparisons/notes**', async (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/research/comparisons', async (route) => route.fulfill({ json: { data: [] } }));

  await page.goto('/evolucion?ids=qa-old,qa-other-year,qa-new,qa-undated');
  const timeline = page.getByRole('region', { name: 'Línea de tiempo de fallos seleccionados' });
  await expect(timeline.getByRole('heading', { name: '2018' })).toBeVisible();
  await expect(timeline.getByRole('heading', { name: '2021' })).toBeVisible();
  await expect(timeline.getByRole('heading', { name: '2022' })).toBeVisible();
  await expect(timeline.getByRole('heading', { name: 'Sin fecha disponible' })).toBeVisible();
  const order = await timeline.getByRole('heading', { level: 3 }).allTextContents();
  expect(order).toEqual(['Caso temprano', 'Caso mismo número, otro año', 'Caso posterior', 'Caso sin fecha']);
  await expect(page.getByText('Caso posterior cita verificadamente a Caso temprano.')).toBeVisible();
  await expect(page.getByText('Mismo expediente CIV 30/2020')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Caso mismo número, otro año', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '4', exact: true })).toHaveAttribute('href', /page=4/u);

  await timeline.locator('article').filter({ hasText: 'Caso temprano' }).getByRole('button', { name: 'Comparar con el siguiente', exact: true }).click();
  await expect(page).toHaveURL(/\/comparar\?ids=qa-old,qa-other-year/u);
  await page.goto('/evolucion?ids=qa-old,qa-other-year,qa-new,qa-undated');

  await timeline.locator('article').filter({ hasText: 'Caso temprano' }).getByRole('button', { name: 'Seleccionar para comparar', exact: true }).click();
  await timeline.locator('article').filter({ hasText: 'Caso posterior' }).getByRole('button', { name: 'Seleccionar para comparar', exact: true }).click();
  await page.getByRole('button', { name: 'Comparar 2 seleccionados' }).click();
  await expect(page).toHaveURL(/\/comparar\?ids=qa-old,qa-new/u);
  await expect(page.getByRole('heading', { name: 'Comparar fallos' })).toBeVisible();
  const difference = page.getByText(/valores distintos/u).first();
  await expect(difference).toBeVisible();
  const contrast = await difference.evaluate((label) => {
    const luminance = (color: string) => {
      const [r, g, b] = (color.match(/\d+/g) || []).map((channel) => {
        const c = Number(channel) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const foreground = luminance(getComputedStyle(label).color);
    const background = luminance(getComputedStyle(label.closest('tr')!).backgroundColor);
    return (background + 0.05) / (foreground + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    const heading = page.getByRole('heading', { name: 'Comparar fallos' });
    await expect(heading).toBeVisible();
    expect(await heading.evaluate((el) => el.getBoundingClientRect().left)).toBeGreaterThanOrEqual(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
});

test('saved evolution stays private, reopens its membership and renders owner text safely', async ({ page }) => {
  await installApiMocks(page, true);
  const evolution = makeEvolutionFixture();
  let saved = {
    id: 55,
    name: 'Evolución de QA',
    description: null as string | null,
    createdAt: '2026-10-26T00:00:00.000Z',
    updatedAt: '2026-10-26T00:00:00.000Z',
    slugs: evolution.judgments.map((item) => item.slug),
    omittedCount: 0,
    itemCount: 4,
  };
  await page.route('**/api/research/evolution/resolve', async (route) => {
    await route.fulfill({ json: { data: evolution } });
  });
  await page.route('**/api/research/timelines**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/55/export') && route.request().method() === 'POST') {
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/zip' }, body: Buffer.from('verified-zip-fixture') });
    }
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { name: string; description: string | null; slugs: string[] };
      saved = { ...saved, name: body.name, description: body.description, slugs: body.slugs, itemCount: body.slugs.length };
      return route.fulfill({ json: { data: saved } });
    }
    if (path.endsWith('/55')) return route.fulfill({ json: { data: saved } });
    return route.fulfill({ json: { data: [saved] } });
  });

  await page.goto('/evolucion?ids=qa-old,qa-other-year,qa-new,qa-undated');
  await page.getByLabel('Nombre del espacio').fill('Evolución de QA');
  const description = '<script>window.__evolutionXss = true</script>';
  await page.getByLabel('Descripción privada (opcional)').fill(description);
  await page.getByRole('button', { name: 'Guardar en mi cuenta' }).click();
  await expect(page).toHaveURL(/\/evolucion\/guardada\/55$/u);
  await expect(page.getByLabel('Descripción privada')).toHaveValue(description);
  expect(await page.evaluate(() => (window as Window & { __evolutionXss?: boolean }).__evolutionXss)).toBeUndefined();
  expect(new URL(page.url()).search).toBe('');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar investigación' }).click();
  expect((await download).suggestedFilename()).toBe('galilei-evolucion-55.zip');
});

test('search continuity controls remain usable without horizontal overflow at target viewports', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/consulta?q=responsabilidad%20civil&page=2');
  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    if (viewport.width <= 600) {
      const mobileActions = page.locator('details').filter({ hasText: 'Más acciones' }).first();
      await mobileActions.locator('summary').click();
      await expect(mobileActions.getByRole('button', { name: 'Copiar enlace', exact: true })).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Copiar enlace de búsqueda' })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('private collections keep references and notes scoped while collection actions are XSS-safe', async ({ page }) => {
  const { calls } = await installApiMocks(page, true);
  const collectionName = '<script>window.__researchXss = true</script>';
  await page.goto('/colecciones');
  await page.getByLabel('Crear colección').fill(collectionName);
  await page.getByRole('button', { name: 'Crear colección', exact: true }).click();
  await expect(page.getByRole('heading', { name: collectionName })).toBeVisible();
  const collectionCard = page.locator('article').filter({ has: page.getByRole('heading', { name: collectionName }) });
  await expect(collectionCard.locator('img[onerror], script')).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { __researchXss?: boolean }).__researchXss)).toBeUndefined();

  await page.goto('/consulta?q=responsabilidad');
  await page.locator('article').first().getByText('Más acciones', { exact: true }).click();
  await page.getByRole('button', { name: 'Agregar a colección' }).click();
  const dialog = page.getByRole('dialog', { name: 'Agregar a una colección' });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return element.matches(':modal') && Math.abs(rect.left * 2 + rect.width - document.documentElement.clientWidth) <= 2 &&
      Math.abs(rect.top * 2 + rect.height - innerHeight) <= 2;
  })).toBe(true);
  await expect(dialog).toContainText('privadas de tu cuenta');
  await dialog.getByRole('button', { name: 'Agregar fallo' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Fallo agregado a la colección' })).toBeVisible();
  expect(calls.some((call) => call.path === '/research/collections/1/items/77' && call.method === 'POST')).toBe(true);

  await page.goto('/colecciones/1');
  await expect(page.getByRole('heading', { name: collectionName })).toBeVisible();
  const note = '<img src=x onerror="window.__researchXss = true">';
  await page.getByLabel('Nota privada sobre este fallo').fill(note);
  await page.getByRole('button', { name: 'Guardar nota' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Nota privada guardada' })).toBeVisible();
  const itemCard = page.locator('article').filter({ has: page.getByLabel('Nota privada sobre este fallo') });
  await expect(itemCard.locator('img[onerror], script')).toHaveCount(0);
  const noteCall = calls.find((call) => call.path.endsWith('/note') && call.method === 'PATCH');
  expect(noteCall?.body).toEqual({ nota: note });

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: 'Exportar colección' }).click();
    })(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^galilei-.*-\d{4}-\d{2}-\d{2}\.zip$/u);
  await expect(page.getByRole('status')).toContainText('La colección se exportó correctamente.');
  expect(calls.some((call) => call.path === '/research/collections/1/export' && call.method === 'POST')).toBe(true);

  await page.getByRole('button', { name: 'Quitar de colección' }).click();
  await expect(page.getByText('La colección está vacía')).toBeVisible();
  expect(calls.some((call) => call.path === '/research/collections/1/items/1' && call.method === 'DELETE')).toBe(true);
});

test('saved search novelties show a count, preserve the snapshot and mark reviewed explicitly', async ({ page }) => {
  let releaseNoveltyResponse: () => void = () => {};
  const noveltyResponse = new Promise<void>((resolve) => {
    releaseNoveltyResponse = resolve;
  });
  const { calls } = await installApiMocks(page, true, ADMIN.rol.nombre, {
    seedNovelties: true,
    waitForNoveltyResponse: noveltyResponse,
  });
  await page.goto('/busquedas-guardadas');
  await expect(page.getByText('1 novedad')).toBeVisible();
  await page.getByRole('button', { name: 'Ver novedades' }).click();
  try {
    await expect(page.getByRole('button', { name: 'Cargando…' })).toBeVisible();
  } finally {
    releaseNoveltyResponse();
  }
  await expect(page.getByRole('heading', { name: 'Novedades: Responsabilidad civil' })).toBeVisible();
  await expect(page.getByText('Fallo civil incorporado recientemente')).toBeVisible();
  await page.getByRole('button', { name: 'Marcar como revisadas' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Novedades marcadas como revisadas' })).toBeVisible();
  await expect(page.getByText('1 novedad', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver novedades', exact: true })).toBeDisabled();
  const noveltyRead = calls.find((call) => call.path === '/busquedas-guardadas/55/novedades' && call.method === 'GET');
  expect(noveltyRead).toBeDefined();
  expect(calls.some((call) => call.path === '/busquedas-guardadas/55/novedades/vistas' && call.method === 'POST')).toBe(true);
});

test('failed novelty evaluation leaves its badge available for retry', async ({ page }) => {
  await installApiMocks(page, true, ADMIN.rol.nombre, { seedNovelties: true, failNovelties: true });
  await page.goto('/busquedas-guardadas');
  await page.getByRole('button', { name: 'Ver novedades' }).click();
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar las novedades');
  await expect(page.getByText('1 novedad')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver novedades' })).toBeEnabled();
});

test('public judgment separates same-docket decisions from verified citations', async ({ page }) => {
  await installApiMocks(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/fallos/${DEMO_RESULT.slugPublico}`);
  const panel = page.getByRole('button', {name:'Mostrar panel',exact:true});
  await expect(panel).toHaveAttribute('aria-expanded','false');
  await panel.press('Enter');
  await expect(page.getByRole('button', {name:'Ocultar panel',exact:true})).toHaveAttribute('aria-expanded','true');
  await expect(page.getByText('Citas verificadas')).toBeVisible();
  const sameDocket = page.getByText('Otras decisiones del mismo expediente');
  await sameDocket.click();
  await expect(page.getByRole('link', { name: /Otra decisión del mismo expediente/u })).toBeVisible();
  await expect(page.getByText('Coincidencia determinística por número y año de expediente; no representa una cita editorial.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('collection export shows a safe error when the download fails', async ({ page }) => {
  await installApiMocks(page, true, ADMIN.rol.nombre, { failExport: true });
  await page.goto('/colecciones');
  await page.getByLabel('Crear colección').fill('Error de exportación');
  await page.getByRole('button', { name: 'Crear colección', exact: true }).click();
  await page.goto('/colecciones/1');
  await page.getByRole('button', { name: 'Exportar colección' }).click();
  await expect(page.getByRole('alert')).toContainText('No se pudo exportar la colección');
  await expect(page.getByText('internal error')).toHaveCount(0);
});

test('delayed Corpus search cannot replace the selected source after switching or clearing filters', async ({page}) => {
  await installApiMocks(page, true, 'JURISPRUDENCIA', { pageAwareCorpusResult: true });
  await page.goto('/busqueda-avanzada');
  const source=page.locator('#search-source');
  const query=page.getByLabel('Buscar jurisprudencia');
  const search=page.getByRole('button',{name:'Buscar',exact:true});
  const results=page.getByRole('region',{name:'Documentos del Corpus'});
  for(const action of ['switch','clear']){
    await source.selectOption('CORPUS');
    await query.fill('sentencia de prueba');
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve});
    const path=/\/api\/busqueda\/avanzada\?/;
    await page.route(path,async route=>{await gate;await route.fallback()},{times:1});
    const pending=page.waitForRequest(path);
    const done=page.waitForResponse(path);
    await search.click();
    try {
      expect(new URL((await pending).url()).searchParams.get('fuenteDocumental')).toBe('CORPUS');
      if(action==='switch')await source.selectOption('SENTENCIAS');
      else await page.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
    } finally {release();}
    const response=await done;
    expect(response.status()).toBe(200);
    await response.finished();
    await expect(page.getByText('Buscando...', {exact:true})).toHaveCount(0);
    await expect(source).toHaveValue('SENTENCIAS');
    await expect.soft(results).toHaveCount(0);
    await expect.soft(query).toHaveValue(action==='switch'?'sentencia de prueba':'');
    expect.soft(await page.evaluate(()=>window.history.state?.__bjcAdvancedSearchFilters)).toBeUndefined();
  }
});
