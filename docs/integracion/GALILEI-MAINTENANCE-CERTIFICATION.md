# Certificación técnica de Galilei

El cierre HTTP y ACL consolida evidencia de Supertest y Playwright y valida la cobertura exigida después de guardar el inventario. [Matriz y gates](GALILEI-HTTP-ACL-FINAL-CERTIFICATION.md)

## Candidata y alcance

- Repositorio `agustinc08/Galilei`. Publicación limitada a `feature/galilei-final-stability-certification` desde el clon de certificación `~/Desktop/Galilei-certificacion`.
- Base de partida `2a5c8545adaef8dc8620f2d1aefb99ce266a0f46`. Tenía 28 commits propios respecto de `dev`, sin commits de `dev` pendientes de incorporar. La comparación con `dev` abarcaba 85 archivos. [CI de partida](https://github.com/agustinc08/Galilei/actions/runs/51345226827)
- SHA funcional definitivo `f1807690932b4ee69c7de7da3cadc81acb211e44`. Cinco trabajos aprobados, con worktree limpio y coincidencia del SHA local y remoto. [CI del SHA funcional](https://github.com/agustinc08/Galilei/actions/runs/51358374960)
- Referencias protegidas `main` en `83947656420a9d6f6c3cfb12b353eb7f2c293a28` y `dev` en `b8cafc47a1fc0129466ad3b4474158477415ccc8`.
- `Galilei CI` es el único workflow activo. Los cinco trabajos usan runners hospedados por GitHub y permiso `contents: read`. El trabajo real exige un push a esta rama. PostgreSQL, OpenSearch, API y proxy escuchan en loopback, con credenciales descartables y rutas bajo el directorio temporal del runner. El workflow conserva el inventario de rutas y capturas con datos sintéticos.

La referencia de recuperación es el SHA de partida. La candidata funcional, la corrida y las pruebas de este corte se registran en [estabilización TEST](GALILEI-FINAL-STABILITY-TEST.md). Para identificar la revisión de entrega que contiene este informe, usar `git log -1 --format=%H -- docs/integracion/GALILEI-MAINTENANCE-CERTIFICATION.md` en esta rama y consultar la corrida asociada a ese SHA. La decisión de uso institucional está documentada en [preparación institucional](GALILEI-INSTITUTIONAL-READINESS.md).

## Hallazgos y correcciones

### Parche 1 — ACL

La revisión estática del traslado de documentos personales encontró que las comprobaciones de membresía, propietario y carpeta precedían a la transacción. El traslado y su auditoría ahora comparten una sola transacción serializable con las comprobaciones. Un cambio concurrente se comunica con el mismo contrato de conflicto usado en el traslado inverso.

| Caso | Rol y membresía | Recurso y operación | Esperado | Prueba |
| --- | --- | --- | --- | --- |
| `ACL-personal-*`, `ACL-collections-*`, `ACL-saved-*` | Seis roles globales | Listar carpetas personales, colecciones y búsquedas guardadas | 200 para carpetas y colecciones. Para búsquedas guardadas 200 con ADMIN, OPERADOR y JURISPRUDENCIA, 403 con los demás. | Matriz real de roles |
| `ACL-collection-*`, `ACL-saved-*` | OPERADOR propietario y sesion JURISPRUDENCIA independiente | Crear, listar, editar y quitar recursos propios. Descargar el ZIP de una colección. | La lista se limita al titular. La exportación del propietario devuelve ZIP. | Ciclo real de investigación privada |
| `ACL-personal-share*`, `ACL-shared-download` | OPERADOR con EDITOR, LECTOR con VIEWER | Mover a Sala, reintentar simultáneamente, descargar y encontrar en la búsqueda del espacio | Un traslado, segundo intento 404 o 409, descarga 200 y un resultado. | Ciclo real de compartición |

Los casos registran el código observado junto a cada `http-contract` en el reporte de Playwright. La matriz previa de Juzgado, revocación, sesión y protección de administradores sigue activa. La cobertura de recursos archivados y de todas las operaciones protegidas continúa por comprobar.

### Parche 2 — HTTP y navegador

El inventario OpenAPI existente incorpora las operaciones ejecutadas que Playwright identifica por método y plantilla. El reporte rechaza identificadores duplicados, operaciones inexistentes o resultados fuera del contrato esperado. Los endpoints sin casos asociados siguen visibles. La ausencia de un caso asociado indica falta de evidencia en el inventario, incluso si otra suite ejercita esa ruta.

| Caso | Contrato | Comprobación |
| --- | --- | --- |
| `HTTP-upload-size` y `HTTP-upload-recovery` | 413 y 201 | Límite de un MiB en el proceso efímero de navegador, seguido de una carga válida |
| `HTTP-download-range-invalid` y `HTTP-download-range` | 416 y 206 | Tamaño total en `Content-Range` y bytes exactos para un rango válido |
| `HTTP-download-quota` | 429 | Cuota TEST de ocho solicitudes y `Retry-After` |
| `HTTP-user-required-fields` y `HTTP-inactive-account-login` | 400 y 401 | Payload ordinario inválido y acceso a una cuenta sintética desactivada |
| `health-http.spec.ts` | 503, 200 y 500 | Fallos controlados vía dependencias de prueba sobre controladores HTTP reales y filtro de excepciones |
| 204 | Sin caso aplicable identificado | Los controladores revisados devuelven su representación o confirmación. Se conserva el contrato vigente. |

Se incorpora administración de usuarios en Chromium móvil con preferencia oscura, foco de diálogo y retorno por Escape, restablecimiento, revocación y deshabilitación vía API real. Alcance restante incluye las pantallas y perfiles todavía ausentes de esta matriz.

### Parche 3 — Corpus OCR

La brecha era de verificación del worker Corpus. La suite aislada conserva el ensayo Workspace y encola fixtures Corpus con el encolador real. Comprueba el heartbeat con el reloj de PostgreSQL, la competencia, la interrupción de un proceso hijo, la recuperación por otra instancia y la integridad de una revisión humana. La finalización tardía se prueba reteniendo el procesamiento nativo terminado hasta que se haya vencido y recuperado el lease. La misma suite comprueba timeout nativo con presupuesto sólo del trabajo sintético, reintento, cancelación por reemplazo de extracción y SHA-256 del archivo original.

El respaldo y rollback usan como referencia anterior el SHA aprobado `1f06a5305174ae680c18caf7fb6b84478c03ee7c`. Los tiempos de lease y heartbeat de la aplicación quedan registrados tal como se usan en producción.

| Prioridad | Hallazgo | Corrección y regresión |
| --- | --- | --- |
| P0 | La revisión acotada carece de hallazgos confirmados | La cobertura que falta está indicada en la tabla de gates. |
| P1 | Un intento OCR vencido aún podía renovar su lease o guardar resultados antes de la recuperación | Los dos workers verifican propietario, intento y vencimiento con el reloj de PostgreSQL. La escritura comprueba el lease tras tomar el lock de la fila. El ensayo Workspace renueva un lease real, lo vence, descarta la finalización tardía y recupera con un segundo worker. |
| P1 | Dos cambios simultáneos de integrantes podían dejar una dependencia sin administrador | Se serializan los cambios sobre la dependencia y se revalida el permiso. Auditoría y cambio se confirman en la misma transacción. La prueba lanza dos solicitudes y verifica un administrador activo y un único evento de cambio. |
| P1 | Cambios simultáneos de cuentas podían dejar el sistema sin administrador. Los roles de sistema admitían cambios de nombre incompatibles con los guards. | Se serializan las ediciones de rol y activación, se confirma la auditoría en la misma transacción y se protegen los seis nombres de sistema. La regresión usa cuentas sintéticas, verifica un administrador activo y confirma el rechazo HTTP de cambios de identidad al rol. |
| P2 | Campos inválidos de miembros, permisos de carpetas y movimientos carecían de una validación uniforme | DTO explícitos, validación de límites y regresiones HTTP. Se conserva el recorte de páginas altas válidas para clientes existentes. |
| P2 | La simulación de retención no exponía una vista previa reutilizable ni exclusiones de preservación | Filtro por corte UTC, tipos admitidos, titulares y exclusiones explícitas. La prueba comprueba el límite, los conteos, el segundo intento, integridad y rollback. |
| P2 | Cuatro avisos moderados en dependencias auxiliares de patrones | Se actualizaron referencias de `glob` y `minimatch`. El riesgo residual de `tar` se registra por separado. |
| P2 | La búsqueda mostraba un panel de filtros sin opciones y la UI de sesión aceptaba una respuesta incompleta como usuario | Se omite el panel vacío y se valida la identidad antes de iniciar sesión en el cliente. El simulador de navegación pública responde 401 en `/auth/me`, igual que la API cuando falta sesión. |
| P2 | El visor PDF podía anunciar lista una página de OCR mientras se redibujaba | El estado listo corresponde a la página, al ancho y a la coincidencia del render vigente. El ensayo de navegador valida la visibilidad y el contenido del canvas específico. |
| P3 | Ampliar pruebas visuales de accesibilidad, estado de carga, tema oscuro y resoluciones | Completar catálogo visual por ruta y rol, con teclado, foco y tamaño reducido. |
| P3 | El selector de dependencias usa más espacio vertical que las demás pantallas a 390 px | Revisar la separación entre el encabezado y el selector dentro del layout móvil. |
| P3 | Mejorar diagnóstico de latencia y capacidad | Agregar series de larga duración y métricas por servicio cuando exista el entorno dedicado. |

## Cobertura funcional

| Módulo | Evidencia | Pendiente |
| --- | --- | --- |
| Login y usuarios | Cookie HttpOnly, expiración, logout entre contextos, sesión revocada tras cambio de rol y restricciones de administración. | Ampliar recorridos visuales de administración, restablecimiento, deshabilitación y errores intermedios. |
| Roles y permisos globales | `ADMIN`, `OPERADOR`, `LECTOR`, `REVISOR`, `JURISPRUDENCIA` y `DIGESTO` sobre login, `/auth/me`, listado de espacios, usuarios y búsqueda avanzada. | Matriz de las demás operaciones por rol. |
| Salas, Juzgados, espacios y carpetas | Alta, carga, listado, búsqueda, conversión, miembros concurrentes, ACL heredada y revocación en Juzgado. Permisos de ámbito cubiertos en integración. | Todas las transiciones por rol de dependencia, archivos archivados, cruzamiento de espacios y auditoría visual completa. |
| Mis documentos y compartidos | Paginación con más de 500 documentos, propietario ajeno, conversión única, búsqueda y descarga. | Matriz cruzada de propietario, receptor, grupo, roles y rutas de exportación. |
| Corpus, OCR y revisión humana | Fixtures nativos escaneados e híbridos, resultados por página, revisión y curación en integración. Pruebas de cola, recuperación y búsquedas con ACL vigente. | Contención prolongada y backpressure con topología representativa. Observación multiworker nativa concentrada en Workspace. |
| Buscador simple y avanzado, Jurisprudencia, Sentencias y Sumarios | Adaptadores y workflow de sentencias con fixtures, exactitud de totales, publicación, paginación y regresiones de búsqueda. | Corpus histórico y recorridos reales exhaustivos por perfil. |
| Institutos jurídicos y Digesto | Cobertura existente de unidades y frontend con datos sintéticos, más identidad real para rol `DIGESTO`. | Recorridos reales de navegación, edición, exportación y revisión visual por rol. |
| Colecciones, búsquedas guardadas y estadísticas | Regresiones existentes, protección de búsquedas guardadas durante retención y agregación de 5.101 eventos. | Auditoría visual completa y acciones reales de todos los perfiles. |
| Visores, archivos y descargas | Descarga por rango, texto extraído en móvil, acceso al mismo documento después de revocar y regresiones de navegación. | Equivalencia de todos los tipos de fichero y exportaciones en los perfiles restantes. |

La matriz global y la de dependencia representan permisos independientes. En el Juzgado se usaron dos miembros `VIEWER`, uno con acceso heredado a la carpeta restringida. Tras revocar ese permiso, búsqueda, metadatos, coincidencias y descarga quedaron denegados para la misma identidad. El frontend dejó de mostrar el texto al recargar. La integración Workspace ejercita escritura con rol de dependencia y protección del último administrador. El inventario HTTP se genera desde decoradores y se cruza con el OpenAPI servido en TEST. Los DTO y los códigos declarados sirven para planificar casos. La ejecución de rutas y códigos se acredita con pruebas específicas.

### Matriz ejecutada de roles globales

Cada celda muestra estado esperado y estado obtenido en el caso `the real API enforces global permissions for all six roles`. Todas las cuentas comprobaron su identidad mediante `GET /api/auth/me` después del login real.

| Rol global | `GET /api/workspaces/mine` | `GET /api/usuarios` | `GET /api/busqueda/avanzada` |
| --- | --- | --- | --- |
| `ADMIN` | 200 / 200 | 200 / 200 | 403 / 403 |
| `OPERADOR` | 200 / 200 | 403 / 403 | 403 / 403 |
| `LECTOR` | 200 / 200 | 403 / 403 | 403 / 403 |
| `REVISOR` | 200 / 200 | 403 / 403 | 403 / 403 |
| `JURISPRUDENCIA` | 200 / 200 | 403 / 403 | 200 / 200 |
| `DIGESTO` | 200 / 200 | 403 / 403 | 403 / 403 |
| Sin sesión | 401 / 401 | — | — |

| Rol y recurso | Operación | Resultado esperado y observado | Prueba |
| --- | --- | --- | --- |
| `OPERADOR` después de cambio de rol | Consultar `/auth/me` con la sesión anterior | 401 / 401. El login posterior devuelve `REVISOR`. | `final-stability.real.e2e.spec.ts` |
| `LECTOR` con `VIEWER` y permiso heredado | Buscar y abrir archivo restringido de un Juzgado | Un resultado y descarga parcial 206 mientras el permiso está activo. | `final-stability.real.e2e.spec.ts` |
| `REVISOR` con `VIEWER` sin permiso de carpeta | Consultar metadatos del mismo archivo restringido | 404 / 404. | `final-stability.real.e2e.spec.ts` |
| `LECTOR` con `VIEWER` después de revocación | Buscar y consultar metadatos, coincidencias, archivo y URL del visor | Búsqueda 200 con cero resultados. Lecturas directas 404 y texto ausente al recargar. | `final-stability.real.e2e.spec.ts` |
| `LECTOR` con `EDITOR` después de revocación | Convertir el documento restringido a Mis documentos | Denegado al revocar. Tras devolver acceso, dos conversiones concurrentes preservan una sola copia. | `final-stability.integration.spec.ts` |
| `ADMIN` de dependencia | Cambiar dos membresías administrativas simultáneamente | Se preserva un administrador activo y se registra un solo evento de membresía. | `final-stability.integration.spec.ts` |
| `ADMIN` global | Editar un rol de sistema y cambiar dos cuentas administradoras simultáneamente | Renombrar o eliminar el rol de sistema devuelve 409. Se preserva un administrador global activo y se registra un solo evento del cambio observado. | `final-stability.integration.spec.ts` |

### Evidencia HTTP

El inventario cruzó 335 operaciones de 33 archivos de controladores con las 335 operaciones reflejadas por Nest en TEST. Incluye método, ruta, controlador, DTO, permisos por decorador, guards declarados y códigos documentados. Las pruebas en vivo ejercitan 200, 201, 206, 400, 401, 403, 404 y 409 en las rutas ampliadas. Las regresiones existentes incluyen límites de carga, rangos, cupos y el filtro de excepciones. Queda pendiente materializar por endpoint la matriz de 204, 413, 416, 429, 500 y 503, y las combinaciones de parámetros y tipos de payload todavía sin prueba real. [Inventario generado](https://github.com/agustinc08/Galilei/actions/runs/51351898178/artifacts/17672065243)

## Corpus histórico

| Suite | Nombre exacto | Dataset y resultado esperado |
| --- | --- | --- |
| `legacy-sqlite-search.adapter.spec.ts` | `reproduces all legacy SQLite counts recorded as measured in the benchmark` | SQLite histórica indicada por `SEARCH_SPIKE_SQLITE_PATH`. Reproduce los casos medidos en `benchmark-busqueda.json`. |
| `legacy-sqlite-search.adapter.spec.ts` | `separates total matches from the paged result window` | SQLite histórica. BJC-001 devuelve 2.708, con primera página de 300. |
| `legacy-sqlite-search.adapter.spec.ts` | `binds literal input instead of treating it as SQL or a LIKE pattern` | SQLite histórica. La entrada literal del fixture devuelve cero coincidencias. |
| `postgres-jurisprudencia-search.adapter.spec.ts` | `reproduces the legacy SQLite BJC-001 count on the same complete table universe when the historical reference DB is configured` | SQLite histórica y copia PostgreSQL del mismo universo completo. Habilitar `SEARCH_POSTGRES_TEST=1` con el proyecto aislado autorizado. El total esperado en ambos motores es 2.708. |

Las diez omisiones del trabajo backend incluyen seis casos que se ejecutan en el trabajo aislado PostgreSQL con datos sintéticos. Los cuatro anteriores requieren corpus de referencia. La suite SQLite sintética cubre paginación, filtros, publicación y consultas literales, y las nueve pruebas PostgreSQL del trabajo aislado incluyen seis casos optativos y tres del adaptador. El reporter falla si se agrega una omisión fuera de la lista permitida. El corpus histórico requiere autorización y procesamiento en un entorno institucional separado de GitHub Actions.

## Matriz de los cuatro parches

Base de recuperación `1f06a5305174ae680c18caf7fb6b84478c03ee7c`. El SHA certificado de la entrega se identifica con el commit de publicación y la corrida que coincide con su `headSha`. La tabla anterior y la evidencia histórica describen la base y los casos preexistentes. [Corridas de la rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification)

| Gate | Estado y evidencia |
| --- | --- |
| `PATCH_1_ACL`, `ACL_CERTIFICATION`, `SECURITY_REGRESSIONS` | Cobertura parcial. Se amplía la matriz de roles, propiedad, compartición y exportación. Faltan combinaciones por recurso, operación y estado, en particular archivado. |
| `PATCH_2_HTTP_FUNCTIONAL_VISUAL`, `HTTP_VALIDATION`, `VISUAL_TESTS`, `FUNCTIONAL_REGRESSIONS` | Cobertura parcial. El inventario distingue rutas observadas y añade los casos HTTP y visuales indicados arriba. Quedan pantallas y combinaciones sin prueba real. |
| `PATCH_3_OCR_CORPUS`, `OCR_CORPUS_MULTIWORKER`, `OCR_LEASE_RENEWAL`, `OCR_STALE_WRITE_PROTECTION`, `QUEUE_RECOVERY` | Ejecución verificable en el log del job aislado con marcador `HOSTED_CORPUS_OCR`. Sólo fixtures sintéticos en este ensayo. |
| `OCR_WORKSPACE_MULTIWORKER`, `OCR_MULTIWORKER_CERTIFICATION` | La prueba de Workspace se ejecuta en el mismo job. El alcance es TEST. |
| `PATCH_4_TAR_NATIVE_DEPENDENCIES`, `NATIVE_WINDOWS_CERTIFICATION`, `NATIVE_LINUX_CERTIFICATION` | La matriz remota registra `NATIVE_SQLITE` para binario precompilado y compilado desde fuentes. [Cadena y auditoría](GALILEI-FINAL-STABILITY-DEPENDENCIES.md) |
| `PRODUCTION_DEPENDENCY_AUDIT`, `DEVELOPMENT_DEPENDENCY_AUDIT` | Cero avisos en la auditoría del lockfile nuevo. El job de auditoría verifica ambos árboles. |
| `RESIDUAL_RISK_STATUS` | Las omisiones históricas siguen explícitas. La compatibilidad del salto de compilador se acredita en la matriz nativa. |
| `P0_STATUS`, `P1_STATUS`, `P2_STATUS`, `P1_ACL_OPEN` | Registro acotado a los cuatro parches. Las brechas de cobertura pendientes impiden certificar ausencia total de defectos. |
| `BACKEND_TESTS`, `FRONTEND_TESTS`, `REAL_INTEGRATION_TESTS`, `REAL_E2E_TESTS` | Validación por SHA en CI. La prueba aislada retiene los casos de la base y las omisiones justificadas. |
| `FULL_BACKUP_RESTORE_TEST`, `SAFE_ROLLBACK_TEST`, `PERFORMANCE_REGRESSION` | Log del job aislado, con restore en el segundo clúster, referencia anterior comprobada y percentiles con el número de muestras. |
| `GITHUB_CI` | La corrida de entrega debe acreditar los cinco jobs existentes y los dos nativos en el mismo SHA. |
| `HISTORICAL_CORPUS_PARITY`, `RETENTION_INSTITUTIONAL_APPROVAL`, `INSTITUTIONAL_READINESS` | Pendientes externos. [Preparación institucional](GALILEI-INSTITUTIONAL-READINESS.md) |
| `CAPACITY_500_USERS` | `CAPACITY_NOT_CERTIFIED`. Hay un procedimiento k6 para un entorno representativo. |
| `MAINTENANCE_READINESS`, `TEST_STABILITY_STATUS`, `OPEN_BETA_READINESS` | `CONDITIONAL`, `PARTIAL` y `BLOCKED` por alcance y condiciones institucionales. |
| `OFFICE_UNTOUCHED`, `PRODUCTION_UNTOUCHED`, `NO_DEPLOYMENT_EXECUTED` | Operaciones limitadas al clon dedicado y al corredor efímero de pruebas. |
| `MAIN_UNCHANGED`, `DEV_UNCHANGED`, `WORKTREE_CLEAN` | Se comprueban las dos referencias remotas de partida y el estado del clon al publicar la entrega. |

## Puertas de calidad de la base

| Gate | Estado | Evidencia y límite |
| --- | --- | --- |
| `P0_STATUS` | `NO_CONFIRMED_FINDINGS` | Sin P0 confirmados en los recorridos ejecutados. Alcance restante en ACL, HTTP y pantallas. |
| `P1_STATUS` | `PARTIAL` | Correcciones de lease y membresía con regresión. Cobertura ACL integral pendiente. |
| `P2_STATUS` | `PARTIAL` | Validación, retención y tooling corregidos dentro del alcance probado. Cobertura HTTP y visual incompletas. |
| `P3_INVENTORY` | `DOCUMENTED` | Accesibilidad visual y observabilidad en el inventario anterior. |
| `BACKEND_TESTS` | `PASS` | 779 pruebas backend ordinarias, Prisma, TypeScript, ESLint, build y lista de omisiones versionada. |
| `FRONTEND_TESTS` | `PASS` | 64 pruebas de Node y 29 Playwright de investigación, con TypeScript, ESLint y build. |
| `REAL_INTEGRATION_TESTS` | `PASS` | 52 pruebas en 14 suites, más nueve del adaptador PostgreSQL, en el TEST de PostgreSQL 16, OpenSearch V4 y OCR nativo. |
| `REAL_E2E_TESTS` | `PASS` | Cinco recorridos con frontend compilado, Chromium, backend, cookies, PostgreSQL, storage y V4. |
| `VISUAL_TESTS` | `PARTIAL` | 57/57 de la ampliación visual con API simulada, once resoluciones en rutas públicas, navegación y dependencias, y visor real móvil. Falta el relevamiento de todas las pantallas y roles con servicios reales. [Evidencia visual](https://github.com/agustinc08/Galilei/actions/runs/51358374960/artifacts/17672842982) |
| `ACL_CERTIFICATION` | `PARTIAL` | Seis roles globales en una matriz acotada, escenarios independientes por membresía y revocación. Quedan combinaciones de permiso por recurso y operación. |
| `HTTP_VALIDATION` | `PARTIAL` | Inventario estático cruzado con OpenAPI y pruebas reales de validación, sesión, rol, rangos y límites. Falta matriz completa por ruta y clase de error. |
| `SESSION_SECURITY` | `PASS_TEST_SCOPE` | Cookie del mismo origen, expiración y revocación de sesión en los perfiles ensayados. |
| `OPENSEARCH_V4_CERTIFICATION` | `PASS_TEST_SCOPE` | Reconstrucción y alias V4, paridad de fuentes con PostgreSQL y filtrado ACL sobre candidatos. |
| `OCR_MULTIWORKER_CERTIFICATION` | `PASS_WORKSPACE_TEST_SCOPE` | Dos workers reales, PDFs nativos, heartbeat y descarte de escritura tardía. Falta medición de capacidad y una prueba nativa gemela del worker Corpus. |
| `QUEUE_RECOVERY` | `PASS_TEST_SCOPE` | Interrupción de proceso y nueva reclamación con identidad de archivo preservada. |
| `RETENTION_TECHNICAL_CERTIFICATION` | `PASS_TELEMETRY_TEST_SCOPE` | Vista previa y transacción revertida, corte estricto y exclusiones. Faltan ensayos de políticas sobre las demás categorías de datos. |
| `RETENTION_INSTITUTIONAL_APPROVAL` | `PENDING_EXTERNAL` | Plazos, excepciones, responsables y política de respaldos requieren resolución institucional. |
| `PRODUCTION_DEPENDENCY_AUDIT` | `PASS` | Cero avisos del árbol de producción. |
| `DEVELOPMENT_DEPENDENCY_AUDIT` | `PARTIAL` | 21 altos, 1 moderado, 0 críticos y 0 bajos en `tar`. Falta certificar el salto de versión nativa en Windows y Linux. |
| `RESIDUAL_RISK_STATUS` | `PENDING_ACCEPTANCE` | Herramientas nativas de SQLite. [Auditoría de dependencias](GALILEI-FINAL-STABILITY-DEPENDENCIES.md) |
| `SYNTHETIC_SEARCH_CERTIFICATION` | `PASS_TEST_SCOPE` | PostgreSQL y SQLite con fixtures y V4 con paridad de fuentes. |
| `HISTORICAL_CORPUS_PARITY` | `PENDING_EXTERNAL` | Cuatro casos exigen corpus histórico autorizado. |
| `FULL_BACKUP_RESTORE_TEST` | `PASS_TEST_SCOPE` | Dump, storage, hashes, FK, ACL, cola, OCR y alias V4 en TEST. PostgreSQL restaurado en clúster independiente en cuatro segundos para este fixture. |
| `SAFE_ROLLBACK_TEST` | `PASS_TEST_SCOPE` | Candidata y referencia compiladas contra los datos restaurados. Validación de esquema, API, login y Mis documentos desde Chromium. |
| `PERFORMANCE_CERTIFICATION` | `PARTIAL` | Percentiles, conteos, planes y métricas del cliente en el benchmark sintético. Falta telemetría integrada por servicio y concurrencia representativa. |
| `CAPACITY_500_USERS` | `CAPACITY_NOT_CERTIFIED` | Falta entorno dedicado y representativo. |
| `GITHUB_CI` | `PASS` | Cinco trabajos en `f180769`. La revisión que publica este informe tiene su propia corrida vinculada al commit documental. [CI del SHA funcional](https://github.com/agustinc08/Galilei/actions/runs/51358374960), [corridas de la rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification) |
| `DOCUMENTATION_STATUS` | `COMPLETE_FOR_HANDOFF` | Informe TEST, auditoría de dependencias, runbook y criterios institucionales enlazados. |
| `MAINTENANCE_READINESS` | `CONDITIONAL` | Candidata publicable en la rama autorizada. Los gates técnicos parciales requieren más evidencia para `READY`. |
| `TEST_STABILITY_STATUS` | `PARTIAL` | Las regresiones ensayadas y sus límites se registran por separado. |
| `INSTITUTIONAL_READINESS` | `PENDING_EXTERNAL` | Capacidad, corpus, políticas, validación y aceptación de usuarios. |
| `OPEN_BETA_READINESS` | `BLOCKED` | Requiere los gates institucionales y autorización de apertura. |
| `OFFICE_UNTOUCHED` | `YES` | Trabajo en el clon dedicado y runners efímeros. |
| `PRODUCTION_UNTOUCHED` | `YES` | Las operaciones se limitaron a la candidata TEST. |
| `MAIN_UNCHANGED` | `YES` | SHA protegido registrado al inicio. Verificación remota en el cierre. |
| `DEV_UNCHANGED` | `YES` | SHA protegido registrado al inicio. Verificación remota en el cierre. |
| `NO_DEPLOYMENT_EXECUTED` | `YES` | Workflow de validación, sin jobs de despliegue. |
| `WORKTREE_CLEAN` | `YES` | `git status --porcelain` vacío al verificar el SHA funcional. |

La siguiente ronda técnica debe completar las matrices ACL, HTTP y visual, y certificar el cambio de dependencias nativas. Los ensayos y la recuperación se reproducen con [el runbook](GALILEI-MAINTENANCE.md).
