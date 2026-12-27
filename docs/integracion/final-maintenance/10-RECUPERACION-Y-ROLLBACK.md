# Recuperación y reversión segura

## Alcance comprobable

El ejercicio sólo puede actuar sobre los procesos creados por `server/scripts/dev/hosted-test-services.sh` en el directorio temporal del ejecutor Linux hospedado. Exige loopback, rama autorizada para el perfil prolongado, identificador de JVM, clúster independiente, PGDATA resuelto y base de ensayo comprobada por el guard. No usar esas órdenes en un servidor compartido. Duraciones y resultados corresponden exclusivamente a los artefactos del SHA y al [acta](12-CERTIFICACION-FINAL.md).

|Incidente o cambio|Prueba|Evidencia mínima para reanudar|
|---|---|---|
|Actualización aditiva|Migrar una base vacía por escalones, comprobar filas testigo y checksums, repetir hasta no aplicar nada|44 migraciones intactas, incluida la ampliación, y la misma fila. Ver `upgrade.json`.|
|Corte PostgreSQL|Tres interrupciones de la copia restaurada con API viva y lectura en curso|La preparación devuelve 503 y la vida 200 durante el corte. La reconexión usa el mismo proceso. Se repiten identificación y lectura desde navegador. Ver `outages.json`.|
|API indisponible|Detener exclusivamente el hijo de prueba, acreditar indisponibilidad y relanzarlo|Preparación positiva, identidad correcta y consulta posterior. Se mide por separado de la caída de la base.|
|OCR interrumpido|Matar el hijo en el límite de procesamiento de Corpus y Sala, recuperar propiedad vencida, completar trabajo pendiente tras restaurar|Comparar intentos, páginas, hash de archivo, texto, ámbito y propietario. El fallo se inyecta al entrar en el procesador, la lectura del sucesor es real.|
|Escáner interrumpido|Interrupción de un proceso al calcular el hash y cuarto reinicio de PostgreSQL. Tres procesos independientes compiten al vencer el lease.|Un intento de reemplazo, un origen, un documento, una extracción y ACL conservada. Ver `scanner.json`.|
|OpenSearch indisponible|Dos ciclos sobre la JVM TEST tras comprobar el PID y el cese del servicio|Primarios activos, mismo documento testigo, proyección privada del escaneo intacta en ambas rondas. Ver `search-restart.json`.|
|Error de carga|Corte del navegador y reintento de los elementos fallidos|Sin duplicación de los ya aceptados. Ver recorridos de jornada y carga de carpetas.|

## Respaldo integral

1. Fijar el conjunto de prueba antes de la instantánea. Incluye usuarios, dos documentos privados, permisos de carpeta, OCR terminado y pendiente, revisión aprobada, una minuta con copia archivada y documentos de búsqueda sintéticos. Los escritores de esa base deben estar detenidos.
2. Obtener un manifiesto de tablas con recuentos y huellas de filas, un dump PostgreSQL en formato personalizado y una copia completa de los blobs. Calcular SHA-256 de cada archivo y de los contenedores de respaldo. Incorporar un marcador posterior para comprobar el límite temporal.
3. Detener el clúster de ensayo de origen. Inicializar un destino en otro directorio, restaurar sin reutilizar PGDATA ni almacenamiento y cotejar manifiestos, hashes y ausencia del marcador posterior. El ensayo restaura datos y relaciones de aplicación. No traslada roles globales del servidor ni políticas del sistema operativo.
4. Reconstruir V4 en un alias vacío, comparar la cobertura, el canario y los permisos. Una copia del índice por sí sola no permite recuperar los documentos.
5. Comprobar el OCR pendiente y la revisión, el acceso del lector habilitado y el rechazo del revisor sin permiso de carpeta. La referencia privada archivada debe seguir oculta incluso a su titular hasta restaurarla. Comprobar una sola clave física para las dos referencias antes y después.
6. Registrar duración del dump a verificación, indisponibilidad hasta restaurar la base e indisponibilidad hasta verificación completa. No confundir el tiempo del laboratorio con objetivos de recuperación institucionales. No se ensayó una restauración en caliente ni recuperación a cualquier instante.

## Rollback

El procedimiento de `hosted-backup-drill.sh` mantiene las 43 migraciones previas y el lockfile, y fija por objeto Git el esquema ampliado y el SQL nuevo. Compila la aplicación de compatibilidad `264f1479f7bd147fcab82a6cfbe0b042e25046b1` y la candidata. La primera es el punto de retorno histórico del ensayo. El comparador de reconocimiento es `82d599a`. No confundir ambas referencias.

La prueba arranca y cierra las aplicaciones por separado contra la misma copia ampliada. Comprueba acceso, lectura y hashes, verifica la corrección humana y la referencia archivada, vuelve a la candidata y restaura la copia privada. **El alcance es la reversión de aplicación sobre un esquema expandido**. No se revierten datos, no se prueban escritores de distintas versiones en simultáneo y no se autoriza un downgrade destructivo.

Ante un incidente real, el responsable debe aislar escrituras, detener reclamaciones, preservar originales, preparar una copia verificada y confirmar que no hay trabajos activos. Una versión sin fencing no debe consumir colas mientras existan trabajos de la nueva versión. Antes de volver a habilitar ingresos deben verificarse versión de esquema, paridad de índices, acceso por rol y carpeta, descargas por hash, aprobaciones y ausencia de reintentos acumulados. Si falla un control, mantener la copia aislada, conservar diagnósticos y escalar al responsable institucional. El ejercicio no autoriza aplicar el procedimiento en otro entorno.
