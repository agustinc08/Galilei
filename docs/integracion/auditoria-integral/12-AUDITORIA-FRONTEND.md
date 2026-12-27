# 12 · Navegación y accesibilidad del cliente

El [mapa del router](pantallas.csv) enumera 52 entradas con destino propio o redirección. En [visual.csv](visual.csv) cada fila indica la ruta, el perfil, el tamaño y el archivo de captura dentro de `galilei-measurements/screens`. Para reproducir el examen consultar `client/tests/final-stability.real.e2e.spec.ts` y utilizar el workflow de TEST. La evidencia pesada reside en Actions y sujeta a su vencimiento. Los nombres de archivos de las capturas representan rutas, sin identificadores de usuarios.

## Alcance e interpretación

Se recorrieron 39 rutas sin parámetro y 13 con recurso concreto en Chromium a 1920×1080, 1366×768, 1280×720, 1024×768 y 390×844. En [52073871136](https://github.com/agustinc08/Galilei/actions/runs/52073871136) se encontraron 260 pares de PNG y JSON con ancho, destino y texto coherentes. Cero botones sin nombre accesible, controles recortados según el criterio de abajo o páginas con desbordamiento horizontal global. Dos imágenes de la jornada laboral documentan por separado la carpeta con contenido y el visor. Se revisó además una captura móvil por entrada en [52068115482](https://github.com/agustinc08/Galilei/actions/runs/52068115482) y [52070040674](https://github.com/agustinc08/Galilei/actions/runs/52070040674) en conjunto. En esos cortes fallaron otras aserciones que se detallan en el registro. No se atribuye inspección humana a cada tamaño ni aprobación visual a cada posible combinación de datos.

- El destino final se compara con la ruta solicitada, normalizando el identificador. Los dos alias previstos llevan de /documentos a /corpus y de /jurisprudencia a /busqueda. Se verifica texto en el cuerpo, ancho global con tolerancia de un píxel y botones, enlaces o etiquetas con más de dos píxeles de desborde oculto. Una tabla puede desplazarse dentro de su contenedor. Un texto no vacío por sí solo no certifica que el contenido sea correcto.
- Las pruebas escuchan errores de ejecución. En rutas dinámicas identifican errores HTTP y distinguen la comprobación de sesión antes del login de la sesión ya iniciada. En el visor de Corpus se exige canvas, capa de texto, página actual, total de páginas y finalización de las solicitudes de API. El fichero se pide una sola vez. No se cuenta una conexión del worker PDF como carga de datos pendiente.
- El diagnóstico registra controles editables sin nombre, enlaces y botones anidados y contraste de texto directo visible en etiquetas comunes. Se mide luminancia relativa sRGB sobre primer fondo sólido opaco. El umbral es 4,5 y se reduce a 3 para tipografía de al menos 24 px o negrita de 18,67 px. Se excluyen casos que requieran composición de color, opacidad, imágenes, filtros o fondo desconocido, y controles inactivos. El número de comprobaciones incluye textos repetidos entre pantallas. Son observaciones de render, no una certificación WCAG.
- Los perfiles se distribuyen según la función. Administración abre usuarios, registros, estadísticas, espacios, reportes y OCR. Operación revisa sentencias, sumarios y búsquedas guardadas. Jurisprudencia cubre altas y estudio. Revisión accede a Corpus y citas. Lectura consulta colecciones e investigación. DIGESTO usa la creación móvil de colección con su propio usuario. Se prueban también entradas públicas, filtros, impresión y enlaces directos. Los resultados de los permisos del servidor se registran en [06](06-CERTIFICACION-ACL.md).

## Problemas comprobados y correcciones

|Uso|Comportamiento y verificación|
|---|---|
|Consulta con pantalla angosta|Se corrigió el ancho del selector de orden y se volvió a medir con datos. A 390 px se exige un selector de al menos 180 px|
|Visor privado y comparación|Se recuperó altura útil, se retiró la bandeja de selección en vistas ajenas y se impide entrar a comparar con una sola sentencia. El contenido cargado y los enlaces se verifican con datos de prueba|
|Abrir un fallo desde resultados|Se separó el permiso para abrir de la acción de favoritos. Se corrigieron accesos a acciones incompatibles, enlace copiado, fecha judicial y aviso de ficha sin sumarios|
|Interrupción de carga|Se simula pérdida de conexión en un envío. Se comprueba el mensaje, la rehabilitación de la selección y el contenido al volver a entrar. Un lote puede cancelarse y reanudarse. La persistencia se contrasta contra el servicio|
|Navegación con teclado|Se eliminó la anidación de botones en enlaces. Se comprobó el foco en el detalle de usuarios y el retorno al cerrar con Escape. Se revisó el panel de auditoría porque el foco quedaba en la lista. La regresión añadida recorre el botón de cierre, el resumen técnico y el retorno al activador. Un caso con error de red comprueba el acceso al reintento|
|Permisos y fallos|Se corrigieron solicitudes anticipadas de OCR, acceso de REVISOR a un resumen administrativo, gestión de errores en publicación y presentación de búsquedas guardadas. La pérdida de permiso de lectura obliga a revalidar y retirar el visor|

## Límites

Los gestos táctiles de un dispositivo físico, navegación completa sólo con lector de pantalla, zoom elevado, contraste con fondos complejos, todas las combinaciones de filtros, impresión en papel, otros motores y comportamiento tras una jornada extensa siguen sin certificar. Validar con usuarios de Sala la comprensión del ámbito personal y compartido y la confianza en las citas OCR. Los escenarios de prueba con respuestas simuladas se mantienen separados de los que registran HTTP real.

## Contraste entre baterías y alcance de la evidencia

En [020c5d6](https://github.com/agustinc08/Galilei/actions/runs/52076233283) la batería con servicios simulados registró 25 pruebas de trabajo privado y 58 pruebas de interfaz. El segundo bloque generó 115 capturas de 11 tamaños y 11.315.124 bytes. Cada archivo se cotejó por nombre, firma PNG, cabecera de dimensiones, terminación y SHA-256. Esto comprueba el inventario. No se califican las 115 capturas como inspección manual ni como evidencia del servidor. El control de las vistas OCR de ese lote incluyó teclado, foco, etiqueta de edición, acciones, avisos y contraste muestral. Se corrigió después el rótulo de navegador que declaraba Edge en Linux.

El resumen visual incluía 116 registros con un escenario de acceso directo que remite a la cobertura del producto. A partir de 218b6a5 se separan mapeados, desconocidos, aprobados, fallidos y diferidos. El recálculo dio 115 aprobados de la batería visual y una referencia a la suite de producto. Los 29 casos de investigación se registran en el job de cliente, por separado. El inventario de las capturas de aplicación completa de c68c9f8 dio 262 PNG y 24.453.782 bytes. No se suman los escenarios de ambas baterías para estimar rutas únicas.

## Resultado del diagnóstico de contraste

Informe de [020c5d6](https://github.com/agustinc08/Galilei/actions/runs/52076233283) y [matriz de navegación](visual.csv). En 260 combinaciones de ruta y tamaño hubo 8.512 muestras de contraste elegibles y 730 excluidas por las limitaciones de composición. Se registraron 70 alertas por selector y pantalla, presentes en 40 combinaciones. El mínimo fue 3,86. El número de alertas no corresponde a 70 fallos independientes. Se reproducían seis colores en usuarios, búsqueda, detalles de sentencia, alias de jurisprudencia, perfil, documentos personales, resultados públicos y detalle público.

En fe597aa se corrigieron los textos secundarios de cinco hojas de estilo. La regresión exige cero alertas en muestras elegibles y comprueba además etiquetas y controles anidados en cada captura. Las 260 mediciones originales se conservan en el artefacto de 020c5d6 para cotejar la diferencia. Cero fallos de nombres, recorte, desbordamiento y anidación en ese diagnóstico. La verificación posterior se detalla a continuación.

## Revisión del diálogo y de la identificación del navegador

En [f674c3d](https://github.com/agustinc08/Galilei/actions/runs/52078981647) el informe con servicios simulados guardó 115 capturas, dos fallos de auditoría y una remisión al flujo de producto. Se verificó la integridad estructural de los 115 PNG y sus dimensiones. Los archivos responsive.json y accessibility.json identifican Chromium 156.0.8078.4, canal bundled, con las comprobaciones de OCR aprobadas. Esta comprobación resuelve G58.

Los dos casos fallidos de interfaz afectaban al cierre de auditoría. Al mover el fondo al interior del diálogo se exponían dos botones con el mismo propósito. El selector estricto no podía distinguirlos. En 2bf5b08 se conservó un botón de cierre visible y accesible, manteniendo el fondo como interacción opcional con puntero. Se amplió la prueba para exigir un único botón, volver a abrir, hacer clic fuera del panel y recuperar el foco inicial. Se conservan las pruebas de reintento, contenido en español y teclado. Corresponden al panel de auditoría del administrador, separado de la transcripción OCR.

En el recorrido con servicios reales de ese mismo SHA se contrastaron 260 entradas de navegación contra 52 rutas y cinco resoluciones por ruta, más dos capturas de tareas. Las 8.512 muestras de contraste medibles tuvieron mínimo 4,55 y cero alertas, frente al mínimo anterior de 3,86. Quedaron 730 exclusiones por condiciones de medición. No hubo alertas de nombres, controles anidados, recorte, ancho, ruta ni capturas faltantes. El [CSV](visual.csv) corresponde a f674c3d. Esta medición no sustituye una auditoría de accesibilidad completa.

## Resultado en 316d5bd

Las 58 pruebas de interfaz simulada pasaron tras la corrección del diálogo. Los 115 PNG de esa batería tenían dimensiones válidas y el informe dejó una referencia al escenario cubierto por el producto. Las pruebas con servicios reales incluyeron 260 navegaciones, cinco tamaños por pantalla. El mínimo de contraste se mantuvo en 4,55 sobre 8.512 muestras evaluables. Se verificó la estructura de 262 PNG incluidas las dos capturas de tareas.

La imagen de la consulta de un fallo mostraba la página 1 y el resultado de la búsqueda. El área central por debajo de la barra del PDF no contenía trazos visibles. Para la repetición se seleccionó el [canal Chromium completo de Playwright](https://playwright.dev/docs/browsers#chromium-new-headless-mode) en el flujo J901 de TEST. Se separó el texto del fixture en líneas dentro del ancho de la hoja y se añadió una comprobación de píxeles de tinta sobre una superficie clara antes de guardar la captura. Sólo se mide ese fixture. El umbral descarta un marco vacío sin sustituir la comprobación de la frase y los bytes.
