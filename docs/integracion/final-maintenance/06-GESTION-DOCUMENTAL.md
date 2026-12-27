# Gestión documental privada

En **Mis documentos**, crear carpetas y subcarpetas con el contexto de la ubicación actual. **Renombrar** muestra el nombre existente y exige que siga vigente al guardar. En cada documento, **Organizar** agrupa cambio de nombre, copia, traslado y archivo. **Archivados** permite recuperar la referencia, elegir una ubicación válida y resolver conflictos sin sobrescribir.

|Operación|Precondiciones y efectos|
|---|---|
|Renombrar|Se conserva la extensión original incluso si se introdujo en otra combinación de mayúsculas. Se normaliza NFC, se recortan extremos y se rechazan rutas, controles y nombres vacíos o demasiado largos. Cambian título y nombre visible, se conserva el hash.|
|Copiar|Exige destino propio o raíz. Crea identidad, metadatos y extracción independientes con una referencia al mismo objeto almacenado. No copia permisos de Sala, vínculos judiciales, correcciones privadas de otra dependencia ni trabajos en curso.|
|Mover|Solo dentro de carpetas personales legibles por el titular. Compartir con una dependencia sigue siendo una operación separada, de cambio de acceso explícito.|
|Archivar|En una transacción se registra la referencia recuperable y sale el vínculo activo. La clave foránea impide retirar el documento mientras esté archivado. Las búsquedas y enlaces directos dejan de habilitar la consulta.|
|Restaurar|Se valida versión, titular, destino y nombre disponible. La carpeta anterior puede haber desaparecido. Elegir entonces una carpeta propia o raíz. Vuelve el mismo identificador sin recuperar permisos adicionales.|

## Contrato

`PATCH /api/personal/documents/{id}` recibe `action` y la versión ISO `expectedVersion` del listado. Admite `RENAME`, `COPY`, `MOVE`, `ARCHIVE` y `RESTORE`. Para copia y traslado hay que indicar `folderId` o raíz explícita con null. El archivo no admite destino. `GET /api/personal/archives?page=1` devuelve hasta 25 registros del titular. Las mutaciones serializan por propietario y usan versión para evitar pérdida de cambios. Un conflicto de nombre o versión devuelve 409, los datos inválidos 400 y los objetos fuera del ámbito 404. Se auditan acción, actor, referencias y ubicaciones.

Cada carga conserva sus límites de lote y 20 MiB por archivo. La copia vuelve a comprobar el tamaño. No se introdujo una cuota acumulada, un plazo de retención ni vaciado automático. Una copia consume filas y texto de extracción aunque reutilice el blob. La deduplicación física depende también de la extensión. El contrato anterior de DELETE personal sigue disponible para integraciones autorizadas y puede retirar la referencia y sus registros de forma definitiva. No es el comando de archivo recuperable. Nunca se llama desde el nuevo diálogo.

## Verificación

- `workspace-document-delete.integration.spec.ts` compara dos cambios con la misma versión, archivo y búsqueda, separación de titulares y bytes de la copia después de retirar la primera referencia.
- `hosted-personal-lifecycle.cjs` exige para cada rol la condición de propietario. Contrasta las transiciones del índice real, nombre Unicode, conflicto al restaurar y enlaces anteriores.
- `final-stability.real.e2e.spec.ts` utiliza el diálogo, cancela una operación, archiva, cierra sesión y recupera después de autenticarse de nuevo. La evidencia incluye `restaurar-privado.png`. La prueba de Sala comprueba la baja de un lector tras cotejar un original escaneado. Los casos de compartición existentes siguen siendo obligatorios.

Ver el [contrato de conservación](02-CONTRATO-CONSERVACION.md) para originales judiciales y el [acta](12-CERTIFICACION-FINAL.md) para los resultados reales.
