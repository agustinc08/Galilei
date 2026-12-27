# Rendimiento y estabilidad en TEST

## Qué se midió

La escalera usa sesiones autenticadas independientes y peticiones contra la API real. Alterna búsquedas simple y avanzada, actividad, metadatos, permisos, carpetas, coincidencias y acceso al PDF. Cada escalón de ráfaga envía varias solicitudes por sesión. El pico es el número de operaciones solapadas que registra el generador. Los tramos a ritmo fijo programan una cada 50 ms. Por ejemplo, 1.200 llamadas en aproximadamente un minuto con 200 cuentas y pico 1 miden continuidad a 20 solicitudes/s. No acreditan 200 operadores continuos.

Criterios previos en `hosted-user-capacity.cjs` y `hosted-soak-metrics.cjs`. Los dos ensayos exigen cero errores, p95 de hasta 1.000 ms, máximo inferior a 5.000 ms y ausencia de nuevos interbloqueos. La escalera exige todas las muestras sin turnos perdidos. La progresión comprueba reserva de memoria, disco, heap y cola. Para los escalones altos se reserva tiempo para el cierre de las sesiones originales de 10 minutos y se interrumpe antes de comprometer ese margen. Desde 250 se controla también la presión del pool. El generador no renueva el JWT del ensayo de ráfaga.

|Ejecución|Solicitudes en escalera|Pico máximo|p95 / p99 de la última ráfaga, ms|Duración de la ráfaga|Espera máxima del pool en ese tramo|Detención|
|---|---:|---:|---:|---:|---:|---|
|[52113549222](https://github.com/agustinc08/Galilei/actions/runs/52113549222)|10.392|250|713,69 / 751,81|2,964 s|7|Margen de sesión antes de 300|
|[52116326787](https://github.com/agustinc08/Galilei/actions/runs/52116326787)|10.392|250|682,01 / 789,05|2,833 s|8|Margen de sesión antes de 300|
|[52119635292](https://github.com/agustinc08/Galilei/actions/runs/52119635292)|8.192|200|576,89 / 660,11|2,383 s|6|Margen de sesión antes de 250|
|[52123113528](https://github.com/agustinc08/Galilei/actions/runs/52123113528)|10.392|250|521,37 / 555,47|2,129 s|9|Margen de sesión antes de 300|

Cero errores en las cuatro escaleras. Otras fases de las ejecuciones intermedias fallaron, como consta en [11](11-HALLAZGOS-Y-CORRECCIONES.md) y [15](15-REGISTRO-PROGRESO.md). El p95 de la base en 250 fue 647,13 ms. La variación entre ejecutores impide atribuir una aceleración causal al código. El perfil de 300 sólo se observó en antecedentes. Sin resultados de 500 en esta serie.

## Actividad sostenida

El escenario prolongado usa una segunda pila aislada, 12 identidades (una de administración y once de jurisprudencia), sesiones ordinarias con salida y nuevo ingreso, pausas de lectura de 4 a 7 s, carpetas, listados, consultas, lectura de PDF, edición de una minuta, administración, una carga y un OCR de imagen por minuto con verificación de texto, descarga y hashes. Se observan PostgreSQL, el proceso Node que ejecuta API y generador, el proceso OpenSearch y el directorio temporal cada 10 s. Se comparan cobertura de búsqueda y metadatos al inicio, al primer minuto y al final. Tras cerrar sesiones se mide un minuto de reposo.

Se exigen al menos 90 peticiones por minuto en promedio, ningún timeout, todos los tipos de acción y el tiempo completo. En cada muestra se requiere más de 512 MiB de RAM disponible, más de 2 GiB de disco libre, heap de búsqueda inferior a 90 %, RSS de Node inferior a 1,5 GiB y hasta dos OCR pendientes sin fallos. El p95 al final de cada tipo de búsqueda no puede superar el mayor entre 200 ms y el doble del inicial. El reposo debe dejar a cero los trabajos pendientes y fallidos, esperas de pool, transacciones ociosas, bloqueos y temporales, y completar un OCR por minuto. Frente al minuto cinco se admite una deriva de hasta 96 MiB de heap y 256 MiB de RSS. Se verifican conexiones contra el tamaño configurado del pool. No se fuerza una recolección de basura.

La CPU usa incrementos de tiempo de proceso por tiempo transcurrido, donde 100 % representa un núcleo. No incluye motores externos en la CPU de Node. La demora de disco es el cociente entre milisegundos de E/S y operaciones completadas en cada intervalo del host, no la latencia individual de cada consulta. Las muestras periódicas pueden omitir picos breves. El pico HTTP se mide en el generador durante cada petición.

### Primera serie completa verificable

En [52123113528, validación del servidor](https://github.com/agustinc08/Galilei/actions/runs/52123113528/job/161172347309) el ensayo de 12 actores finalizó en 1.800.008 ms con otros 60.006 ms de reposo. Se ejecutaron 4.269 peticiones, 2,37/s y hasta tres solapadas, sin errores ni esperas vencidas. Los percentiles p50, p95 y p99 fueron 6,15, 10,22 y 61,16 ms. El máximo fue 82,01 ms. No incluye la espera del reconocimiento dentro de la duración del POST que lo encola. El mayor ciclo hasta comprobar el resultado OCR fue 2.044 ms.

|Métrica|Inicio|Tras calentamiento|Máximo muestreado|Fin de actividad|Reposo|
|---|---:|---:|---:|---:|---:|
|RSS Node, MiB|282,98|356,54|380,89|369,69|369,95|
|Heap Node, MiB|102,77|86,15|122,83|86,69|83,83|
|RSS V4, MiB|1.154,94|1.227,92|1.259,77|1.258,00|1.258,07|
|Heap V4, MiB|151,84|267,76|530,79|312,02|351,02|
|Conexiones PostgreSQL|8|10|12|9|7|

AMD EPYC 7763, cuatro CPU virtuales y 15.983,89 MiB. CPU media Node 2,19 % y V4 1,88 % de un núcleo. p95 de la media de E/S por intervalo 0,43 ms sobre 180 muestras. Sin espera observada del pool, interbloqueos, transacciones abandonadas ni temporales al reposar. El heap de Node baja y el RSS permanece por encima del inicial. No hay crecimiento que exceda el criterio en esta ventana. No se demuestra ausencia de fugas de largo plazo ni estabilidad de una jornada completa.

Las búsquedas simple y avanzada pasaron de p95 de 8,46 y 9,21 ms en los cinco minutos iniciales a 5,61 y 6,01 en los cinco finales. Se verificaron 32 contenidos por SHA-256, 30 OCR terminados, 311 descargas y 60 salidas con nuevo ingreso dentro de la medición. PostgreSQL y V4 pasaron de 1 a 4 y a 33 documentos concordantes. Se cotejó además la última edición privada.

### Prueba independiente de recuperación de frases

Los índices desechables de evaluación sólo contienen derivados sintéticos. En desarrollo, la proyección pasó de 36 a 38 páginas indexadas y de 31 a 38 frases encontradas sobre 40. En reserva, de 36 a 38 páginas y de 31 a 37 frases. Dos rechazos en cada conjunto conservaron la indicación de revisión. En la página 3 de `reserved-43019-2` un sello alteró un carácter y la frase literal no se recuperó. Esa página quedó marcada para cotejar. No se incorpora la frase de referencia en la búsqueda. No se ajustó el motor con esa muestra. La prueba de calidad del índice no cambia las reglas de publicación y autorización de Corpus o de Sala.

Los resultados posteriores de la regresión se identifican por SHA en [12](12-CERTIFICACION-FINAL.md) y en el paquete de cierre. Los archivos `rendimiento.csv`, `acciones.csv`, `ventanas.csv` y `recursos.csv` distinguen ensayos, percentiles, observaciones y unidades.

### Repetición del perfil

[52127682274](https://github.com/agustinc08/Galilei/actions/runs/52127682274) completó 1.800.006 ms de actividad y 60.004 de reposo, 4.285 solicitudes con pico simultáneo de dos y p95 de 9,64 ms, sin errores ni timeouts. Se cotejaron 32 archivos. La cobertura del índice pasó otra vez de 1 a 4 y a 33 registros. La escalera independiente hizo 8.192 solicitudes, sin errores. La última ráfaga fue de 200 con p95 de 704,84 ms y p99 de 801,20 ms. El control previo de proyección de latencia detuvo el avance a 250. La variación refuerza la necesidad de ensayar sobre el hardware objetivo.
