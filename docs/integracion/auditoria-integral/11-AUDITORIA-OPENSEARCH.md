# 11 · OpenSearch V4 y calidad de búsqueda

## Proyección y aislamiento

La ejecución [52070040674](https://github.com/agustinc08/Galilei/actions/runs/52070040674) usó OpenSearch 2.19.6 con analysis-icu, un nodo exclusivo de TEST y heap fijo de 768 MiB. El proceso escucha en loopback con el protocolo previsto por el perfil local. La prueba no valida TLS, autenticación de clúster ni tolerancia a pérdida de nodo en una red institucional. Exigir autenticación, filtrado de red, TLS, credenciales por función y seguimiento de accesos antes de evaluar otro entorno.

El servicio crea un destino nuevo con definición estricta SEARCH_INDEX_DEFINITION_V4, versión en _meta, secuencia de frase, tokens léxicos y pipeline de colación para número de sentencia. Se revisó la diferencia entre conservar la cadena de ordenamiento original y normalizar el texto de búsqueda. hosted-search-rebuild.cjs proyecta desde la base, comprueba paridad antes de intercambiar el alias y exige un solo destino V4. Se usa un espacio de nombres distinto en navegador y restauración. Esto no simula el intercambio con escrituras productivas en curso. Las operaciones pendientes y los reintentos de outbox se deben vigilar incluso con el alias en verde. Un fallo reiterado ahora deja un diagnóstico acotado, sin consultas ni documentos.

El índice de medición V4 lleva un UUID aleatorio y queda fuera de esos alias. Se usaron match_phrase y filtro de Sala, request_cache deshabilitada, conteo exacto y ventanas de diez ordenadas por id. El caso partió de texto reconocido de un PDF exclusivamente raster. «MARIA PEÑA» coincidió, «María Pena» no. También pasó el expediente 7426/2026, la frase en orden correcto, su inversión negativa y cero resultados con la otra Sala. Tras actualizar el texto desapareció la coincidencia vieja y al retirar la entrada quedó conteo cero. Es una prueba del filtro, complementada por la autorización y revocación de archivos y resultados en Nest. El índice nunca debe constituir por sí solo la autorización final.

## Latencia y huella

Corte de referencia del mismo run. Cada fila resume 100 solicitudes, cuatro tandas de 25 en paralelo. Se ensayaron también 1, 5 y 10. El artefacto v4.json contiene los 24 grupos y muestras de recursos. Límites internos fijados antes de ejecutar, p95 de índice hasta 1.000 ms, cero errores, conteos completos, heap bajo 90 % y más de 2 GiB libres. Para ampliar a 100.000 se requirió heap bajo 80 % y más de 4 GiB. Se reserva tiempo de respuesta adicional para permisos, API y cliente.

|Documentos|Indexar incremento, ms|Archivos Lucene, B|p50 ms|p95 ms|p99 ms|Máx ms|Solicitudes/s|Heap final|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|1.000|229|317.207|16,08|24,61|24,99|25,93|1.111,91|43 %|
|5.000|863|1.199.158|22,12|26,45|27,15|27,54|972,13|39 %|
|10.000|1.019|2.367.979|34,82|39,83|41,01|41,29|655,61|42 %|
|25.000|2.527|5.849.960|37,72|42,39|43,67|43,80|608,72|49 %|
|50.000|4.018|11.634.730|38,40|42,68|43,16|47,86|579,19|53 %|
|100.000|8.058|23.172.104|47,44|52,25|53,06|53,24|496,39|62 %|

Se suman 16.714 ms de incorporación de lotes de hasta 250 registros con refresh controlado. No es el tiempo de reconstrucción de una instalación con cien mil expedientes. La cifra de almacenamiento corresponde a archivos del índice del shard 0 identificado por UUID en esa etapa. Excluye translog, segmentos posteriores y réplicas. El último corte tenía 84.022.325.248 B libres y 321.175.552 B de RSS del medidor Node. Los contadores acumulativos de CPU e I/O de nodes.stats pueden permanecer iguales entre ráfagas cortas o incorporar actividad anterior. No interpretar delta cero como ausencia de consumo. Se incorporó un segundo muestreo mediante el PID contrastado de la JVM en TEST.

## Límites de relevancia

Las pruebas de volumen usan una estructura corta repetida que favorece la compresión y fuerza muchos aciertos. No miden precisión de ranking, preferencias entre Salas, recuerdo de homónimos, I/O frío, coincidencias entre cuerpos muy largos ni tiempos de red. La suite editorial agrega casos de metadatos, cita y resolución de enlaces. La comprobación del corpus histórico y la pertinencia de un conjunto de consultas calificadas por abogados siguen pendientes. No usar 232 B por documento para presupuestar expedientes.
