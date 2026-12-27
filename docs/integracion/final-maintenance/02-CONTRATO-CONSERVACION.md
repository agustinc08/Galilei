# Conservación y certificación de acceso

La resolución técnica mantiene el original. No autoriza expurgo, establece plazos ni sustituye la aprobación institucional.

|Objeto|Acción y límite|
|---|---|
|PDF judicial|Incorporar, consultar y descargar con permisos. La operación de borrado se conserva por compatibilidad.|
|Documento personal|Administración dentro del ámbito privado. La referencia puede retirarse sin destruir el contenido.|
|Referencia|Vincula una entidad con su documento. Retirarla no autoriza borrar el archivo compartido.|
|Proyección|Se puede reconstruir. La autorización depende del registro vigente, incluso con índices atrasados.|
|Sentencia archivada|Fuera de la consulta pública, conserva procedencia, archivo e historial. El contrato actual no permite republicarla directamente.|
|Texto OCR|Derivado trazable y revisable. Hay que cotejar el original antes de citar.|
|Temporal|Directorio de cada intento. Se limpia al salir, incluso ante un error.|
|Recuperable|Referencia personal retirada, sujeta a las reglas vigentes de su propietario. Sin purga automática.|

## Prueba obligatoria

`DELETE /api/archivos/{id}` declara `x-galilei-contract = judicial-preservation-v1`. Sin sesión devuelve 401, con un rol ajeno 403, con ADMIN e identificador inválido 400 y con ADMIN e identificador entero 409. El servicio no revela si existe el entero ni llama a persistencia. No hay evento de eliminación. La carga sí tiene un evento UPLOAD.

El caso real usa un fallo existente y verifica cada rol sobre su ID. Compara los bytes descargados contra el PDF cargado, el SHA-256 de almacenamiento, la fila ArchivoPdf, la sentencia, los metadatos de Corpus, archivos, vínculos y la auditoría PDF antes y después. Solo conserva huellas y cantidades. El ensayo de archivo exige ARCHIVAR, integridad de referencias y descarga administrativa, denegación a LECTOR, URL pública obsoleta 404 y retirada de la búsqueda en el recorrido J901.

El verificador compara el AST con el catálogo en ejecución y recalcula coberturas por operación y rol. La prueba de política exige controlador, handler, rol, método, declaración OpenAPI en ambas fuentes, conjunto exacto de respuestas, 409 esperado de la aplicación completa y huellas concordantes. El 400 se exige aparte. El 409 no aumenta los contadores 2xx ni ALLOW. Una ruta ordinaria requiere 2xx, las rutas públicas sin roles no requieren ACL y los conflictos ordinarios solo aportan evidencia negativa. El script `server/scripts/dev/test-contract-verifier.cjs` usa controles sintéticos separados del inventario real.
