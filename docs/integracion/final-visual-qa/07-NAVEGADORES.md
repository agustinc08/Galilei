# 07 · Navegadores y PDF

La matriz se ejecutó en Windows con perfiles temporales. Se separan los productos instalados aunque compartan motor. El conjunto local abarca los archivos de prueba ux-*.spec.cjs de la configuración de Playwright, ejecutados con datos sintéticos y un trabajador por navegador contra la misma compilación estática. Los trabajos con servicios efímeros y las referencias Linux de Chromium se registran en [Resultados](11-RESULTADOS-PRUEBAS.md).

| Navegador | Versión medida | Vistas de la matriz | Suite completa | Tiempo de la pasada aprobada |
|---|---|---:|---:|---:|
| Microsoft Edge | 159.0.4402.78 | 954 | 190/190 | 353 s |
| Google Chrome | 159.0.8154.113 | 954 | 190/190 | 354 s |
| Chromium | 159.0.8154.6 | 954 | 190/190 | 291 s |
| Firefox | 157.0 | 954 | 190/190 | 447 s |
| WebKit | 27.2 | 954 | 190/190 | 447 s |

Hubo 950 ejecuciones aprobadas en cinco pasadas completas. Son los mismos 190 casos repetidos en cinco navegadores. El resultado de WebKit corresponde a su segunda pasada completa. El ejecutable de WebKit no acredita Safari ni dispositivos iOS. Las pruebas de zoom real de pestaña usaron Chromium. En WebKit y Firefox las pruebas de copia verifican el texto entregado a la API del navegador. La lectura posterior del portapapeles nativo requiere las capacidades de Chromium.

### Incidencias de repetición

La primera pasada de WebKit terminó 189/190. En la consulta pública a 1440 × 900, Playwright agotó los 10 segundos esperando poder pulsar «Copiar fragmento + cita». La instantánea de accesibilidad mostraba el botón, la primera coincidencia y la página cargada. No acredita por sí sola que el elemento permaneciera estable. El recorrido se repitió cinco veces y aprobó las cinco. Se volvió a ejecutar la suite completa en solitario sin modificar implementación, espera, aserciones ni número de casos. El fallo aislado no se volvió a reproducir. No se atribuye una causa definitiva. Se conservan los tres registros en el volumen de evidencias, bajo suites/entrega/webkit, suites/investigacion1440/webkit y suites/confirmacion/webkit.

El autocompletado y el lector habían mostrado intermitencias diferentes en cortes anteriores. Se espera la vista inicial y la respuesta de búsqueda y sugerencias antes de navegar. La prueba de OCR verifica el mismo lienzo y su capa de texto en dos cuadros consecutivos. Se conservaron las tolerancias.

## Lectura de documentos

Las superficies son la consulta pública de documento (G19), el fallo publicado (G30), el original autenticado (G44), el lector de Corpus (G22) y los originales de Sala (G50). Se trabajó con PDF sintético, también con páginas verticales y horizontales, escaneadas y mixtas. Se probó el avance, el ingreso de página, el ajuste de zoom y ancho, la búsqueda y los resaltados disponibles, la selección, el panel, el desplazamiento, la descarga y la recuperación al fallar o cambiar de documento. El [registro](registro-defectos.csv) separa las incidencias PDF, ALT, CUR y SALA. El visor de Corpus incluye ajuste de página. Los mandos propios de un complemento del navegador varían por plataforma.

Los navegadores sin lector incrustado utilizable y el WebKit comprobado parten del lector compatible. Cuando el navegador admite su visor se puede alternar. PDF.js se carga bajo demanda. En los originales con una capa de texto se cotejaron la página y su alineación. En un escaneo sin texto, el OCR se distingue del original. El documento conservó sus bytes.

### PDF-14 · Limitación de observación en Edge

| Prueba sobre la compilación de cierre | Edge | Chrome |
|---|---:|---:|
| G44, texto en la toma visible a 1920 × 1080 | 8/8 | 8/8 |
| Al pasar a 1366 × 768 | 8/8 | 8/8 |
| Al desplazar a 844 × 390 | 0/8 | 8/8 |
| De regreso a 1920 × 1080 | 8/8 | 8/8 |
| HTML de control sin la aplicación, 419 px de desplazamiento | 0/4 | 4/4 |
| Mismo control sin desplazamiento | 4/4 | 4/4 |
| Abrir en nueva pestaña, archivos con bytes idénticos | 3/3 | 3/3 |
| Muestras visibles en la nueva pestaña | 15/15 | 15/15 |
| Cambio por teclado al visor compatible a 844 × 390 | PASS | PASS |

En la matriz, una captura de Chrome a 1920 × 1080 mostró el marco antes de que se viera el cuerpo. Se conservó y se inspeccionaron tomas sucesivas. El texto apareció en las ocho muestras de la repetición. En Edge el marco puede aparecer gris al capturarlo tras desplazarse. El ensayo `visor/metodos.cjs` repitió dos veces tres métodos con idéntico desplazamiento. La captura del viewport y la del elemento dieron gris. La captura de página completa mostró texto. Sucedió tanto en G44 (410 px) como en una página HTML independiente (419 px). Esto impide deducir qué llegó a percibir una persona delante de la pantalla a partir de una sola captura automatizada. Se reserva impacto P1 potencial para el entorno.

**Mitigación comprobada.** Con el foco en «Usar visor compatible», Enter abre la página, la capa de texto contiene la frase y se registraron 2.339 píxeles oscuros en el lienzo por navegador. «Abrir en nueva pestaña» también funcionó con teclado. Se comprobó el archivo original mediante SHA-256. Se mantiene la elección del lector del usuario. Cambiarlo automáticamente al redimensionar podría interrumpir una lectura en curso.

Para resolver la duda queda una comprobación presencial en un equipo aislado con Edge. Usar el mismo PDF sintético, reducir la ventana a 844 × 390, desplazar la página y contrastar el monitor con los tres métodos de captura. Si falta contenido en pantalla, conservar versión, zoom, desplazamiento y muestra independiente. No usar documentación judicial real.

Los informes locales están bajo `visor/final14-*`. La serie de G44 usa los sufijos `lector-Rd01bW` y `lector-SMV3fB`. Los controles de captura terminan en `metodos-Xplidi` y `metodos-deWH9Q`. Las composiciones revisadas son `hojas/control-pintura-edge.png` y `hojas/lector-final.png`. Se preservan los primeros ensayos fallidos en Chrome. El instrumento inicialmente bloqueaba recursos internos del lector y luego intentó preparar la identidad sintética dentro de su marco. La repetición limitó la preparación a la página principal local, admitió solo los recursos internos del lector y conservó el bloqueo de red externa. Se comprobó que las repeticiones finales no registraron errores.
