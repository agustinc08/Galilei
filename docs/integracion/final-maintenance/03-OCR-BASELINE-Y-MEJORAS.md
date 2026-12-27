# De la línea base al OCR por página

## Reproducción previa

La referencia es `82d599ac60c5ef0138b073dbee80d83dac429938`. En la ejecución [52113549222](https://github.com/agustinc08/Galilei/actions/runs/52113549222) se modificó la certificación de conservación, con el procesador y los siete casos anteriores intactos. Se reprodujeron los porcentajes de la auditoría. El archivo `galilei-measurements/ocr.json` conserva tiempos, errores y huellas. El rechazo de una página con texto se contabiliza como pérdida del 100 %.

|Muestra previa|CER Linux de referencia|CER Windows de referencia|CER Windows tras el cambio|
|---|---:|---:|---:|
|Limpia|0 %|0 %|0 %|
|Baja resolución|0 %|0,56 %|0,56 %|
|Dos columnas|68,16 %|68,16 %|0 %|
|Sello|2,79 %|2,79 %|2,79 %|
|Ruido intenso|95,53 %|100 %|0 %|
|Inclinación|0 %|0 %|0 %|
|Rotada|Rechazo|100 %|0 %|

En cada sistema se compara el mismo PDF y su SHA-256. Las versiones de Poppler cambian el ráster generado entre sistemas. La diferencia de una letra en baja resolución de Windows ya estaba presente en la referencia. En Windows se usó Tesseract 5.5.3.20260724 con Poppler 26.11.0. Hubo un aviso de fuente Symbol en Poppler, sin impedir procesar las muestras en español.

## Selección de estrategia

Se ensayaron los modos sobre las 19 páginas no nativas de la primera semilla de desarrollo en Windows antes de ajustar el tratamiento. Son lecturas directas. No deben promediarse con las pruebas integradas posteriores.

|PSM|CER|WER|Orden válido|
|---|---:|---:|---:|
|3, automático|17,41 %|27,59 %|14/19|
|4, columna variable|26,80 %|36,41 %|12/19|
|6, bloque uniforme|28,63 %|52,16 %|12/19|
|11, texto disperso|25,23 %|32,85 %|12/19|

El modo 3 recuperó dos columnas, pero falló con tres y con dos de las orientaciones. El 11 empeoró la tabla. Se mantuvo el modo 4 con análisis geométrico de las palabras TSV y se reservó el 11 para páginas con lectura plausible y confianza intermedia. Esta decisión permite comparar los cambios con la ruta anterior y mantener el orden por fila en tablas numéricas.

1. El extractor conserva el texto nativo y sólo entrega páginas pendientes. Poppler dibuja cada página en gris con resolución configurada, 250 ppp en el ensayo. Se valida el tamaño antes de usar el mapa. La ausencia de tinta produce un rechazo.
2. Se miden fondo, rango, puntos claros, trazos grises y concentración de tinta por eje. Se prescinde del 1,5 % marginal al estimar la extensión para evitar girar una línea horizontal. Sólo se modifica el contraste cuando hay ruido, superposiciones probables o rango reducido. El aviso de sello es heurístico. Se conserva el original y la huella del ráster previo a transformar.
3. El eje dominante selecciona 0° o 90°. Una lectura incoherente, vacía o con confianza inferior a 65 permite un segundo intento en el sentido opuesto, 180° o 270°. Una lectura plausible por debajo de 83 permite probar el modo disperso. Ambos intentos comparten el plazo de la página. Se exige mejor puntuación y conservar al menos el 55 % de la longitud previa para cambiar de lectura. Se penalizan caracteres extraños y grupos de palabras poco plausibles. No se completa texto ni se reemplazan términos.
4. Entre 10 y 20 000 palabras se consideran uno o dos canales verticales mayores que 2,35 alturas medianas. Se exige prosa en varias líneas y solapamiento vertical. Con evidencia insuficiente se conserva el orden de Tesseract. La corrección explícita de inclinación, la binarización local, el recorte de contenido y el reescalado universal quedan fuera. La inclinación leve y los bordes de esta muestra se recuperaron sin esos pasos. No hay garantía de lectura de manuscritos, tablas complejas o fotografías con perspectiva.
5. Se reutiliza un PNG temporal comprimido por orientación. El directorio privado se limpia al finalizar, incluidos errores. Se limitan el volumen, la salida del subproceso, el tiempo por página y los intentos. Se usa CPU, `node:zlib` y las herramientas existentes. No se incorporaron servicios externos, nuevos paquetes de ejecución ni GPU.

## Supervisión

En desarrollo apareció un sello que el filtro inicial empeoró y una línea corta que giraba de forma incorrecta. Se separó el tratamiento de superposiciones, se comprobó el aspecto robusto de la tinta y se añadieron regresiones. La prueba Linux inicial [52116326787](https://github.com/agustinc08/Galilei/actions/runs/52116326787) queda identificada como fallida.

Una fotocopia de desarrollo llegó al 30 % de palabras incorrectas con confianza 83,9. En `7806dba` la recomendación de cotejo pasó a incluir confianza inferior a 90 o ausente, además de superposiciones y otras anomalías. El nuevo umbral sólo cambia el aviso. Se compararon en Windows las 40 transcripciones, huellas, orientaciones, modos y números de intentos antes y después. Sólo se agregaron dos avisos de fotocopia. El verificador falla si un CER de al menos 10 % o WER de al menos 20 % queda sin marcar. Los límites de aceptación del motor se mantienen o se endurecen.

El aviso es una ayuda. La revisión de Corpus institucional sigue requiriendo aprobación. La Sala diferencia extracción automática, transcripción aprobada y revisión obsoleta. Antes de citar debe verificarse la página original. Los nombres, fechas, frases y expedientes de la referencia sólo se usan al evaluar el resultado. El procesador no los recibe.
