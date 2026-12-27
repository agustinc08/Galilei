'use strict';
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const { policy, preserved } = require('./preservation-contract.cjs');
const project = path.resolve(__dirname, '../..');
const source = path.join(project, 'src');
const http = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'Options', 'Head', 'All']);
const inputs = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
  const flag = process.argv[index];
  const filename = process.argv[index + 1];
  if (!['--openapi', '--playwright', '--jest', '--check-coverage'].includes(flag) || !filename || inputs.has(flag)) {
    throw new Error('Uso: http-contract-inventory.cjs [--openapi archivo.json] [--playwright report.json] [--jest casos.ndjson] | --check-coverage inventario.json');
  }
  const contents = readFileSync(filename, 'utf8');
  inputs.set(flag, flag === '--jest' ? contents.trim().split(/\r?\n/u).filter(Boolean).map((line) => JSON.parse(line)) : JSON.parse(contents));
}
const openApi = inputs.get('--openapi');

function collectCases(suites) {
  const cases = suites.flatMap((suite) => [
    ...collectCases(suite.suites ?? []),
    ...(suite.specs ?? []).flatMap((spec) => spec.tests.flatMap((test) =>
      test.results.filter((result) => result.status === 'passed').flatMap((result) =>
        result.attachments.filter((item) => item.name === 'http-contract').map((item) => {
          const json = Buffer.from(item.body, 'base64').toString('utf8');
          return { ...JSON.parse(json), suite: spec.file, test: spec.title,
            kind: 'e2e-real', environment: 'hosted-api-postgresql-opensearch-v4' };
        }),
      ),
    )),
  ]);
  return cases;
}

const report = inputs.get('--playwright');
const browserCases = report ? collectCases(report.suites) : [];
if (report && browserCases.length === 0) throw new Error('El reporte no contiene casos HTTP aprobados.');
const jestCases = inputs.get('--jest') ?? [];
if (inputs.has('--jest') && !jestCases.length) throw new Error('El reporte Jest no contiene casos HTTP aprobados.');
const cases = [...browserCases, ...jestCases];

function decorators(node, aliases = new Map()) {
  return new Map((ts.getDecorators(node) ?? []).flatMap(({ expression }) => {
    if (ts.isCallExpression(expression) && ts.isIdentifier(expression.expression))
      return [[aliases.get(expression.expression.text) ?? expression.expression.text, expression.arguments]];
    return [];
  }));
}

function literalPath(value) {
  if (!value) return '';
  if (ts.isStringLiteralLike(value)) return value.text;
  throw new Error('Un prefijo o ruta HTTP necesita resolución explícita');
}

function routeInventory() {
  const routes = [];
  const controllers = readdirSync(source, { recursive: true }).filter(
    (filename) => filename.endsWith('.controller.ts'),
  );
  for (const file of controllers) {
    const filename = path.join(source, file);
    const tree = ts.createSourceFile(filename, readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true);
    const aliases = new Map();
    const arrays = new Map();
    for (const statement of tree.statements) {
      if (ts.isImportDeclaration(statement)) {
        const bindings = statement.importClause?.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) {
          for (const item of bindings.elements) {
            if (item.propertyName) aliases.set(item.name.text, item.propertyName.text);
          }
        }
      }
      if (ts.isVariableStatement(statement)) {
        for (const variable of statement.declarationList.declarations) {
          const init = variable.initializer;
          const value = init && ts.isAsExpression(init) ? init.expression : init;
          if (value && ts.isArrayLiteralExpression(value))
            arrays.set(variable.name.getText(tree), value.elements);
        }
      }
    }
    for (const declaration of tree.statements.filter(ts.isClassDeclaration)) {
      const controller = decorators(declaration, aliases);
      const services = declaration.members.filter(ts.isConstructorDeclaration)
        .flatMap((ctor) => ctor.parameters.map((p) => p.type?.getText(tree)).filter(Boolean));
      if (!controller.has('Controller')) continue;
      const prefix = literalPath(controller.get('Controller')[0]);
      for (const method of declaration.members.filter(ts.isMethodDeclaration)) {
        const metadata = decorators(method, aliases);
        for (const [verb, arguments_] of metadata) {
          if (!http.has(verb)) continue;
          const url = '/' + ['api', prefix, literalPath(arguments_[0])].filter(Boolean).join('/')
            .replace(/:([A-Za-z0-9_]+)/gu, '{$1}');
          const inputs = method.parameters.flatMap((parameter) => {
            const result = [];
            for (const [kind, items] of decorators(parameter)) {
              if (!['Param', 'Query', 'Body', 'UploadedFile', 'UploadedFiles'].includes(kind)) continue;
              const field = items[0] && ts.isStringLiteralLike(items[0]) ? items[0].text : parameter.name.getText(tree);
              result.push({ kind, field, pipes: items.filter((item) => !ts.isStringLiteralLike(item)).map((item) => item.getText(tree)), type: parameter.type?.getText(tree).replace(/\s+/gu, ' ') ?? null });
            }
            return result;
          });
          const operation = openApi?.paths?.[url]?.[verb.toLowerCase()];
          const extension = metadata.get('ApiExtension');
          const policyId = extension?.[0]?.text === 'x-galilei-contract' ? literalPath(extension[1]) : null;
          routes.push({
            policy: policyId,
            runtimePolicy: operation?.['x-galilei-contract'] ?? null,
            method: verb.toUpperCase(),
            url,
            handler: `${declaration.name?.text}.${method.name.getText(tree)}`,
            source: path.relative(project, filename).split(path.sep).join('/'),
            services,
            line: tree.getLineAndCharacterOfPosition(method.getStart(tree)).line + 1,
            public: metadata.has('Public') || controller.has('Public'),
            roles: (metadata.get('Roles') ?? controller.get('Roles') ?? []).flatMap((role) => {
              if (!ts.isSpreadElement(role)) return [role.getText(tree)];
              const entries = arrays.get(role.expression.getText(tree));
              if (!entries) throw new Error('El conjunto de roles no se pudo resolver en ' + file);
              return entries.map((entry) => entry.getText(tree));
            }),
            explicitGuards: [...(controller.get('UseGuards') ?? []), ...(metadata.get('UseGuards') ?? [])]
              .map((guard) => guard.getText(tree)),
            inputs,
            ...(openApi ? { inRuntimeOpenApi: Boolean(operation), declaredResponses: Object.keys(operation?.responses ?? {}) } : {}),
          });
        }
      }
    }
  }
  routes.sort((a, b) => a.url.localeCompare(b.url) || a.method.localeCompare(b.method));
  const byOperation = new Map(routes.map((route) => [`${route.method} ${route.url}`, route]));
  if (byOperation.size !== routes.length) throw new Error('Operaciones HTTP duplicadas en los controladores.');
  const onlyInOpenApi = Object.entries(openApi?.paths ?? {}).flatMap(([url, item]) =>
    Object.keys(item).filter((key) => http.has(key[0]?.toUpperCase() + key.slice(1)))
      .map((key) => `${key.toUpperCase()} ${url}`).filter((key) => !byOperation.has(key)),
  );
  if (report || inputs.has('--jest')) {
    const ids = new Set();
    const unmapped = [];
    const sha = process.env.GITHUB_SHA ?? null;
    for (const route of routes) route.executedCases = [];
    for (const observed of cases) {
      const route = byOperation.get(`${observed.method} ${observed.route}`);
      const { id, method, suite, test, kind, environment, membership, role, expected } = observed;
      if (!id || ids.has(id) || !suite || !test || !environment ||
          !['e2e-real', 'http-integration', 'http-controlled'].includes(kind) ||
          !Array.isArray(expected) || expected.some((code) => !Number.isInteger(code) || code < 100 || code > 599) ||
          !expected.includes(observed.observed)) {
        throw new Error(`Evidencia HTTP inválida: ${observed.id}`);
      }
      const code = observed.observed;
      const fullApplication = kind === 'http-integration' && suite === 'scripts/dev/hosted-contracts.cjs' &&
        environment === 'hosted-nest-appmodule-postgresql-v4';
      const acl = (kind === 'e2e-real' || fullApplication) && id.startsWith('ACL-') && Boolean(role);
      const permission = acl ? observed.permission ??
        ([401, 403, 404].includes(code) ? 'DENY' : code < 300 ? 'ALLOW' : null) : null;
      if (permission !== null && !['ALLOW', 'DENY', 'REACH_POLICY'].includes(permission)) throw new Error(`Permiso inválido: ${id}`);
      const scenario = permission === 'REACH_POLICY' ? 'preservation-policy' : permission === 'DENY' ? 'authorization-denied' : permission === 'ALLOW' ? 'authorization-allowed' :
        code === 409 ? 'state-conflict' : code === 501 ? 'unsupported-contract' :
          code >= 500 ? 'controlled-dependency' : code >= 400 ? 'negative-contract' : 'positive-contract';
      const evidence = {
        id, sha, method, route: route?.url ?? null, suite, test, kind, environment, scenario,
        role: role ?? null, membership: membership ?? null, resource: route?.handler ?? null,
        resourceState: observed.resourceState ?? null, permission, expected, observed: code, result: 'PASS',
        ...(observed.preservation ? { preservation: observed.preservation } : {}),
        artifact: 'galilei-http-contract-inventory',
      };
      if (route) route.executedCases.push(evidence);
      else if (kind !== 'e2e-real' && observed.route === null) unmapped.push(evidence);
      else throw new Error(`Operación HTTP no inventariada: ${id}`);
      ids.add(id);
    }
    for (const route of routes) {
      route.coverage = measureCoverage(route);
    }
    const summary = summarize(routes, Boolean(openApi), onlyInOpenApi, unmapped);
    return { sha, controllerFiles: controllers.length, summary, onlyInOpenApi, routes, unmapped };
  }
  return { controllerFiles: controllers.length, routes, onlyInOpenApi };
}

function summarize(routes, hasOpenApi, onlyInOpenApi, unmapped) {
  const missing = (predicate) => routes.filter((route) => predicate(route.coverage, route)).length;
  return {
    inventoryMatch: hasOpenApi && onlyInOpenApi.length === 0 && routes.every((route) => route.inRuntimeOpenApi),
    totalOperations: routes.length,
    observedOperations: missing((c) => c.realHttp),
    withoutRealHttp: missing((c) => !c.realHttp),
    withoutSatisfiedContract: missing(c => !c.contractSatisfied),
    preservationPolicies: missing((_,r) => r.policy === policy),
    preservationVerified: missing(c => c.preserved),
    withoutPositiveHttp: missing((c) => !c.positiveHttp),
    withoutValidationEvidence: missing((c) => c.validationRequired && !c.validationEvidence),
    negativeHttpOperations: missing((c) => c.negativeHttp),
    protectedOperations: missing((c) => c.authorization !== 'NO_APLICABLE'),
    protectedWithObservedAcl: missing((c) => c.authorization === 'OBSERVED'),
    withoutNegativeAcl: missing((c) => c.authorization !== 'NO_APLICABLE' && !c.negativeAcl),
    sessionDenials: missing((c) => c.sessionDenied),
    authenticatedDenials: missing((c) => c.authenticatedDenied),
    protectedWithoutAllow: missing((c) => c.authorization !== 'NO_APLICABLE' && !c.authorized),
    conflictingAuthorization: missing((_, r) => r.public && r.roles.length > 0),
    notApplicableAuthorization: missing((c) => c.authorization === 'NO_APLICABLE'),
    unmappedCases: unmapped.length,
    ...measureRolePairs(routes),
  };
}

function fullCases(route) {
  // Keep focused modules in the artifact, but require the full application for each gate.
  return route.executedCases.filter((entry) =>
    (entry.kind === 'e2e-real' && entry.environment === 'hosted-api-postgresql-opensearch-v4') ||
    (entry.kind === 'http-integration' && entry.suite === 'scripts/dev/hosted-contracts.cjs' &&
      entry.environment === 'hosted-nest-appmodule-postgresql-v4'));
}

function measureRolePairs(routes) {
  const file = path.join(source, 'auth/constants.ts');
  const tree = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const value = tree.statements.filter(ts.isVariableStatement)
    .flatMap((s) => [...s.declarationList.declarations])
    .find((d) => d.name.getText(tree) === 'ROLES')?.initializer;
  const roles = value && ts.isAsExpression(value) ? value.expression : value;
  if (!roles || !ts.isObjectLiteralExpression(roles) || !roles.properties.length)
    throw new Error('No se pudo leer el catálogo de roles.');
  const names = new Map(roles.properties.map((property) => {
    if (!ts.isPropertyAssignment(property) || !ts.isStringLiteral(property.initializer))
      throw new Error('Rol sin valor literal.');
    return ['ROLES.' + property.name.getText(tree), property.initializer.text];
  }));
  const counts = { roleAllowsRequired: 0, roleAllowsObserved: 0, roleContractsObserved: 0, roleExclusionsRequired: 0, roleExclusionsObserved: 0 };
  for (const route of routes) {
    if (route.public) continue;
    if (route.roles.some((role) => !names.has(role))) throw new Error('Rol desconocido en ' + route.handler);
    const cases = fullCases(route);
    for (const [key, role] of names) {
      if (route.roles.length === 0 || route.roles.includes(key)) {
        counts.roleAllowsRequired++;
        const positive = cases.some(e => e.role === role && e.permission === 'ALLOW' && e.observed >= 200 && e.observed < 300);
        if (positive) counts.roleAllowsObserved++;
        if (positive || (route.coverage.preserved && role === 'ADMIN')) counts.roleContractsObserved++;
      } else {
        // A hidden resource or expired session does not prove that the global role check ran.
        counts.roleExclusionsRequired++;
        if (cases.some((e) => e.role === role && e.permission === 'DENY' && e.observed === 403))
          counts.roleExclusionsObserved++;
      }
    }
  }
  return counts;
}

function measureCoverage(route) {
  const real = fullCases(route);
  const acl = real.filter((entry) =>
    entry.scenario?.startsWith('authorization-'));
  const has = (entries, check) => entries.some((entry) => check(entry.observed, entry));
  const positiveHttp = has(real, (code, entry) => code >= 200 && code < 300 && entry.permission !== 'DENY');
  const proof = preserved(route,real);
  return {
    realHttp: real.length !== 0,
    positiveHttp,
    preserved: proof,
    contractSatisfied: route.policy || route.runtimePolicy ? proof : positiveHttp,
    negativeHttp: has(real, (code) => code >= 400),
    validationRequired: route.inputs.length > 0,
    validationEvidence: has(real, (code, entry) =>
      [400, 404, 409, 413, 416, 429].includes(code) && (!route.policy || code === 400) && entry.scenario !== 'authorization-denied'),
    authorization: route.public && !route.roles.length ? 'NO_APLICABLE' : acl.length ? 'OBSERVED' : 'MISSING',
    authorizationReason: route.public && !route.roles.length ? 'La operación declara acceso público y carece de un requisito de rol.' : null,
    negativeAcl: acl.some((entry) => entry.permission === 'DENY'),
    sessionDenied: acl.some((entry) => entry.observed === 401 && entry.role === 'ANONYMOUS'),
    authenticatedDenied: acl.some((entry) => entry.permission === 'DENY' &&
      entry.role !== 'ANONYMOUS' && [403, 404].includes(entry.observed)),
    authorized: acl.some((entry) => entry.permission === 'ALLOW' && entry.observed >= 200 && entry.observed < 300),
  };
}

if (inputs.has('--check-coverage')) {
  const { isDeepStrictEqual } = require('node:util');
  const catalog = new Map(routeInventory().routes.map(r => [r.method + ' ' + r.url, r]));
  const identifiers = new Set();
  const { sha, summary, routes, unmapped, onlyInOpenApi } = inputs.get('--check-coverage');
  const gaps = ['withoutRealHttp', 'withoutSatisfiedContract', 'withoutValidationEvidence',
    'withoutNegativeAcl', 'unmappedCases', 'conflictingAuthorization'];
  const inconsistent = (r) => {
    if (!r || !Array.isArray(r.executedCases) || !r.executedCases.length || !r.inRuntimeOpenApi) return true;
    const key = r.method + ' ' + r.url;
    const expected = catalog.get(key);
    if (!expected || r.handler !== expected.handler || r.source !== expected.source || r.policy !== expected.policy || r.public !== expected.public || !isDeepStrictEqual(r.inputs, expected.inputs) ||
        !isDeepStrictEqual(r.roles, expected.roles)) return true;
    catalog.delete(key);
    for (const e of r.executedCases) {
      if (!e?.id || identifiers.has(e.id) || e.method !== r.method || e.route !== r.url ||
          e.sha !== sha || e.result !== 'PASS' || !Number.isInteger(e.observed) ||
          !Array.isArray(e.expected) || !e.expected.includes(e.observed)) return true;
      identifiers.add(e.id);
      if (e.permission !== null && (!['DENY','ALLOW','REACH_POLICY'].includes(e.permission) ||
          !e.id.startsWith('ACL-') || !e.role)) return true;
      if ((e.permission === 'REACH_POLICY' || e.preservation) &&
          (!r.policy || e.observed !== 409 || e.role !== 'ADMIN' || !fullCases(r).includes(e))) return true;
      if (e.permission === 'ALLOW' && (e.observed < 200 || e.observed >= 300 || !e.role)) return true;
      // A list can correctly return 200 while withholding a resource. This
      // scoped negative must never supply a positive permission or a 401.
      const filteredRead = e.method === 'GET' && e.observed === 200 &&
        e.membership && e.resourceState && e.scenario === 'authorization-denied';
      if (e.permission === 'DENY' && (!e.role || (!filteredRead && ![401,403,404].includes(e.observed)))) return true;
    }
    return !isDeepStrictEqual(r.coverage, measureCoverage(r));
  };
  const verified = Array.isArray(routes) && routes.length > 0 && !routes.some(inconsistent) && catalog.size === 0;
  const pairs = verified ? measureRolePairs(routes) : null;
  if (pairs) console.log('ACL_ROLE_PAIRS=' + JSON.stringify(pairs));
  console.log('HTTP_EVIDENCE_CONSISTENT=' + (verified ? 'YES' : 'NO'));
  if (inputs.size !== 1 || !sha || sha !== process.env.GITHUB_SHA || summary?.inventoryMatch !== true ||
      !Array.isArray(routes) || !routes.length || routes.length !== summary.totalOperations ||
      routes.length !== summary.observedOperations || summary.protectedOperations !== routes.filter((r) => !r.public).length ||
      summary.sessionDenials !== summary.protectedOperations || gaps.some((key) => summary[key] !== 0) ||
      !Array.isArray(unmapped) || unmapped.length || !Array.isArray(onlyInOpenApi) || onlyInOpenApi.length ||
      !verified || !isDeepStrictEqual(summary, summarize(routes,true,onlyInOpenApi,unmapped)) ||
      summary.preservationPolicies !== 1 || summary.preservationVerified !== 1 ||
      summary.withoutPositiveHttp !== summary.preservationVerified ||
      summary.protectedWithoutAllow !== summary.preservationVerified ||
      pairs.roleAllowsObserved + summary.preservationVerified !== pairs.roleAllowsRequired ||
      pairs.roleContractsObserved !== pairs.roleAllowsRequired ||
      pairs.roleExclusionsObserved !== pairs.roleExclusionsRequired ||
      Object.entries(pairs).some(([key, count]) => summary[key] !== count) ||
      routes.some(({ public: open, coverage: c }) =>
        !c?.realHttp || !c.contractSatisfied || (c.validationRequired && !c.validationEvidence) ||
        (!open && (!(c.authorized || c.preserved) || !c.sessionDenied || !c.negativeAcl)))) {
    console.error('HTTP_ACL_GATE=FAIL', JSON.stringify(summary));
    process.exit(1);
  }
  console.log('HTTP_ACL_GATE=PASS', JSON.stringify(summary));
  process.exit(0);
}
process.stdout.write(JSON.stringify(routeInventory(), null, 2) + '\n');
