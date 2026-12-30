# Experiencia de una persona que trabaja en una Sala

## Alcance de la evidencia

El bloque de carpetas y pertenencia a una Sala se hizo en Chromium sobre una compilación local de la rama `test`. Lo completan dos recorridos en Edge, uno con archivos y OCR, otro con jurisprudencia e investigación. La persona de prueba tiene perfil LECTOR, permiso para editar una Sala y permiso de lectura en un Juzgado. Para comprobar los cambios de destino se usaron también dos dependencias editables y una cuenta sin dependencias. Los nombres, expedientes, importes, personas y documentos son ficticios.

El navegador usó la interfaz compilada. El servicio de prueba en `127.0.0.1:4844` respondió con datos en memoria. El tráfico del navegador se limitó al origen local. Los selectores de archivos recibieron archivos PDF y una carpeta local. El recorrido observó el DOM, los controles, los mensajes y las respuestas del servicio de prueba. Esta evidencia cubre el comportamiento del cliente. Las afirmaciones sobre permisos efectivos, almacenamiento, extracción de texto, auditoría o sesiones del servidor requieren pruebas de integración independientes.

La jornada combina una sentencia de 14 páginas, una resolución de nombre largo con tildes, un escrito escaneado, una pericia mixta y un informe a dos columnas. Los documentos incluyen fecha, causa, capital e intereses. La carpeta de importación contiene un acta, una resolución en una subcarpeta y un tipo de archivo omitido. Los dos PDF de OCR proceden de los ejemplos sintéticos `sprint154a1-image-only.pdf` y `sprint154a1-hybrid.pdf` del proyecto.

## Matriz de las 25 acciones

**UI** indica que la interacción se comprobó en el navegador con el servicio sintético. El estado describe cada ejercicio y su límite. Las 25 comprobaciones se reparten entre perfiles y sesiones autorizados. La numeración corresponde al encargo. Primero se movió una resolución a Mis documentos y luego se compartió de nuevo para observar los dos sentidos del cambio de acceso.

| Nº | Acción | Estado local | Experiencia, comprobación y límite |
| --- | --- | --- | --- |
| 1 | Iniciar sesión | UI | El formulario condujo a la elección del área. Las credenciales pertenecen al escenario sintético. |
| 2 | Entrar en la Sala asignada | UI | El selector mostró dos destinos. Elegir una dependencia habilitó Entrar. El encabezado identificó la Sala. Se revisaron la lista vacía y el acceso de lectura. |
| 3 | Crear carpetas y subcarpetas | UI | El botón se habilitó al ingresar un nombre. Una repetición produjo un aviso y quedó una sola carpeta. Se pudo continuar sin recargar. |
| 4 | Organizar por causa, fecha y materia | UI | La ruta mostró Causa 729-2026, 18-09-2026 y Daños e intereses. Se verificaron las relaciones entre carpetas y el regreso al mismo destino al recargar. |
| 5 | Subir un PDF individual | UI | El corte inducido mostró un aviso de conexión. Se pudo volver a seleccionar el archivo y observar el procesamiento. La repetición informó el duplicado. |
| 6 | Cargar en lote | UI | Una resolución de nombre largo y un informe se incorporaron juntos. Ambos se localizaron en sus fichas. El nombre largo se ajustó en móvil. |
| 7 | Importar una carpeta | UI | Se revisó la selección antes de confirmar. El acta y la resolución quedaron en distintos niveles y el archivo omitido quedó fuera de la carga. |
| 8 | Cargar un escaneado | UI | El selector del sistema envió un escaneado de 165.013 bytes. Al elegirlo dos veces, el servicio de prueba recibió ambas partes y la lista conservó una fila. |
| 9 | Cargar un PDF mixto | UI | Se envió de una vez un PDF mixto de cuatro páginas y otro escaneado de diez. El recuento de tres originales permitió reconocer el duplicado. |
| 10 | Consultar progreso de OCR | UI | En cada documento se canceló la confirmación antes de iniciar. La secuencia de cola, procesamiento e interrupción permitió reintentar. Los estados fueron programados en TEST. La extracción nativa se contrasta en la integración. |
| 11 | Abrir el original | UI | Se abrió cada archivo y se descargó antes y después de la revisión. Las seis descargas coincidieron en tamaño y SHA-256 con los originales. |
| 12 | Comparar texto reconocido | UI | Se compararon imagen y transcripción en las páginas 1, 2 y 10 de los archivos respectivos. Se canceló una edición, se rechazó texto vacío y se aprobó una versión. La recarga leyó las correcciones en el servicio local. |
| 13 | Revisar advertencias OCR | UI | Aparecieron página sugerida, confianza 45,6 sobre 100 y advertencia de cotejo. La recomendación cambió tras la revisión. Se explicó la limitación de resaltado en imagen. |
| 14 | Buscar frases en el documento | UI | La búsqueda de TEXT SOURCE llevó a las páginas 1 y 3 del mixto con texto nativo. «daño moral» llevó a la segunda, con imagen. Se distinguió la coincidencia textual de la marca sobre el original. |
| 15 | Buscar entre documentos | UI | Buscar «intereses» devolvió cinco documentos. Limitar la consulta a una carpeta sin coincidencias mostró el estado vacío. Volver a la Sala recuperó los cinco resultados. |
| 16 | Aplicar filtros | UI | Se alternaron PDF y TXT y se invirtió el rango de fechas. Después se restableció un intervalo válido y se recuperaron los resultados. |
| 17 | Consultar fallos relacionados | UI | En la ficha se localizó el antecedente civil citado. En el menú de resultados se copió la cita y se leyó la confirmación con enlace. |
| 18 | Guardar una búsqueda | UI | Se abrió Guardar búsqueda, se canceló con Escape y se volvió a abrir. Se guardó «Daño civil · estudio de criterios» y se ejecutó desde la lista. El campo recuperó «daño». |
| 19 | Organizar colecciones | UI | Se creó «Sala civil · Responsabilidad contractual», se agregó un fallo desde una consulta y se escribió una nota privada multilínea. El diálogo se adapta a las cuatro ventanas ensayadas. |
| 20 | Comparar documentos | UI | Se eligieron dos fallos desde la evolución de cuatro documentos. Se verificó la selección en la URL de comparación y se leyeron las dos fichas. Se compararon resoluciones publicadas. |
| 21 | Compartir con autorizados | UI | La confirmación mostró como destino sólo la dependencia editable. Se canceló por teclado antes de confirmar. El documento volvió a figurar en Sala. |
| 22 | Trasladar documentos | UI | Se movió el informe a la carpeta de fecha. Otra resolución pasó a Mis documentos, tras cancelar una vez y confirmar en el segundo intento. El mensaje aclaró quién podría verla. |
| 23 | Descargar y exportar | UI | La resolución personal conservó su SHA-256. El informe de carga TXT identificó la imagen omitida. La exportación de colección activó una descarga de 22 bytes del servicio sintético. Ese último control acredita la interfaz y el nombre de archivo, sin validar el contenido de un ZIP real. |
| 24 | Consultar historial | UI de Sala | Dos cuentas comprobaron qué ve cada integrante. La responsable de la Sala consultó la actividad vacía y tres entradas sintéticas. Al pasar al Juzgado con permiso de consulta, el panel desapareció. El historial de investigación es independiente. |
| 25 | Cerrar sesión y volver a entrar | UI | Tras cerrar y volver a entrar se mostraron siete documentos. Se repitió la consulta al recargar y se comprobó el retorno al ingreso ante una respuesta 401 sintética. |

## Archivos, revisión e investigación

En Edge, el navegador envió cuatro partes HTTP multipart a un servicio efímero conectado a un almacén en memoria. El proceso cotejó las huellas con tres PDF sintéticos, incluidos los dos envíos del primero. Se conservaron 148 eventos, 34 capturas y 20 comprobaciones de lienzo con imagen. Las transcripciones, coincidencias y respuestas de revisión eran controladas. El ejercicio sirvió para comprobar lo que se ve al cotejar, cancelar y volver a intentar. La calidad de OCR se evalúa en un conjunto congelado separado.

Para los pasos 17 a 20 y la colección del 23 se utilizó una cuenta de OPERADOR con las acciones correspondientes. Se recorrió la secuencia a 390 × 844, 768 × 1024, 844 × 390 y 1366 × 768. El servicio sintético reutilizó el modelo de las pruebas de continuidad de investigación. En cada tamaño se conservaron 13 estados, entre ellos la apertura y el cierre de Guardar búsqueda, la selección de una colección y la comparación. En los dos diálogos se controlaron la posición del centro, los bordes y el ancho interior. Guardar desde el menú móvil requiere antes expandir Más acciones.

Los archivos locales de evidencia están organizados por recorrido. En `visor/FORMULARIO.md` se documentan el archivo seleccionado, las peticiones, la descarga y la corrección por página. En `D/viaje/modal2` se guardan los resultados de investigación por ventana, junto con los tiempos de interacción. Las rutas de evidencia se interpretan desde el panel local.

## Compartir, trasladar y consultar la actividad de Sala

Se repitieron los pasos 21 y 22 antes de consultar el historial. La primera cuenta, con perfil global LECTOR y permiso EDITOR en la Sala, compartió un informe desde Mis documentos y lo trasladó a una carpeta del expediente. Se comprobó en el DOM y en el registro de solicitudes locales que el cliente no mostró ni pidió actividad. Se cerró la sesión y se ingresó con otra cuenta LECTOR cuya membresía en la Sala era ADMIN.

La responsable vio primero el mensaje de registro vacío y la aclaración sobre documentos heredados. Tras recargar se verificaron tres entradas, las personas, la secuencia recibida y las fechas de Buenos Aires. Un evento del 15 de noviembre a las 02:30 UTC se mostró el 14 de noviembre. La interfaz realizó dos consultas al historial de la Sala. Al seleccionar el Juzgado con permiso VIEWER desaparecieron el panel y sus registros sin pedir actividad del Juzgado. Las entradas proceden de una respuesta preparada de forma independiente. Hace falta una prueba de integración para comprobar que el servidor registra cada cambio real de acceso.

El componente `spaces/manage/page.tsx` consulta el historial cuando la membresía es ADMIN. El método `activity` de `server/src/corpus/workspace-document.service.ts` también contempla a integrantes EDITOR sin perfil global ADMIN. Para un administrador global aplica `requireWorkspaceManagementAdmin`. El código consulta hasta veinte entradas por dependencia en orden descendente. Se mantuvo la visibilidad de la interfaz. Extenderla al perfil de edición requeriría una decisión funcional.

## Hallazgos técnicos y de experiencia

Con dos dependencias editables se observó información de la Sala anterior bajo el encabezado del Juzgado durante una respuesta lenta. Una importación preparada en la Sala seguía lista para confirmar al cambiar de destino. La prueba se detuvo antes de enviar ese lote. No se observó una escritura cruzada. La nueva vista separa las solicitudes, el contenido y los borradores por ubicación. Al cambiar de dependencia o carpeta se descarta la selección pendiente y se requiere elegir los archivos de nuevo. Durante una carga en curso los controles de cambio permanecen deshabilitados.

En móvil, el árbol de carpetas quedaba oculto pese a que la página cabía en el ancho exterior. Ahora se verifica que una persona pueda pulsar la fila, entrar en una subcarpeta y recuperar la lista desde el teclado. Los diálogos de traslado y uso compartido comienzan en Cancelar, contienen la navegación con Tab y devuelven el foco al disparador al cancelar. La comprobación incluye Escape y Mayús+Tab.

La separación entre el título y el borde del encabezado del selector a 390 × 844 pasó de 175 a 30 px. En escritorio la etiqueta Mover a quedó a 8 px del selector. Se corrigió el singular al informar una página, una subcarpeta o un archivo admitido. Los controles de plural verifican también cantidades distintas de uno.

La revisión de capturas permitió detectar otros tres problemas. Al repetir el nombre de una carpeta, el aviso quedaba 459 px por encima de la vista. Ahora aparece en el formulario, conserva el nombre ingresado y desaparece al editarlo. El selector de fechas mostraba dos veces el mismo aviso. Ahora ambos campos remiten a un solo mensaje. El botón para exportar las incidencias de carga pasó de 25 a 44 px de alto.

En Mis documentos se probó el cambio de acceso con una dependencia de nombre largo. El selector expandía el diálogo y dejaba ambos botones fuera de la ventana. Los límites de la cuadrícula, el ajuste del texto y el desplazamiento interno permiten identificar el destino y alcanzar las dos acciones. A 800 × 360, Cancelar quedó en la coordenada horizontal 468 y Compartir documento en 561. Se verificaron ambas acciones por separado.

En la vista de administración se corrigieron dos detalles adicionales. En una ventana de 390 px, el permiso «Administrador del espacio» necesitaba 163 px de texto y sólo disponía de 116. Tras separar el selector del botón de baja quedan 286 px útiles y el permiso propio sigue deshabilitado. La actividad sin descripción ahora aprovecha las etiquetas de auditoría existentes. El ejemplo `DOCUMENT_MOVE` muestra «Mover documento». Las descripciones completas se conservan.

## Controles locales de Sala

Se usó Chromium 159.0.8154.6 con escala de dispositivo 1, movimiento reducido y zona horaria de Buenos Aires. Las resoluciones móviles se emularon por tamaño de ventana. La presentación nativa de campos de fecha puede variar según el navegador y el sistema. El caso de fechas comprobó los valores de los campos, el orden del rango y la recuperación.

| Prueba | Resultado | Evidencia identificable |
| --- | --- | --- |
| Jornada sintética | 15 etapas de prueba y 23 capturas. Los 14 controles de interacción que fallaban inicialmente pasaron tras las correcciones. | `jornada.cjs`, registro de pasos y controles SALA-2 a SALA-5 |
| Cambios de destino | 19 controles corregidos, 12 capturas y reintento efectivo tras simular un error 503. | `alcance.cjs`, SALA-1 |
| Lista y administración | 42 capturas en 15 resoluciones de 360 × 800 a 3840 × 2160. Ninguna página excedió el ancho exterior. En el primer pase aprobaron 162 de 167 controles. | `matriz.cjs`, registro de `ensayo-completa-d` |
| Comprobación dirigida | Los cinco controles que agotaron la espera para poder hacer clic pasaron al repetirse con el mismo límite de 2600 ms a 430 × 932 y 1366 × 768. También se verificaron el cierre del menú, los avisos y el informe descargable. | `recheck.cjs`, 14 de 14 controles en `despues-menu-e` |
| Cambio de acceso con 228 caracteres en el destino | Los 20 controles fallaron en la vista anterior. Tras ajustar el diálogo se verificaron el área visible, el foco y las acciones a 800 × 360, 640 × 320, 390 × 844 y 320 × 480. En la última iteración, una espera de 2 segundos se agotó y la repetición completa aprobó los 20 controles con el mismo límite. | `compartir.cjs`, SALA-12 y `despues-compartir-g2` |
| Actividad y permisos | Seis etapas completas y 11 capturas por versión. Tres de cuatro controles detectaron diferencias en la referencia. Los cuatro aprobaron después del ajuste. Se comprobó el ancho disponible a 320, 390 y 480 px. | `actividad.cjs`, SALA-13 y SALA-14, `antes-actividad-b` y `despues-actividad-h2` |
| Regresión previa al ajuste de actividad | 14 de 14 casos aprobados en una ejecución con un navegador, sin omisiones ni reintentos. Incluye ocho pruebas nuevas de Sala y seis existentes de vista previa, búsqueda, carpetas y membresías. | `ux-workspace-sala.spec.cjs` y resumen `specs-todos-g` |
| Regresión con el nuevo caso de actividad | 14 de 15 casos aprobados, incluidos los nueve de Sala. Una comprobación existente agotó los 11 segundos de espera de la fila filename-match.pdf durante la búsqueda por nombre. Se conserva el resultado para contrastarlo con la repetición general. | `specs-todos-h2` y `ux-admin-polish.spec.cjs`, línea 683 |

Estos resultados proceden de iteraciones locales sobre el mismo clon. La repetición dirigida conserva en el registro las cinco esperas agotadas del primer pase. Los controles iniciales de escritorio detectaron una diferencia de nombre en el enlace de marca de la navegación común. Los tres análisis con axe del último recorrido de actividad finalizaron sin infracciones detectadas. Su alcance se limita a los estados comprobados.

Un primer pase de los seis casos existentes detectó dos problemas en las comprobaciones. La del área principal se ejecutaba antes de abrir la página. La del singular incluía el texto del siguiente botón en el recuento de la carpeta. Se movió la primera después de la navegación y se acotó la segunda al contador visible. Un tercer caso agotó la espera durante la carga del área de búsqueda. Se repitió el conjunto junto con los ocho casos nuevos sin modificar los límites de espera.

## Revisión de las capturas

Se compararon 50 pares de capturas de las iteraciones de Sala. Tres fueron idénticos y 47 mostraron cambios intencionales, incluida la navegación lateral común. Se comprobaron los cuatro canales de cada píxel, sin máscaras. La comparación registra la posición de desplazamiento para distinguir un cambio de encuadre al entrar en otra carpeta. Las diferencias se revisaron en 18 hojas y en los originales de los casos que requerían mayor detalle. Se conservaron las imágenes de referencia sin reemplazarlas.

El suplemento de actividad añadió 11 pares en cuatro hojas. Cinco pares fueron idénticos y seis reflejan los ajustes del permiso y del texto de actividad. El total de ambos bloques es de 61 pares, con ocho idénticos y 53 cambios intencionales. `comparativas-final.csv`, `revision-visual.csv`, `comparativas-actividad.csv` y `revision-actividad.csv` relacionan los archivos con sus huellas y la revisión de cada diferencia.

El índice local `indice-capturas.csv` reúne 208 imágenes de 18 recorridos. Incluye las 122 imágenes emparejadas, 42 de la matriz de tamaños y 44 de exploración o intentos intermedios. Las últimas se conservan para rastrear el proceso y quedan fuera del recuento de pares. El archivo `control-indice.json` confirma la existencia y las sumas SHA-256 de los originales, la correspondencia de cada par y las referencias a fuentes y pruebas de los 14 identificadores de `hallazgos.csv`.

## Alcance de las pruebas de integración

`client/tests/final-stability.real.e2e.spec.ts` contiene casos con servicios reales de prueba para la sesión, el alta de carpeta y subcarpeta, la interrupción y nueva carga de un TXT, el reingreso en otro contexto, la búsqueda dentro del archivo y la descarga. `client/tests/workspace-uat.e2e.spec.ts` verifica operaciones con documentos y la exploración de carpetas. La existencia de esos casos identifica cobertura prevista. Su ejecución sobre una revisión determinada debe contrastarse con el informe de pruebas y el identificador del CI.

El cliente ya está dentro del área principal de navegación. Por eso se conserva un único `main` y la sección Búsqueda y resultados se localiza como región con nombre. Las expectativas de visibilidad, texto y navegación se mantienen en las pruebas existentes. La expansión de una carpeta se comprueba sobre la propia fila, con el indicador de expansión, el atributo `aria-expanded` y el nivel de la fila hija.

## Reproducción

Los casos de regresión de `client/tests/ux-workspace-sala.spec.cjs` se ejecutan con el conjunto de pruebas UX del cliente. Usan respuestas locales de Playwright. El itinerario adicional de Sala conserva registros de pasos, resultados de controles, dimensiones, capturas, sumas SHA-256 e informes de accesibilidad en el paquete de evidencia separado. Los tiempos incluyen la espera del navegador, las capturas y los retardos del escenario. No representan latencia de producción.

## Cruce de evidencias

En la comprobación de los 25 gestos o tareas, los datos de la interfaz son sintéticos. Se utilizaron tres recorridos complementarios. En las pruebas con servicios integrados se identificaron siete acciones con comprobación directa del gesto central, dieciséis con cobertura parcial y dos sin acreditación específica de una jornada integrada. La correspondencia se detalla en el anexo externo `inventario/COBERTURA-CI.md`. El total de pruebas integradas y sus omisiones se desglosan en [Resultados](11-RESULTADOS-PRUEBAS.md). El estado de jornada completa con servicios reales queda PARTIAL. Las cuentas, documentos y dependencias cambian entre pruebas. Ninguna acredita por sí sola veinticinco acciones encadenadas de la misma persona.
