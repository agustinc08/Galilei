# Mantenibilidad y recursos

## Qué se midió

Análisis de TypeScript sobre el árbol sintáctico de 476 archivos `.ts` y `.tsx` de las dos aplicaciones, excluidos generados y pruebas. Se comparan 82d599a, el avance funcional 2636a45 y la separación de responsabilidades 2a40130. Por función se empieza en uno y se cuenta cada decisión, caso, bucle, captura y operador de cortocircuito. Se separan las funciones anidadas. El recuento aproxima caminos independientes, no acredita cobertura de ramas. Importaciones son módulos directos distintos. Los últimos 94 cambios de código de la base orientan la prioridad. Sus asuntos pueden mencionar reparaciones sin que esto mida incidentes.

|Archivo o método|Base|Tras incorporar funciones|Tras separar responsabilidades|Comprobación|
|---|---:|---:|---:|---|
|Procesador local, processPdf|31|38|21|Comparación de 40 transcripciones Windows, idénticas tras separar el procesamiento por página. Dos intentos como máximo.|
|DocumentSourceService, executeScan|45|49|44|Lectura de instantáneas extraída al escáner, pruebas de cambio de archivo y raíz, lease y publicación en servidor real.|
|WorkspaceDocumentService, peor función|29|40|30|persistWorkspaceVersion queda en 11. Las pruebas exigen restauración de versión y mismo SHA, y la escritura permanece dentro de la transacción.|
|Página personal, peor función|93|94|94|La edición se mantiene en un diálogo separado. Control de estado, cancelación y persistencia por navegador.|

El servicio documental conserva 4.193 líneas frente a 4.175 y pasa de 20 a 24 importaciones. Once cambios anteriores incidían en este servicio y siete en la página personal. Se aislaron publicación de versiones, revisión OCR y ciclo de vida privado. No se propone mover toda la autorización a un único servicio. Una cuenta global y la pertenencia a una Sala son condiciones diferentes. Se reutilizan los predicados de carpeta y el arranque de Nest con sus filtros y límites reales.

También requieren cuidado `CopernicWorkspaceSearch` (236), `CorpusSearchSourceAdapter.search` (155), administración de espacios (121) y `scoreCandidate` (84). Conviene separar estado del formulario y consulta al modificar esas funciones. Cambiar el ranking sin corpus histórico aprobado implicaría riesgo de relevancia. Se mantiene el comportamiento existente.

## Cambios medibles

- Listados personales y de Sala. Dos consultas pedían un objeto por página únicamente para contar. Ahora solicitan un agregado por extracción. Para diez páginas, el dato de recuento pasa de diez objetos a un entero. La integración compara con la cantidad real. En el cliente se utiliza la entrada del mismo índice durante el renderizado en lugar de recorrer la lista por cada fila.
- Ingesta. Se omiten dos lecturas de versiones para documentos recién creados. Para los existentes se conservan las comprobaciones. Las escrituras devuelven solo identificadores y el título necesario. Un conjunto de páginas que requieren OCR sustituye las búsquedas lineales repetidas.
- Originales. Publicación de objetos por contenido y extensión. Una copia personal agrega referencias y extracción, sin volver a escribir el archivo. La caché de verificaciones conserva el límite de 1.024 rutas y exige la misma identidad de archivo. No se borran objetos huérfanos. El inventario de retención compara hashes, referencias vivas y candidatos de prueba.
- OCR. El prototipo de raster sin comprimir elevaba el pico medio temporal a unos 5,9 MB. El derivado PNG en gris lo redujo a 523.808 bytes frente a 684.310 de la base Windows en desarrollo. El promedio de picos RSS de Node aumentó de 122,3 a 154,6 MB. La CPU de Node pasó de unos 23 a 150 ms/página. Esta métrica excluye los procesos hijos. Véanse las mediciones Linux para el costo completo. La calidad no es gratuita.
- Búsqueda. El predicado de elegibilidad para reconstruir, comparar y sincronizar se mantiene en un único sitio. La prueba del repositorio y las del índice pasaron de 33 a 34 casos. Se conserva el índice por propietario y fecha de archivo y el de estado y vencimiento de escaneos. No se retiran índices de baja utilización sobre evidencia sintética de corta duración.
- Dependencias. No hay bibliotecas de ejecución nuevas ni cambios de lockfile. El codificador PNG usa zlib de Node. Los informes de compilación cuentan bytes lógicos y asignados en el mismo sistema de archivos. Los enlaces físicos de capturas son temporales del runner. El tamaño del clon, dependencias, historial y artefactos se informa por separado.

La matriz por archivo, inventario de recursos, diferencial y pruebas asociadas se adjuntan al acta. No se utiliza el número de líneas como objetivo ni la existencia de pruebas como sustituto de cobertura de código.

## Inventario físico acotado al clon

La captura de la auditoría en 82d599a contabilizó 782 615 145 bytes lógicos. En 10c61d2 se midieron 791 378 807 bytes con el mismo recorrido sin enlaces simbólicos, una vez por identificador de archivo. Los 23 archivos adicionales bajo dependencias corresponden a los 7 164 925 bytes de caché local de Vite tras probar el navegador. La diferencia de dependencias instaladas al descontar esa caché es cero. Se mantienen los 14 paquetes de mayor tamaño y no cambió el lockfile. El resto incluye historial, código, Prisma generado y las compilaciones locales de ensayo. Se excluyó la evidencia guardada fuera del clon.

Sólo se repitió un contenido entre los archivos versionados examinados de más de 512 bytes, fuera de documentación y test-fixtures. Corresponde a los dos PDF de prueba de deduplicación de `server/scripts/dev/fixtures/corpus`. Se conservaron ambos. La medición no es una autorización para limpiar archivos ajenos, almacenes reales o respaldos.
