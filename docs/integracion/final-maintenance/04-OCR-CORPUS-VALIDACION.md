# Validación de páginas y documentos

## Diseño y reproducibilidad

[Generador determinista](../../../server/scripts/dev/ocr-synthetic-corpus.cjs), [medición](../../../server/scripts/dev/ocr-benchmark.cjs), [criterios de aceptación](../../../server/scripts/dev/ocr-acceptance.cjs) y [ensayo del índice](../../../server/scripts/dev/hosted-ocr-index.cjs).

- Son 20 PDF de cuatro páginas cada uno. Las semillas de desarrollo son 71251 y 82047. La reserva usa 912638 y 43019. Cada semilla genera cinco documentos y las mismas 20 familias de dificultad con transcripciones distintas. La reserva no se empleó para ajustar el procesador. Tras el primer ensayo se mantiene fija como regresión. Comparte plantillas con desarrollo y no estima el error en expedientes históricos.
- El primer grupo mezcla página nativa y escaneos limpio, de 72 y de 300 ppp. El segundo incluye inclinación y tres orientaciones. El tercero contiene dos y tres columnas, sello y firma sintética. El cuarto incluye bordes negros, fotocopia de 104 ppp, bajo contraste y ruido moderado. El quinto usa ruido intenso, tabla, texto disperso e imagen casi ilegible de 28 ppp. Resolución habitual de origen de 180 ppp. El caso nativo y los PDF puramente nativos de la integración comprueban que se omite OCR allí donde corresponde.
- Sentencias, resoluciones, providencias, escritos, notificaciones y votos usan nombres, salas, expedientes, citas breves, carátulas y fechas ficticias. Se crea primero la referencia, luego se dibuja y rasteriza la página. Se verifican la selección de páginas del extractor, el hash de cada PDF y el de cada referencia. Ningún caso se excluye por rechazo, ruido u orientación.
- El ensayo Linux compila el procesador de referencia con el mismo TypeScript y exige que no hayan cambiado extractor ni detector de formato. Se usa un hilo de OpenMP, español, OEM 1 y render a 250 ppp. El JSON contiene la identidad del motor. Se comprueba que no queden temporales al finalizar cada documento. El límite es de dos intentos por página, sin intentos en nativas.
- CER y WER son distancias de edición respecto de la longitud de la referencia por caracteres y palabras. Se normalizan NFC, minúsculas y espacios. Cada página pesa igual. La puntuación conserva signos, tildes y cifras. Un rechazo cuenta como texto vacío. Orden correcto requiere al menos un 60 % de líneas exactas y ninguna inversión entre ellas. El acierto de fecha, expediente, nombre y frase exige la cadena normalizada completa en la página. No es una evaluación de extracción semántica.
- Se exige mejora relativa superior al 40 % para ambos errores globales, orden válido en páginas limpias, de alta y baja resolución, rotaciones y columnas, CER inferior al 2 % en limpias e inferior al 10 % en esos demás grupos. Las páginas ilegibles deben quedar señaladas. Se mide por separado la recuperación por frase exacta con un índice V4 desechable por versión y partición. La consulta exige página y ámbito correctos y prueba otro ámbito sin resultados. El recorrido de producto usa la API y el alias reales de TEST.
- Los tiempos de documento incluyen extracción y reconocimiento serial. Las páginas por minuto incluyen las nativas. Se muestrean temporales y RSS cada 30 ms, que pueden omitir picos más breves. En Linux se mide también CPU de hijos terminados y RSS de hijos directos mediante /proc. Nunca se interpreta el valor ausente de Windows como cero.

## Windows

El reconocimiento se congeló en [7806dba](https://github.com/agustinc08/Galilei/commit/7806dbad66a63b23079c087f720c4b69142e1e11). Se ejecutó primero desarrollo y después reserva, con directorio de OCR exclusivo por ensayo. Ver [documentos](ocr-windows-documentos.csv) y [perfiles](ocr-windows-perfiles.csv). En los CSV, A o baseline corresponde a la referencia y B o candidate a la candidata. Las métricas de error se expresan en porcentaje.

|Medición|Desarrollo, antes → después|Reserva, antes → después|
|---|---:|---:|
|CER|25,246 → 5,318 %|25,265 → 5,096 %|
|WER|34,421 → 6,313 %|33,713 → 5,434 %|
|Fechas de 40|32 → 38|32 → 38|
|Expedientes de 40|30 → 38|30 → 38|
|Nombres de 40|32 → 38|31 → 37|
|Frases de 40|29 → 38|30 → 37|
|Orden válido de 40|26 → 38|26 → 38|
|Inversiones detectadas|66 → 0|66 → 0|
|Reintentos de 38 escaneos|0 → 7|0 → 7|
|Rechazadas de 40|4 → 2|4 → 2|
|Señaladas, incluido rechazo|4 → 6|4 → 5|
|ms por página escaneada|1282 → 806|1283 → 793|
|ms por documento|4892 → 3085|4897 → 3035|
|Páginas por minuto|49,06 → 77,79|49,01 → 79,07|
|CPU Node, ms por página|24,20 → 139,05|20,57 → 147,28|
|Pico RSS Node, MB|139,15 → 174,85|132,70 → 174,78|
|Pico de temporales, bytes|1 109 049 → 695 546|1 105 799 → 698 983|

En la reserva las seis páginas rotadas y las cuatro de columnas se leen sin errores, igual que el ruido intenso de estas dos semillas. La baja resolución alcanza CER 0,385 %, el sello 0,188 % y la fotocopia 1,357 %. Faltan una frase y un nombre además de los dos rechazos. Las páginas con rechazos explican cinco puntos porcentuales de error global. No se alcanzó un CER global inferior al 5 %. La tasa de señalamiento expresa páginas que merecen atención. No mide trabajo humano completado.

## Linux y comparación entre plataformas

[Ensayo pareado 52123113528](https://github.com/agustinc08/Galilei/actions/runs/52123113528/job/161172347309), Tesseract 5.3.4 y Poppler 24.02.0. El ensayo pareado de reconocimiento es un paso independiente de la carga posterior. Véanse [documentos](ocr-linux-documentos.csv) y [perfiles](ocr-linux-perfiles.csv).

|Medición|Desarrollo, antes → después|Reserva, antes → después|
|---|---:|---:|
|CER|25,169 → 5,318 %|24,974 → 5,077 %|
|WER|33,488 → 6,375 %|33,277 → 5,497 %|
|Fechas de 40|32 → 38|31 → 38|
|Expedientes de 40|31 → 38|31 → 38|
|Nombres de 40|31 → 38|31 → 38|
|Frases de 40|30 → 37|30 → 37|
|Orden válido de 40|26 → 38|26 → 38|
|Inversiones entre líneas exactas|66 → 0|66 → 0|
|Reintentos de 38 escaneos|0 → 7|0 → 7|
|Rechazadas de 40|4 → 2|4 → 2|
|Señaladas, incluidos rechazos|4 → 8|4 → 6|
|ms por página escaneada|1084 → 620|1086 → 619|
|ms por documento de cuatro páginas|4138 → 2374|4146 → 2372|
|Páginas por minuto|58,01 → 101,09|57,89 → 101,18|
|CPU de Node por página, ms|18,29 → 115,56|18,49 → 115,69|
|CPU de hijos por página, ms|1022,50 → 510,25|1026,00 → 510,50|
|Pico RSS Node, MB|133,05 → 180,02|132,78 → 175,45|
|Pico RSS hijos, MB|96,86 → 53,81|96,84 → 53,77|
|Pico de temporales, bytes|1 102 878 → 693 960|1 101 168 → 696 140|

Los picos de procesos no tienen por qué coincidir. La suma de tiempos de CPU de Node e hijos en reserva pasó de 1044,49 a 626,19 ms por página. Disminuye el costo conjunto aunque aumenta la memoria de Node. El tiempo de preparar el corpus sintético queda fuera del reconocimiento.

|Perfil de reserva, dos páginas por fila|CER previo|CER nuevo|WER previo|WER nuevo|
|---|---:|---:|---:|---:|
|Limpia|0 %|0 %|0 %|0 %|
|Baja resolución|0,385 %|0,385 %|2,47 %|2,47 %|
|90°|100 %|0 %|100 %|0 %|
|180°|82,324 %|0 %|100 %|0 %|
|270°|100 %|0 %|100 %|0 %|
|Dos columnas|63,584 %|0 %|66,646 %|0 %|
|Tres columnas|56,836 %|0 %|70 %|0 %|
|Sello|1,909 %|0,188 %|2,47 %|1,22 %|
|Fotocopia|5,583 %|0,968 %|18,75 %|6,25 %|
|Ruido moderado|10,257 %|0 %|35 %|0 %|
|Ruido intenso|24,173 %|0 %|85,213 %|0 %|
|Casi ilegible|54,423 %|100 %|85 %|100 %|

En las dos páginas casi ilegibles, la versión anterior devolvía texto con 85 % de error de palabras sin identificar ninguna de las fechas, nombres, causas o frases. La nueva versión las rechaza y pide revisión. Esto empeora su CER y WER por diseño. La pérdida total se mantiene en el promedio.

La reserva Linux reduce el error de caracteres un 79,7 % relativo y el de palabras un 83,5 %. Incluidas las dos páginas rechazadas, el CER sobrepasa el 5 %. El orden de lectura conservado en la muestra de columnas no garantiza resultados con cabeceras que cruzan columnas. Los avisos son conservadores. Las dos tablas de reserva Linux recibieron aviso aunque el texto resultó exacto. Las dos fotocopias de reserva tuvieron errores menores sin aviso. No usar la confianza como sustituto del cotejo.

Se cruzaron los hashes de referencia de las 80 páginas entre plataformas. Coinciden los 80. El renderizado de Poppler difiere y los contenedores PDF generados no tienen el mismo SHA entre sistemas. Se comparó el mismo binario antes y después dentro de cada sistema. Coinciden modo y rechazo en las 80 páginas, con texto idéntico en 33/40 de desarrollo y 35/40 de reserva. La portabilidad observada cubre estas versiones y configuraciones. Las repeticiones posteriores de CI reutilizan las mismas semillas, sin contarlas como nuevas muestras.
