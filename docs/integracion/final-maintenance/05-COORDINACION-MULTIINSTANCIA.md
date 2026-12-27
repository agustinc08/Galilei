# Coordinación del escáner

La fila de `SourceScanRun` es la autoridad. Cada fuente admite como máximo un pedido activo mediante la clave única existente. El cambio aditivo 44 incorpora actor, número de intento, token aleatorio y vencimiento. No se exponen actor ni token por HTTP. El reloj es el de PostgreSQL. Los intervalos son 60 segundos de titularidad y 15 de renovación y sondeo. Cada sondeo consulta como máximo ocho candidatos. Una actualización condicional reclama la fila. Las instancias que no obtienen fila abandonan el intento.

|Situación|Efecto verificable|
|---|---|
|Solicitud simultánea|Un trabajo activo por fuente. Otro pedido recibe conflicto.|
|Reinicio|Solo se pueden recuperar solicitudes en cola o vencidas. Los registros previos sin solicitante terminan en fallo controlado. No se infiere una identidad.|
|Trabajo largo|Cada renovación exige intento, token, estado y vigencia. Los latidos no se superponen.|
|Fallo de conexión|Un error de renovación no confiere propiedad. La escritura debe obtener bloqueo de la misma fila, comprobar vigencia y volver a validar permisos.|
|Cambio de ruta o pausa|Se cancela la titularidad activa. La ejecución anterior no puede publicar su resultado.|
|Intentos agotados|Tras tres intentos de trabajo el siguiente reclamante registra el fallo sin procesar el árbol.|
|Cambio A → B → A|El archivo A conserva su identidad y bytes. La versión visible vuelve a apuntar a A y coincide con la extracción vigente.|
|Dos rutas idénticas|Se comparte el almacenamiento por contenido y extensión. Cada ruta evoluciona de forma independiente. Al divergir, una referencia histórica compartida conserva su carpeta.|

## Límite de la garantía

La entrega es al menos una vez. Un lector detenido puede reanudar cálculos cuando otro ya tomó el trabajo. El bloqueo de fila serializa la mutación con la reclamación. La publicación de la versión, extracción, vínculo y estado del archivo se confirma en la misma transacción. El inventario puede volver a leer un archivo tras una caída. No se promete una sola lectura ni un solo evento de la cola. La proyección converge por identificador. El almacenamiento inmutable precede a la transacción y puede quedar un objeto sin vínculo. Se inventaría para conciliación y se conserva.

La vía rápida compara tamaño y fecha de modificación. Una alteración que preserve ambos atributos necesita una comprobación completa de integridad. Al calcular SHA y al incorporar se valida el archivo abierto, ruta bajo la raíz, metadatos, límite de 20 MiB y estabilidad de la lectura. La segunda lectura debe coincidir con el hash de la primera. El soporte para una red institucional concreta requiere una prueba autorizada fuera de este ejercicio.

## Evidencias y operación

- `document-source.integration.spec.ts` usa tres conexiones Prisma independientes. Una barrera suspende un lector después del hash. Se comprueba el avance del vencimiento, se induce expiración, se cambia el contenido, se rechaza la escritura tardía y se verifica una única publicación, separación entre Salas, cancelación y reintento.
- `hosted-scanner-crash.cjs` usa procesos independientes y la base restaurada. Solo se sustituye la validación de UNC por la comprobación de una única raíz sintética. Se interrumpe el hijo durante el hash y se reinicia el clúster TEST. Tres procesos esperan la expiración natural. Se contrastan intento, extracción, bytes, permisos y proyección. La evidencia de esta prueba es `scanner.json`. El ensayo de OpenSearch comprueba de nuevo la proyección tras dos reinicios.
- Ante un trabajo vencido, verificar reloj, conectividad, solicitante activo, permisos y estado de fuente. Examinar intentos, duración y errores. Permitir recuperación automática. No borrar el bloqueo, editar tokens ni reenviar mientras exista titular vigente. Si el trabajo queda fallido, corregir la causa y volver a solicitar desde la interfaz con el administrador de la Sala.

Los resultados por SHA se registran en el acta indicada en [certificación](12-CERTIFICACION-FINAL.md).
