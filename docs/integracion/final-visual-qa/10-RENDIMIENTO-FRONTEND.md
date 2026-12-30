# 10 · Rendimiento del frontend

## Comparación controlada

Chromium en Windows, API sintética de loopback y contextos independientes. Seis pares por ancho y orden alternado, 36 recorridos. Se detuvieron las demás pruebas locales de navegador para la toma. El CSV incluye tiempos, marcas UTC, contadores y memoria. El primer ensayo de diagnóstico se conserva aparte. La versión de partida es f7946e3 y la compilación de cierre es final14.

Medianas en milisegundos, base → cierre. Cada acción espera contenido comprobable, fuentes, imágenes y pintura. La pintura inicial la proporciona el navegador. Las demás cifras incluyen el coste de automatización y de estabilización de la muestra. El control de zoom de Corpus solo existe en la revisión nueva.

| Medición | 1366 × 768 | 1920 × 1080 | 390 × 844 |
|---|---|---|---|
| Primera pintura con contenido | 106 → 110 | 110 → 108 | 104 → 96 |
| Lista de 20 registros | 1.011,8 → 998,8 | 1.002,1 → 994,8 | 1.000,2 → 995,5 |
| Cambio a 100 | 100,8 → 119,9 | 102,8 → 116,6 | 117,8 → 125,9 |
| Filtrar por usuario | 103,8 → 128,9 | 115,4 → 118,7 | 103,3 → 132,3 |
| Detalle en diálogo | 114,2 → 112,8 | 113,2 → 113,3 | 96,8 → 97,1 |
| Abrir perfil | 114,4 → 122,5 | 113,7 → 118,6 | 142,3 → 121,8 |
| Consulta con resultados | 939,3 → 930 | 938,6 → 930,8 | 912,3 → 914,3 |
| Lector con capa de texto | 938,7 → 947,2 | 939,3 → 948,2 | 947,2 → 946,5 |
| Zoom 150 % | — → 58,7 | — → 74 | — → 57,8 |
| Zoom 200 % | — → 65,2 | — → 101,3 | — → 57,6 |
| Zoom 125 % | — → 59,2 | — → 74,9 | — → 58,3 |

## Desplazamientos de contenido

Se sumaron las entradas layout-shift sin entrada reciente del usuario hasta el punto medido de cada documento. Es una medida de laboratorio. No equivale a una métrica de campo calculada por ventanas. La consulta pasa de espera a filtros y resultados poblados. La entrada directa y la navegación desde otra sección pueden producir valores distintos.

| Ancho | Consulta base | Consulta final | PDF base | PDF intermedio | PDF final |
|---|---|---|---|---|---|
| 1.366 | 0,23 | 0,232 | 0,008 | 0,444 | 0,053 |
| 1.920 | 0,087 | 0,088 | 0,007 | 0,124 | 0,109 |
| 390 | 0,421 | 0,434 | 0,142 | 0,2 | 0,054 |

La medición intermedia detectó que al llegar el total de páginas se reducía 99 px el campo numérico. A 1366 × 768 el botón de descarga avanzaba 917 px y subía 48 px. CUR-4 reserva el espacio de página y total, estabiliza la franja de herramientas y reserva el aviso del visor. Se volvió a medir la posición de los controles con y sin la respuesta en cinco anchos y cinco navegadores. La consulta sigue cambiando de altura al poblar las tarjetas. No hay una garantía de estabilidad para todo contenido ni un objetivo de latencia institucional aprobado.

## Memoria, renderizado y desplazamiento

La memoria es el heap de JavaScript observado por CDP en MiB. Las dos últimas columnas son confirmaciones de actualización de React observadas por instrumentación. El tramo de la lista incluye abrir y cerrar el detalle. Son indicadores de trabajo, no recuentos de renderizados innecesarios ni una prueba de ausencia de fugas.

| Ancho | Lista 20 | Lista 100 | Consulta | Lector | Cambios hasta 100 | Cambios del lector |
|---|---|---|---|---|---|---|
| 1366 | 4,3 → 4,6 | 6,9 → 7,4 | 11,8 → 10,3 | 14,7 → 13,7 | 5 → 5 | 11 → 16 |
| 1920 | 4,5 → 4,6 | 6,9 → 7,4 | 9,2 → 8,9 | 13,3 → 13,3 | 5 → 5 | 11 → 16 |
| 390 | 4,4 → 4,6 | 6,9 → 7,4 | 10,1 → 9,5 | 14,3 → 13,5 | 5 → 5 | 11 → 16 |

En cada recorrido se solicitaron 48 intervalos de animación por bloque. Se informa el percentil 95 en ms y, entre paréntesis, los intervalos mayores de 50 ms sobre el total. Se midió el contenedor desplazable más próximo al documento y la lista de cien filas. Una página corta puede requerir menos recorrido físico.

| Ancho | Lista base → cierre | PDF inicial base → cierre | PDF al 200 % base → cierre |
|---|---|---|---|
| 1366 | 17,9 (0/288) → 17,9 (0/288) | 18 (0/288) → 17,9 (0/288) | — → 18 (0/288) |
| 1920 | 18,1 (0/288) → 20,6 (0/288) | 18 (0/288) → 17,9 (0/288) | — → 18 (0/288) |
| 390 | 17,9 (0/288) → 18,1 (0/288) | 18 (0/288) → 18 (0/288) | — → 18 (0/288) |

## Peso del cliente

| Versión | Archivos | Bytes | CSS | Entrada JS | Entrada gzip |
|---|---|---|---|---|---|
| Inicial | 152 | 4.586.682 | 176.121 | 240.213 | 74.342 |
| Cierre | 156 | 4.626.071 | 187.806 | 240.819 | 74.510 |

El mayor módulo de interfaz sigue siendo PDF.js. Vite advierte del tamaño superior a 500 kB. Los recursos pesados se solicitan al abrir el visor. El registro de red de cada recorrido confirma que no se pidieron desde las listas ni desde la consulta. Se conservó la carga diferida. La medición gzip es local, sin incluir transporte ni cabeceras.

| Recurso | Bytes | Gzip |
|---|---|---|
| assets/pdf.worker.min-Dswkl-cV.mjs | 1.265.413 | 376.093 |
| assets/pdfjs-C2ie81ND.js | 599.634 | 178.290 |

## Lectura de las variaciones

La pintura inicial se mantuvo entre 96 y 110 ms en la versión de cierre. A 1366 × 768 el filtro pasó de 103,8 a 128,9 ms y el cambio de 20 a 100 filas de 100,8 a 119,9 ms. En móvil el filtro pasó de 103,3 a 132,3 ms. Se registran como costes observados en estas seis repeticiones por condición. Los recorridos incluyen las esperas necesarias para comprobar la vista. No se atribuye una causa a partir de las medianas. La lista mantuvo las cinco actualizaciones observadas en el tramo instrumentado. El lector pasó de once a dieciséis con las nuevas herramientas. Ningún intervalo de desplazamiento medido excedió los 50 ms.

En Corpus el indicador acumulado a 1366 × 768 bajó de 0,444 en la compilación intermedia a 0,053 en la de cierre, frente a 0,008 de la base. A 1920 × 1080 el valor de cierre fue 0,109 y sigue por encima del inicial. El ajuste se comprobó sobre la estabilidad de los controles concretos. No elimina el cambio de contenido al llegar el PDF. En consulta móvil persiste el cambio de altura al mostrar resultados. Medir con un conjunto de documentos institucional representativo requeriría autorización adicional.

[Series individuales](rendimiento.csv) · [Matriz responsive](03-MATRIZ-RESPONSIVE.md)
