# 04 · Validación de OCR

El Sprint A recupera las dos correcciones de revisión humana sobre `3b23815`. La prevalidación se hizo con los fuentes del árbol `a42334e40295e9c69a81252b160c3966c2477ed5`. El acta del SHA publicado debe consignar por separado las mediciones finales, la integración y los enlaces al CI.

## Dos defectos P2

| Caso | Causa y efecto | Corrección y prueba mínima |
|---|---|---|
| Orden de lectura | Un título que atraviesa columnas puede ocultar la separación entre ellas. La confianza media también puede ocultar fragmentos de confianza muy baja. El visor presentaba lecturas inciertas sin avisar y una búsqueda de frase podía omitirlas. | En [ocr-layout.ts](../../../server/src/corpus/ocr-layout.ts), `readLayout` conserva la confianza de cada palabra. `layoutNeedsReview` detecta espacios verticales coincidentes en tres filas de prosa o fragmentos largos muy inciertos en dos líneas. Se prueban el título transversal, los fragmentos y controles sin esos patrones. |
| Cifras ambiguas | Una lectura de alta confianza podía separar los centavos de un importe o confundir la puntuación de un identificador antes del año. Un cotejo por expediente o importe podía fallar sin aviso. | En el mismo módulo, `ambiguousNumbers` y `readingQuality` señalan casos como `AX-9472,2025` y `$ 123.567, 84`. Se prueban también `AX-9472/2025`, importes válidos, enumeraciones y saltos de línea. |

Los cambios producen avisos. Se mantienen el texto reconocido, el puntaje, el máximo de dos intentos y los criterios de rechazo. [LocalPdfOcrProcessor](../../../server/src/corpus/document-local-processors.ts) incorpora ambas revisiones a su identidad y emite avisos por página. Una nueva ejecución se distingue de una lectura anterior. Una marca de revisión no acredita que una persona haya cotejado el original.

## Prevalidación local

Se comprobó la igualdad de los árboles de la copia de trabajo y la copia TEST de dependencias antes de la compilación focalizada. Se compilaron nueve módulos con TypeScript. En Windows aprobaron las 23 pruebas de [ocr-layout.spec.ts](../../../server/src/corpus/ocr-layout.spec.ts), sin omisiones. Aprobaron también los 12 [controles unitarios del comparador](../../../server/scripts/dev/test-ocr-maintenance.cjs). Son controles del instrumento con datos sintéticos, separados de la medición real de Linux.

## Mediciones y criterios

El conjunto original usa 40 páginas de desarrollo y 40 de reserva. La validación anterior de 58 reúne esas mismas 40 de reserva y 18 adicionales. Se informan las tres series por separado. Hay 98 páginas distintas. Las 18 adicionales prueban nuevas fuentes y diseños, dos y tres columnas, sellos que atraviesan frases, escaneos mixtos, rotaciones, inclinación, ruido, contraste bajo, una tabla y una página ilegible. Se conservan las referencias y los hashes fijados antes de medir. Esa serie sirvió para descubrir los P2 y no constituye una validación ciega posterior.

El ensayo local usa un hilo, Poppler y Tesseract en español a 250 dpi. Se verifica cada PDF antes y después del procesamiento y se comprueba que no queden temporales. Se registran tiempos de extracción y por página, CPU de Node, pico de RSS y temporales muestreados. En Linux el [medidor](../../../server/scripts/dev/ocr-benchmark.cjs) mide además CPU y RSS de procesos hijos. Los datos ausentes en Windows no se interpretan como cero.

CER y WER son tasas de edición por caracteres y palabras, promediadas por página. Se normalizan Unicode, mayúsculas y espacios. El orden comprobado exige al menos 60 % de líneas exactas y ninguna inversión. Una lectura rechazada cuenta como texto vacío y requiere cotejo. Se miden fechas, expedientes, nombres y frases. La serie adicional incluye importes.

Se conserva la comparación con el motor histórico y se agrega el [control de la reserva Linux](../../../server/scripts/dev/ocr-maintenance-gate.cjs) sobre [los diez PDF certificados](../final-maintenance/ocr-linux-documentos.csv). Cada SHA-256 debe coincidir. A la precisión publicada se exige CER de hasta 5,077 %, WER de hasta 5,497 %, 38 fechas, expedientes, nombres y órdenes correctos, al menos 37 frases y dos rechazos seguros. [El índice V4 de medición](../../../server/scripts/dev/hosted-ocr-index.cjs) debe indexar 38 páginas, recuperar al menos 37 frases y negar resultados en otro ámbito. La coincidencia literal local por sí sola no acredita una búsqueda en V4.

El [recorrido de producto](../../../server/scripts/dev/hosted-workspace-review.cjs) toma el PDF cargado por la prueba HTTP, espera el OCR, busca el texto inicial, abre la página y compara los bytes del archivo. Exige una única escritura ganadora frente a dos editores concurrentes, conflicto de revisión vencida, texto aprobado, búsqueda del texto corregido, desaparición del término obsoleto y conservación del original. También comprueba denegaciones, revocación y aislamiento de la búsqueda general. La aprobación en TEST usa actores sintéticos. No certifica aceptación institucional.
