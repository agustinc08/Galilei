# Galilei · Bitácora de QA visual · TEST

## Tiempo contabilizado

Primer tramo del 29/12/2026 de 11:42:43 a 13:59:57 UTC. Se computan 137 minutos enteros. Reanudación del 30/12/2026 a las 11:51:46 UTC. Corte de este registro a las 2026-12-30 14:34:49 UTC. Se computan 163 minutos enteros del segundo tramo. **Total conservador de 300 minutos efectivos**. Se excluyó el intervalo entre sesiones. No se sumaron ejecuciones paralelas. El tiempo incluye la ejecución real de pruebas, análisis, implementación, controles y seguimiento del CI. La prueba institucional del Sprint B permanece diferida.

| Fase | Trabajo cubierto | Minutos de actividad concurrente |
|---|---|---:|
| A | Inventario, aislamiento y preparación | 70 |
| B | Pantallas, componentes y estilos | 200 |
| C | Resoluciones, navegadores y accesibilidad | 278 |
| D | Trabajo judicial y flujos | 193 |
| E | Corrección y regresión | 253 |
| F | Recertificación, evidencias y cierre | 180 |

Las fases se superponen. Las duraciones por fase son estimaciones por intervalos entre hitos UTC. Se atribuye cada intervalo a las letras activas de su encabezado, hasta el siguiente hito o el fin del tramo. Desde la reanudación al primer registro se asignan preparación y recertificación. Una letra repetida en el mismo hito cuenta una vez. La suma de las filas sobrestima el tiempo real. El corte versionado precede al commit documental. La hora final del CI y el tiempo al cierre están en el acta externa junto al panel de entrega.

## 2026-12-29 11:42:43 UTC · A

Inicio en Windows. Se leyó la misión y se inspeccionaron referencias, espacio, runners y carpetas de TEST.

## 2026-12-29 11:45:34 UTC · A · Preparación y aislamiento

Git ls-remote comprobó las tres ramas y la etiqueta. test=f7946e312a693866cdd8d4e1f699d78c26235f0d. CI 52508226379 en progreso, 5/7 ya aprobados. Clon independiente VQ29/test con solo test, en Windows con 3.093.368.832 bytes libres iniciales. Sin servicios de producción ni cuentas reales. Node 24.22.1 y pnpm 12.15.0 del runtime de pruebas, instalación filtrada y congelada del cliente, axe-core y pngjs en un auxiliar independiente. El control de tiempo usa UTC y no suma agentes ni perfiles en paralelo.

## 2026-12-29 11:56:44 UTC · A · B · C

Inventario actual de 52 páginas y 404, cinco motores o distribuciones operativos en perfiles temporales. Frontend inicial inmutable, proxy bloqueado, 6 identidades de prueba, D dedicado a capturas por margen en C. Reproducción de la ruta privada en blanco y estados cruzados en Sala. Inicio de la matriz de navegación con controles geométricos y axe-core.

## 2026-12-29 12:09:42 UTC · B · C · E

CI inicial 52508226379 completado. Siete trabajos aprobados y cinco artefactos verificados contra su digest en ci/. El manifiesto previo validó 888 archivos y los lotes históricos arrojaron 266 + 7 + 115 capturas. Comprobación dirigida del menú en Chromium. La primera corrección mantuvo el problema de foco al abrir. Se sincronizó con el pintado. La segunda pasada ya verificó contención, Escape, retorno del foco y cambio de ancho en vertical y horizontal. Selectores de investigación separados. Se lanzó el grupo de ocho regresiones locales en cinco navegadores.

## 2026-12-29 12:31:14 UTC · A → B · C · D · E

El barrido por teclado incluyó 1.154 observaciones en 53 rutas con Chromium de escritorio. Roles iniciales en paso3 a 1366 × 768 con 318 respuestas finales contrastadas, conservando 12 repeticiones por fixtures. Zoom real de pestaña en Chromium con extensión local de TEST, 530 celdas de las cuales 30 se repitieron sin bloquear los recursos nativos del lector. Catorce candidatas locales para revisión, sin aprobación de baseline. WebKit omitía destinos de menú con Tab. Se probó cada enlace en ambos sentidos. Nueve pruebas dirigidas finalmente aprobadas en los cinco navegadores. Se detectaron y corrigieron tamaño de página incorrecto en Auditoría, foco de bajo contraste, borde inválido al pasar el ratón y error de rango sin clase. Nuevo conjunto de once pruebas en ejecución. Síntesis de estados extremos a 390, 844 y 1366, incluidas las recuperaciones de conexión y sesión. El uso de memoria bajo concurrencia exige tandas de pocos procesos. Discos con 33,3 GB y 41,8 GB libres.

## 2026-12-29 12:43:42 UTC · B · C · D · E

Verificaciones de carga de archivo y revisión concurrentes. G41 incorporó control de orden de respuestas y corrección de página vacía. Se lanzaron las pasadas de redimensionado intermedia y de UX en cinco navegadores. Preparé recorrido de investigación con localizadores y datos de la suite de continuidad. Primera ejecución en Edge completó relación y cita. Guardar requiere contrastar el perfil con su contrato. Reservas en disco 34,7 GB en C y 39,3 GB en D.

## 2026-12-29 12:55:42 UTC · B · C · D · E

El perfil Operador completó los pasos 17–20 y 23 con datos de investigación en escritorio y horizontal. El perfil Jurisprudencia no está habilitado para guardar consultas. La comparación presentaba poco contraste y faltaban márgenes. Se corrigieron ambos y se agregó una aserción para el color y el ancho. La variante de 390 requiere Mostrar panel antes de navegar a citas. Se reprodujeron y compararon G38 → G36 y G13, con 6 tamaños, revisiones de imágenes y axe. La suite ampliada encontró la confirmación de contraseña ausente y una comprobación de 401 incompatible con variantes Chromium. Se validó la identidad de la única respuesta anónima permitida y la ausencia de otros errores. Las correcciones pasaron en Edge, Chromium, Chrome y WebKit. En Firefox, primer intento de esas dos pruebas excedió límites, y la instancia propia bloqueada en G20 se cerró tras validar proceso, perfil y procedencia, con nueva medición pendiente. La pasada de transición usa una compilación congelada anterior a las pruebas de G41 y OCR añadidas a lo largo de esta sesión. Se marcará por separado. Unitarias locales aprobadas tras EPERM en el sandbox.

## 2026-12-29 13:11:54 UTC · B · C · D · E · F

Publicado en test e49a320 y luego a85656e. El run 52523779540 despachó siete trabajos y falló la etapa de interfaz. Los dos problemas de solicitudes iniciales y el color de validación se corrigieron, pasaron seis casos con Vite en Windows. Se revisaron las superposiciones de Guardar búsqueda y Agregar a colección antes y después. Edge completó 52 estados del viaje de investigación sin desbordes ni reportes de axe. En las ocho muestras de los dos diálogos la distancia máxima al centro fue inferior a 0,01 px. El lote dirigido de Edge qa3 completó 8/8. En la matriz de transición se recorrieron 4.997 vistas. G20 y G45 en Firefox bloquearon la instancia con la impresión nativa, que pasó a registrarse como solicitud de impresión sin imprimir físicamente. La matriz cert1 comenzó a las 13:10 UTC sobre qa3 con ciclo de 19 vistas por página, control de región principal tras la carga y captura de las 18 geometrías únicas. En el lote anterior Firefox informó que no concede clipboard-read, por lo que se validará la llamada de escritura en Firefox y WebKit. Se conserva lectura nativa en Chromium, Edge y Chrome.

## 2026-12-29 13:22:30 UTC · B · C · D · E

Inspección visual de notas de seguimiento, grillas en búsqueda y tarjetas públicas. Reproduje en 390 y 1366 el borrado de un borrador ajeno al guardar, una lista de reportes obsoleta tras 503 y un duplicado relacionado con su propio identificador. Tras la corrección se conservó el texto, hubo cero filas antiguas y un solo PATCH válido. Las tres regresiones pasaron en Edge y Chromium. Solucioné la alineación de los botones de fichas y resultados al retirar reglas que pisaban display flex. El campo de origen de citas recupera el estilo del resto de la interfaz. Nuevas pruebas de WebKit y Firefox sobre qa5. El primer Edge completo de cert1 termina con las 954 vistas, sin desborde de la página ni hallazgos automáticos de axe en esas vistas. Disco local 36,36 GB libres, reserva de evidencia 39,18 GB.

## 2026-12-29 13:35:29 UTC · B · C · D · E

QA6 compiló y pasó TypeScript y ESLint. G05 en Edge y WebKit reprodujo 126 px extra a 1366, hasta 893 en la ficha móvil y un historial de la cuenta anterior si la respuesta llegaba tarde. Con QA7, 0 px extra y 8902 en ambos. Las dos pruebas de ficha y paginación pasaron en Chromium y WebKit. El primer CI tuvo 5 trabajos aprobados, 1 fallido y 1 cancelación a los 35 minutos (provisión lenta, además una señal en el recorrido 13). Se preservaron los umbrales funcionales y se amplió únicamente la ventana del job hospedado. Publicación de a5289d8 en test.

## 2026-12-29 13:48:36 UTC · B · C · D · E · F

Se inspeccionaron las 13 candidatas Linux del run 52530199814 y el fallo de foco del menú. Nuevos ajustes de posición en G02 y G15, foco en la barra y los diálogos, y entrega directa del Blob a PDF.js para que la recarga de OCR no lea una URL revocada. Se consolidó la evidencia local de 25 pasos con servicios sintéticos. La matriz cert1 terminó los 4 primeros navegadores y continúa en WebKit con intentos incompletos G01 y G09 por límites de pintado. Memoria libre por debajo de 1 GB. Se escalonan navegadores y se posponen las mediciones de rendimiento hasta disponer de un único perfil de prueba.

## 2026-12-29 13:59:57 UTC · B · C · E

Matriz intermedia completa tras recuperar 27 vistas en WebKit. Verifiqué el desplazamiento y las acciones de copia de G19, G30 y G44. Cajón móvil reparado y probado en 60 ciclos con y sin reducción de movimiento en Edge, Chromium y WebKit. Sin enlaces fuera de pantalla ni fallos de retorno al botón. Segunda candidata de CI expuso el ciclo de vida del PDF y el foco de apertura. Se repiten los casos en Vite.

## 2026-12-30 11:54:36 UTC · A · D · E · Reanudación

Se reconocen de forma conservadora 137 minutos efectivos del 29/12, desde 11:42:43 hasta el último hito de bitácora a las 13:59:57 UTC. Las verificaciones siguientes sobre Vite, compilación y tres commits de ese día se conservan sin sumar minutos. Se excluye íntegramente la interrupción. Reanudación del 30/12 a las 11:51:46 UTC. Se verificaron otra vez test, las dos ramas protegidas y la etiqueta. CI 52530199814 terminó 5/7. La tercera repetición en Chromium sin esperar el destino reprodujo la pérdida de la selección en la subcarpeta. El selector de la carpeta anterior desapareció sin emitir el cambio. Versiones alojadas en carpetas independientes de TEST.

## 2026-12-30 11:58:57 UTC · C · D · E · F

Se verificó la corrección de la transición de carpetas en 12/12 cortes de red de Chromium. La nueva prueba de arrastre falló en fin anterior al aceptar una segunda carga. La primera redacción del ensayo posterior encontró dos mensajes «Listo para buscar». Se acotó al nombre del archivo en la cola. Pasaron las dos regresiones en Chromium y WebKit y 11 escenarios en cada uno de Edge, Firefox y Chrome. TypeScript, ESLint y compilación fin10 verificados. Se publicó 9f179014e0d20d973a80a6c45910d2f046f89a1d en test. Iniciados CI 52743640401, matriz final y suite de 186 escenarios por navegador.

## 2026-12-30 12:09:06 UTC · B · C · D · E · F

Se revisaron las 53 capturas móviles de Edge en la segunda matriz. Se observaron mejoras posibles en las tablas de Archivos y Sumarios, la paginación de la consulta, las vistas de Corpus y la concordancia de Sala. La prueba de resumen de archivos advirtió además que la carga mixta ya no exponía el estado. Se corrigió conservando el aviso de error por separado. El CI 52743640401 informó dos actualizaciones de paquetes fuera de producción. Se regeneró el lockfile en carpeta aparte, se revisó el cambio y se verificó en modo congelado. Se recibieron, inspeccionaron y aprobaron 14 referencias visuales Linux (1.037.465 bytes). Se confirmó el guard y el alcance de publicación. Pendiente la comparación en un nuevo push.

## 2026-12-30 12:17:46 UTC · B · C · E · F

Sobre final11, ocho comprobaciones dirigidas por navegador de tablas, paginación, destino y estado de cargas. Las cuatro de OCR vuelven a aprobar en Chrome al acotar la preparación al documento principal. Continúan en paralelo el barrido anterior, sus regresiones completas y la comprobación actual de seis roles. En CI 52743640401 se detectó el cambio de semántica del resumen mixto y avisos de dependencias de desarrollo. Revalidar ambos con los ajustes locales.

## 2026-12-30 12:24:03 UTC · C · E · F

Roles confirmados en final11. Pasaron los 318 controles a 1366 y los 18 de navegación compacta. La reproducción independiente de Sala recogió dos envíos sobre final9 y una excepción al refrescar, luego confirmó una sola petición, alerta de actualización y estado de carga diferenciado en final11. En Firefox se investiga un resultado de 44,000061 frente a 44 px en el catálogo. Comenzó la prueba de paneles, teclado y zoom.

## 2026-12-30 12:34:23 UTC · B · C · E · F

El segundo barrido conservó las 4.770 combinaciones, sin ancho de página excedido. Pasaron los paneles plegables y 530 casos de zoom real sobre final11. Firefox informó un residuo de coordenadas, pero WebKit reveló un desnivel real de cuatro píxeles en G33. Se ajustó exclusivamente el filtro. La altura directa, la de layout y el estilo calculado se contrastaron en cinco anchos para los cinco navegadores en final12. La prueba de los tres estados aprobó en cada navegador. TypeScript y ESLint salieron 0 con aviso de sincronización de pnpm en sandbox. Resta repetirlos con el lockfile instalado y repetir las matrices con los últimos cambios. CI de 9f17901 confirmó los 77 recorridos sobre servicios.

## 2026-12-30 12:40:07 UTC · A · C · E · F

Instalación congelada del cliente resuelta en la copia de TEST. TypeScript, lint y las 68 pruebas aprobaron. Las 156 salidas coincidieron byte por byte en la recompilación. Publicado 33f821d en test. CI 52749654756 pide tar 8.2.2 y el control nativo todavía esperaba 8.1.12. Se corrigió la fijación de versiones sin relajar la igualdad ni los escenarios de extracción. Resolución congelada y validada offline. Siguen el barrido completo del cliente final12 y sus pruebas en los cinco navegadores. Se amplió a todas las combinaciones de roles en teléfono.

## 2026-12-30 12:50:31 UTC · C · D · E · F

Resultados de recertificación. 530 cambios de zoom confirmados con 318 evaluaciones axe por encima del 100 %. Edge y Chrome aprobaron 189 casos cada uno en compilación estática. CI de 33f821d pasó 14 comparaciones pero falló la espera intermedia de cambio de dependencia en Vite. Reproducción aislada con dos peticiones de StrictMode, la segunda eludía la pausa. Se retuvieron ambas lecturas y se verificaron el estado sin datos anteriores y el reemplazo tras completar la carga. Las 11 regresiones de Sala en Vite aprobaron, sin cambiar la aplicación.

## 2026-12-30 13:07:10 UTC · A · C · D · E · F

636 casos de rutas y roles en dos resoluciones, 45 exploraciones de paneles y 21 escenarios de estados extremos sobre final12. Una pasada de Firefox no completó G31 al montar la vista y se conserva para retomar. Colecciones interrumpía una carga diferida por una segunda navegación forzada de la prueba. Se comprueban el título de la lista y el enlace real de regreso y se usó ese enlace. Se verificaron los tres escenarios de Colecciones y cambio de dependencia en cada navegador. En GitHub el primer control de reversión rechazó la diferencia de lockfile. Se fijaron los objetos exactos de cada versión histórica y candidata. En local se aceptó el par revisado y se rechazaron seis cambios no esperados. Pendiente su validación en GitHub.

## 2026-12-30 13:20:34 UTC · B · C · E · F

Firefox repitió sus 189 casos completos con éxito. G31 se reanudó y cubrió las 18 combinaciones faltantes. 4.770 mediciones únicas de la interfaz y resolución. WebKit señaló una comparación de PDF entre dos lecturas separadas. Se midieron las dos capas de la misma página en cada uno de dos cuadros con las fuentes listas, misma tolerancia de 2 px. Pasó en cinco navegadores. Se publicó b14b4d0 exclusivamente en test. CI 52755718848 ya confirmó ambas instalaciones SQLite y la auditoría. Se midieron 36 recorridos de rendimiento sin otras suites locales y se abrió una repetición completa con las pruebas finales en los cinco navegadores.

## 2026-12-30 13:34:13 UTC · B · C · D · E · F

La medición pareada detectó que el control de página de Corpus cambiaba de ancho al recibir el PDF. G22 a 1366 desplazaba 917 px a la derecha y 48 px hacia arriba el botón Descargar. Se comprobaron las reservas de espacio en los cinco navegadores y cinco anchos, sin movimiento en los cinco controles observados. Nueva prueba detectó 99 px de diferencia en el campo original y pasó en los cinco motores con el ajuste. Una repetición de la suite mostró una intermitencia WebKit al cambiar de consulta sin esperar sus dos respuestas públicas. Se exigen ambas respuestas, carga inicial y ausencia de errores. Verificada la interacción del panel piloto a 360, 390, 768, 1366 y 1920 px. Falta la validación de enlaces finales.

## 2026-12-30 13:48:32 UTC · B · C · D · E · F

Las vistas de la compilación final14 se están midiendo de nuevo con 18 tamaños por navegador. Se completaron las 318 combinaciones de rutas y perfiles de escritorio. Se cotejó la cobertura visual mediante un registro de capturas efectivamente inspeccionadas y se preparó el cálculo de rendimiento. CI 52755718848 tiene seis trabajos aprobados. Resta el servidor con la prueba sostenida efímera de TEST.

## 2026-12-30 13:53:11 UTC · C · E · F

CI 52755718848 completó 7/7 sobre b14b4d0. Comprobación de artefactos por SHA y contenido, con 14/14 imágenes idénticas, 903 pruebas del servidor, 68 cliente, 77 recorridos integrados y 159 casos UX. Pruebas de las seis identidades en las dos resoluciones sin discrepancias. TypeScript, 68 pruebas locales de cliente y ESLint completados en la revisión del lector. Publicados 6810a77 y 718c7d6 en test una vez terminado el CI anterior. Nueva pasada completa en curso.

## 2026-12-30 14:01:43 UTC · B · C · D · F

Revisadas las 53 capturas de Chrome 1920 × 1080, incluida la ficha extensa de edición. En G44 el PDF apareció en la serie de cargas y cambios de tamaño de Chrome. Se aisló PDF-14. En Edge a 844 × 390 y en HTML independiente la captura del área visible da gris y la de página entera incluye texto a idéntico desplazamiento. En la misma página el visor compatible activado con Enter muestra la capa de texto y tinta en el lienzo. Las dos aperturas de tres originales en pestaña nueva conservaron las huellas y mostraron texto en 15/15 muestras por navegador. Se mantienen separados los intentos con recursos internos de Chrome bloqueados y con el guion de inicialización aplicado por error al marco. Las repeticiones finales de los ocho registros dirigidos terminaron sin errores. Sin cambios a los lectores nativos del sistema.

## 2026-12-30 14:10:55 UTC · B · C · D · E · F

Completada final14 con 265 secuencias de 19 pasos, 4.770 vistas únicas sin excepciones, 530 ampliaciones, 1.149 paradas de foco, 45 escenarios de paneles y 21 de estados extremos. Los 36 recorridos de rendimiento se ejecutaron del 30/12 14:02:40 a las 14:06 UTC sin otras suites locales. Se conservaron las variaciones favorables y desfavorables. Se iniciaron dos tandas complementarias de Playwright con 190 pruebas por navegador. El verificador cotejó seis CSV, catorce referencias y todas las huellas de la matriz (264.670.475 bytes). La reserva sobre el complemento nativo afecta a G19, G30 y G44. Se verificaron 212 pares y 124 fichas, incluida la observación externa.

## 2026-12-30 14:25:04 UTC · C · D · F

Firefox, Chrome, Edge y Chromium completaron sus 190 pruebas cada uno. WebKit completó 189 y agotó la espera de 10 segundos al intentar pulsar Copiar fragmento + cita a 1440 × 900. Se conservaron la traza textual y la vista del documento cargado. Cinco repeticiones dirigidas aprobaron sin cambios. Se inició una segunda suite completa de WebKit en solitario. El CI de 718c7d6 acredita integración, cliente, ambas instalaciones SQLite, dependencias y las regresiones visuales. Se retiró exclusivamente la copia duplicada candidata12 tras verificar por SHA-256 sus 156 archivos contra final12 (4.625.907 bytes lógicos).

## 2026-12-30 14:32:29 UTC · C · D · E · F

La pasada en solitario de WebKit completó 190/190, incluida la consulta de 1440 × 900 en 8,1 s. Se verificó por motor la última ejecución completa de 190 pruebas (950 en conjunto). GitHub Actions 52762276367 completó siete trabajos. Los seis artefactos descargados corresponden a 718c7d6 y coinciden con los digest publicados. Se comprobaron 14 referencias idénticas, 338 contratos HTTP, 291 validaciones, 1.824 combinaciones ACL, 77 casos contra servicios efímeros, 903 unitarias del servidor y 68 del cliente. La actividad sostenida tuvo 4.282 muestras en 30 ventanas de un minuto. Las tres ramas y la etiqueta coinciden con el alcance autorizado.

## 2026-12-30 14:34:29 UTC · B · F

Control del expediente. Se cotejaron las 808 evidencias inspeccionadas (741 contenidos distintos), las 53 vistas de Edge de 390 px y las 53 de Chrome de 1920 px. Los 124 casos están enlazados a sus pantallas. Se comprobaron 212 comparativas únicas y las cinco fichas con evidencia temporal o textual. El verificador aceptó los originales y rechazó diez alteraciones aisladas en memoria. Se contrastaron los mismos indicadores HTTP, ACL y de cobertura histórica en f7946e3 y 718c7d6. Los siete trabajos concluyeron sin pasos fallidos. La documentación registra los casos pendientes de material histórico, accesibilidad y el límite de observación del PDF en Edge.
