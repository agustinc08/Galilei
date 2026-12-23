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

## Alcance pendiente

El estado técnico sigue condicionado mientras falten escenarios HTTP y ACL aplicables. La paridad histórica, la aprobación de retención, la capacidad de 500 usuarios, la aceptación institucional y la autorización de beta tienen procedimientos propios. [Preparación institucional](GALILEI-INSTITUTIONAL-READINESS.md)
