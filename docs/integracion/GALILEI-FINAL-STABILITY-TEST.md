# Galilei — estabilización y certificación TEST

La nueva ejecución conserva las suites de regresión e incorpora evidencia de los módulos Nest de prueba y de un recorrido real de Institutos jurídicos. [Certificación HTTP y ACL](GALILEI-HTTP-ACL-FINAL-CERTIFICATION.md)

## Cuatro parches sobre la base certificada `1f06a53`

La corrida de referencia `51359747348` aprobó cinco trabajos. Sus p95 para 5.000 y 10.000 documentos fueron 59,0 y 140,5 ms, con 30 y 10 muestras respectivamente. La nueva corrida conserva los cinco trabajos, agrega Windows y Linux para SQLite y ejecuta backup y rollback contra `1f06a5305174ae680c18caf7fb6b84478c03ee7c` en TEST.

Los nuevos casos se identifican en Playwright y en el inventario HTTP del mismo SHA. La prueba de OCR Corpus publica la línea `HOSTED_CORPUS_OCR`. Los jobs nativos registran por separado `NATIVE_SQLITE` en los modos `prebuilt` y `source`. Para atribuir métricas y resultados a la candidata, consultar el SHA exacto del job aislado. [CI de referencia](https://github.com/agustinc08/Galilei/actions/runs/51359747348), [CI de certificación](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification)

La corrida diagnóstica `51368238051` de `d70262834161c87b3ee6713bcc5f0bef86150c03` ejecutó nueve recorridos reales y observó 16 de las 335 operaciones inventariadas en el reporte HTTP. Restauró el fixture en cuatro segundos en un segundo clúster PostgreSQL y verificó API y frontend en la candidata y en la referencia de rollback. El p95 fue 45,2 ms con 5.000 documentos (30 muestras) y 115,8 ms con 10.000 (10 muestras), con conteos exactos. La corrida falló en el extractor SQLite y en el valor de timeout de un fixture Corpus, rechazado por el mínimo de 1.000 ms de PostgreSQL. El fixture corregido usa ese mínimo y un proceso de renderización controlado que mantiene la identificación de Poppler. El reintento usa Poppler y Tesseract nativos. [Corrida diagnóstica](https://github.com/agustinc08/Galilei/actions/runs/51368238051), [log de integración](https://github.com/agustinc08/Galilei/actions/runs/51368238051/job/158705999250)

## Cierre de mantenimiento

El SHA funcional definitivo `f1807690932b4ee69c7de7da3cadc81acb211e44` aprobó los cinco trabajos. Pasaron 779 pruebas backend ordinarias, 64 pruebas frontend, 52 integraciones en 14 suites, nueve casos del adaptador PostgreSQL, cinco Playwright reales y 110 casos con API simulada, incluidos los 57 de la matriz visual ampliada. El navegador confirmó el canvas visible y con contenido en la secuencia OCR de páginas 1, 2, 1, 7 y 1 tras recargar. La restauración del fixture tomó cuatro segundos y ambos builds recuperados aprobaron su comprobación de sesión y uso. [CI definitivo](https://github.com/agustinc08/Galilei/actions/runs/51358374960), [inventario HTTP](https://github.com/agustinc08/Galilei/actions/runs/51358374960/artifacts/17673957450), [evidencia visual](https://github.com/agustinc08/Galilei/actions/runs/51358374960/artifacts/17672842982)

| Documentos | Muestras | p95 de partida (ms) | p50 definitivo (ms) | p95 definitivo (ms) | p99 definitivo (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 10 | 8,0 | 6,9 | 10,7 | 10,7 |
| 500 | 10 | 8,9 | 8,5 | 9,7 | 9,7 |
| 1.000 | 30 | 11,5 | 11,5 | 13,1 | 13,7 |
| 5.000 | 30 | 32,6 | 40,5 | 43,0 | 43,4 |
| 10.000 | 10 | 95,1 | 93,1 | 94,7 | 94,7 |

Los totales fueron exactos para los cinco tamaños. El pool de búsqueda tenía una o dos conexiones ociosas y cero en espera al tomar las muestras. CPU y RSS describen el proceso Node de prueba. Las mediciones entre corridas variaron y la topología y la carga institucional permanecen fuera de este ensayo. [Rendimiento en el SHA definitivo](https://github.com/agustinc08/Galilei/actions/runs/51358374960/job/158671934106)

El sprint de mantenimiento parte de `2a5c8545adaef8dc8620f2d1aefb99ce266a0f46`. Corrige permisos concurrentes de membresía y escrituras tardías de OCR, añade un escenario real de revocación en Juzgado, genera el inventario HTTP de Nest y ensaya restauración en un segundo clúster PostgreSQL con la referencia y la candidata. La simulación de retención cubre corte UTC, exclusiones y rollback sin política de borrado activa. [CI de partida](https://github.com/agustinc08/Galilei/actions/runs/51345226827), [certificación y gates](GALILEI-MAINTENANCE-CERTIFICATION.md)

La corrida intermedia de `5be6d46f1e5b38c868f1135364da172ec043d620` aprobó PostgreSQL, V4 y OCR reales. El trabajo de validación backend detectó que un wrapper de prueba perdía el tipo del procesador por usar `bind`. El wrapper se corrigió y la validación backend aprobó en `9fb847eb6eccab8a2e1ba2dadb99a3843f486df8`. Con el lockfile actualizado, la corrida local Windows con tareas simultáneas agotó el tiempo del setup SQLite de 614 inserciones autocommit. La suite dirigida aprobó 10/10. El fixture ahora confirma la carga en una sola transacción y conservó sus diez casos. [Corrida intermedia](https://github.com/agustinc08/Galilei/actions/runs/51348389149), [corrida posterior](https://github.com/agustinc08/Galilei/actions/runs/51350164856)

El corte `9fb847e` ejecutó 51 pruebas en 14 suites de integración y las nueve del adaptador PostgreSQL en el trabajo aislado. El inventario registró 335 operaciones en 33 archivos de controladores con correspondencia en OpenAPI. La restauración se detuvo ante el guard de puerto de Suite 9 y el navegador aprobó 4/5 por un selector desktop usado con el menú cerrado en móvil. Se adaptó el ensayo a la conexión TEST permitida y el flujo de login ahora abre y cierra el menú móvil. [Log de integración y navegador](https://github.com/agustinc08/Galilei/actions/runs/51350164856/job/158643492492)

| Documentos | Muestras | p50 de partida (ms) | p95 de partida (ms) | p50 `9fb847e` (ms) | p95 `9fb847e` (ms) | p99 `9fb847e` (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 10 | 5,3 | 8,0 | 12,0 | 15,1 | 15,1 |
| 500 | 10 | 8,0 | 8,9 | 16,3 | 18,2 | 18,2 |
| 1.000 | 30 | 10,7 | 11,5 | 21,2 | 22,1 | 22,9 |
| 5.000 | 30 | 30,6 | 32,6 | 69,3 | 75,4 | 80,3 |
| 10.000 | 10 | 82,6 | 95,1 | 153,9 | 189,0 | 189,0 |

Ambas corridas conservaron los conteos exactos en el término común. La segunda también registró de 212 a 787 ms de CPU del proceso de prueba y un RSS de 385 a 718 MiB. El pool capturado tras cada grupo quedó con una o dos conexiones ociosas y sin espera. El costo del plan de 5.000 documentos fue 131.281,54 con ambas configuraciones de JIT. El p95 del SQL también aumentó en los cinco tamaños, de 2,96–64,75 ms a 6,16–105,28 ms. El diff no cambia el algoritmo de búsqueda de esa medición. Queda comparar repeticiones en hardware controlado y medir el consumo de cada servicio. [Benchmark de partida](https://github.com/agustinc08/Galilei/actions/runs/51345226827/job/158626444141), [benchmark de `9fb847e`](https://github.com/agustinc08/Galilei/actions/runs/51350164856/job/158643492492)

El SHA `7a87f8c62a32947bd33142ba6e03f53e1f4fd8ae` aprobó la integración real, los cinco Playwright reales y la recuperación completa. El PostgreSQL independiente restauró el fixture en cinco segundos. Chromium verificó el login y Mis documentos sobre la referencia y la candidata, y ambas comprobaron los mismos datos restaurados. Los p95 de ese ensayo, de 100 a 10.000 documentos, fueron 13,7, 16,3, 18,5, 59,2 y 121,9 ms. La ampliación visual simulada obtuvo 22/57. Las fallas públicas compartían una respuesta sintética de sesión incorrecta. También se detectó un panel de facetas vacío y una comprobación de fechas que empezaba antes de cargar el nuevo resultado. [Integración y recuperación](https://github.com/agustinc08/Galilei/actions/runs/51351898178/job/158649401516), [regresión visual](https://github.com/agustinc08/Galilei/actions/runs/51351898178/job/158649401585)

El corte `84c82547c2d0319ce4b02aaf645b40ec6cd306a1` elevó la suite visual a 56/57. El único fallo restante llenaba el autocompletado inmediatamente después de que cambiara la URL. La prueba ahora sincroniza la siguiente entrada con la respuesta de búsqueda de la selección anterior y conserva las aserciones sobre navegación, Unicode y resultados vacíos. [Corrida de `84c8254`](https://github.com/agustinc08/Galilei/actions/runs/51354060165), [capturas y resultados visuales](https://github.com/agustinc08/Galilei/actions/runs/51354060165/artifacts/17670868580)

Ese SHA funcional aprobó 52 pruebas en las 14 suites de integración, nueve del adaptador PostgreSQL, cinco Playwright reales y ambos navegadores del rollback. La regresión de usuarios verificó protección del rol de sistema, un administrador global activo tras cambios concurrentes y un solo registro de auditoría. Los 64 casos frontend ordinarios y 29 de investigación aprobaron. En el benchmark los conteos volvieron a ser exactos, sin espera observada en el pool de búsqueda. [Validación del frontend](https://github.com/agustinc08/Galilei/actions/runs/51354060165/job/158656861306), [validación real y benchmark](https://github.com/agustinc08/Galilei/actions/runs/51354060165/job/158656861278)

| Documentos | Muestras | p50 funcional (ms) | p95 funcional (ms) | p99 funcional (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 10 | 7,9 | 9,8 | 9,8 |
| 500 | 10 | 10,6 | 11,4 | 11,4 |
| 1.000 | 30 | 13,5 | 15,2 | 15,4 |
| 5.000 | 30 | 44,5 | 50,3 | 52,3 |
| 10.000 | 10 | 99,5 | 115,8 | 115,8 |

Las mediciones pertenecen al SHA indicado. Los resultados de una corrida posterior deben consultarse en el job aislado de su propio SHA para preservar la comparación. [Corridas TEST de esta rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification)

La repetición `4ecb0a8a5198d13129adf959bb919695be6c16b8` registró p95 de 9,9, 11,5, 13,6, 39,4 y 104,1 ms en los cinco tamaños y cuatro segundos de restore. Pasaron las regresiones de permisos, los cinco recorridos reales y el rollback. El navegador simulado volvió a detectar la misma carrera en una selección anterior del mismo caso. Se añadió la espera de datos a cada transición que vuelve a montar el formulario. [Integración real](https://github.com/agustinc08/Galilei/actions/runs/51355621196/job/158662261696), [repetición visual](https://github.com/agustinc08/Galilei/actions/runs/51355621196/job/158662261724)

El corte `9e12ce74b6c8c4fbeec10de0ce18c3b76513cd9f` aprobó el autocompletado y detectó un fallo al volver atrás en el PDF de revisión OCR. El estado de página lista podía corresponder a un render previo mientras el nuevo canvas todavía estaba oculto. El visor invalida ahora ese estado al cambiar página, escala o coincidencia, y la regresión comprueba el canvas de la página seleccionada. [Regresión visual](https://github.com/agustinc08/Galilei/actions/runs/51357018744/job/158667117865)

### Criterios de interpretación

- La suite PostgreSQL aislada incluye seis casos del adaptador que se omiten en el trabajo backend ordinario. Cuatro pruebas históricas conservan su omisión explícita y requieren el corpus de referencia. [Inventario de pruebas históricas](GALILEI-MAINTENANCE-CERTIFICATION.md#corpus-histórico)
- El benchmark nuevo añade CPU y RSS del proceso Node que ejecuta la prueba y métricas del pool de búsqueda. Las comparaciones usan el término común y los mismos tamaños sintéticos. Las mediciones de un runner describen ese fixture y no acreditan la capacidad de la topología institucional.
- La restauración del segundo PostgreSQL se valida con un `data_directory` propio. Usa el puerto TEST `55435` tras cerrar el clúster efímero de origen. El entorno incluye storage restaurado, alias V4 diferente, verificación de hashes, ACL, recuperación OCR y arranque de referencia y candidata. El ensayo es sintético.
- Los resultados que siguen corresponden a cortes históricos. Las puertas vigentes y sus límites figuran en la [certificación de mantenimiento](GALILEI-MAINTENANCE-CERTIFICATION.md).

## Sprint final de certificación

La base publicada es `b5ee51c4f584362e6035a30ac5cfb157bc37533e`. Su [corrida de CI](https://github.com/agustinc08/Galilei/actions/runs/51334059426) aprobó cinco trabajos y 48 pruebas de las 14 suites de integración con PostgreSQL 16 y OpenSearch V3. La rama de entrega es `feature/galilei-final-stability-certification`. El único workflow activo es Galilei CI, con permisos de lectura y runners hospedados por GitHub. Los ensayos con servicios TEST se ejecutan en la rama de certificación, con datos sintéticos, puertos loopback y directorios efímeros.

El SHA de cierre funcional `b7a88e5696f8e5c695af1ab6040fca822d507ce3` aprobó 5/5 trabajos, 50 pruebas en las 14 suites de integración y seis casos PostgreSQL adicionales. Playwright aprobó 4/4 casos en 30,7 s tras aislar la base, el storage y el alias V4 del navegador. Confirmó carga, búsqueda, snippet, descarga y conversión a Mis documentos, además de sesión y permisos HTTP de los seis roles. La restauración del fixture tardó cuatro segundos con resolución de un segundo y se verificó el arranque HTTP anterior y posterior al rollback. [CI del código entregado](https://github.com/agustinc08/Galilei/actions/runs/51342103234)

El corte `d4e3589a7c04cba049194c728f89daaa59c669f4` aprobó cinco trabajos. Ejecutó 779 pruebas backend ordinarias, 54 pruebas frontend, 50 pruebas de integración en las 14 suites, seis casos PostgreSQL adicionales y tres navegaciones reales. Revocó una ACL con resultados físicamente presentes en V4. La restauración pequeña registró tres segundos con resolución de un segundo, incluido el reprocesamiento del trabajo OCR pendiente. El backend base compilado y el candidato leyeron el mismo PostgreSQL restaurado, el mismo storage y el mismo V4, y comprobaron permisos, colas e integridad. El esquema Prisma y los archivos de migración coincidieron con la base. [CI del corte comprobado](https://github.com/agustinc08/Galilei/actions/runs/51339002012)

El corte `291d487dfc75cebdf8a96f7c65a3768feb1af794` confirmó la recuperación tras terminar un proceso OCR con un lease persistido y volver a procesar el PDF con un worker nuevo. También inició por HTTP las dos versiones del backend sobre el entorno restaurado. La primera ampliación de Playwright obtuvo 3/4. El nuevo documento de Sala no apareció en la ventana del test que compartía la cola con el benchmark de volumen. El runner prepara ahora una base, storage y alias V4 exclusivos para el navegador a partir de la carga sintética inicial. [Registro de la ampliación](https://github.com/agustinc08/Galilei/actions/runs/51340196429/job/158609216200)

| Hallazgo | Prioridad | Cambio y comprobación |
| --- | --- | --- |
| La carrera al ocupar el último cupo OCR podía devolver 429 para un trabajo idéntico ya registrado | P2 | La cola Workspace devuelve el trabajo existente después de tomar el lock y antes de contar cupos. El test reproduce ambas observaciones de la misma solicitud y verifica que se reutilice su identidad. |
| Crear un espacio o gestionar una carpeta con campos ausentes o mal tipados podía provocar 500 | P2 | DTO de Nest para creación y activación de espacios y creación y cambio de nombre de carpetas. El navegador verifica 400 en el backend real y ejercita la creación válida. |
| Dos solicitudes de desactivación podían duplicar el historial de auditoría de un espacio | P2 | Actualización condicionada por estado y evento de auditoría en una transacción. El test lanza dos solicitudes y exige un único evento. |
| El conteo de una búsqueda privada repetía la consulta de candidatos y ACL que ya se usaba para paginar | P2 | PostgreSQL materializa una vez los candidatos autorizados y agrega el total exacto en la misma consulta. Una regresión verifica una página vacía con total exacto. El conteo usa el mismo snapshot que la página. |
| El runner previo certificaba V3 y podía completar Jest con suites omitidas | P2 | El runner construye V4 con `analysis-icu`, verifica el mapping y paridad con PostgreSQL, y activa un único alias de escritura TEST. El reporter de Jest rechaza casos omitidos o pendientes fuera de una lista explícita de pruebas históricas. |

### Alcance funcional

- La comprobación V4 verifica que el documento restringido siga físicamente indexado después de revocar el permiso. El adaptador exige ACL de PostgreSQL y excluye el resultado del total. Las solicitudes directas de metadatos y descarga por rango pierden acceso. Las suites existentes agregan membresías y ámbitos privados, compartidos y personales.
- Playwright usa el frontend compilado, Nest, PostgreSQL y V4. El proxy escucha en loopback y mantiene `/api` en el origen de la aplicación. Las sesiones se prueban con cookie HttpOnly, revocación entre dos contextos y expiración real. Los recorridos de administración y consulta se complementan con comprobaciones HTTP por rol.
- La auditoría de rutas inventarió 33 archivos de controladores y 335 decoradores HTTP. Se revisaron los guards, las rutas públicas, los flujos de archivo y el filtro global de excepciones. La cobertura dinámica incluye estado de sesión, carga y deduplicación autenticada, ACL, almacenamiento, rangos y validaciones de los DTO corregidos. Queda pendiente certificar todas las validaciones y combinaciones de rutas.
- SQLite histórica contiene el universo de referencia de cuatro pruebas opt-in. El runner TEST habilita seis casos PostgreSQL con sentencias y sumarios sintéticos. La paridad histórica requiere autorización para usar el corpus original. Se conserva la suite separada de SQLite con datos sintéticos y se identifica cada caso histórico por título en el reporter.
- La restauración genera un dump PostgreSQL y un archivo del storage de la instancia efímera, verifica SHA-256 de ambos y de cada archivo restaurado, y reconstruye V4 en un alias independiente. El ensayo comprueba una FK, el Juzgado con carpeta restringida, los permisos, el OCR terminado y un trabajo pendiente que el worker procesa al restaurar.
- El ensayo de retención aplica un corte UTC a telemetría sintética dentro de una transacción que se revierte. Comprueba los registros anteriores, iguales y posteriores al corte, y conserva explícitamente las búsquedas guardadas y la auditoría. Los plazos operativos, la política de respaldos y las excepciones de conservación requieren aprobación institucional.

| Datos | Condición para definir la retención operativa |
| --- | --- |
| Telemetría de búsqueda | Elegir la antigüedad máxima y la granularidad de agregados. Mostrar un conteo previo por tipo y período, con exclusión de preservaciones vigentes. |
| Auditoría, búsquedas guardadas y documentos judiciales | Aplicar plazos según finalidad, titular y obligación de conservación. Una regla de telemetría excluye estos registros. |
| Archivos, extracciones y OCR | Respetar las referencias compartidas por hash, revisiones humanas, trabajos pendientes y documentos sujetos a preservación. Verificar las relaciones y el acceso después de cualquier operación autorizada. |
| Backups e índices V4 | Alinear la antigüedad con el objetivo de recuperación. Comprobar restauración y paridad del índice antes de retirar generaciones que estén fuera de la ventana aprobada. |

### Rendimiento

El benchmark base mide el adaptador privado de PostgreSQL en serie, con distribución de términos sintéticos y conteos exactos. A 5.000 documentos los p95 del conteo y de la consulta de página fueron 79,7 ms y 121,0 ms. A 500 documentos los planes de `EXISTS`, `JOIN` e `IN` convergieron en `Hash Join` con recorridos secuenciales, entre 0,68 y 0,69 ms. La CTE de autorización experimental registró 0,76 ms. El cambio se concentra en reutilizar el conjunto autorizado para el conteo y la página. Los ensayos preservan primera y última página, filtro de carpeta, cantidad exacta y ausencia de IDs repetidos. La variante de 10.000 se ejecuta en el runner aislado.

| Documentos | p50 base (ms) | p95 base (ms) | p50 del corte (ms) | p95 del corte (ms) | p99 del corte (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 11,5 | 14,2 | 9,3 | 11,7 | 11,7 |
| 500 | 17,5 | 19,5 | 11,0 | 12,1 | 12,1 |
| 1.000 | 25,3 | 26,2 | 15,7 | 16,3 | 17,1 |
| 5.000 | 207,7 | 214,4 | 129,0 | 140,1 | 183,7 |
| 10.000 | — | — | 184,0 | 204,7 | 204,7 |

La reducción observada del p95 a 5.000 fue del 34,7 % en el cierre funcional. Las dos mediciones anteriores registraron 105,2 y 154,7 ms. A 10.000 documentos las tres mediciones de p95 quedaron entre 161,3 y 230,8 ms. Los totales fueron exactos en los cinco volúmenes. El tiempo de conteo pasó a formar parte de la consulta combinada. Los percentiles altos coinciden en las series de diez muestras por la resolución de ese tamaño de muestra. [Primera medición](https://github.com/agustinc08/Galilei/actions/runs/51339002012/job/158605149173), [repetición](https://github.com/agustinc08/Galilei/actions/runs/51340196429/job/158609216200), [cierre funcional](https://github.com/agustinc08/Galilei/actions/runs/51342103234/job/158615742455)

La repetición del cierre documental encontró un `statement_timeout` intermitente en la consulta de término común de 5.000 documentos. El adaptador de búsqueda Corpus desactiva JIT en sus conexiones interactivas. La configuración global de PostgreSQL y el límite de la consulta se mantienen. El benchmark registra el costo y la decisión de JIT para el plan de la consulta medida con ambas configuraciones. PostgreSQL elige la compilación por costo estimado y su tiempo forma parte del presupuesto de la consulta. [Corrida con timeout](https://github.com/agustinc08/Galilei/actions/runs/51343732624/job/158621339553), [documentación de PostgreSQL 16](https://www.postgresql.org/docs/16/jit-decision.html)

Las mediciones de volumen describen este fixture. La certificación institucional requiere una topología TEST representativa y métricas de latencia, errores, CPU, memoria, conexiones y OpenSearch con 10, 25, 50, 100, 250 y 500 usuarios virtuales. La capacidad permanece en `CAPACITY_NOT_CERTIFIED`. La beta abierta requiere aprobación institucional y aceptación de usuarios.

### Gates del corte comprobado

| Gate | Estado | Evidencia y alcance |
| --- | --- | --- |
| P1_STATUS | PARTIAL | Revocación y cargas verificadas en TEST. Matriz completa de autorización y retención institucional pendientes. |
| P2_STATUS | PARTIAL | Correcciones reproducibles con regresión. Alcance HTTP, OCR y dependencias de herramientas pendientes. |
| REAL_INTEGRATION_TESTS | PASS | 14 suites con 50 pruebas aprobadas. Seis pruebas PostgreSQL adicionales habilitadas con datos sintéticos. |
| REAL_E2E_TESTS | PASS | 4/4 con Playwright, frontend compilado, API, PostgreSQL, proxy y V4 en loopback. |
| ACL_CERTIFICATION | PARTIAL | ACL revocada con resultado V4 desactualizado, metadatos, archivo, Sala, Juzgado y ámbito personal comprobados por las suites. Queda la matriz exhaustiva de roles y superficies. |
| OPENSEARCH_V4_CERTIFICATION | PASS | OpenSearch 2.19.6, plugin ICU, mapping y alias V4, proyección de PostgreSQL y reconstrucción en la restauración. |
| OCR_MULTIWORKER_CERTIFICATION | PARTIAL | OCR nativo en workers concurrentes, escaneado y mixto, copia dañada, timeout del procesador y revisión humana. Falta cubrir todas las transiciones y la renovación periódica de lease bajo carga. |
| QUEUE_RECOVERY | PASS | Reclamación concurrente, recuperación tras terminar el proceso OCR y continuidad del trabajo pendiente después de restaurar. |
| SESSION_SECURITY | PASS | Cookie HttpOnly SameSite Strict, expiración y revocación en sesiones web TEST. |
| HTTP_VALIDATION | PARTIAL | Validaciones incorporadas y casos reales comprobados. Falta la matriz completa de rutas, entradas y saturación. |
| RETENTION_CERTIFICATION | PARTIAL | Simulación sintética con rollback. Pendientes plazos operativos y aceptación institucional. |
| DEPENDENCY_AUDIT | PARTIAL | 0 avisos de producción. 21 altos y cinco moderados en herramientas de desarrollo. |
| FULL_BACKUP_RESTORE_TEST | PASS | PostgreSQL, hashes, storage, V4, ACL, OCR, cola y relaciones con datos sintéticos. |
| SAFE_ROLLBACK_TEST | PASS | Arranque HTTP y pruebas del backend base y candidato sobre el entorno recuperado, con el mismo esquema y migraciones. |
| PERFORMANCE_CERTIFICATION | PARTIAL | p50, p95, p99 y conteos a 10.000 documentos en serie. Pendiente topología institucional y usuarios concurrentes. |
| CAPACITY_500_USERS | CAPACITY_NOT_CERTIFIED | Infraestructura representativa pendiente. |
| GITHUB_CI | PASS | 5/5 en el corte enlazado. |
| TEST_STABILITY_STATUS | PARTIAL | Controles funcionales restantes y riesgos de herramientas registrados. |
| OFFICE_UNTOUCHED | YES | Servicios y datos aislados en runners TEST. |
| PRODUCTION_UNTOUCHED | YES | Operaciones limitadas al checkout de certificación y sus jobs TEST. |
| MAIN_UNCHANGED | YES | `83947656420a9d6f6c3cfb12b353eb7f2c293a28`. |
| DEV_UNCHANGED | YES | `b8cafc47a1fc0129466ad3b4474158477415ccc8`. |
| WORKTREE_CLEAN | YES | Comprobar con `git status --porcelain` en el checkout dedicado. |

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
