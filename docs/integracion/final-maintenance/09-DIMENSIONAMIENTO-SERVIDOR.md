# Dimensionamiento para la siguiente prueba

El punto de partida para una Sala de 10 a 30 personas es un servidor dedicado de 12 núcleos y 64 GiB ECC, dos procesos de API, PostgreSQL y OpenSearch con 8 GiB para la JVM, dos procesos OCR acotados por CPU y respaldo externo recuperable. Una sola máquina sigue siendo un punto de fallo. Si se requiere continuidad ante avería física hay que separar y replicar los servicios y ensayar la conmutación.

## Evidencia y margen

- Runner Linux efímero de [52123113528](https://github.com/agustinc08/Galilei/actions/runs/52123113528), 4 CPU virtuales AMD EPYC 9V45 y 16.760.320.000 bytes de RAM. Los servicios compartían esa máquina TEST. La prueba de escalones fue independiente del fallo posterior de certificación en ese job.
- Hasta 250 peticiones simultáneas en ráfaga con sesiones distintas, p95 de 521,37 ms, 1.000 operaciones en 2,129 s en ese escalón. El pool llegó a 10 ocupadas y 9 en espera. El escalón siguiente se detuvo antes de emitir tráfico para preservar la sesión. En los otros tres ensayos se llegó a 200 o 250. La base anterior llegó a 300 en otra ejecución. Ver [08](08-RENDIMIENTO-Y-ESTABILIDAD.md) para la duración y los perfiles.
- La búsqueda directa sobre 100.000 registros sintéticos con paralelismo 25 tuvo p95 de 31,47 ms en ese ensayo. Un recorrido HTTP incluye más trabajo que consultar un índice caliente. La tasa aislada de reconocimiento de [04](04-OCR-CORPUS-VALIDACION.md) incluye páginas nativas y rechazos. Medir el trabajo pendiente en páginas, edad y tiempo por tipo de documento antes de agregar procesos.
- El pool y la ventana de sesión fueron límites relevantes antes de agotar la RAM. Separar ingestión y búsqueda interactiva, limitar hilos por worker y observar espera y CPU antes de ampliar el pool. Reservar conexiones para administración y migración, sumando el máximo de todas las instancias y sus colas. La coordinación de fuentes depende de PostgreSQL y de que los lectores vean el mismo contenido. Evitar coexistencia de escáneres viejos y nuevos.

## Propuesta de ensayo, sin orden de compra

Las parejas indican núcleos y GiB de RAM por nodo. Capacidades útiles agregadas en TiB tras redundancia de discos. Las cifras se mantienen prudentes respecto a la [proyección anterior](../auditoria-integral/14-DIMENSIONAMIENTO-SERVIDOR.md). El nuevo OCR local sigue utilizando CPU. No requiere GPU ni servicio externo.

|Población|API y base|Búsqueda y heap por JVM|OCR|NVMe rápido / documentos / respaldo|
|---|---|---|---|---|
|Una Sala|Compartidos en 12/64, dos procesos Node|Local, 8 GiB|2 procesos limitados|1 / 1 / 3|
|Varias Salas, 100 a 200 cuentas|2 API de 4/16 y 2 PG de 8/32 con réplica|3 de 4/16, 8 GiB|1 de 8/16, hasta 4 procesos|4 / 6 / 10|
|500 cuentas registradas|2 API de 8/32, 2 PG de 12/64, réplica y conmutación a ensayar|3 de 8/32, 16 GiB|2 de 8/32, hasta 4 procesos por nodo|8 / 20 / 28|

El supuesto para 500 cuentas es 650 documentos diarios, 16 páginas de media y cinco años de 250 días hábiles. Es un horizonte de cálculo, sin aplicar caducidad a ningún PDF. Agregar el fondo previo, medir muestras representativas, reservar espacio para WAL, reconstrucción paralela de índices, versiones, temporales y restauración. Contar las copias lógicas y los bytes físicos por separado. Conservar backups independientes, cifrados, con restauración verificada y acceso limitado. Estimar de nuevo con la distribución real de tamaños, altas, retención y RPO/RTO aprobados.

`CAPACITY_500_USERS=NOT_CERTIFIED`. Registrar cuentas, tener 500 sesiones vigentes y sostener 500 usuarios operando son tres ensayos distintos. Para subir de escala hace falta un laboratorio dedicado con generadores separados, documentos y mezcla de acciones representativos, nuevos inicios de sesión ordinarios y pruebas de varias horas con fallos. Repetir con un nodo menos antes de comprometer niveles de servicio. No extrapolar la ráfaga ni el ensayo de 30 minutos.
