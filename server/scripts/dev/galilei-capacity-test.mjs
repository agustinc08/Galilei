import { check, sleep } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { SharedArray } from 'k6/data';

const origin = 'http://127.0.0.1:4630';
const users = Number(__ENV.CAPACITY_USERS);
const runId = __ENV.CAPACITY_RUN;
const sha = __ENV.CAPACITY_SHA;
const errorLimit = Number(__ENV.CAPACITY_ERROR_LIMIT);
const latencyLimit = Number(__ENV.CAPACITY_P95_MS);
if (!([10, 25, 50, 100, 250, 500].includes(users) &&
  /^[a-z0-9-]{12,64}$/u.test(runId ?? '') && /^[0-9a-f]{40}$/u.test(sha ?? '') &&
  __ENV.CAPACITY_FIXTURES && errorLimit > 0 && errorLimit < 1 && latencyLimit > 0)) {
  throw new Error('Configurá la etapa, identidad TEST, SHA, fixtures y umbrales aprobados.');
}

const fixtures = new SharedArray('synthetic capacity users', () => {
  const records = JSON.parse(open(__ENV.CAPACITY_FIXTURES)).users.slice(0, users);
  const safeId = (value) => typeof value === 'string' && /^[0-9a-z-]{1,80}$/u.test(value);
  const distinct = new Set(records.map(({ email }) => email));
  if (records.length !== users || distinct.size !== users || records.some((record) =>
    !/^[a-z0-9.-]+@capacity\.galilei\.test$/u.test(record.email ?? '') || !record.password ||
    typeof record.internalSearch !== 'boolean' || !safeId(record.workspaceId) ||
    !safeId(record.documentId) || !safeId(record.folderId) ||
    !Array.isArray(record.terms) || !record.terms.length ||
    !record.terms.every((term) => typeof term === 'string' && term.trim()) ||
    !Array.isArray(record.ocrDocumentIds) || !record.ocrDocumentIds.every(safeId) ||
    new Set(record.ocrDocumentIds).size < 20)) {
    throw new Error('El manifiesto requiere un usuario, documentos y consultas sintéticos por VU.');
  }
  return records;
});

export const options = {
  maxRedirects: 0,
  discardResponseBodies: true,
  systemTags: ['status', 'method', 'name', 'scenario', 'expected_response', 'error_code'],
  summaryTrendStats: ['count', 'med', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    usuarios: {
      executor: 'ramping-vus', startVUs: 0,
      stages: [{ duration: '2m', target: users }, { duration: '10m', target: users }],
    },
    recuperacion: { executor: 'constant-vus', vus: 1, duration: '5m', startTime: '12m30s', exec: 'readiness' },
  },
  thresholds: {
    'checks{fase:sostenida}': [{ threshold: `rate>${1 - errorLimit}`, abortOnFail: true, delayAbortEval: '3m' }],
    'http_req_duration{fase:sostenida}': [`p(95)<${latencyLimit}`],
    'checks{scenario:recuperacion}': ['rate==1'],
  },
};

export function setup() {
  const proof = http.get(`${origin}/__galilei_capacity_test`, { responseType: 'text', redirects: 0 });
  if (proof.status !== 200 || proof.body !== `galilei-capacity-test ${runId} ${sha}\n`) {
    throw new Error('Destino TEST dedicado sin identidad de esta corrida.');
  }
  const health = http.get(`${origin}/api/health/ready`, { redirects: 0 });
  if (health.status !== 200) throw new Error('La instancia TEST no está disponible.');
}

let token;
let nextOcr = 0;

function login(fixture, fase) {
  const response = http.post(`${origin}/api/auth/login`, JSON.stringify({
    email: fixture.email, password: fixture.password,
  }), {
    headers: { 'Content-Type': 'application/json' }, responseType: 'text', redirects: 0,
    tags: { name: 'login', fase },
  });
  const receivedToken = response.status === 201 ? response.json('accessToken') : null;
  if (check(receivedToken, { 'login válido': (value) => typeof value === 'string' && !!value }, { fase })) {
    token = receivedToken;
  }
}

export default function () {
  const index = exec.vu.idInTest - 1;
  const fixture = fixtures[index % users];
  const iteration = exec.vu.iterationInScenario;
  const slot = (iteration + index * 7) % 100;
  const fase = Date.now() - exec.scenario.startTime >= 120_000 ? 'sostenida' : 'rampa';
  if (!token || slot < 10) {
    login(fixture, fase);
  } else {
    const term = encodeURIComponent(fixture.terms[iteration % fixture.terms.length]);
    const workspace = `/api/workspaces/${fixture.workspaceId}`;
    const document = `${workspace}/documents/${fixture.documentId}`;
    const headers = { Authorization: `Bearer ${token}` };
    const requestOptions = (name) => ({ headers, tags: { name, fase }, redirects: 0, timeout: '12s' });
    let response;
    let expected = 200;
    if (slot < 32) {
      response = http.get(`${origin}/api/public/busqueda?q=${term}`, requestOptions('simple'));
    } else if (slot < 50) {
      const path = fixture.internalSearch ? `/api/busqueda/avanzada?q=${term}`
        : `${workspace}/search?q=${term}&folderId=${fixture.folderId}`;
      response = http.get(`${origin}${path}`, requestOptions('avanzada'));
    } else if (slot < 60) {
      response = http.get(`${origin}${workspace}/search?q=${term}&page=2`, requestOptions('paginacion'));
    } else if (slot < 72) {
      response = http.get(`${origin}${document}`, requestOptions('visor'));
    } else if (slot < 80) {
      response = http.get(`${origin}${document}/file`, requestOptions('descarga'));
    } else if (slot < 88) {
      response = http.get(`${origin}${workspace}/folders`, requestOptions('carpetas'));
    } else if (slot < 98) {
      response = http.get(`${origin}/api/personal/search?q=${term}`, requestOptions('consulta_privada'));
    } else {
      const ocr = fixture.ocrDocumentIds[nextOcr++];
      if (!ocr) exec.test.abort('Se agotaron los PDFs sintéticos preparados para esta etapa.');
      response = http.post(`${origin}${workspace}/documents/${ocr}/ocr`, null, requestOptions('ocr'));
      expected = 201;
    }
    check(response, { 'operación completada': (result) => result.status === expected }, { fase });
    if (response.status === 401) token = undefined;
  }
  sleep(1 + ((iteration + index) % 3));
}

export function readiness() {
  const response = http.get(`${origin}/api/health/ready`, { redirects: 0, tags: { name: 'recuperacion' } });
  check(response, { 'servicio disponible durante recuperación': (result) => result.status === 200 });
  sleep(5);
}
