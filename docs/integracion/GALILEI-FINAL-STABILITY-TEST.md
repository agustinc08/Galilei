# Galilei — estabilización y certificación TEST

## Continuación del cierre

Base publicada `2887f45aca6fca4ed86e3fe9283e6cee4813e3db`, CI #56. Los bloques siguientes preservan la evidencia original. Esta continuación cambia los siguientes contratos.

- La importación de carpetas consulta la concurrencia y el presupuesto de bytes del servidor. Las respuestas 429 y 503 con `Retry-After` permiten hasta dos reintentos acotados. Cancelar detiene el envío de nuevos archivos y la espera para reintentar. Las solicitudes ya admitidas pueden terminar y sus resultados se preservan.
- La sesión web usa una cookie HttpOnly y SameSite Strict. El navegador web y su API deben compartir origen, también cuando hay proxy. HTTPS activa la marca Secure, obligatoria en runtime de producción. La comprobación de Fetch Metadata protege las operaciones mutantes autenticadas por cookie. Los consumidores de la API conservan Bearer. El usuario que tenga una sesión web anterior debe volver a ingresar. Cerrar sesión mantiene la semántica de revocar todas las sesiones. Cierre sólo de un dispositivo requeriría identificadores revocables por sesión y un contrato adicional.
- Corpus público y privado usa streaming por rangos. Los fallos con archivo nombrado por SHA-256 verifican ese hash. Los fallos heredados sin hash en su ruta conservan el streaming sin verificación de hash hasta que exista un inventario autorizado. Storage conserva publicación sin sobrescritura. Un filesystem que rechaza enlaces duros produce error controlado y conserva los destinos existentes.
- El panel de estadísticas explica que los textos de consultas y sugerencias quedan fuera por privacidad. Los totales y filtros siguen disponibles.
- La auditoría de producción devuelve cero avisos. Los avisos del árbol completo y su exposición se conservan en [la auditoría individual](GALILEI-FINAL-STABILITY-DEPENDENCIES.md).
- El gate hospedado utiliza PostgreSQL 16 con credenciales sintéticas, OpenSearch 2.19.6, almacenamiento efímero y procesadores OCR nativos. Ejecuta los 14 archivos en procesos separados y registra omisiones. La topología de OpenSearch activada por esta suite es V3. No equivale a certificar el índice V4 institucional.

La capacidad de 500 usuarios concurrentes permanece independiente de una importación de 500 archivos sintéticos. La matriz de rendimiento institucional, los contratos HTTP fuera de las rutas auditadas, la retención operativa y la certificación exhaustiva de concurrencia OCR siguen siendo controles separados.

### Evidencia hospedada

El [ensayo del SHA 07eb678](https://github.com/agustinc08/Galilei/actions/runs/51331668828) confirmó importaciones de 1, 20, 100 y 500 TXT sintéticos por HTTP autenticado con deduplicación, revocación sobre un resultado real de OpenSearch, sesión por cookie con rechazo de operaciones cruzadas, OCR local con Tesseract y un ciclo de restauración PostgreSQL y storage con reconstrucción y comparación del índice V3. El lote de 621 archivos y sus verificaciones de duplicados tardó 7,3 s con archivos de aproximadamente 4 KiB en un runner efímero. La restauración pequeña registró 1 s con resolución de un segundo.

Ese ensayo expuso dos expectativas obsoletas del piloto HTTP, que ahora verifica la denegación del lector en búsqueda avanzada y exige renovar el token después de un cambio de rol. También se cerró el pool que dejaba Jest abierto al terminar la suite de estabilidad. La verificación del commit publicado corresponde a su propia ejecución de CI.

## Evidencia del corte anterior

Estado **PARTIAL**. Base `a75a8c6596d1055599eadb1cf6e55db6930eb3e3` en `feature/open-beta-privacy-search-p1-20261211`. Rama de entrega `feature/galilei-final-stability-certification`. La ejecución base #55 falló en la validación del servidor.

| Hallazgo | Implementación, evidencia y pendientes |
| --- | --- |
| P1-01 | Formato de `workspace-ocr-status.spec.ts` corregido. Typecheck, lint y build local completos. La suite inicial registró 768 aprobadas, 10 omitidas y 10 fallos de preparación SQLite. Su repetición aislada pasó 10/10. |
| P1-02 | La prueba PostgreSQL confirma que revocar un permiso oculta el nombre de carpeta y reduce el conteo de archivos de esa fuente a cero. Falta la matriz de metadatos, archivos, snippets y resultados con OpenSearch independiente. |
| P1-03 | `makeDocumentPersonal` aplica ACL de lectura, rol y membresía efectivos dentro de una transacción serializable. PostgreSQL verifica revocación, admin sin membresía y una única conversión concurrente. Queda examinar el resto de las operaciones con la misma profundidad. |
| P1-04 | Se conserva el manejo de resultados parciales y denegaciones de la base. Queda verificar con fuentes reales aisladas, incluidos reintentos y previews. |
| P1-05 | Carga multipart acotada, por defecto 40 MiB y dos solicitudes activas por proceso. El cliente personal agrupa cargas según el límite predeterminado. Pasó en HTTP el rechazo acumulado y la recuperación. Se conservan los límites de extracción del ZIP. Falta la matriz de cancelación y saturación. |
| P1-06 | Límites acotados por usuario autenticado o IP anónima. El proxy requiere IP explícita. Pasó la regresión de identidades distintas en una IP común. Falta verificar la topología institucional aislada. |
| P1-07 | PostgreSQL aislado y nueva acción `final-stability-postgres-tests` bajo el guard del proyecto. Sin OpenSearch TEST independiente ni matriz completa en CI. |
| P1-08 | Telemetría nueva sin texto libre, con presencia de filtros y valores simples acotados. Se conservan búsquedas guardadas. Los rankings textuales conservan el contrato de respuesta con colección vacía, incluso para eventos históricos. Quedan la retención operativa y la auditoría de otras superficies. |
| P2-01 | Paginación de Mis documentos con orden estable, total, ACL y navegación. PostgreSQL prueba 0, 1, 100, 101 y 501 registros. Falta certificar filtros adicionales y el recorrido con frontend y API reales. |
| P2-02 | Archivos privados de Salas, Juzgados y Mis documentos con streaming Range y verificación SHA-256 asociada a la identidad del archivo. Faltan endpoints de Corpus general y PDF de Fallo y la matriz HTTP real completa. |
| P2-03 | Resumen, actividad y filtros agregados en PostgreSQL, con 5.101 eventos sintéticos. |
| P2-04 | Logout revoca todas las sesiones del usuario y sincroniza el cierre entre pestañas. Cambio o restablecimiento de contraseña, rol y estado invalidan la versión. La migración aditiva obliga a renovar tokens anteriores. Continúa Bearer en localStorage, con riesgo residual ante XSS. Login y revocación se probaron con JWT real. |
| P2-05 | Árbol con conteos y ACL heredadas agrupados. PostgreSQL verificó el resultado del árbol restringido. Falta medir antes y después. |
| P2-06 | DTO de conversión y compartición, paginación personal y eventos cliente validados. Falta el inventario completo de controladores. |
| P2-07 | Ambos workers limitan heartbeat y escrituras al intento reclamado. Falta certificar escenarios multiworker con OCR real. |
| P2-08 | Archivos temporales únicos, publicación atómica, deduplicación e integridad. Regresiones de concurrencia, corrupción y rangos. El filesystem debe admitir enlaces duros. |
| P2-09 | Vite, es-toolkit y terser actualizados. Auditoría de producción con 0 críticas, 0 altas y 4 moderadas en glob, minimatch y semver. Persisten avisos en tooling de desarrollo, incluidas dependencias de Prisma y SQLite. |
| P2-10 | Evaluación de listados compartida por usuario, concurrencia acotada y watermark protegido de resultados atrasados. Falta exactitud y rendimiento con OpenSearch real. |

## Evidencia de certificación

- Node 24.20.0 y pnpm 12.15.0. Prisma generate y validate pasaron. Se aplicaron 42 migraciones desde cero y después `20261223120000_user_session_version` en TEST. La nueva migración también pasó sobre una segunda base restaurada.
- Integración PostgreSQL 4/4 con usuarios sintéticos. El test normal excluye 14 archivos de integración, incluida la nueva suite. Los 13 anteriores cubren Corpus y curación, paquetes, importación, fuentes, extracción, OCR humano, Sprint 10, golden de búsqueda, Workspace, borrado, ACL personal y workflow de sentencias.
- Backend dirigido 29/29. Frontend previo 53/53 y prueba nueva de lotes aprobada. Playwright de investigación con API simulada obtuvo 27/29 y ambos fallos pasaron en la repetición dirigida. La espera del fixture de novedades ahora está sincronizada con la respuesta de la prueba.
- Backup y restore TEST. El respaldo base restauró 42 migraciones y 198 restricciones en 110,4 s. En un drill separado coincidieron checksum, registro, relación y hash del PDF sintético restaurado en 9,5 s. Se verificó que la FK rechazara una referencia inválida. Falta reconstrucción del índice.
- El equipo comparte hardware con Office. La capacidad de 500 usuarios queda sin certificar.
- Para repetir PostgreSQL usar un clúster TEST vacío e independiente en el loopback 55435 y comprobar su ruta de datos. Preparar el archivo sintético en la ruta permitida de Suite 9 del clon dedicado y ejecutar las acciones `prisma-migrate-deploy` y `final-stability-postgres-tests` del guard. Activar `BJC_SPRINT9_PAGE_AWARE_ALLOW_ISOLATED_DATABASE=true`, configurar `BJC_SPRINT9_PAGE_AWARE_DATABASE=galilei_page_aware_suite9_fresh`, `BJC_DEPLOYMENT_ENV=development` y usar `BJC_DEV_DB_GUARD_ENV_FILE` para el archivo de ese clon.

| Gate | Estado |
| --- | --- |
| P1_STATUS / P2_STATUS | PARTIAL |
| BACKEND_TESTS | Suite completa inicial con timeout; repetición SQLite y regresiones dirigidas PASS |
| FRONTEND_TESTS | PASS local |
| INTEGRATION_TESTS | PARTIAL, PostgreSQL 4/4 |
| E2E_TESTS | PARTIAL, Playwright simulado y login HTTP real en PostgreSQL |
| ACL_CERTIFICATION | PARTIAL |
| DEPENDENCY_AUDIT | PARTIAL |
| BACKUP_RESTORE_TEST | PASS en PostgreSQL y blob sintético; índice pendiente |
| CAPACITY_500_USERS | CAPACITY_NOT_CERTIFIED |
| GITHUB_CI | Consultar ejecución del SHA publicado |
| OFFICE_UNTOUCHED | YES para servicios, código y datos del despliegue |
| PRODUCTION_UNTOUCHED | YES |
| MAIN_UNCHANGED / DEV_UNCHANGED | YES |
| TEST_STABILITY_STATUS | PARTIAL |
