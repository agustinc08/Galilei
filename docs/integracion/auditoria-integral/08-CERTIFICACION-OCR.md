# 08 · Utilidad del reconocimiento óptico

**Resultado parcial.** Una frase que sólo existía como imagen fue recuperada y apareció en una búsqueda exacta. La fidelidad depende del orden de lectura y del estado del escaneo. Un criterio de publicación que dependa sólo de la confianza numérica sería inadecuado.

## Ensayo de referencia

[CI 52066741497](https://github.com/agustinc08/Galilei/actions/runs/52066741497), SHA 4c73d4ab232cf4f014524ce1a98a247fdb959421. Artefacto galilei-measurements, ocr.json. El resultado de este paso es independiente del fallo del gate de cobertura. En server/scripts/dev/hosted-ocr-quality.cjs se definen cinco líneas conocidas de una resolución ficticia, incluido expediente 7426/2026, fecha 17/08/2026, nombre María Peña y frase «responsabilidad civil». Se rasterizó el original, se incrustó sólo JPEG y se verificó que el extractor marcaba OCR_REQUIRED para la página 1. Se procesó con Poppler y Tesseract en español a 250 dpi y se volvió a calcular el hash original.

CER y WER son distancias de edición sobre caracteres y palabras divididas por la longitud de la referencia. Se normalizaron NFC, mayúsculas y espacios, conservando acentos, ñ y puntuación. La página rechazada se contabiliza como texto vacío. Cada caso es un documento de una sola página. El tiempo por documento coincide con el tiempo por página. Las páginas/minuto son equivalencias de esos tiempos, sin cola, arranque del sistema o revisión.

|Tipo|ms|pág/min|Confianza/100|CER|WER|Expediente, fecha, nombre y frase|
|---|---:|---:|---:|---:|---:|---|
|Limpio, 216 dpi|826|72,64|96,53|0 %|0 %|4/4|
|72 dpi|729|82,30|95,46|0 %|0 %|4/4|
|Dos columnas|737|81,41|96,37|68,16 %|70,37 %|4/4, orden alterado|
|Sello superpuesto|855|70,18|96,52|2,79 %|3,70 %|4/4|
|Ruido|901|66,59|45,63|95,53 %|100 %|0/4, sólo 8 bytes reconocidos|
|Inclinación|879|68,26|96,45|0 %|0 %|4/4|
|Rotación|639|93,90|Sin dato|100 %|100 %|0/4, rechazo OCR_LOW_QUALITY|

El sello se añadió sobre la referencia, de modo que reconocer también su texto puede aumentar el error. En columnas el motor puede reconocer palabras correctamente y aun así alterar el sentido. Una única hoja a baja resolución con tipografía nítida no representa fotocopias de expedientes. La velocidad de rechazo de una página rotada no representa producción útil. No se relajaron umbrales de calidad ni se sustituyó texto aprobado.

La muestra limpia ocupó 122.950 B de original y 184 B de texto normalizado. Se observaron 390.838 B temporales en esa ejecución y hasta 605.774 B en la ruidosa. El muestreo cada 50 ms puede perder picos breves. El proceso Node usó 24,83 ms de CPU en el caso limpio y un máximo observado de 126.517.248 B RSS durante esa página. Esa CPU excluye los ejecutables de extracción. El instrumento ampliado mide por separado la CPU de hijos terminados y el RSS muestreado de hijos directos en Linux. La limpieza se comprueba sobre el directorio temporal exclusivo.

## Ciclo documental

1. **Extracción.** Los fixtures del proyecto cubren PDF nativo, imagen, mixto, blanco y varias páginas. Las pruebas de identidad de página rechazan sustituciones y números repetidos, aunque el total coincida. Los casos de integración son diferentes de la tabla de precisión.
2. **Búsqueda.** El ensayo V4 comprueba presencia tras indexar la frase OCR del escaneo, desaparición tras reemplazar la proyección y ausencia tras retirarla. El caso de recuperación comprueba además la proyección real de Workspace. Un resultado de indexación directa no acredita por sí solo la interfaz ni el filtrado de ACL.
3. **Intervención humana.** hosted-ingestion-cases.cjs ingresa el escaneo por HTTP, reintenta extracción, abre revisión, asigna, corrige y vuelve a aprobar. El registro HOSTED_OCR_REVIEW del ensayo indica corrección preservada, revisión atrasada rechazada con 409 y bytes del original intactos. La revisión debe hacerse sobre el facsímil antes de citar.
4. **Colas.** Los tests de ocr-job-queue y de ambos workers prueban límites, colisiones y recuperación de trabajos vencidos. Las persistencias separan el derivado privado de la extracción del corpus. Distinguir el rechazo de una escritura atrasada y el vencimiento simulado de una interrupción de máquina real. No inferir resiliencia ante particiones de red o pérdida física de disco.

Antes de automatizar más decisiones, medir nuevamente con un conjunto autorizado y estratificado por fotocopia, letra, número de páginas y maquetación. Conservar la transcripción de referencia y revisar por separado nombres, números y fechas. Si un resultado crítico falta, localizar el expediente por metadatos y comprobar el PDF. La limpieza óptica adicional, rotación automática y cambio de segmentación necesitan validación de precisión del conjunto completo.

## Medición instrumental adicional

En la [corrida 52070040674](https://github.com/agustinc08/Galilei/actions/runs/52070040674), archivo `galilei-measurements/ocr.json`, el original limpio conserva el mismo SHA-256 del fixture rasterizado. Duró 750 ms y consumió 27,43 ms de CPU de Node y 930 ms de CPU de hijos terminados. El reloj de CPU suma trabajo paralelo, por eso puede superar el tiempo de pared. El RSS máximo observado fue de 131.649.536 B en Node y 96.051.200 B en hijos para esa página. En el conjunto, los hijos registraron de 590 a 1.050 ms y hasta 97.083.392 B de RSS. Los máximos no son necesariamente simultáneos. Son muestras de procesos de TEST y no equivalen al consumo total del host. Los temporales medidos por caso fueron de 162.704 a 605.774 B.

Se verificó también la interrupción del proceso TEST en `final-stability.integration.spec.ts`, líneas 393–396 y 643–646. El proceso hijo de cada dominio reclama el trabajo real, avisa al padre por IPC y se detiene en el límite de llamada al procesador. El padre provoca y comprueba la salida por SIGKILL. Se ensaya la recuperación de la tarea sin esperar el vencimiento natural de un servicio institucional. Esto prueba el protocolo de la cola en la frontera de extracción. No reproduce la interrupción física de una escritura de disco.
