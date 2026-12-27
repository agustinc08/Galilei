# 17 · Hallazgos y correcciones

Los identificadores G se mantienen entre cortes y corresponden a causas y efectos observados, no al número de líneas ni de solicitudes. Se contabiliza una vez cada problema incluso si afectaba varias rutas. Se separan errores de producto, defectos del control de calidad y oportunidades operativas. Las líneas pertenecen al archivo **después del cambio en el commit citado**. Para reproducir el estado anterior comparar su padre en una copia aislada y ejecutar la regresión del commit en TEST. Las pruebas de interfaz pueden incluir correcciones de selectores posteriores.

El estado «corregido» exige una comprobación del caso o de su control automatizado. La certificación de toda la candidata se decide en el documento 18. Donde se usa un mock se prueba comportamiento de ese componente, sin atribuirle cobertura HTTP de aplicación completa. No se manipularon originales, credenciales ni políticas de retención.

## P1

### G01 · Publicación

**Corregido** · [8d78f52](https://github.com/agustinc08/Galilei/commit/8d78f52) · `server/src/sentencias/sentencias.service.ts:1374`

Publicar y archivar en paralelo podía devolver un fallo archivado a consulta. Se decidía con la lectura anterior a la transacción. Serialicé ambas acciones por sentencia y conservé el archivo al retirar.

**Regresión** · Carrera de publicación y archivo en PostgreSQL y prueba de estado al retirar. Véase `sentencias.workflow.integration.spec.ts, sentencias.workflow.spec.ts`.

### G02 · Decisiones editoriales

**Corregido** · [0939cd1](https://github.com/agustinc08/Galilei/commit/0939cd1) · `server/src/corpus/corpus-curation.service.ts:242`

Dos revisores con la misma versión podían reemplazar la primera decisión y su rastro. La escritura no contrastaba versión y estado. La modificación ahora es condicional y transaccional con el historial.

**Regresión** · Repetir con seis acciones, una decisión válida y conflicto para la obsoleta. Véase `corpus-curation.integration.spec.ts, corpus-curation.service.spec.ts`.

### G03 · Visor privado

**Corregido** · [730e9e2](https://github.com/agustinc08/Galilei/commit/730e9e2) · `client/src/lib/use-workspace-document-refresh.ts:1`

Abrir un archivo y retirar la concesión dejaba la vista en pantalla aun después de perder acceso. El ciclo de actualización no invalidaba la vista ante rechazo. Se revalida al volver y cada 15 s en primer plano. Se cierra ante denegación o tres fallos de red.

**Regresión** · Vista previa simulada con 404 y visor con sesión real de Juzgado, revocación, foco y recarga. Véase `final-stability.real.e2e.spec.ts, ux-workspace-ocr.spec.cjs`.

### G04 · Cola de Corpus

**Corregido** · [f0e9440](https://github.com/agustinc08/Galilei/commit/f0e9440) · `server/src/corpus/corpus-document-access.service.ts:665`

Comparar listado y contadores con recursos ajenos al ámbito de revisión. El universo de filas era demasiado amplio. Los filtros de visibilidad y alcance no eran comunes. Se restringieron las consultas y se rechazó el filtro desconocido.

**Regresión** · Consulta con filtros de revisión, variantes inválidas y contraste con pantalla del revisor. Véase `corpus-pagination.spec.ts`.

### G05 · Fecha judicial

**Corregido** · [60cee70](https://github.com/agustinc08/Galilei/commit/60cee70) · `client/src/lib/utils.ts:7`

Abrir una sentencia del 1 de marzo desde Buenos Aires podía mostrar el 29 de febrero, también al citar. Se trataba el día judicial como un instante local. Se conserva el día en UTC y se presentan localmente los eventos.

**Regresión** · Casos de utilidades y fecha explícita en ficha, detalle y consulta en Chromium. Véase `product-polish-utils.test.mjs`.

### G06 · Edición individual

**Corregido** · [8818d6f](https://github.com/agustinc08/Galilei/commit/8818d6f) · `server/src/corpus/corpus-curation.service.ts:175`

Intentar una modificación individual sobre documento no elegible podía alterar su clasificación. El filtro del lote no se aplicaba en la variante individual. Ambas comparten la política de alcance.

**Regresión** · Servicio de curación con casos excluidos y procesamiento masivo. Véase `ux-admin-polish.spec.cjs, corpus-curation.service.spec.ts`.

### G07 · Traslado documental

**Corregido** · [08acad6](https://github.com/agustinc08/Galilei/commit/08acad6) · `server/src/corpus/workspace-document.service.ts:1418`

Revocar la membresía o pasar un documento a personal durante un traslado podía permitir aplicar una decisión desactualizada. Lecturas de vínculo y ACL fuera de la escritura. Se verifican dentro de una transacción serializable.

**Regresión** · Pruebas de cambio de vínculo y revocación entre lecturas más carrera real en PostgreSQL. Véase `workspace-document.integration.spec.ts, workspace-folder-upload.security.spec.ts`.

### G08 · Acceso editorial

**Corregido** · [8439985](https://github.com/agustinc08/Galilei/commit/8439985) · `client/src/app/(admin)/sentencias/[id]/page.tsx:114`

JURISPRUDENCIA abría un fallo y la carga fallaba al consultar favoritos con rol insuficiente. Promise.all dependía de servicios de OPERADOR. Se consultan sólo capacidades admitidas y se mantienen lectura y descarga.

**Regresión** · Abrir fallo publicado con el rol editorial y verificar ausencia de peticiones privilegiadas. Véase `final-stability.real.e2e.spec.ts`.

### G09 · Permisos sobre sumarios

**Corregido** · [7cd3682](https://github.com/agustinc08/Galilei/commit/7cd3682) · `server/src/sumarios/sumario-status.ts:8`

El alta, el lote o el formulario general podían modificar publicación o actividad fuera de los permisos de las acciones específicas. Se propagaban estados sin distinguir el rol. Se comprueba la misma política por operación, se omiten los valores protegidos sin cambios y se controla el formulario.

**Regresión** · Intentar cambios sin permiso, editar sólo texto y comparar el estado tras la respuesta. Pruebas adicionales en hosted-editorial-cases.cjs. Véase `sumarios-estado.spec.ts`.

### G10 · Continuidad ante caída de PostgreSQL

**Pendiente de verificación completa** · [15d1aa3](https://github.com/agustinc08/Galilei/commit/15d1aa3) · `server/src/busqueda/search-pool.ts:14`

Al detener el clúster restaurado en 52076233283 la API dejó de aceptar conexiones y no pudo informar el estado degradado. Interrumpe las consultas y requiere reinicio. Los tres pools de búsqueda dejaban sin capturar el evento error de una conexión ociosa. Se reprodujo en los tres. Se maneja ese evento con registro limitado sin datos privados. No se reintentan escrituras ni se ocultan errores de consulta.

**Regresión** · Tres casos Jest rojos y luego verdes. En hosted-backup-drill.sh detener sólo PostgreSQL de la copia, exigir 503 de ready y 200 de live, recuperar conexión y login antes de interrumpir la API por separado. Véase `search-pool.spec.ts`.

### G68 · Conexión activa entre sentencias SQL

**Pendiente de verificación completa** · [04c62a1](https://github.com/agustinc08/Galilei/commit/04c62a1) · `server/src/busqueda/opensearch/opensearch-document.repository.ts:238`

Al interrumpir una conexión reservada por el proyector mientras mantenía un bloqueo o una instantánea, un evento de error sin receptor podía terminar el proceso. Ambas regresiones fallaron con un error sin manejar. En 52081608447 la API se detuvo al interrumpir PostgreSQL, sin traza que permita atribuir exclusivamente ese episodio a esta ruta. El pool retira su receptor al prestar la conexión. Ahora se vigila hasta devolverla, se rechaza la operación si se perdió la conexión y se descarta la sesión fallida. Es una causa distinta de la conexión ociosa de G10.

**Regresión** · Emitir el error durante el trabajo fuera de la consulta, tanto con bloqueo como en lectura repetible, y verificar rechazo, descarte y retiro del receptor. En TEST repetir la interrupción con una conexión real reservada por un proceso testigo. Véase `opensearch-document.repository.spec.ts`.

## P2

### G11 · Salud IA

**Corregido** · [b880938](https://github.com/agustinc08/Galilei/commit/b880938) · `server/src/ia/ia.controller.ts:14`

Consultar la ruta pública devolvía la dirección interna y los modelos del servicio de inferencia. Se devolvía la estructura interna. Se proyectan únicamente disponibilidad y mensaje.

**Regresión** · Verificar forma de respuesta pública sin direcciones ni modelos. Véase `ia.controller.spec.ts`.

### G12 · Inventario

**Corregido** · [9985953](https://github.com/agustinc08/Galilei/commit/9985953) · `server/scripts/dev/http-contract-inventory.cjs:55`

Comparar resolución pública de comparaciones con la matriz mostraba una operación protegida de más. El analizador no reconocía el alias del decorador público y las constantes. Se resolvieron contra la política Nest.

**Regresión** · Paridad de decoradores y 34 rutas públicas sobre 335. Véase `public-api-policy.spec.ts`.

### G13 · Carpetas

**Corregido** · [23f4576](https://github.com/agustinc08/Galilei/commit/23f4576) · `server/src/corpus/workspace-document.service.ts:394`

Enviar dos altas simultáneas con el mismo nombre en el mismo padre podía crear dos hermanas. Comprobación anterior a la inserción sin exclusión. Se bloquea propietario o espacio y se registran alta y cambio de nombre en transacción.

**Regresión** · Dos peticiones concurrentes, una sola carpeta. Repetir en carpetas personales y de dependencia. Véase `workspace-folder-upload.security.spec.ts`.

### G14 · Mensajes de Sala

**Corregido** · [2aed266](https://github.com/agustinc08/Galilei/commit/2aed266) · `client/src/app/(admin)/spaces/manage/page.tsx:183`

Crear una hermana duplicada o interrumpir la carga devolvía mensajes de otro recurso o sin vía de recuperación. Se reutilizaba el mensaje de la dependencia. Se distinguen el nombre existente y el error de conexión.

**Regresión** · Jornada en Chromium con carpeta repetida, conexión abortada y reenvío. Véase `final-stability.real.e2e.spec.ts`.

### G15 · Fuentes

**Corregido** · [8a880ea](https://github.com/agustinc08/Galilei/commit/8a880ea) · `server/src/corpus/document-source.dto.ts:1`

Enviar un nombre no textual producía una excepción al normalizar el valor. El contrato no comprobaba tipos al ingresar. Se agregaron DTO y validación previa al servicio.

**Regresión** · Solicitud inválida 400 y fuente sintética local con datos correctos. Véase `document-source-http.spec.ts`.

### G16 · Identidad OCR

**Corregido** · [5923cff](https://github.com/agustinc08/Galilei/commit/5923cff) · `server/src/corpus/ocr-page-contract.ts:1`

Sustituir una página por otra manteniendo cantidad podía atribuir texto a una página equivocada. La cantidad no validaba los números de página. Un control común compara identidades antes de persistir.

**Regresión** · Repetición, sustitución, secuencia esperada y persistencia del worker. Véase `corpus-ocr-worker.service.spec.ts`.

### G17 · Consulta móvil

**Corregido** · [a7d36f9](https://github.com/agustinc08/Galilei/commit/a7d36f9) · `client/src/components/consulta/consulta.module.css:627`

A 390 px se cortaba la opción de ordenamiento por fecha. El ancho reservado al orden era insuficiente. Se distribuye el control en móvil.

**Regresión** · Revisión de la etiqueta y geometría al alternar resoluciones. Véase `final-stability.real.e2e.spec.ts, ux-workspace-ocr.spec.cjs`.

### G18 · Clasificación por lotes

**Corregido** · [4a4602c](https://github.com/agustinc08/Galilei/commit/4a4602c) · `server/src/corpus/dto/curation-review.dto.ts:1`

Enviar ids numérico en lugar de una lista produjo HTTP 500 en el módulo de prueba. No se verificaba la forma del cuerpo. Se aplicaron DTO en nueve acciones.

**Regresión** · Supertest controlado con tipo incorrecto y casos 400 de aplicación completa. Véase `digesto-catalog-http.spec.ts`.

### G19 · Paginación

**Corregido** · [9e2d104](https://github.com/agustinc08/Galilei/commit/9e2d104) · `server/src/corpus/corpus-pagination.ts:1`

Solicitar página cero o un valor inválido devolvía de forma silenciosa la primera página. El fallback normalizaba valores enviados. Se valida el entero antes de consultar en colas, fuentes y documentos.

**Regresión** · Variantes límite en cinco rutas y listado paginado sobre datos reales de TEST. Véase `corpus-pagination.spec.ts`.

### G20 · Resumen de carga

**Corregido** · [098fd74](https://github.com/agustinc08/Galilei/commit/098fd74) · `server/src/corpus/workspace-administration.dto.ts:96`

Enviar rootFolderNames como cadena llegaba al tratamiento de arreglos y fallaba. Faltaban validación de nombres y cantidades y una defensa del servicio. Se agregaron ambas.

**Regresión** · Cuerpo inválido y resumen real de una importación cancelada y reanudada. Véase `workspace-folder-upload.security.spec.ts`.

### G21 · Búsqueda interna

**Corregido** · [4bf569d](https://github.com/agustinc08/Galilei/commit/4bf569d) · `server/src/busqueda/dto/busqueda-interna-query.dto.ts:1`

Parámetros repetidos y texto excesivo llegaban a la búsqueda sin una interpretación consistente. Consultas sin DTO equivalente. Se unificó la validación de texto, tipo y límite de 512.

**Regresión** · Casos de parámetros ambiguos en tres endpoints y búsquedas válidas. Véase `busqueda.controller.spec.ts, public-busqueda-query.validation.spec.ts`.

### G22 · Pantalla de Corpus

**Corregido** · [44b7db5](https://github.com/agustinc08/Galilei/commit/44b7db5) · `client/src/app/(admin)/corpus/page.tsx:23`

Un REVISOR recibía un 403 de estadísticas y perdía su bandeja de revisión. La carga dependía de un resumen administrativo. Se separó el resumen según rol.

**Regresión** · Chromium exige la bandeja, el filtro y cero peticiones al resumen desde REVISOR. Véase `final-stability.real.e2e.spec.ts`.

### G23 · Inferencia

**Corregido** · [2ed7c7a](https://github.com/agustinc08/Galilei/commit/2ed7c7a) · `server/src/ia/ollama.service.ts:57`

Una respuesta vacía, un vector inválido o un cuerpo incompleto podía pasar como éxito o acabar en error genérico. No se validaba todo el cuerpo y el plazo acababa al recibir cabeceras. Se valida el resultado bajo el mismo plazo y se informa 503.

**Regresión** · Casos inválidos y lentos controlados, indisponibilidad y persistencia real con modelos de ensayo. Véase `ollama.service.spec.ts`.

### G24 · Caché privada

**Corregido** · [9ec1d14](https://github.com/agustinc08/Galilei/commit/9ec1d14) · `server/src/auth/guards/jwt-auth.guard.ts:25`

Consultar una ruta protegida o denegada sin una política de caché uniforme permitía reutilización no deseada. Cabeceras aplicadas sólo en parte de los servicios. Se fuerzan private y no-store en la cadena de autenticación.

**Regresión** · Guard y comprobación de no-store en respuestas protegidas del ensayo de contratos. Véase `jwt-auth.guard.spec.ts`.

### G25 · Sincronización

**Corregido** · [70d170f](https://github.com/agustinc08/Galilei/commit/70d170f) · `server/src/busqueda/opensearch/opensearch-sync.worker.ts:96`

Al fallar el lote del outbox no se distinguía una cola detenida de una cola sin cambios. Una excepción se absorbía sin diagnóstico. El worker informa códigos acotados con límite temporal y mantiene el reintento.

**Regresión** · Simular fallo repetido, verificar diagnóstico limitado y progreso al recuperarse. Véase `opensearch-sync.worker.spec.ts`.

### G26 · Digesto

**Corregido** · [8818d6f](https://github.com/agustinc08/Galilei/commit/8818d6f) · `client/src/app/(admin)/digesto/[id]/page.tsx:29`

En una colección de más de 30 documentos se contaban elementos inaccesibles y la página siguiente no se podía consultar. El recuento y la selección no compartían criterio. Se aplicó el mismo filtro y navegación paginada.

**Regresión** · Página dos y casos de documentos no elegibles, regresión visual de administración. Véase `ux-admin-polish.spec.cjs, corpus-curation.service.spec.ts`.

### G27 · Calidad de evidencia

**Corregido** · [fe108e3](https://github.com/agustinc08/Galilei/commit/fe108e3) · `server/scripts/dev/http-contract-inventory.cjs:192`

Un caso con controlador parcial podía cubrir una validación de aplicación completa y un resumen incompleto podía interpretarse mal. Se mezclaban niveles de evidencia. El gate verifica entorno y campos íntegros y se ejercitan cuatro validaciones reales adicionales.

**Regresión** · Inyectar evidencia parcial en el informe de prueba y exigir rechazo. Véase `http-evidence.spec.ts`.

### G28 · Nombre original

**Corregido** · [fb3c88b](https://github.com/agustinc08/Galilei/commit/fb3c88b) · `server/src/corpus/workspace-document.service.ts:3743`

Subir un nombre de más de 255 posiciones podía truncar silenciosamente la extensión. El recorte precedía a la validación. Se preserva el nombre aceptado o se devuelve error por archivo.

**Regresión** · Lote Unicode en el límite y fuera del límite, nombre devuelto y bytes del archivo recuperados. Véase `workspace-folder-upload.security.spec.ts`.

### G29 · Novedades

**Corregido** · [3ed82b3](https://github.com/agustinc08/Galilei/commit/3ed82b3) · `server/src/busquedas-guardadas/busquedas-guardadas.service.ts:221`

Renombrar la búsqueda podía borrar la referencia de novedades. Se aceptaban blancos y valores nulos. Una modificación de nombre se trataba como consulta nueva. Se conserva lastViewedAt salvo cambio de consulta y se valida el cuerpo.

**Regresión** · Pruebas de actualización y lectura posterior a un cambio sólo de nombre. Véase `busquedas-guardadas.service.spec.ts`.

### G30 · Búsqueda guardada

**Corregido** · [60d68ec](https://github.com/agustinc08/Galilei/commit/60d68ec) · `client/src/app/(admin)/busquedas-guardadas/page.tsx:154`

La edición requería manejar JSON. Eliminar no pedía confirmación y algunos errores quedaban sin comunicar. Se expuso el formato técnico en el flujo básico. Se agregaron campos habituales, edición avanzada, aviso y confirmación.

**Regresión** · En Chromium cambiar nombre, cancelar el borrado y comprobar persistencia antes de confirmar. Véase `final-stability.real.e2e.spec.ts`.

### G31 · Detalle Corpus

**Corregido** · [4b3b5e5](https://github.com/agustinc08/Galilei/commit/4b3b5e5) · `server/src/corpus/corpus-curation-scope.ts:1`

Abrir un archivo sin fuente institucional elegible disparaba un 404 de curación. El cliente desconocía la elegibilidad de la fuente. Se expone la capacidad calculada y se evita ese pedido.

**Regresión** · Abrir un documento manual y exigir indicación de revisión no disponible, sin error HTTP. Véase `final-stability.real.e2e.spec.ts`.

### G32 · Lectura móvil

**Corregido** · [042253c](https://github.com/agustinc08/Galilei/commit/042253c) · `client/src/components/documento/DocumentoViewerLayout.tsx:30`

A 390 px el panel ocupaba el alto disponible y la bandeja de investigación tapaba el visor privado. Panel abierto por defecto y bandeja fuera de contexto. Se inicia cerrado en móvil y se conserva la selección fuera de la vista.

**Regresión** · Altura superior a 320 px, tecla de apertura, detalle de citas y selección persistente. Véase `final-stability.real.e2e.spec.ts, research-continuity.e2e.spec.ts, ux-public.spec.cjs`.

### G33 · Coste de listado

**Corregido** · [7018ee5](https://github.com/agustinc08/Galilei/commit/7018ee5) · `server/src/corpus/workspace-document.service.ts:2534`

Resolver las carpetas de 100 documentos provocaba 201 consultas de resolución. Verificación y carga individual por resultado. Se agrupa la lectura respetando los ancestros visibles.

**Regresión** · Contador de consultas, listado real y comprobación de las mismas restricciones. Véase `workspace-document.integration.spec.ts, workspace-folder-upload.security.spec.ts`.

### G34 · Metadatos de archivo

**Corregido** · [3d1a5ce](https://github.com/agustinc08/Galilei/commit/3d1a5ce) · `server/src/http-json-value.ts:1`

Consultar listado y detalle con un registro que incluye ubicaciones internas las exponía en la serialización. Se devolvía el modelo con campos internos. Se restringió el JSON de salida, también para registros anidados.

**Regresión** · Controlador con Prisma simulado y respuesta JSON inspeccionada por campo en el ensayo Nest real. Véase `pdf-metadata-response.spec.ts`.

### G35 · Enlace público

**Corregido** · [8439985](https://github.com/agustinc08/Galilei/commit/8439985) · `client/src/app/(admin)/sentencias/[id]/page.tsx:551`

Copiar desde una ficha apuntaba al JSON de la API y podía ofrecerse para estados no públicos. Se usaba el endpoint en vez de la vista. Se genera la ruta del lector para fallos activos publicados.

**Regresión** · Comprobar destino y portapapeles en Chromium sobre un fallo publicado. Véase `final-stability.real.e2e.spec.ts`.

### G36 · Selección de PDF

**Corregido** · [8439985](https://github.com/agustinc08/Galilei/commit/8439985) · `client/src/app/(admin)/archivos/page.tsx:51`

Al reemplazar el identificador podían permanecer archivos del anterior o consultarse identificadores incompletos. Panel sin reinicialización y consulta durante edición. Se valida entero, se confirma la consulta y se descarta el panel anterior.

**Regresión** · Probar entrada inválida, sentencia válida, nueva selección y 404 sin posibilidad de subir sobre el resultado anterior. Véase `final-stability.real.e2e.spec.ts`.

### G37 · Conservación

**Corregido** · [8439985](https://github.com/agustinc08/Galilei/commit/8439985) · `client/src/components/archivos/ArchivosPanel.tsx:125`

La pantalla ofrecía eliminar un PDF y la API lo rechazaba siempre. El control no reflejaba la regla vigente. Se explica cómo retirar el fallo de consulta preservando los adjuntos.

**Regresión** · Abrir explicación, comprobar ausencia de borrado físico y verificar 409 del servicio. Véase `final-stability.real.e2e.spec.ts`.

### G38 · Contrato de archivos

**Corregido** · [fadac16](https://github.com/agustinc08/Galilei/commit/fadac16) · `server/src/archivos/archivos.controller.ts:189`

OpenAPI prometía eliminación física y respuesta 200 en una operación que siempre conserva el PDF. El decorador no describía el contrato real. Se documentan conflicto y errores sin cambiar el servicio ni el gate.

**Regresión** · Jest detectó 200 sin 409. Ahora comprueba el contrato y en TEST se vuelve a descargar el original. Véase `pdf-metadata-response.spec.ts`.

### G39 · Acciones de sentencia

**Corregido** · [28419bd](https://github.com/agustinc08/Galilei/commit/28419bd) · `client/src/app/(admin)/sentencias/[id]/page.tsx:283`

Una interrupción al publicar dejaba un rechazo de promesa sin aviso y permitía repetir acciones pendientes. Faltaba manejo compartido de rechazos. Se informa que se debe verificar el estado y se controlan acciones pendientes.

**Regresión** · J9 interrumpe el envío antes de publicar, comprueba mensaje y 404 público, recarga y reintenta. Véase `jurisprudencia-j901.e2e.spec.ts`.

### G40 · Contenido del sumario

**Corregido** · [7cd3682](https://github.com/agustinc08/Galilei/commit/7cd3682) · `server/src/sumarios/dto/create-sumario.dto.ts:31`

Guardar un texto con sólo espacios o datos nulos en campos no anulables superaba la validación de actualización. PartialType omitía nulos y la longitud permitía espacios. Se validan texto no blanco y propiedades no anulables.

**Regresión** · Comprobar cinco cuerpos inválidos, además del 400 contra la aplicación completa. Véase `sumarios-estado.spec.ts`.

### G41 · Ruta OCR

**Corregido** · [7001bf4](https://github.com/agustinc08/Galilei/commit/7001bf4) · `client/src/components/layout/ProtectedContent.tsx:36`

Abrir el enlace directo con un usuario sin acceso podía iniciar la petición de la cola antes de la redirección. La autorización se evaluaba dentro del componente que iniciaba la consulta. Se comprueba antes de montarlo.

**Regresión** · Seis perfiles abren las rutas. Verificar cola sólo para cuatro roles y diagnósticos sólo para ADMIN. Véase `final-stability.real.e2e.spec.ts`.

### G42 · Comparación

**Corregido** · [965ecde](https://github.com/agustinc08/Galilei/commit/965ecde) · `client/src/components/comparison/ComparisonSelection.tsx:132`

Con un único fallo el botón se veía deshabilitado pero el enlace contenedor permitía navegar. La bandeja podía tapar la ficha de impresión y los documentos. Se montaba siempre el enlace y la bandeja se mostraba fuera del ámbito de investigación. Se activa el enlace desde dos selecciones y se conserva la selección al cambiar de vista.

**Regresión** · Una selección en la ficha, botón inactivo sin enlace, bandeja ausente sobre PDF y persistencia en la pestaña. Véase `final-stability.real.e2e.spec.ts, galilei-navigation.e2e.spec.ts`.

### G43 · Integridad de la certificación

**Corregido** · [9b13645](https://github.com/agustinc08/Galilei/commit/9b13645) · `server/scripts/dev/http-contract-inventory.cjs:233`

El control podía aceptar un resumen positivo sin casos de aplicación completa que lo justificaran. La verificación leía conteos agregados. Ahora reconstruye el catálogo y las coberturas a partir de la fuente y de los casos, y distingue una consulta que oculta la información de un permiso de lectura.

**Regresión** · Ejecutar el control sobre una matriz alterada de prueba y sobre el inventario completo. La primera se rechaza por incoherencia y el segundo es consistente pero falla por el contrato de borrado. Véase `http-evidence.spec.ts`.

### G44 · Detalle de auditoría

**Corregido** · [661a23a](https://github.com/agustinc08/Galilei/commit/661a23a) · `client/src/app/(admin)/admin/logs/page.tsx:113`

Con teclado, al abrir el detalle el foco permanecía en los registros y Escape no lo cerraba. Se podía operar detrás de la capa. La sección sólo declaraba aria-modal. Se cambió a un diálogo nativo con showModal, cierre explícito y retorno de foco.

**Regresión** · En ADMIN enfocar el primer registro, Enter, comprobar foco visible en Cerrar, Tab al resumen y Escape al registro en cinco tamaños. Con fallo de detalle se recorre Reintentar y se comprueba el cierre por botón. Véase `final-stability.real.e2e.spec.ts, ux-admin-polish.spec.cjs`.

### G45 · Pares de rol y operación

**Corregido** · [50c0646](https://github.com/agustinc08/Galilei/commit/50c0646) · `server/scripts/dev/http-contract-inventory.cjs:209`

La autorización de un solo perfil podía ocultar que faltaban pruebas para los demás roles de la operación. El control agregaba por ruta. Ahora lee las seis constantes del proyecto y comprueba cada admisión con éxito y cada exclusión con un 403 autenticado.

**Regresión** · Aportar dos rechazos del mismo perfil, un 401, un 404 y un 400. Sólo debe contar una exclusión. El recálculo independiente en c68c9f8 encontró 1.007 de 1.013 admisiones y 793 de 793 exclusiones. Véase `http-evidence.spec.ts`.

### G46 · Regresión PDF omitida

**Corregido** · [c3cf506](https://github.com/agustinc08/Galilei/commit/c3cf506) · `client/tests/pdf-match-mapper.test.ts:8`

El comando habitual de frontend no ejecutaba las pruebas existentes de correspondencia entre texto y página. La ejecución directa fallaba con ERR_MODULE_NOT_FOUND. Faltaba la extensión en el import de TypeScript. Se incluyó en la suite con resolución explícita compatible con noEmit.

**Regresión** · Ejecutar con Node 24 y strip-types. La prueba interna declara 17 casos, ningún mapeo falso. El runner de Node cuenta el archivo completo como una prueba. Véase `pdf-match-mapper.test.ts`.

### G47 · Contraste del texto secundario

**Corregido** · [fe597aa](https://github.com/agustinc08/Galilei/commit/fe597aa) · `client/src/app/consulta/sentencia/[slug]/sumario-detail.module.css:36`

En ocho entradas había ayudas, estados o identificadores de difícil lectura. Se registraron 70 alertas agrupadas en 40 pantallas de prueba, mínimo 3,86. Seis grises secundarios no alcanzaban 4,5 para texto normal en sus fondos. Se oscurecieron los textos afectados en las cinco hojas de estilo, conservando tamaños y disposición.

**Regresión** · Abrir las ocho entradas en los cinco anchos. Comprobar contraste, etiquetas de campos e interactividad sin anidamiento en las 260 combinaciones y dos estados de la jornada. Véase `final-stability.real.e2e.spec.ts`.

### G59 · Destinos de la sentencia

**Corregido** · [17f4be3](https://github.com/agustinc08/Galilei/commit/17f4be3) · `client/src/components/consulta/ConsultaResultadoCard.tsx:104`

En un resultado publicado desde Corpus, dos enlaces consecutivos llamados «Ver fallo» llevaban a la ficha y al visor. Era imposible distinguir su destino por nombre. Se reutilizaba el rótulo en la acción de detalle y en el visor cuando había PDF. Se conserva el segundo y se nombra la ficha «Ver ficha del fallo».

**Regresión** · Consultar el marcador de la sentencia publicada en jurisprudencia-j901, comprobar un enlace de cada nombre, sus rutas y el ancla de detalle. Se comprobó el estado anterior en reader-published-result.png de 52076233283. Véase `jurisprudencia-j901.e2e.spec.ts`.

### G62 · Cita y exportación de Sala

**Corregido** · [7d48af7](https://github.com/agustinc08/Galilei/commit/7d48af7) · `server/src/sentencias/utils/citation-formatter.ts:29`

Las dos citas de operator-published.png mostraban «Sala Sala H». Se reproducía con los nombres completos en las referencias exportadas y los visores. Se prefijaba Sala sin distinguir nombre y código. En la presentación de la cita y en la referencia de los paquetes se reconoce el prefijo. Se corrigieron los textos homólogos del cliente. Las referencias personalizadas y los campos originales se conservan.

**Regresión** · Guardar y publicar un fallo de Sala H, probar el código solo, mayúsculas, espacios, una cita personalizada y la exportación. De cuatro errores iniciales se pasó a 22/22 de servidor y 9/9 de cliente. Véase `jurisprudencia-j901.e2e.spec.ts, product-polish-utils.test.mjs, research-bundle.util.spec.ts, citation-formatter.spec.ts`.

### G63 · Acción de cierre del panel

**Corregido** · [2bf5b08](https://github.com/agustinc08/Galilei/commit/2bf5b08) · `client/src/app/(admin)/admin/logs/page.tsx:261`

Al colocar el fondo dentro del diálogo se exponían dos controles accesibles para cerrar. Dos pruebas de la interfaz simulada de 52078981647 dejaron de poder identificar el botón de forma estricta. El fondo se había implementado como otro botón. Se conserva el clic de fondo como interacción opcional y un único botón visible operable por teclado. Escape sigue cerrando el diálogo.

**Regresión** · Abrir el registro, contar un solo botón para cerrar, probar reintento, cierre normal y reapertura. Pulsar fuera del panel y comprobar retorno del foco al registro, sin cambiar las aserciones previas. Véase `ux-admin-polish.spec.cjs`.

### G64 · Bloqueo al solicitar un escaneo

**Corregido** · [5984140](https://github.com/agustinc08/Galilei/commit/5984140) · `server/src/corpus/document-source.service.ts:338`

Si fallaba la actualización de la fecha de inicio se conservaba una ejecución activa que impedía reintentar. En la prueba inicial quedó un bloqueo sin tarea programada. Se confirmaba el alta antes de guardar los metadatos. La creación, la fecha y el registro de la petición forman ahora una transacción. Se programa el trabajo sólo al confirmar. Al finalizar normalmente se actualizan juntos la ejecución y su fuente.

**Regresión** · Interrumpir el guardado de la fecha y repetir dos veces. Comprobar que no quedan filas bloqueando la fuente. El caso de integración intercepta la operación de Prisma y continúa con un escaneo real en el directorio sintético. Véase `document-source-consistency.spec.ts, document-source.integration.spec.ts`.

### G65 · Estado al recuperar escaneos

**Corregido** · [5984140](https://github.com/agustinc08/Galilei/commit/5984140) · `server/src/corpus/document-source.service.ts:97`

Un trabajo que terminara entre la lectura y la recuperación de arranque podía acabar etiquetado como fallido. La prueba inicial modificó su fuente aun sin recuperar la tarea. La actualización se limitaba por identificador. Se comprueba el estado en la propia escritura y sólo se marca la fuente de las filas efectivamente recuperadas dentro de la transacción.

**Regresión** · Simular una tarea ya completada al recuperar, exigir la condición de estado y verificar cero escrituras en la fuente. Ambos casos unitarios fallaron antes del cambio y pasaron después. Ver limitación de instancia única en el plan de mantenimiento. Véase `document-source-consistency.spec.ts, document-source.integration.spec.ts`.

### G66 · Cierre de un escaneo sin bloqueo vigente

**Corregido** · [7c248d7](https://github.com/agustinc08/Galilei/commit/7c248d7) · `server/src/corpus/document-source.service.ts:732`

Si una tarea antigua fallaba podía sobrescribir el último estado de una fuente recuperada y dejar una señal de error incorrecta. Antes del cambio se registró una escritura en lugar de cero. Cada etapa daba por hecho que aún era propietaria. Se condicionan inicio, contadores y cierre al bloqueo vigente. Ante error, liberar la tarea y registrar el resultado de la fuente se confirman juntos sólo si la ejecución mantenía el bloqueo.

**Regresión** · Hacer fallar la lectura de una fuente, con bloqueo ya liberado y con uno vigente. Comprobar en el primer caso que no se escribe y en el segundo que se libera el bloqueo y se marca la ejecución fallida. Véase `document-source-consistency.spec.ts`.

### G69 · Bloqueo de proyección sin liberación confirmada

**Pendiente de verificación completa** · [04c62a1](https://github.com/agustinc08/Galilei/commit/04c62a1) · `server/src/busqueda/opensearch/opensearch-document.repository.ts:451`

Un error al liberar el bloqueo se ignoraba y la conexión podía volver al pool. También se podía reutilizar una sesión en la que el rollback no se había confirmado. Se descartaba el fallo del desbloqueo. Ahora se comprueba su resultado. Sólo se reutilizan sesiones que terminaron correctamente y se conserva el primer error si falla la reversión.

**Regresión** · Simular error de desbloqueo, respuesta negativa y rollback rechazado. Verificar descarte de la sesión y propagación del error. Cuatro pruebas fallaron inicialmente. Pasaron las 15 de repositorio, sincronización y pool tras la corrección, incluida una comprobación nueva de unlock negativo. Véase `opensearch-document.repository.spec.ts`.

## P3

### G48 · Concordancia

**Corregido** · [a7d36f9](https://github.com/agustinc08/Galilei/commit/a7d36f9) · `client/src/app/(admin)/spaces/[workspaceId]/documents/[id]/page.tsx:433`

Buscar una sola coincidencia mostraba el sustantivo en plural. No había rama de singular. Se ajustó el contador.

**Regresión** · Buscar una frase única y comprobar el rótulo. Véase `final-stability.real.e2e.spec.ts, ux-workspace-ocr.spec.cjs`.

### G49 · Tipos de pruebas

**Corregido** · [2f834be](https://github.com/agustinc08/Galilei/commit/2f834be) · `server/tsconfig.test.json:1`

El control de tipos de aplicación omitía 56 diagnósticos de las suites de Jest. Faltaba configuración que reprodujera la resolución ESM de las pruebas. Se corrigieron los dobles y se añadió el paso a CI.

**Regresión** · Ejecutar tsc con tsconfig.test.json y las suites originales. Véase `tsc -p tsconfig.test.json`.

### G50 · Confianza OCR

**Corregido** · [a3972b6](https://github.com/agustinc08/Galilei/commit/a3972b6) · `client/src/app/(admin)/spaces/[workspaceId]/documents/[id]/page.tsx:512`

Un usuario podía interpretar la transcripción como texto comprobado sin ver el grado de confianza. El visor omitía contexto. Se presenta la confianza por página cuando existe y una advertencia al citar.

**Regresión** · Prueba del visor de Workspace con dato de confianza y llamada a cotejar el original. Véase `ux-workspace-ocr.spec.cjs`.

### G51 · Vistas vacías

**Corregido** · [60d68ec](https://github.com/agustinc08/Galilei/commit/60d68ec) · `client/src/app/comparar/page.tsx:275`

Entrar sin selección parecía un error y la impresión vacía ofrecía navegación ambigua. El componente no diferenciaba falta de selección. Se muestra el paso siguiente y un enlace único.

**Regresión** · Comparación sin datos y enlace de retorno desde impresión sin botón anidado. Véase `final-stability.real.e2e.spec.ts`.

### G52 · Nombre de ficha

**Corregido** · [8439985](https://github.com/agustinc08/Galilei/commit/8439985) · `client/src/app/consulta/sentencia/[slug]/page.tsx:95`

Abrir un fallo sin sumarios mostraba el título de sumario. Rótulo incondicional. Se identifica como ficha del fallo.

**Regresión** · Aserción sobre el rótulo de consulta de la sentencia sin sumarios. Véase `final-stability.real.e2e.spec.ts`.

### G53 · Impresión

**Corregido** · [5705706](https://github.com/agustinc08/Galilei/commit/5705706) · `client/src/components/sentencias/FichaSentenciaPrint.tsx:66`

La ficha mostraba sumarios y citas en blanco, indistinguibles de un fallo de carga. Se generaba una lista vacía sin explicación. Se aclara la falta de datos en la ficha y se conservan los PDF disponibles.

**Regresión** · Fichas pública e interna con PDF y sin sumarios ni citas. Véase `final-stability.real.e2e.spec.ts`.

### G54 · Teclado

**Corregido** · [28419bd](https://github.com/agustinc08/Galilei/commit/28419bd) · `client/src/components/consulta/ConsultaPublicaScreen.tsx:441`

Los accesos de gestión de Jurisprudencia incluían un botón dentro de un enlace y dos objetivos de foco. Se reutilizó un botón dentro de un elemento interactivo. Se conserva el estilo en el propio enlace.

**Regresión** · J9 exige el enlace sin botón anidado y navega con Enter. Véase `jurisprudencia-j901.e2e.spec.ts`.

### G55 · Navegación

**Corregido** · [965ecde](https://github.com/agustinc08/Galilei/commit/965ecde) · `client/src/components/ui/ButtonLink.tsx:11`

Las acciones con destino incluían dos nodos interactivos y podían duplicar el foco en el recorrido con teclado. Se componían un enlace y un botón. Se conserva sólo el enlace con sus variantes de estilo.

**Regresión** · Abrir resultado desde navegación y revisar el diagnóstico de controles anidados en pantallas reales. Véase `final-stability.real.e2e.spec.ts, galilei-navigation.e2e.spec.ts`.

### G56 · Código de búsqueda sin llamadas

**Corregido** · [4b58846](https://github.com/agustinc08/Galilei/commit/4b58846) · `server/src/busqueda/busqueda.service.ts:2020`

Una ruta privada antigua de puntuación y construcción de filtros ocupaba 591 líneas innecesarias, incluido su tipo. No tenía llamadas en la aplicación ni en scripts o tests. Quedó fuera del recorrido de búsqueda activo. Se quitaron tres métodos privados y el tipo, se retiró un parámetro interno sin uso en la lectura de metadata.csv y se activó el diagnóstico de variables y parámetros sin uso en src y test.

**Regresión** · Comparar el AST del servicio antes y después. Coinciden íntegros los 73 miembros conservados. Los bloques eliminados comienzan en 163, 2076, 2783 y 3224 del padre c3cf506. Pasaron 47 casos de búsqueda, roles, controladores y paquetes. La referencia del archivo posterior marca el primer método después del filtro retirado. Véase `busqueda.service.spec.ts, busqueda-advanced-acl.spec.ts, busqueda.controller.spec.ts, document-ingestion-package.spec.ts`.

### G57 · Resumen visual

**Corregido** · [218b6a5](https://github.com/agustinc08/Galilei/commit/218b6a5) · `client/ux-qa/reporter.cjs:38`

El resumen del control visual mostraba 116 escenarios y desglosaba sólo 115, sin indicar en la línea de totales el que se remitía a otro ensayo. El agrupamiento omitía la categoría de referencia a producto y las desconocidas. Se muestran aparte.

**Regresión** · Combinar seis estados y repetir sobre qa-report.json de 52076233283. Se contabilizan 115 PASS y una referencia, con cero fallos. Seis pruebas unitarias en self-test.cjs. Véase `client/ux-qa/self-test.cjs`.

### G58 · Navegador de la evidencia OCR

**Corregido** · [6b71cdd](https://github.com/agustinc08/Galilei/commit/6b71cdd) · `client/tests/ux-ocr-review.spec.cjs:258`

El JSON de OCR generado por Linux declaraba Edge Chromium sin usar ese canal. El dato estaba fijo en el test. El informe ahora usa motor, versión y canal del proceso y proyecto concretos.

**Regresión** · Descargar responsive.json de galilei-visual-qa. Comparar la versión y el canal con Playwright y el SO de ese job. La suite comprueba también el JSON escrito. Véase `ux-ocr-review.spec.cjs`.

### G60 · Recuento público

**Corregido** · [17f4be3](https://github.com/agustinc08/Galilei/commit/17f4be3) · `client/src/components/consulta/ConsultaPaginacion.tsx:37`

La misma consulta mostraba «1 resultado» en cabecera y «1 resultados» al pie. La paginación usaba el plural invariable. Se mantiene el formato numérico y se escoge el singular con total uno.

**Regresión** · Publicar una sentencia ficticia con término único, comprobar ambos textos de recuento y la página 1 de 1 en la consulta. Véase `jurisprudencia-j901.e2e.spec.ts`.

### G61 · Evidencia del visor público

**Corregido** · [17f4be3](https://github.com/agustinc08/Galilei/commit/17f4be3) · `client/tests/jurisprudencia-j901.e2e.spec.ts:170`

La captura de la prueba de publicación se obtenía con el encabezado visible, aun cuando el PDF no se había procesado. No acreditaba la búsqueda en el contenido. Se esperaba sólo el título. Ahora se espera el procesamiento de texto en el navegador y se verifica una frase de la primera página antes de guardar la captura.

**Regresión** · Buscar «Camara Nacional» en el original sintético recién publicado. Exigir una coincidencia, página 1, un visor con el fichero cargado y la descarga con el hash original. Véase `jurisprudencia-j901.e2e.spec.ts`.

### G67 · Aviso operativo de recuperación

**Corregido** · [7c248d7](https://github.com/agustinc08/Galilei/commit/7c248d7) · `server/src/corpus/document-source.service.ts:754`

Si PostgreSQL tampoco permitía registrar el fallo de la tarea se perdía el aviso de recuperación. La regresión inicial no recibió ninguna notificación. Se descartaban las excepciones del cierre. El fallo de persistencia y el de auditoría emiten señales distintas sin incluir el error original. El documento 16 explica el alcance y los controles del operador.

**Regresión** · Interrumpir lectura y escritura con un error que contiene una ruta ficticia. Verificar exactamente una advertencia fija y ningún detalle privado. Pasaron los cinco casos unitarios del escáner. Véase `document-source-consistency.spec.ts`.

### G70 · Evidencia visual de la hoja del PDF

**Pendiente de verificación completa** · [d68768a](https://github.com/agustinc08/Galilei/commit/d68768a) · `client/tests/jurisprudencia-j901.e2e.spec.ts:188`

En 316d5bd la búsqueda encontró la frase pero el área del PDF en la captura del navegador alojado fue blanca. Se midieron cero filas con tinta en el área central bajo la barra. El final de la extracción textual es independiente del dibujo del visor nativo. Se prueba ese recorrido con Chromium completo y se comprueba la presencia de trazos en la hoja. Se acomodó el texto sintético en cuatro líneas para evitar desbordar su ancho.

**Regresión** · Abrir el fallo, consultar la frase, exigir la primera página, medir filas con tinta sobre fondo claro en el marco, guardar la captura y cotejar el PDF descargado por hash. Se conservan todas las comprobaciones anteriores. Véase `jurisprudencia-j901.e2e.spec.ts`.

## Riesgos y decisiones que no deben confundirse con defectos corregidos

- **Contrato de conservación, bloqueante para la certificación.** El servicio en `server/src/archivos/archivos.service.ts` rechaza la eliminación incluso para ADMIN. La interfaz y OpenAPI ya explican el rechazo. La definición de una operación de eliminación que pueda tener éxito requiere una decisión funcional, jurídica y de conservación. El gate sigue contando la operación y exige 2xx. No se resolvió cambiando la regla, el inventario o los porcentajes.
- **Deuda de mantenimiento.** Planificar la actualización de ESLint, descomposición por responsabilidades y reducción de duplicados tras pruebas diferenciales. Se recomiendan en el documento 03. No se ha demostrado que cada repetición sea un defecto.
- **Precisión del OCR.** La pérdida de orden entre columnas y el bajo reconocimiento con ruido o rotación son limitaciones cuantificadas. Mantener cotejo humano y medir una alternativa sobre un conjunto autorizado antes de cambiar la segmentación o los umbrales de revisión.
- **Certificación de entorno.** Requieren evidencia adicional la paridad histórica, la aceptación de usuarios, la accesibilidad completa, la continuidad fuera de un mismo nodo, la carga sostenida en hora punta y las políticas de custodia.
- **Ensayo y evidencia.** Durante el trabajo se detectaron parámetros incorrectos en fixtures, selección de rutas públicas con sesión previa, ambigüedad de selectores móviles, operaciones concentradas sobre una cuota única y medición de la última ráfaga incompleta. Los registros de CI conservan los fallos. Se corrigió el instrumento y se mantuvieron las validaciones. No se clasifican como defectos de producto los errores introducidos sólo por el montaje del propio ensayo.
