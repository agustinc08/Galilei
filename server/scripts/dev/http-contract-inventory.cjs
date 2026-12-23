'use strict';
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const project = path.resolve(__dirname, '../..');
const source = path.join(project, 'src');
const http = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'Options', 'Head', 'All']);
const args = process.argv.slice(2);
if (args.length !== 0 && (args.length !== 2 || args[0] !== '--openapi')) {
  throw new Error('Uso: node scripts/dev/http-contract-inventory.cjs [--openapi archivo.json]');
}
const openApi = args.length ? JSON.parse(readFileSync(args[1], 'utf8')) : null;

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
  return { controllerFiles: controllers.length, routes };
}

process.stdout.write(JSON.stringify(routeInventory(), null, 2) + '\n');
