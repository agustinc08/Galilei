# 18 · Certificación y resumen de pruebas

**Resultado de la candidata · BLOCKED.** El requisito de autorización efectiva y respuesta 2xx sigue abierto en DELETE /api/archivos/{id}. [Decisión y consecuencias](01-AUDITORIA-EJECUTIVA.md). No se ejecutó integración a otra rama. No hay autorización para una beta ni para desplegar.

Esta copia versionada es el corte de evidencia del **2026-12-27 09:09:06 UTC**. La base de las cifras de CI es [316d5bd · 52081608447](https://github.com/agustinc08/Galilei/actions/runs/52081608447). Los cambios posteriores a ese corte se identifican en el documento 17. El SHA del commit que incluye estos archivos sólo se conoce después de guardarlos. La verificación de la última ejecución, su SHA exacto, el estado del clon y los tiempos finales se entregan en el acta de cierre externa al commit y se pueden confrontar con [Actions de esta rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification).

## Indicadores del corte

```text
AUDIT_DURATION_MINUTES=213.58
AUDIT_DURATION_REQUIREMENT=PASS
ARCHITECTURE_REVIEW=PASS
CODE_QUALITY=PARTIAL
SECURITY_CERTIFICATION=PARTIAL
P0_FOUND=0
P0_FIXED=0
P0_OPEN=0
P1_FOUND=11
P1_FIXED=9
P1_OPEN=2
P2_FOUND=44
P2_FIXED=43
P2_OPEN=1
P3_FOUND=15
P3_FIXED=14
P3_OPEN=1
HTTP_INVENTORY_TOTAL=335
HTTP_INVENTORY_MATCH=YES
HTTP_REAL_COVERAGE=335/335 (100%)
HTTP_POSITIVE_COVERAGE=334/335 (99.70%)
HTTP_VALIDATION_COVERAGE=288/288 (100%)
HTTP_UNMAPPED_OPERATIONS=0
UNEXPECTED_HTTP_500=0
HTTP_CERTIFICATION=FAIL
ACL_PROTECTED_OPERATIONS=301
ACL_DENIAL_COVERAGE=301/301 (100%)
ACL_AUTHENTICATED_DENIALS=282/301
ACL_EXCLUDED_ROLE_PAIRS=793/793
ACL_ALLOWED_ROLE_PAIRS=1012/1013
ACL_AUTHORIZED_OPERATIONS=300/301
ACL_MATRIX_CERTIFICATION=FAIL
JUDICIAL_WORKFLOW_CERTIFICATION=PARTIAL
DOCUMENT_UPLOAD_CERTIFICATION=PASS
FOLDER_MANAGEMENT_CERTIFICATION=PASS
OCR_CERTIFICATION=PARTIAL
SEARCH_CERTIFICATION=PARTIAL
FRONTEND_CERTIFICATION=PARTIAL
STORAGE_BEFORE=778596403 B
STORAGE_AFTER=782470736 B
STORAGE_SAVINGS=0 B
STORAGE_OPTIMIZATION=PARTIAL
POSTGRESQL_CERTIFICATION=PARTIAL
OPENSEARCH_CERTIFICATION=PASS
BACKEND_TESTS=PARTIAL
FRONTEND_TESTS=PASS
REAL_INTEGRATION_TESTS=PARTIAL
REAL_E2E_TESTS=PASS
DEPENDENCY_AUDIT=PASS
FULL_BACKUP_RESTORE_TEST=PASS
SAFE_ROLLBACK_TEST=BLOCKED
PERFORMANCE_CERTIFICATION=PARTIAL
SERVER_SIZING_COMPLETED=PASS
CAPACITY_500_USERS=NOT_CERTIFIED
RETENTION_CERTIFICATION=BLOCKED
HISTORICAL_CORPUS_PARITY=BLOCKED
INSTITUTIONAL_ACCEPTANCE=BLOCKED
GITHUB_CI=FAIL
FINAL_COMMIT_SHA=NOT_CERTIFIED
WORKTREE_CLEAN=NOT_CERTIFIED
OFFICE_UNTOUCHED=YES
PRODUCTION_UNTOUCHED=YES
MAIN_UNCHANGED=YES
DEV_UNCHANGED=YES
DEPLOYMENTS_EXECUTED=0
MAINTENANCE_READINESS=BLOCKED
OPEN_BETA_READINESS=BLOCKED
```

**Cómo leerlos.** PASS se circunscribe a lo ejecutado en el entorno sintético. El inventario y los totales se contrastaron contra el artefacto de ese SHA. Se exige al menos un caso de validación por operación con entrada vinculada. No se afirma cobertura combinatoria del dominio de cada parámetro. Las denegaciones incluyen la comprobación sin sesión. Se contabilizan por separado la denegación autenticada y los pares de rol, con el universo actualizado de seis roles. Una fila sin 2xx mantiene el criterio obligatorio en FAIL aun cuando el 409 sea el comportamiento previsto. El estado del código y el de la decisión de conservación son independientes.

## Pruebas que respaldan la decisión

En 316d5bd aprobaron seis de siete trabajos. Pasaron los builds, lint, typecheck y la instalación con lock congelado, 855 pruebas Jest de backend, la prueba de orden de compilación y los bindings nativos de SQLite 3.52.0 en los dos sistemas. El cliente informó 11 y 57 pruebas de Node, 17 casos del mapeador PDF, 29 pruebas de investigación, 25 de flujos privados y 58 de interfaz simulada. Las dos auditorías de dependencias no informaron vulnerabilidades conocidas en ese corte.

Pasaron 53 casos de integración, ocho de HTTP controlado y nueve del adaptador con una comparación histórica omitida. La suite de fuentes incluyó la interrupción al crear una ejecución y el reintento. Los 74 casos de Chromium con servicios reales terminaron con éxito. Hubo 3.030 intentos de contrato sin errores de aserción. Las 119 observaciones de Playwright elevaron el total de la aplicación completa a 3.149. Se separaron 201 casos de módulo con PostgreSQL y otros 52 controlados.

La restauración y el reinicio de OpenSearch se completaron. La API terminó al interrumpir la base y no se pudo confirmar el último paso de rollback. Se mantiene el resultado de rollback de la corrida anterior como antecedente. La repetición independiente del gate sobre el artefacto descargado falló por un permiso y un éxito ausentes. No se atribuye esa repetición al CI. Las matrices versionadas de HTTP, ACL, roles, navegación, tiempos e índices identifican su ejecución de origen, f674c3d. El acta externa incluye las matrices del último SHA.

Quedaron pendientes de la repetición de CI los casos G10, G68, G69 y G70. El diagnóstico de cierre contempla tres cortes consecutivos de la copia de TEST, un proceso de lectura durante cada corte y una verificación visual adicional del PDF. No se considera acreditada una recuperación sistemática por una sola corrida satisfactoria.

En las unidades del servidor se omiten diez pruebas. Seis pruebas de PostgreSQL se habilitan en la ejecución de integración, con validación adicional de búsqueda por campos, operadores y filtros. Las otras cuatro dependen del fixture histórico, tres de `legacy-sqlite-search.adapter.spec.ts` y la comparación con PostgreSQL de `postgres-jurisprudencia-search.adapter.spec.ts`. No se obtuvo ni inventó ese corpus. El smoke de SQLite con datos generados prueba el motor y sus bindings. No reproduce la aceptación histórica.

Las pruebas con datos estáticos, HTTP de módulo limitado, HTTP completo y navegador real no se han sumado como si fueran pruebas distintas de cada operación. Windows y Linux repiten parte de la misma batería. El CI no alcanza PASS si falla una fase o se omite indebidamente un trabajo. Se amplió el límite total del job aislado de integración de 25 a 35 minutos para absorber más escalones de medición y recuperación. No se eliminaron pruebas ni se ampliaron los límites de latencia, cuotas o vigencia de sesión para completar la curva.

## Evidencia conservada

- [Inventario HTTP](matriz-http.csv), [ACL](matriz-acl.csv), [módulos](modulos.csv), [fuentes](archivos.csv), [pantallas](pantallas.csv) y [navegación](visual.csv).
- [Espacio](almacenamiento.csv), [proyección](proyeccion.csv), [resultados de rendimiento](rendimiento.csv), [tablas](tablas.csv), [índices](indices.csv), [dependencias](dependencias.csv) y [licencias declaradas](licencias.csv).
- En Actions, `galilei-http-contract-inventory` contiene los casos de cada operación. `galilei-measurements` contiene capturas y medidas de TEST. `galilei-visual-qa` aporta controles con simulación. Sus respectivos periodos de retención se consultan en la ejecución. Los dumps, credenciales y colecciones de prueba no se incorporan a la rama.
- Las pruebas institucionales, la vigencia del plan de conservación, los objetivos de continuidad y la capacidad sostenida con 500 usuarios no pueden inferirse de este ensayo.

## Condición para reabrir la certificación

Solicitar al responsable documental y al dueño del producto una resolución sobre el contrato de eliminación de archivos. Mantener el bloqueo preventivo actual hasta esa decisión. Tras una definición compatible con custodia, implementar y probar el contrato aprobado sin omitir la fila de la matriz, verificar reversibilidad y volver a ejecutar los siete trabajos en la candidata. La integración de ramas y cualquier despliegue requieren autorizaciones que no forman parte de la auditoría.
