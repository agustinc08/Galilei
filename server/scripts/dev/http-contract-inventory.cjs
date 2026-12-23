'use strict';
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const project = path.resolve(__dirname, '../..');
const source = path.join(project, 'src');
const http = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'Options', 'Head', 'All']);
const inputs = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
  const flag = process.argv[index];
  const filename = process.argv[index + 1];
  if (!['--openapi', '--playwright'].includes(flag) || !filename || inputs.has(flag)) {
    throw new Error('Uso: node scripts/dev/http-contract-inventory.cjs [--openapi archivo.json] [--playwright report.json]');
  }
  inputs.set(flag, JSON.parse(readFileSync(filename, 'utf8')));
}
const openApi = inputs.get('--openapi');

function collectCases(suites) {
  const cases = suites.flatMap((suite) => [
    ...collectCases(suite.suites ?? []),
    ...(suite.specs ?? []).flatMap((spec) => spec.tests.flatMap((test) =>
      test.results.filter((result) => result.status === 'passed').flatMap((result) =>
        result.attachments.filter((item) => item.name === 'http-contract').map((item) => {
          const json = Buffer.from(item.body, 'base64').toString('utf8');
          return { ...JSON.parse(json), test: spec.title };
        }),
      ),
    )),
  ]);
  return cases;
}

const report = inputs.get('--playwright');
const cases = report ? collectCases(report.suites) : [];
if (report && cases.length === 0) throw new Error('El reporte no contiene casos HTTP aprobados.');

function decorators(node) {
  return new Map((ts.getDecorators(node) ?? []).flatMap(({ expression }) => {
    if (ts.isCallExpression(expression) && ts.isIdentifier(expression.expression))
      return [[expression.expression.text, expression.arguments]];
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
    for (const declaration of tree.statements.filter(ts.isClassDeclaration)) {
      const controller = decorators(declaration);
      if (!controller.has('Controller')) continue;
      const prefix = literalPath(controller.get('Controller')[0]);
      for (const method of declaration.members.filter(ts.isMethodDeclaration)) {
        const metadata = decorators(method);
        for (const [verb, arguments_] of metadata) {
          if (!http.has(verb)) continue;
          const url = '/' + ['api', prefix, literalPath(arguments_[0])].filter(Boolean).join('/')
            .replace(/:([A-Za-z0-9_]+)/gu, '{$1}');
          const inputs = method.parameters.flatMap((parameter) => {
            const result = [];
            for (const [kind, items] of decorators(parameter)) {
              if (!['Param', 'Query', 'Body', 'UploadedFile', 'UploadedFiles'].includes(kind)) continue;
              const field = items[0] && ts.isStringLiteralLike(items[0]) ? items[0].text : parameter.name.getText(tree);
              result.push({ kind, field, type: parameter.type?.getText(tree).replace(/\s+/gu, ' ') ?? null });
            }
            return result;
          });
          const operation = openApi?.paths?.[url]?.[verb.toLowerCase()];
          routes.push({
            method: verb.toUpperCase(),
            url,
            handler: `${declaration.name?.text}.${method.name.getText(tree)}`,
            source: path.relative(project, filename).split(path.sep).join('/'),
            public: metadata.has('Public') || controller.has('Public'),
            roles: (metadata.get('Roles') ?? controller.get('Roles') ?? []).map((role) => role.getText(tree)),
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
  if (report) {
    const ids = new Set();
    for (const route of routes) route.executedCases = [];
    for (const observed of cases) {
      const route = byOperation.get(`${observed.method} ${observed.route}`);
      if (!route || ids.has(observed.id) || !observed.expected.includes(observed.observed)) {
        throw new Error(`Evidencia HTTP inválida: ${observed.id}`);
      }
      route.executedCases.push(observed);
      ids.add(observed.id);
    }
  }
  return { controllerFiles: controllers.length, routes };
}

process.stdout.write(JSON.stringify(routeInventory(), null, 2) + '\n');
