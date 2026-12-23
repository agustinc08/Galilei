# Galilei — certificación HTTP y ACL

La base de recuperación es `465a3f17716e4c3cc95481eb3c237979e53f7684`. La corrida de referencia aprobó los siete trabajos y conservó 335 operaciones de 33 controladores. Su inventario vinculó 16 operaciones a casos de Playwright. [CI base](https://github.com/agustinc08/Galilei/actions/runs/51372582812), [inventario base](https://github.com/agustinc08/Galilei/actions/runs/51372582812/artifacts/17678584389)

## Evidencia ejecutada

El job aislado ejecuta los mismos servicios TEST y las regresiones de la base. La matriz incorpora aserciones numéricas de Supertest ejecutadas por módulos de integración con PostgreSQL y por módulos Nest con dependencias controladas. Las suites incluyen piloto autenticado, ingestas, revisión humana OCR, ACL Workspace y Personal, contratos de sesión y carga, salud y validación de búsqueda. Las pruebas de servicio, los recorridos con API simulada y los casos con dependencias controladas no aportan cobertura del API completo. Los casos con rol desconocido indican un valor nulo y no acreditan una decisión ACL.

Playwright conserva los recorridos previos, registra decisiones de los seis roles sobre los módulos editoriales y conserva la revocación en Juzgado desde Chromium. El nuevo recorrido móvil de Institutos jurídicos comprueba la creación de una propuesta, el filtro, la persistencia después de recargar y la validación de datos obligatorios. Otro recorrido comprueba el archivo de una sentencia sintética, el acceso editorial, el filtro de archivados y los catálogos públicos. La lista de rutas y casos contiene sólo plantillas, estados y metadatos de prueba. La cobertura por operación indica casos positivos, negativos y de autorización. Las operaciones públicas conservan un motivo de autorización no aplicable. Las discrepancias y los casos sin correspondencia se registran explícitamente.

## Verificación de una candidata

1. Buscar el commit de la rama autorizada mediante `git rev-parse HEAD` y comprobar que coincide con `headSha` en GitHub Actions.
2. Revisar los siete trabajos de ese SHA, el inventario `galilei-http-contract-inventory` y el paso posterior que exige evidencia HTTP y ACL.
3. Filtrar `routes` por `coverage.realHttp=false`, `coverage.positiveHttp=false`, `coverage.validationRequired=true` con `coverage.validationEvidence=false` y, para rutas protegidas, `coverage.negativeAcl=false`. Una operación con un caso ejecutado todavía puede carecer de clases aplicables.
4. Revisar `unmapped`, `onlyInOpenApi` y los casos de equivalencia por recurso. El gate automatizado comprueba mínimos por operación. La certificación completa exige además verificar las reglas de negocio de cada recurso.

La exportación de evidencia ocurre antes del gate para que las brechas puedan revisarse incluso cuando el job falle por cobertura. [Corridas de la rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification)

La ejecución diagnóstica de `40a198e` llegó a las once pruebas de navegador. Diez pasaron. La solicitud de validación de Institutos hecha desde el cliente HTTP de Playwright llevaba cookie y carecía del origen que envía el navegador. El guard devolvió el 403 esperado para ese contexto. La prueba de formulario en Chromium conserva la sesión por cookie. Las entradas inválidas se comprueban por el canal API autenticado con bearer para llegar al DTO. El mismo corte aprobó OCR, restauración y rollback. [Log diagnóstico](https://github.com/agustinc08/Galilei/actions/runs/51377581803/job/158738539683)

En `cdca5e5`, las doce pruebas compartían una IP de loopback y las últimas dos agotaron el cupo compartido de 30 accesos por minuto. El proceso API creado para Chromium usa un presupuesto TEST de 60 accesos por minuto para ese conjunto sintético. Se mantienen el límite de descargas comprobado con 429, la expiración de sesión y la configuración de la aplicación fuera del runner. Ese corte publicó 87 operaciones con evidencia HTTP real y 26 protegidas con alguna decisión ACL observada. [Ejecución diagnóstica](https://github.com/agustinc08/Galilei/actions/runs/51380011253/job/158747205053), [inventario diagnóstico](https://github.com/agustinc08/Galilei/actions/runs/51380011253/artifacts/17683163607)

## Alcance pendiente

### Hallazgos P2 reproducidos

El informe anual aceptaba `anio=dos mil` y devolvía 200 con el año actual. La exportación también aceptaba un formato ajeno a PDF y DOCX y generaba PDF. La causa estaba en la conversión manual de parámetros y la ausencia de validación de valores en Estadísticas. Los DTO usan el pipeline de Nest para rechazar años y formatos inválidos con 400 antes de consultar la base. La regresión conserva el JSON, el PDF y el 501 que documenta DOCX pendiente. [Prueba](../../server/src/estadisticas/estadisticas-http.spec.ts)

El evento público de enlace compartido respondía 403 a una solicitud ordinaria sin sesión. El guard de roles aplicaba los roles editoriales del controlador pese a que el endpoint figuraba en la política pública. El handler ahora declara explícitamente su contrato sin roles y la prueba confirma la recepción del evento y el rechazo de acceso a estadísticas internas. [Política pública](../../server/src/auth/public-api-policy.spec.ts), [prueba del guard](../../server/src/estadisticas/estadisticas-http.spec.ts)

Enviar el formulario de catálogo de Digesto sin nombre devolvía 500. El parámetro del controlador carecía de un DTO de runtime y el servicio intentaba normalizar un valor ausente. La validación rechaza con 400 los datos mal formados de colecciones, temas y etiquetas. El recorrido móvil comprueba creación, lectura y denegación de edición para LECTOR. [Prueba](../../server/src/corpus/digesto-catalog-http.spec.ts)

La colisión de nombres normalizados de Digesto devolvía 500 al propagarse el error de unicidad de Prisma. Las tres creaciones mantienen el índice como árbitro y traducen ese conflicto a 409. El recorrido real repite la creación de una colección con el mismo nombre en mayúsculas. [Prueba](../../server/src/corpus/digesto-catalog-http.spec.ts)

El estado técnico sigue condicionado mientras falten escenarios HTTP y ACL aplicables. La paridad histórica, la aprobación de retención, la capacidad de 500 usuarios, la aceptación institucional y la autorización de beta tienen procedimientos propios. [Preparación institucional](GALILEI-INSTITUTIONAL-READINESS.md)
