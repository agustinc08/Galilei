# 14 · Dimensionamiento y solicitud de infraestructura

**Presupuesto técnico, sujeto a prueba en el hardware elegido.** Para iniciar una Sala solicitaría la opción B con capacidad de ampliar RAM y separar OCR. Para varias Salas arrancaría directamente en C. Comprar toda la capacidad de E por una estimación de 500 cuentas confundiría registro con uso simultáneo. No se autoriza una instalación.

## Datos de partida y cálculo reproducible

La referencia Linux de cuatro CPU lógicas y unos 15,3 GiB de RAM pudo atender ráfagas de 100 cuentas en lecturas pequeñas. A esa concurrencia cayó el caudal y el p95 llegó a 293,51 ms. No ofrece aislamiento entre servicios, redundancia o prueba de jornada. La hoja raster limpia ocupó 122.950 B y su temporal alcanzó 390.838 B. Tener sólo 184 B de texto en esa hoja y unos 232 B Lucene por entrada repetida en V4 favorece demasiado la compresión. El escenario presupuestario aumenta esos tamaños para no dimensionar sobre ese mejor caso.

En [proyeccion.csv](proyeccion.csv) cada fila se calcula desde cero. Se excluyen fondo documental anterior, sistema operativo, dependencias, imágenes y pesos de IA. Sumar el fondo real medido y su conversión antes de comprar. Las cifras son capacidad útil después de RAID, agregada entre nodos, en GiB binarios. Para aprovisionar, dividir los GiB por 1.024 y redondear hacia arriba en TiB, verificando la conversión del fabricante.

|Perfil|Cuentas objetivo|Documentos/día|Páginas/doc|Páginas/día|Logs MiB/día|Workers previstos|Copias activas|
|---|---|---:|---:|---:|---:|---:|---:|
|A Desarrollo|Equipo TEST|10|4|40|25|1|1|
|B Una Sala|10–30|60|12|720|100|2|1|
|C Varias Salas|100–200 registradas|250|14|3.500|250|4|2|
|D Institucional|500 registradas|650|16|10.400|500|8|2|
|E Escala|500 simultáneas, hipótesis independiente|1.500|18|27.000|1.000|16|2|

1. N = documentos/día × 250 jornadas × años. P = N × páginas/doc. En MiB se presupuestan 0,35 × P de originales (aproximadamente tres veces la muestra raster) y 15 % adicional de versiones, sin descontar deduplicación.
2. Derivados OCR 0,01 × P. PostgreSQL 0,0625 × N + 0,015625 × P para metadatos, relaciones e índices propios. Índice de búsqueda 0,025 × P + 0,008 × N. Son supuestos de sensibilidad. En browser la base pequeña completa de 26,5 MB y 729 documentos equivalía a unos 36 kB por documento con gran proporción de TXT. Nunca trasladar esa media directamente a resoluciones largas.
3. Logs = cuota diaria × 365 × años. Se supone acumulación, sin eliminación anual implícita. Temporales = 2.048 MiB por worker + un día de originales + tamaño de una proyección completa para reconstrucción. Si se necesita reconstruir simultáneamente varias réplicas, sumar los espacios respectivos.
4. Datos durables = originales + versiones + OCR + base + logs. Activo = ((durables + índice) × copias activas + temporales) / 0,70. Se conserva 30 % de la capacidad total libre. Backup = durables × 2,3 / 0,70. Presupuesto de dos copias independientes más 30 % para incrementales y WAL. No incluye guardar varias generaciones completas adicionales, snapshots de índices o retención inmutable indefinida. Si la política los exige hay que sumarlos. No impone plazos de expurgo.

|Perfil|1 año activo / backup GiB|3 años activo / backup GiB|5 años activo / backup GiB|Documental / rápido a 5 años GiB|
|---|---:|---:|---:|---:|
|A|22,55 / 43,52|61,90 / 130,55|101,25 / 217,59|28,08 / 73,17|
|B|178,69 / 367,40|523,95 / 1.102,19|869,21 / 1.836,98|505,37 / 363,84|
|C|1.417,51 / 1.507,34|4.226,26 / 4.522,02|7.035,01 / 7.536,70|4.913,33 / 2.121,68|
|D|3.948,78 / 4.189,87|11.790,47 / 12.569,60|19.632,17 / 20.949,34|14.599,61 / 5.032,56|
|E|9.924,71 / 10.519,04|29.656,33 / 31.557,12|49.387,95 / 52.595,19|37.902,83 / 11.485,12|

En D, 812.500 documentos y 13 millones de páginas representan 4.443 GiB de originales sin versiones. Si la página media pesara el doble, sólo en originales y versiones se requerirían otros 14.600 GiB útiles activos incluidas réplica y reserva. Medir PDF nativo, escaneo y anexos por percentiles en un muestreo permitido antes de cerrar presupuesto.

## Qué pediría

Procesadores de servidor x86-64 recientes con RAM ECC y núcleos garantizados. Los tamaños son propuestas de partida para ensayo. Un par n/m representa núcleos y GiB de RAM por máquina. Para todos, Linux LTS homologado, PostgreSQL 16 con parches, OpenSearch compatible con 2.19.6 y analysis-icu validado, [Node 24 LTS](https://nodejs.org/en/about/previous-releases), procesos administrados por servicio y proxy TLS institucional separado de procesos de datos. Las capacidades indicadas son objetivos de compra y no resultados de un benchmark de disco.

|Opción|Aplicación y datos|OpenSearch y heap|OCR por CPU|NVMe / documentos / backup útiles TiB|Red y prueba de disco objetivo|
|---|---|---|---|---|---|
|A mínimo|Una VM aislada 4/16. Una API, PG con 2 GiB de buffers, proxy local de TEST|Compartido, 2 GiB|1 proceso|0,5 / 0,125 / 0,5|1 GbE, 3.000 IOPS sostenidas|
|B recomendado Sala|Servidor 12/64, dos procesos Node, PG con 8 GiB de buffers, proxy TLS y alimentación protegida|Compartido, 8 GiB|2 procesos con límites|1 / 1 / 3|2,5 GbE, 10.000 IOPS|
|C varias Salas|2 API 4/16, 2 PG 8/32 en primario y réplica, proxy redundante|3 nodos 4/16, 8 GiB por JVM|1 máquina 8/16 y 4 procesos|4 / 6 / 10|10 GbE, 20.000 IOPS|
|D institucional|2 API 8/32 ampliables, 2 PG 12/64 con réplica y failover ensayado, dos proxies|3 nodos 8/32, 16 GiB por JVM|2 máquinas 8/32 y 4 procesos cada una|8 / 20 / 28|10 GbE redundante, 40.000 IOPS|
|E escalable|Inicialmente 4 API 8/32, primario, réplica y contingencia PG 16/128, balanceadores redundantes. Medir antes de ampliar|3 nodos 16/64, 24 GiB por JVM, ampliar por shards y heap|4 máquinas 8/32 y 4 procesos cada una|16 / 48 / 72|25 GbE redundante, 80.000 IOPS|

Verificar IOPS agregadas útiles con mezcla de lectura y escritura de 8 KiB, fsync, latencia p95 de datos <5 ms y caudal secuencial de recuperación en TEST. Los objetivos dan margen sobre una medición compartida muy variable. Separar WAL, datos calientes y scratch de OCR si el p95 se degrada. Para D, por ejemplo, recuperar 5 TiB en 8 horas exige más de 182 MiB/s netos sostenidos antes de reindexar. El contrato de almacenamiento debe cubrir el caudal requerido y la integridad de los originales. Validar la semántica del adaptador de archivos con acceso desde varias instancias antes de distribuirlo.

En PG dedicado arrancaría en torno a un cuarto de RAM para shared_buffers según la [guía de PostgreSQL 16](https://www.postgresql.org/docs/16/runtime-config-resource.html), vigilando work_mem multiplicado por consultas, conexiones y workers. Limitar pools sumados por debajo de conexiones disponibles, reservando administración y recuperación. En búsqueda dedicada fijar Xms y Xmx iguales y reservar memoria al sistema y caché según la [guía de OpenSearch](https://docs.opensearch.org/latest/install-and-configure/install-opensearch/index/). El host único comparte ambos presupuestos y tiene un único punto de caída. Separar sólo API y PG aísla bloqueos y caché, pero deja competir búsqueda y OCR. Separar primero OCR ante colas y picos de CPU y separar búsqueda ante presión de heap e I/O. La distribución agrega coordinación, operación de réplicas, control de acceso y límites globales de peticiones entre instancias.

**GPU**. El trayecto medido usa Poppler y Tesseract en CPU. Una GPU no es necesaria para ese OCR. El paralelismo debe limitar hilos por proceso según las [recomendaciones de Tesseract](https://tesseract-ocr.github.io/tessdoc/FAQ.html). Un supuesto conservador de 10 páginas útiles por minuto por worker durante ocho horas da 4.800 páginas por worker y día. Deriva de descontar ampliamente el ensayo corto de hoja limpia, sin incluir revisión humana. Habría que validar colas, páginas complejas y reproceso. Una GPU para inferencia de modelos más grandes sería una decisión aparte según latencia, privacidad y modelo aprobado.

Para A automatizar salud y restauración reproducible. En B añadir alerta externa, copia cifrada fuera del equipo, repuesto y simulacro de recuperación en máquina distinta. Para C–E añadir monitorización de colas, p95, heap, disco, réplicas, retraso WAL y caducidad de certificados, copias fuera del dominio de fallo y conmutación ensayada por trimestre. Ver [recuperación](15-BACKUP-RESTORE-ROLLBACK.md) y [mantenimiento](16-PLAN-MANTENIMIENTO.md). Los objetivos institucionales de RPO/RTO y retención siguen requiriendo aprobación.

## Condición de escalado del escáner de fuentes

Las cantidades de procesos indicadas para OCR, indexado o lectura no se trasladan automáticamente al escáner. El arranque de DocumentSourceService recupera trabajos que encuentra en cola o en curso. En las pruebas hubo un único propietario de esas tareas por base. Antes de operar con varias instancias que ejecuten esa recuperación se necesita asignación exclusiva, renovación de la titularidad, expiración comprobada y un ensayo de relevo entre procesos. Mantener una sola instancia que pueda iniciar y recuperar escaneos hasta probarlo. Las pruebas paralelas de HTTP no acreditan ese relevo.
