# 13 · Rendimiento y duración de la carga

## Método y decisión previa a la corrida

[Referencia 52070040674](https://github.com/agustinc08/Galilei/actions/runs/52070040674), cab486a. En el runner Linux de GitHub, 4 CPU lógicas Intel Xeon 6975P-C y 16.464.273.408 B de RAM detectada. PostgreSQL, OpenSearch y el generador comparten la máquina descartable. No hay tráfico institucional ni latencia WAN. El resultado de la prueba de sesiones no depende de que el resto del job apruebe.

En hosted-user-capacity.cjs se crean cuentas distintas por API con rol JURISPRUDENCIA y membresía EDITOR en la misma Sala. Se verifican login, identidad y sesión única. Los tokens no se exportan. Supertest contra Nest completo, con cookies probadas en otra suite, términos sintéticos, búsqueda simple y avanzada, lista, carpetas, coincidencias, actividad, membresías, metadatos y descarga exacta de un PDF de diez páginas. Las llamadas se turnan por perfil. Una sesión abierta conserva credencial válida. Una persona registrada puede no usarla nunca. Los activos diarios requieren observación por día y no se deducen de una ráfaga. Aquí concurrencia es el máximo de solicitudes HTTP simultáneas originadas por cuentas diferentes. OCR tiene cola y concurrencia independientes.

Se fijó p95 ≤1.000 ms para acciones interactivas locales y máximo <5.000 ms para evitar ocultar bloqueos. Se exige cero HTTP inesperado, pérdida de solicitudes o nuevos deadlocks. Se corta con RAM libre <512 MiB, disco libre <2 GiB o heap de búsqueda ≥90 %. Para pasar de 50 a 100 se requieren 2 GiB de RAM, 4 GiB de disco, heap bajo 80 % y cola observada vacía. Son presupuestos internos de diagnóstico que requieren validación con usuarios. Los percentiles son observaciones ordenadas en el rango ceil(p × n), sin interpolar. El p99 de una muestra de 26 es su máximo.

## Ráfagas reales

|Cuentas|Pico|Solicitudes|p50 ms|p95 ms|p99 ms|Máx ms|Solicitudes/s|Errores|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|1|1|26|5,56|8,72|11,97|11,97|190,51|0|
|5|5|26|11,68|30,36|30,90|30,90|271,04|0|
|10|10|40|26,51|34,70|38,04|38,04|312,64|0|
|25|25|100|51,36|73,05|76,54|77,38|352,98|0|
|50|50|200|73,85|128,18|140,70|140,92|405,01|0|
|100|100|400|160,82|293,51|334,68|336,39|362,58|0|

En el último bloque, p95 de PDF 323,28 ms, consulta simple 286,63, avanzada 271,12 y carpetas 279,38. El caudal cayó entre 50 y 100 a la vez que subió la latencia. No extrapolar linealmente a 500. El bucle de 100 duró 1,103 s. No reproduce cien abogados interactuando simultáneamente en navegadores durante un turno.

## Flujo continuo, recursos y otras acciones

- Sobre 25 sesiones se ofrecieron 20 solicitudes/s en cuatro bloques de 600, p95 de 8,53, 8,46, 8,29 y 7,88 ms. Sobre 50, otras 1.200 a p95 8,50 ms. En estos intervalos el pico real fue sólo una solicitud en vuelo. No se cuentan como ráfagas de 25 o 50. Entre todos los bloques hubo 4.392 solicitudes en 184,029 s medidos, sin errores ni turnos perdidos. El tamaño de muestra no permite descartar fugas en jornadas largas.
- Suma de deltas en esos bloques, aproximadamente 18,20 s de CPU del proceso Node que también genera la carga y 10,28 s del contador de la JVM, sujeto a caché. RSS de Node de 534.278.144 B al cierre del primer bloque a 552.026.112 B al final. El heap usado bajó de 132,6 MB a 102,0 MB en uno de los tramos y terminó en 149,9 MB. El proceso mantiene fixtures adicionales. No hay serie suficiente para afirmar una fuga ni para descartarla. Heap OpenSearch 39 % al final, 21 conexiones PostgreSQL al último corte y hasta 26 en cortes intermedios. No son máximos continuos del pool.
- Se contabilizaron 160.795 operaciones acumuladas del dispositivo informado por OpenSearch durante el conjunto de bloques, unas 874/s, de las cuales 157.958 se imputaron al primer bloque sostenido. La actividad compartida del runner, la escritura diferida y el muestreo impiden considerarlas IOPS propias del motor. La cola Workspace no tenía pendientes en los cortes. Cero segundos de antigüedad con cola vacía no mide el tiempo de espera de un nuevo OCR.
- Lotes TXT de 1, 10, 20, 50, 100 y 500 archivos en 13, 142, 387, 1.467, 6.466 y 21.797 ms. El máximo requirió 25 peticiones, RSS posterior de 531.623.936 B y cotejo de 500 archivos. La variación con respecto a 7.215 ms en [52068115482](https://github.com/agustinc08/Galilei/actions/runs/52068115482) exige cautela al cotizar un tiempo de importación. No son 500 PDF multipágina. OCR, carga editorial, administración, cancelación y recuperación se prueban por separado.
- Los límites de las siguientes etapas se definen en el código antes de lanzarlas. Para cada aumento de 50 sesiones se mantiene otra ventana real de 1.200 lecturas. Se exige margen proyectado de 15 % sobre el presupuesto de p95, RSS de Node ≤1,5 GiB, cola y espera del pool en cero al corte y las reservas anteriores. En c68c9f8 el ensayo se acotó a 250. A partir de 020c5d6 se consideran incrementos de 50 hasta 500 sólo con margen suficiente. También se comprueba la espera máxima del pool tras llegar a 250 y se conserva tiempo de sesión antes de otro tramo. No modificar cuotas de login para inyectar más tráfico. Exigir una campaña separada de 8–24 horas en hardware dedicado con navegadores, escritura, búsquedas no repetidas, OCR y recuperación concurrentes antes de certificar estabilidad de jornada o 500.

[Rendimiento por bloque](rendimiento.csv) incluye el run correspondiente. Los ficheros sessions.json, uploads.json, ocr.json y v4.json permiten revisar las muestras por separado. Un índice aislado con 25 consultas paralelas y una ráfaga de sesiones contra la API responden a preguntas diferentes.

## Ensayo ampliado con sesiones independientes

En [52073871136](https://github.com/agustinc08/Galilei/actions/runs/52073871136) se verificaron 10.392 solicitudes y 371,574 s acumulados de carga medida, sin errores ni omisiones. El trabajo global del runner falló en otro ensayo de citas, registrado por separado. Sesiones y ráfagas en `sessions.json`.

|Cuentas en ráfaga|Solicitudes|p50 ms|p95 ms|p99 ms|Máx ms|Solicitudes/s|Segundos de carga|
|---:|---:|---:|---:|---:|---:|---:|---:|
|100|400|134,74|239,71|255,33|258,42|414,30|0,965|
|150|600|200,94|363,11|389,25|394,59|409,46|1,465|
|200|800|270,55|505,38|571,05|582,23|415,80|1,924|
|250|1.000|327,11|580,01|634,38|649,97|423,62|2,361|

En 250 el pico real fue 250, con cuatro tandas. P95 en descarga PDF 595,37 ms, búsqueda simple 585,76 ms y avanzada 571,51 ms. Hubo 22 conexiones observadas en la base al cierre, máximo de 10 activas y hasta 9 en espera en el pool instrumentado. RSS de Node 565.764.096 B, 13.357.645.824 B libres del host y heap de búsqueda al 65 %. Los contadores de CPU de Node incluyen el generador Supertest. Durante las ventanas medidas se sumaron 38.514 ms de CPU de ese proceso y 5.949 operaciones del dispositivo observado. No son IOPS garantizadas.

De las 10.392 solicitudes, 7.200 se distribuyeron sobre 363,245 s con cadencia objetivo de 20/s y sólo una simultánea en el pico de esas ventanas. El RSS al cerrar la primera de esas ventanas fue 549.519.360 B y la última 565.108.736 B. El aumento coexistió con altas de usuarios, datos y nuevas sesiones. Es insuficiente para establecer una fuga. La cola de OCR observada empezó con tres pendientes, antigüedad de dos segundos, y quedó a cero en las ventanas continuas. Se recomienda medir perfiles que compitan por escritura, carga y OCR antes de fijar un límite de acceso.

## Escalón posterior

El [ensayo 52076233283](https://github.com/agustinc08/Galilei/actions/runs/52076233283) utilizó cuatro CPU lógicas Intel Xeon 6975P-C y 16.464.273.408 bytes de RAM. [Datos por escalón](rendimiento.csv). Se procesaron 12.792 solicitudes en 434,556 segundos de ventanas medidas. Sin errores. En 250 cuentas el p95 fue 543,38 ms. Se añadieron 1.200 peticiones de cadencia sobre 250 cuentas con pico de una simultánea y 1.200 peticiones de ráfaga con 300 simultáneas y p95 de 595,57 ms. El límite previo a 350 fue la reserva de tiempo de la sesión de 10 minutos. El escalón no se ejecutó. Se mantuvieron el presupuesto de login, la regla de 480 s y la reserva de latencia proyectada de 850 ms. Un resultado de ráfaga no garantiza 300 personas activas durante horas. Los escalones siguientes, en particular 500 concurrentes, siguen sin certificación.

## Variación en otro runner

En [f674c3d](https://github.com/agustinc08/Galilei/actions/runs/52078981647) con modelo AMD EPYC 7763 se registraron 10.392 solicitudes en 373,603 s de ventanas. Cero errores observados. En 150, 200 y 250 sesiones las ráfagas tuvieron p95 de 538,62, 583,60 y 702,26 ms respectivamente. En el último escalón se ejecutaron 1.000 solicitudes, pico 250, diez conexiones activas y un máximo de once peticiones a la espera en el pool. La regla de presión detuvo la progresión antes de 300. Ver [medidas por etapa](rendimiento.csv). El escalón de 300 de otro runner sigue siendo el máximo observado al corte y no constituye capacidad garantizada. Para planificar con prudencia se necesita reproducibilidad con el mismo hardware, mezcla de escrituras, OCR y sesiones de mayor duración.

En [316d5bd](https://github.com/agustinc08/Galilei/actions/runs/52081608447) se repitieron 10.392 solicitudes sin errores en 373,743 s. El último escalón alcanzó 250 sesiones, p95 de 745,24 ms. Se activó la reserva de duración de sesión antes de 300. En las ventanas con cadencia el pico fue de dos peticiones simultáneas. El fallo posterior ocurrió al detener la base en la prueba independiente de recuperación.
