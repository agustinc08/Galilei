# Sprint A · Diez omisiones de Jest

La ejecución previa de regresión con los tres parches registró 903 aprobadas, 10 omitidas y 0 fallidas sobre 913 pruebas, con una suite completa omitida. La base certificada anterior había registrado 888 aprobadas y las mismas diez omisiones. En ambos casos se trata del perfil unitario. La cuenta nueva del Sprint A y el resultado de CI por SHA se documentan por separado.

## Inventario cotejado con las suites y el reportero

Todos los archivos de pruebas de la tabla se encuentran en `server/src/busqueda/adapters/`. `SQLite` designa `legacy-sqlite-search.adapter.spec.ts` y `PG` designa `postgres-jurisprudencia-search.adapter.spec.ts`.

| Caso | Archivo y línea | Qué se comprueba | Condición ausente en unidad | Perfil de integración |
| --- | --- | --- | --- | --- |
| H1 | SQLite 68 | 40 consultas medidas, conteos e IDs y fechas de cabecera | H | Pendiente de entrega histórica |
| H2 | SQLite 105 | daño, 2.708 coincidencias, página 1 y 300 filas | H | Pendiente de entrega histórica |
| H3 | SQLite 117 | Entrada especial tratada literalmente, sin coincidencias | H | Pendiente de entrega histórica |
| H4 | PG 220 | BJC-001, conteo de 2.708 idéntico entre ambos motores | H y P, con el mismo universo restaurado | Pendiente de entrega histórica |
| T1 | PG 233 | Equivalencia de prescripción con y sin tilde y en mayúsculas | P | PostgreSQL sintético hospedado |
| T2 | PG 244 | Actor Peña distinto de Pena | P | PostgreSQL sintético hospedado |
| T3 | PG 255 | Frase, expresiones booleanas, prefijo, sufijo, negación y orden de puntuación | P | PostgreSQL sintético hospedado |
| T4 | PG 291 | Puntuación de texto y alternativa negativa en dos páginas | P | PostgreSQL sintético hospedado |
| T5 | PG 321 | Parámetro de texto y desglose numérico de la puntuación | P | PostgreSQL sintético hospedado |
| T6 | PG 339 | Política pública aplicada a registros no publicados | P | PostgreSQL sintético hospedado |

**H** requiere `SEARCH_SPIKE_SQLITE_PATH` apuntando a un archivo de TEST explícitamente autorizado y existente, control nativo SQLite y benchmark `docs/integracion/benchmark-busqueda.json`. Si no hay archivo, la suite SQLite completa y el caso H4 se omiten. La reconstrucción del número de omisiones se basa en las condiciones del código, el log agregado y las diez excepciones nominales del reportero. No se dispone de un JSON por prueba de la ejecución previa.

**P** requiere `SEARCH_POSTGRES_TEST=1`, `DATABASE_URL` válida y un PostgreSQL TEST aislado con esquema y datos apropiados. `server/scripts/dev/run-hosted-integration.cjs` activa T1–T6 mediante `BJC_HOSTED_SEARCH_FIXTURES=true` y el selector de PostgreSQL tras comprobar el entorno. La suite incorpora dos sentencias y sus sumarios sintéticos y retira sus propios datos al cerrar. El perfil exige el runner hospedado y el destino QA permitido. No se simularon variables hospedadas. El trabajo SQLite nativo vuelve a ejecutar el perfil unitario y no aporta el corpus de referencia.

El reportero `server/scripts/dev/certification-jest-reporter.cjs` acepta sólo los títulos previstos. Cuando se activa P, únicamente H4 puede faltar dentro de PG. La corrida aislada de ese archivo debe mostrar nueve aprobadas, tres unitarias y seis de integración, y una omitida histórica. No se suman esas nueve al total unitario. La evidencia del SHA de cierre debe comprobar el paso de ese comando dentro de la integración y el estado del trabajo. El perfil habilitado en el código por sí solo no prueba su ejecución. Véase [el control del CI](11-GITHUB-CI.md).

**Clasificación.** Diez omisiones unitarias con causa identificada. Seis tienen ejecución técnica obligatoria en la integración. Cuatro quedan pendientes de autorización. No se cambiaron expectativas, filtros ni guardas. El script local `comprobar-omisiones.cjs` genera la matriz con nombres literales y huellas, admite un JSON de Jest para verificar cada estado y rechaza omisiones no previstas.

## Repetición sintética independiente en Sprint A

El ensayo local del 28 de diciembre de 2026 verificó el contenido de los siete módulos de búsqueda, dos suites y referencias de esquema, migraciones, benchmark y configuración del clon con parches contra `3b23815e75a10e37f29ad7ab1d5609de98b75159`. La referencia es la huella de esos archivos del producto. No representa la identidad Git de la nueva rama.

| Comprobación | Resultado |
| --- | --- |
| Recepción y rechazo de entregas | 15/15, con control de versión, vigencia, entorno, hashes, enlaces, esquema y alineación |
| Equivalencia sintética SQLite nativa frente a PostgreSQL embebido | 64/64, 40 consultas del benchmark con expectativas sintéticas y otras 24 |
| Adicionales modernas de PostgreSQL embebido | 3/3, dos variantes del actor y filtro de expediente |
| Datos de prueba | 7 sentencias y 8 sumarios ficticios, 5 filas vinculadas activas, 27 índices comprobados y hash estable del archivo SQLite |
| Históricas ejecutadas | 0/4, BLOCKED |

El ensayo usó Node 24.22.3, SQLite 3.52.0, TypeScript 6.0.3 y PGlite 0.4.3 con PostgreSQL 17.5 en memoria, sin puertos. El puente del pool ejecutó SQL de ambos adaptadores. Se compararon identificadores completos y ordenados, ausencias, fechas, referencias, títulos, filtros, operadores y paginación. Para 1.000 filas solicitadas se reprodujeron topes de 300 en SQLite y 500 en PostgreSQL, fuera de la ventana histórica de 300. El resultado sintético no certifica el motor PostgreSQL nativo de CI ni las cuatro pruebas históricas.

## Ejecución futura de H1–H4

1. Custodia y QA autorizan conjunto, entorno, plazo y alcance de lectura de ambos archivos. Exigir el miembro `jurisprudencia/jurisp_6/db/jurisprudencia_db.sqlite` de `audit-2026-10`, SHA-256 `a6fb3da62f634e6832dfdcb5d13f0de8b5737c0951a2ab01a562ae7b8618d373` y 25.103 filas activas vinculadas. Verificar SQLite consolidado y PostgreSQL del mismo corte con los identificadores, fechas, Salas y texto de búsqueda preservados.
2. Completar `entrega-historica.plantilla.json` y, en el instrumental TEST separado, ejecutar `.\validar-paridad.ps1 -Accion VerificarHistorica -Raiz <ruta_TEST> -Manifiesto entrega.json -Autorizacion <referencia> -Entorno <id_TEST>`. El verificador de lectura comprueba la coherencia declarada y el archivo de respaldo. La autorización auténtica y la restauración siguen a cargo del laboratorio.
3. Verificar identidad y ruta del clúster exclusivo permitido por el guard, rol lector, migraciones y universo restaurado. Usar la configuración QA aislada del producto. No usar la acción de paridad dirigida a DEV. En una consola efímera aislada fijar las condiciones H y P con `BJC_HOSTED_SEARCH_FIXTURES=false`. En `server` ejecutar únicamente las cuatro pruebas con el siguiente selector, conservar el JSON privado y comprobar cuatro títulos ejecutados, sin omisiones seleccionadas.

```powershell
$specs = 'src/busqueda/adapters/legacy-sqlite-search.adapter.spec.ts','src/busqueda/adapters/postgres-jurisprudencia-search.adapter.spec.ts'
$cases = 'reproduces all legacy SQLite counts|separates total matches|binds literal input|reproduces the legacy SQLite BJC-001 count'
node --experimental-vm-modules .\node_modules\jest\bin\jest.js --runInBand --runTestsByPath @specs --testNamePattern $cases --json --outputFile $informePrivado
```

4. Comparar además identificadores, faltantes, orden, citas, tildes, ñ, operadores, expedientes y filtros entre ambos motores. Revalidar los hashes y divulgar solo agregados saneados. No publicar corpus, rutas de laboratorio ni credenciales.

La evidencia local queda en `evidencia-deps/omisiones.json` y `evidencia-deps/paridad/`, fuera del repositorio. Se conservaron el resultado de equivalencia por caso, las pruebas del verificador y el manifiesto sintético.
