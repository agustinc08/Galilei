# 18 · Certificación y resumen de pruebas

**Resultado de la candidata · BLOCKED.** El requisito de autorización efectiva y respuesta 2xx sigue abierto en DELETE /api/archivos/{id}. [Decisión y consecuencias](01-AUDITORIA-EJECUTIVA.md). No se ejecutó integración a otra rama. No hay autorización para una beta ni para desplegar.

Esta copia versionada es el corte de evidencia del **2026-12-27 08:15:21 UTC**. La base de las cifras de CI es [020c5d6 · 52076233283](https://github.com/agustinc08/Galilei/actions/runs/52076233283). Los cambios posteriores a ese corte se identifican en el documento 17. El SHA del commit que incluye estos archivos sólo se conoce después de guardarlos. La verificación de la última ejecución, su SHA exacto, el estado del clon y los tiempos finales se entregan en el acta de cierre externa al commit y se pueden confrontar con [Actions de esta rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification).

## Indicadores del corte

```text
AUDIT_DURATION_MINUTES=159.83
AUDIT_DURATION_REQUIREMENT=PARTIAL
ARCHITECTURE_REVIEW=PASS
CODE_QUALITY=PARTIAL
SECURITY_CERTIFICATION=PARTIAL
P0_FOUND=0
P0_FIXED=0
P0_OPEN=0
P1_FOUND=10
P1_FIXED=9
P1_OPEN=1
P2_FOUND=37
P2_FIXED=35
P2_OPEN=2
P3_FOUND=11
P3_FIXED=10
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
STORAGE_AFTER=782089902 B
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
SAFE_ROLLBACK_TEST=PARTIAL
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

En 020c5d6 se aprobaron seis de siete trabajos. El instalador usó el lock congelado. Compilaron backend y cliente y pasaron typecheck y ESLint. La validación del servidor informó 839 pruebas Jest aprobadas y una del orden de compilación. El cliente informó 10 y 55 casos de Node, 29 de investigación, 25 de flujos privados y 58 de UX simulada. En Windows y Linux funcionó SQLite 3.52.0 precompilado y desde fuente. La auditoría de producción y del árbol completo devolvieron cero vulnerabilidades conocidas en ese corte.

En el job de servicios se observaron 53 casos de integración, 8 de HTTP controlado y 9 del adaptador, uno de paridad histórica omitido. Pasaron 74/74 pruebas del conjunto de Chromium, que también incluye llamadas directas con su cliente HTTP. Las 3.031 solicitudes del ejecutor de contratos no registraron fallos de aserción. Se restauró la base en un clúster independiente. Se verificó el índice de búsqueda después de reiniciar el nodo.

Se observó una caída de la API al interrumpir la copia de PostgreSQL, tras las comprobaciones iniciales de rollback. Por eso falló el paso de integración y no se ejecutó el paso final de cobertura del workflow. La repetición local del control sobre el artefacto falló por el borrado de PDF. Se mantienen esas dos causas separadas. El dato de crecimiento en almacenamiento usa el corte previo al commit de informes, que incluye el trabajo ya preparado. Los cuatro hallazgos clasificados como abiertos al corte tienen correcciones implementadas en espera de su regresión remota. En el anexo de cierre se actualiza su estado.

En las unidades del servidor se omiten diez pruebas. Seis pruebas de PostgreSQL se habilitan en la ejecución de integración, con validación adicional de búsqueda por campos, operadores y filtros. Las otras cuatro dependen del fixture histórico, tres de `legacy-sqlite-search.adapter.spec.ts` y la comparación con PostgreSQL de `postgres-jurisprudencia-search.adapter.spec.ts`. No se obtuvo ni inventó ese corpus. El smoke de SQLite con datos generados prueba el motor y sus bindings. No reproduce la aceptación histórica.

Las pruebas con datos estáticos, HTTP de módulo limitado, HTTP completo y navegador real no se han sumado como si fueran pruebas distintas de cada operación. Windows y Linux repiten parte de la misma batería. El CI no alcanza PASS si falla una fase o se omite indebidamente un trabajo. Se amplió el límite total del job aislado de integración de 25 a 35 minutos para absorber más escalones de medición y recuperación. No se eliminaron pruebas ni se ampliaron los límites de latencia, cuotas o vigencia de sesión para completar la curva.

## Evidencia conservada

- [Inventario HTTP](matriz-http.csv), [ACL](matriz-acl.csv), [módulos](modulos.csv), [fuentes](archivos.csv), [pantallas](pantallas.csv) y [navegación](visual.csv).
- [Espacio](almacenamiento.csv), [proyección](proyeccion.csv), [resultados de rendimiento](rendimiento.csv), [tablas](tablas.csv), [índices](indices.csv), [dependencias](dependencias.csv) y [licencias declaradas](licencias.csv).
- En Actions, `galilei-http-contract-inventory` contiene los casos de cada operación. `galilei-measurements` contiene capturas y medidas de TEST. `galilei-visual-qa` aporta controles con simulación. Sus respectivos periodos de retención se consultan en la ejecución. Los dumps, credenciales y colecciones de prueba no se incorporan a la rama.
- Las pruebas institucionales, la vigencia del plan de conservación, los objetivos de continuidad y la capacidad sostenida con 500 usuarios no pueden inferirse de este ensayo.

## Condición para reabrir la certificación

Solicitar al responsable documental y al dueño del producto una resolución sobre el contrato de eliminación de archivos. Mantener el bloqueo preventivo actual hasta esa decisión. Tras una definición compatible con custodia, implementar y probar el contrato aprobado sin omitir la fila de la matriz, verificar reversibilidad y volver a ejecutar los siete trabajos en la candidata. La integración de ramas y cualquier despliegue requieren autorizaciones que no forman parte de la auditoría.
