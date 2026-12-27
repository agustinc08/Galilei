# 18 · Certificación y resumen de pruebas

**Resultado de la candidata · BLOCKED.** El requisito de autorización efectiva y respuesta 2xx sigue abierto en DELETE /api/archivos/{id}. [Decisión y consecuencias](01-AUDITORIA-EJECUTIVA.md). No se ejecutó integración a otra rama. No hay autorización para una beta ni para desplegar.

Esta copia versionada es el corte de evidencia del **2026-12-27 08:39:40 UTC**. La base de las cifras de CI es [f674c3d · 52078981647](https://github.com/agustinc08/Galilei/actions/runs/52078981647). Los cambios posteriores a ese corte se identifican en el documento 17. El SHA del commit que incluye estos archivos sólo se conoce después de guardarlos. La verificación de la última ejecución, su SHA exacto, el estado del clon y los tiempos finales se entregan en el acta de cierre externa al commit y se pueden confrontar con [Actions de esta rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification).

## Indicadores del corte

```text
AUDIT_DURATION_MINUTES=184.15
AUDIT_DURATION_REQUIREMENT=PASS
ARCHITECTURE_REVIEW=PASS
CODE_QUALITY=PARTIAL
SECURITY_CERTIFICATION=PARTIAL
P0_FOUND=0
P0_FIXED=0
P0_OPEN=0
P1_FOUND=10
P1_FIXED=10
P1_OPEN=0
P2_FOUND=43
P2_FIXED=37
P2_OPEN=6
P3_FOUND=14
P3_FIXED=11
P3_OPEN=3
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
STORAGE_AFTER=782342694 B
STORAGE_SAVINGS=0 B
STORAGE_OPTIMIZATION=PARTIAL
POSTGRESQL_CERTIFICATION=PASS
OPENSEARCH_CERTIFICATION=PASS
BACKEND_TESTS=PARTIAL
FRONTEND_TESTS=PASS
REAL_INTEGRATION_TESTS=PASS
REAL_E2E_TESTS=PASS
DEPENDENCY_AUDIT=PASS
FULL_BACKUP_RESTORE_TEST=PASS
SAFE_ROLLBACK_TEST=PASS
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

En f674c3d se aprobaron cinco de siete trabajos. El instalador usó el lock congelado. Compilaron backend y cliente y pasaron typecheck y ESLint. La validación del servidor informó 845 pruebas Jest aprobadas. El cliente informó 11 y 56 casos de Node, 29 de investigación, 25 de flujos privados y 56 de 58 de UX simulada. El estado FRONTEND_TESTS indica el conjunto de pruebas unitarias. Los dos fallos del navegador simulado motivaron la corrección 2bf5b08. Permanecen en el resultado global de ese SHA. En Windows y Linux funcionó SQLite 3.52.0 precompilado y desde fuente. La auditoría de producción y del árbol completo devolvieron cero vulnerabilidades conocidas en ese corte.

En el job de servicios se observaron 53 casos de integración, 8 de HTTP controlado y 9 del adaptador, uno de paridad histórica omitido. Pasaron 74/74 pruebas del conjunto de Chromium, que también incluye llamadas directas con su cliente HTTP. Las 3.032 solicitudes del ejecutor de contratos no registraron fallos de aserción. Se restauró la base en un clúster independiente, se verificó el índice después de reiniciar el nodo y se ensayó la interrupción de PostgreSQL y la API.

El ajuste de etiquetas del lector, la detección de texto en el PDF, la cita y las correcciones del diálogo y del escáner se incorporaron después de esa corrida. Los pendientes de regresión se identifican en 17. Las cifras de espacio local usan bfec352. El acta externa al commit vuelve a contrastar los siete trabajos y los resultados de estas correcciones.

En las unidades del servidor se omiten diez pruebas. Seis pruebas de PostgreSQL se habilitan en la ejecución de integración, con validación adicional de búsqueda por campos, operadores y filtros. Las otras cuatro dependen del fixture histórico, tres de `legacy-sqlite-search.adapter.spec.ts` y la comparación con PostgreSQL de `postgres-jurisprudencia-search.adapter.spec.ts`. No se obtuvo ni inventó ese corpus. El smoke de SQLite con datos generados prueba el motor y sus bindings. No reproduce la aceptación histórica.

Las pruebas con datos estáticos, HTTP de módulo limitado, HTTP completo y navegador real no se han sumado como si fueran pruebas distintas de cada operación. Windows y Linux repiten parte de la misma batería. El CI no alcanza PASS si falla una fase o se omite indebidamente un trabajo. Se amplió el límite total del job aislado de integración de 25 a 35 minutos para absorber más escalones de medición y recuperación. No se eliminaron pruebas ni se ampliaron los límites de latencia, cuotas o vigencia de sesión para completar la curva.

## Evidencia conservada

- [Inventario HTTP](matriz-http.csv), [ACL](matriz-acl.csv), [módulos](modulos.csv), [fuentes](archivos.csv), [pantallas](pantallas.csv) y [navegación](visual.csv).
- [Espacio](almacenamiento.csv), [proyección](proyeccion.csv), [resultados de rendimiento](rendimiento.csv), [tablas](tablas.csv), [índices](indices.csv), [dependencias](dependencias.csv) y [licencias declaradas](licencias.csv).
- En Actions, `galilei-http-contract-inventory` contiene los casos de cada operación. `galilei-measurements` contiene capturas y medidas de TEST. `galilei-visual-qa` aporta controles con simulación. Sus respectivos periodos de retención se consultan en la ejecución. Los dumps, credenciales y colecciones de prueba no se incorporan a la rama.
- Las pruebas institucionales, la vigencia del plan de conservación, los objetivos de continuidad y la capacidad sostenida con 500 usuarios no pueden inferirse de este ensayo.

## Condición para reabrir la certificación

Solicitar al responsable documental y al dueño del producto una resolución sobre el contrato de eliminación de archivos. Mantener el bloqueo preventivo actual hasta esa decisión. Tras una definición compatible con custodia, implementar y probar el contrato aprobado sin omitir la fila de la matriz, verificar reversibilidad y volver a ejecutar los siete trabajos en la candidata. La integración de ramas y cualquier despliegue requieren autorizaciones que no forman parte de la auditoría.
