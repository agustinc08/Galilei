# 03 · Revisión de código y mantenibilidad

## Alcance verificable

Corte 8818d6f. El árbol de sintaxis de TypeScript cubrió los 581 archivos versionados JS/TS bajo client/src y server/src. El inventario por fichero incluye pruebas de servidor. Las pruebas del cliente viven fuera de src. Los conteos de líneas incluyen blancos y comentarios. Las señales estructurales sirven para priorizar la inspección manual. No representan una prueba formal de ausencia de defectos.

|Indicador del corte|Cliente|Servidor|
|---|---:|---:|
|Fuentes de aplicación|191|271|
|Pruebas bajo src|0|119|
|Líneas de aplicación|29.473|54.619|
|Uso explícito del tipo any|0|0|
|Bloques catch sin instrucciones|3|4|
|Identificadores setInterval o setTimeout|28|10|
|dangerouslySetInnerHTML|0|0|
|Llamadas al API SQL Unsafe de Prisma|0|1|

Se resolvieron los imports locales estáticos y no se hallaron ciclos en ese grafo. Las referencias por nombre dejan 57 posibles exportaciones aisladas, incluidas pantallas exportadas por defecto. No se usó ese conteo para borrar APIs. Las importaciones dinámicas, reflexión de Nest y tareas de operación necesitan revisión propia. La única consulta Unsafe identificada en el árbol de aplicación es SELECT 1, literal sin datos del solicitante en health.controller.ts.

## Resultado por área

- **Nest y contratos.** Los controladores suelen delegar en servicios. Las rutas de fuentes, resúmenes de importación, búsqueda y curación tenían entradas con tipos de TS que no realizaban comprobaciones al recibir JSON. Se añadieron DTO, validación de rangos y respuestas 400. El inventario ahora compara alias de decoradores con los metadatos reales. Los filtros evitan devolver la traza interna.
- **Transacciones.** La consulta previa de nombres no impedía dos altas de carpetas iguales. El bloqueo transaccional por dueño o dependencia cubre alta y renombre. Se serializó publicación frente a archivo y se condicionaron actualizaciones editoriales al estado y versión leídos. El costo potencial es espera entre operaciones de una misma Sala. Medirlo de nuevo con árboles grandes.
- **Documentos e índice.** La autoridad reside en las filas vigentes, sus ámbitos y permisos. Una proyección de OpenSearch puede atrasarse. El worker agrupa claves, limita la concurrencia, protege la ejecución con bloqueo consultivo y hace backoff hasta una hora, con límite de doce intentos. Se añadieron dos avisos cuando no puede tomar el lote o persistir la marca de reintento, sin términos del usuario y limitados a uno por minuto y tipo en cada proceso. Dos pruebas nuevas verifican la señal y que no se confirme una operación fallida.
- **OCR.** Validar cantidad de páginas dejaba pasar una respuesta con números incorrectos. Corpus y Workspace comparten el control de identidad de páginas. Mantener el resultado automático como derivado del original, la aprobación humana como operación versionada y los ensayos de pérdida de lease independientes de los de precisión.
- **React.** El refresco del visor comprueba acceso al recuperar foco y durante uso visible, corta solicitudes pendientes y libera el recurso al perder acceso. En Corpus se separó la consulta reservada de la cola del revisor. Digesto usa la misma población en contador y detalle, descarta respuestas al navegar y conserva la página en la URL. En la interfaz se distinguen fechas judiciales y marcas de actividad.
- **Errores silenciosos.** Los catch restantes sin instrucciones corresponden a almacenamiento opcional de selecciones del navegador, utilidades de interfaz, telemetría de búsqueda y decodificación defensiva de nombres. Registrar texto o una URL completa en esos caminos podría filtrar información. La telemetría debe alertar por ausencia de muestras desde el monitor externo.
- **Respuestas externas.** Al leer Ollama se valida tanto el cuerpo como el estado, se rechazan vectores no numéricos y borradores vacíos y se conserva el plazo durante la lectura. Los errores controlados conservan la última versión persistida.
- **Tipado y pruebas.** Se incorporó la compilación de las pruebas Jest con su configuración ESM al CI. Los 56 diagnósticos descubiertos al aplicarla se corrigieron, incluidos dobles y tipos que ya no seguían las firmas reales. Los controles de ejecución son adicionales al compilador.

## Deuda acotada

Se encontraron siete grupos de cuerpos idénticos de más de 220 caracteres en el corte. Son dos utilidades de fecha y ruta de carpetas, normalización para resaltado en ambos extremos, comprobación de existencia de sentencia en cinco servicios, normalización heredada de SQLite y PostgreSQL, creación de extractos y filtro de carpetas de fuentes. Se consolidó previamente la comprobación duplicada de páginas OCR. Evitar unir normalizadores de cliente y servidor sin probar Unicode, posiciones y dialectos, o cambiar filtros de autorización sin prueba diferencial.

|Prioridad de mantenimiento|Tamaño en líneas|Cambio pequeño que conviene aislar|Regresión requerida|
|---|---:|---|---|
|workspace-document.service.ts|4.142|Separar lectura de carpetas de sus mutaciones conservando el cliente transaccional|Propietario, permisos heredados y revocación durante uso|
|busqueda.service.ts|3.583|Encapsular selección de motor y proyección de resultados|Frase, tildes, contadores, fechas y búsqueda privada|
|spaces/manage/page.tsx|2.946|Extraer el estado de carga y reintentos|Lote parcial, cancelación y segundo envío|
|sentencias.service.ts|2.340|Acotar transiciones editoriales|Archivo, publicación simultánea y preservación de PDF|
|CopernicWorkspaceSearch.tsx|1.972|Separar peticiones y estado del visor|Orden de llegada, cambio de carpeta y pérdida de sesión|

No se reescribieron esos módulos en bloque. Un único ensayo corto no descarta fugas lentas ni demuestra la ausencia de interbloqueos. La evidencia dinámica y sus límites están en [rendimiento](13-AUDITORIA-RENDIMIENTO.md).

## Dependencias y portabilidad

En Windows aislado, Node 24.20.0 y pnpm 12.15.0, se cruzaron los dos manifiestos, el lock del monorepo, referencias en fuentes, scripts y herramientas con el árbol instalado. [Dependencias directas](dependencias.csv) contiene 6 + 13 entradas de cliente y 22 + 30 de servidor (runtime + desarrollo). Las cuentas por entorno incluyen transitivas y se solapan. Se observaron 48 + 306 combinaciones de cliente y 174 + 745 de servidor, 983 pares únicos nombre/versión en conjunto y 221 en producción. No sumar ámbitos, plataformas nativas opcionales ausentes o enlaces de pnpm. Instalación limpia con lock congelado y ambos builds en Linux y Windows en CI. Node 24 pertenece a la [línea LTS](https://nodejs.org/en/about/previous-releases). SQLite pasa tanto con binario como con recompilación del addon. La extracción PDF y Tesseract se certifican en Linux TEST, sin inferir paridad OCR en Windows.

El recuento de licencias con `pnpm licenses list --json` por ámbito arroja 804 MIT declaradas, 58 ISC, 57 Apache-2.0, 23 BSD-3-Clause, 14 BSD-2-Clause y otras. El único desconocido, pause 0.0.1, identifica MIT en su README instalado. Conservar avisos, revisar distribución de recursos PDF.js, MPL-2.0 (lightningcss, axe-core), CC-BY-4.0 (caniuse-lite), EPL-2.0 (elkjs) y las licencias de modelos, fuentes y ejecutables por separado antes de redistribuir. El inventario de paquetes no sustituye un dictamen de licencias.

Tres marcas de deprecación en el lock requieren seguimiento. ESLint 9.39.5 ya superó la [fecha de soporte del 6/8/2026](https://eslint.org/version-support/). Migrar en rama de mantenimiento con paridad de reglas, plugins, TS y configuración verificada. Rastrear prebuild-install 7.1.3 de SQLite y node-abort-controller 3.1.1 en sus dependientes antes de cambiar el árbol. Cero avisos en las dos auditorías del [run 52070040674](https://github.com/agustinc08/Galilei/actions/runs/52070040674) es una instantánea. El candidato sin referencia literal tsconfig-paths está también requerido por Nest CLI y el plugin de webpack en la misma versión según `pnpm --filter back why tsconfig-paths`. Quitarlo del manifiesto no recuperaría esa copia. No se forzaron actualizaciones ni se quitaron dependencias por coincidencias de texto.

## Nuevo corte de la candidata

En 965ecde, [archivos.csv](archivos.csv) y [modulos.csv](modulos.csv) permiten contrastar 589 archivos TS/TSX de src, 84 agrupaciones por ubicación y 52 pantallas. Se contaron 193 fuentes de aplicación en el cliente con 29.581 líneas y 274 en el servidor con 54.780 líneas, más 122 archivos de prueba en src del servidor. Las pruebas y scripts externos se validan por separado. El mismo análisis siguió dando cero ciclos de imports locales resueltos, cero usos explícitos de any en aplicación, siete grupos de cuerpos repetidos y siete capturas sin instrucciones en el cuerpo. Los nombres de fichero permiten volver a revisar cada señal. Los enlaces con apariencia de botón ahora tienen un componente propio y las bandejas de comparación y evolución comparten la decisión de visibilidad para evitar su aparición sobre lectores y formularios.

## Segunda revisión con diagnósticos de TypeScript

En c3cf506 se incluyó el test de mapeo de coincidencias a PDF que faltaba en la orden normal del cliente. Node 24 no podía resolver la importación sin extensión. Se admite la extensión TS explícita en el cliente de Vite con noEmit. Se verificaron los 17 casos internos sin correspondencias falsas.

En el cliente pasaron las opciones noUnusedLocals y noUnusedParameters. En el servidor se usó la configuración ESNext para pruebas y la configuración NodeNext para build. No ejecutar un único análisis CommonJS de pruebas y scripts mezclados, porque hay pruebas con import.meta y await de módulo. En la pasada exploratoria, las señales de parámetros o imports sin uso en utilidades independientes se conservaron como deuda. No se ejecutaron importadores operativos ni se cambiaron utilidades ajenas al ámbito de TEST.

**Cambio medido en 4b58846.** En BusquedaService, el compilador marcó applyFieldTerms y scorePublicCandidate. El único llamador de buildPublicHighlights era scorePublicCandidate. Se comprobó con búsqueda de referencias y lectura de las llamadas. La comparación del AST de la clase con c3cf506 da 76 miembros antes y 73 después. Los 73 se conservaron en el mismo orden con texto idéntico. El JS aislado transpilado con TypeScript ES2023 y CommonJS bajó de 102.814 a 88.221 bytes, 14.593 bytes de ahorro sobre ese fichero, sin mapas. Se quitaron 591 líneas, incluido el tipo privado. El balance del build completo incluye los demás cambios. Se retiró también un parámetro de ruta sin consumir en la lectura de CSV, conservando el argumento de la ruta ya resuelta.

Se ejecutaron 47 pruebas dirigidas en cuatro suites. En tsconfig.test.json se activaron ambos diagnósticos para aplicación y pruebas del servidor. Las 57 coincidencias iniciales de exportaciones con nombre único incluían 49 páginas. De las otras ocho, tres tienen consumidor en pruebas o scripts externos a src. Se dejan para confirmar compatibilidad antes de retirar SearchSyntaxHelp, ConsultaFiltros, getCurrentUser, canonicalizeStorageReference y normalizeSearchSummary. Que una función exportada no tenga usos literales internos no acredita que sea seguro quitarla.

## Recuento posterior a las correcciones

En 7c248d7, 29.604 líneas de cliente y 54.245 de servidor sin las pruebas de servidor. En el conjunto medido no se observaron ciclos de importaciones locales ni usos explícitos de any. Se detectaron siete grupos de cuerpos repetidos, siete bloques catch vacíos y 57 nombres exportados con una sola aparición en el árbol de src. Son candidatos a revisar con consumidores externos y pruebas diferenciales. El [inventario](archivos.csv) distingue el alcance del análisis sintáctico. No se afirma revisión manual de cada rama de ejecución.

Al simular fallos en el escáner se observó que un bloqueo podía confirmarse sin una tarea recuperable por el usuario, y que las escrituras de fin de trabajo no verificaban su vigencia. Se corrigió la secuencia de inicio, recuperación y cierre con transacciones breves, sin mantenerlas durante la lectura y el cálculo de hashes. Se añadió una señal operativa si no se puede persistir el resultado del fallo. Cinco pruebas unitarias y la comprobación local de tipos y lint pasaron. El control contra PostgreSQL se ejecuta en la suite de fuentes. Véanse los casos G64 a G67 y el [procedimiento de recuperación](16-PLAN-MANTENIMIENTO.md).
