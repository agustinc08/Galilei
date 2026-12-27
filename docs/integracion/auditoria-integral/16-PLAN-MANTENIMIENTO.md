# 16 · Plan de mantenimiento sin eliminación automática

El plan es una propuesta para un responsable designado. Los umbrales son señales iniciales de investigación, sujetos a validación con una carga representativa. No cambian ninguna política vigente.

|Frecuencia|Responsable sugerido|Acción y evidencia que debe quedar|
|---|---|---|
|Diaria|Operaciones|Consultar live y ready por separado. Registrar caídas y tiempo hasta recuperar. Revisar 5xx, 429, errores de almacenamiento y los avisos de reintento del índice. Comprobar antigüedad de colas OCR y outbox, leases y última copia verificada. Registrar espacio y crecimiento por volumen.|
|Semanal|Operaciones y desarrollo|Revisar consultas lentas, p95/p99 por operación, esperas de pool, autovacuum y cambios de heap. Verificar rotación de logs y acceso a sus exportaciones. Revisar cambios del lockfile, licencias y avisos de dependencias directas y transitivas. Conciliar candidatos de archivos sin referencias en modo lectura.|
|Mensual|Administración de datos y seguridad|Restaurar una copia en infraestructura separada, verificar hashes, índices, consultas y pares permitido/denegado. Auditar membresías, concesiones heredadas, cuentas inactivas y cambios de rol. Medir tasas de incorporación y días hasta agotar el margen. Comparar índices y esquema con la versión vigente.|
|Trimestral|Responsable técnico y autoridad de la información|Ejecutar contingencia con pérdida de un componente, probar el regreso de la aplicación, revisar RPO/RTO reales, dimensionamiento, aislamiento de motores y deuda de arquitectura. Revisar retención, bloqueos de conservación y aceptación de usuarios.|

## Controles para intervenir

- Si falla un hash o una referencia obligatoria, suspender cualquier limpieza y aislar las copias afectadas. Conservar evidencia y escalar al custodio. No inferir que un documento se puede eliminar a partir de su antigüedad.
- Si readiness falla repetidamente, identificar primero base, almacenamiento o índice. No reiniciar servicios indiscriminadamente. Si el outbox crece sostenidamente comparar filas pendientes, fallidas y más antiguas con el progreso del consumidor y la versión de mapping activa. Ante OPENSEARCH_SYNC_BATCH_UNAVAILABLE u OPENSEARCH_SYNC_RETRY_UNAVAILABLE verificar conectividad y escritura de marcas sin copiar contenido al log.
- Investigar si queda menos del 25 % de disco libre, la proyección supera la capacidad en 90 días, el heap sobrepasa 80 % sostenido, el p95 de búsqueda supera 1 s en tres ventanas o crece la edad de la cola aun sin nuevas cargas. Identificar primero qué métrica superó su referencia y en qué período. Los umbrales no garantizan por sí mismos una buena experiencia.
- Ante una denegación inesperada, revisar estado, dueño, ámbito y rol efectivo con un caso sintético. Ante exposición suspender el acceso afectado mediante el procedimiento aprobado y preservar los registros sin divulgar contenido. El responsable de seguridad define el tratamiento del incidente.
- Tras un cambio de modelo OCR o de normalización ejecutar un conjunto fijo con la misma referencia, verificar texto y orden de página, y comparar los errores por tipo documental. Una versión nueva no debe sustituir automáticamente correcciones humanas.

## Conciliación previa a una política de retención

El ensayo hosted-ops-snapshot.cjs usa una transacción de lectura repetible, identidad del clúster y verificación de ruta en TEST. Recorre el almacenamiento autorizado sin seguir enlaces simbólicos. Contrasta tamaño y hash, separa referencias de objetos físicos e identifica temporales y posibles huérfanos. Compara eventos de borrado lógico, permisos y alcance. No ejecuta purga.

En el [ensayo bf748ae](https://github.com/agustinc08/Galilei/actions/runs/52068115482) hubo 727 referencias, 727 archivos físicos, dos candidatos por 123 B, cero ausentes, cero hashes o tamaños inconsistentes y cero temporales. Dos eventos de baja lógica comunicaron un candidato personal y otro de dependencia. La igualdad de conteos por sí sola no demuestra la identidad individual ni autoriza borrado. El código conserva los originales tras la baja y reconoce la posible reutilización de bytes entre referencias.

Antes de considerar una purga futura, la institución debe definir alcance por clase de documento, plazos y excepciones, titular de la decisión, bloqueos legales, custodia de originales y réplicas, política de logs, respaldo previo, doble comprobación de referencias y registro verificable. También debe fijar durante cuánto tiempo se conservarán copias retiradas de la consulta. Sin esa decisión, conservar y presupuestar capacidad. **Retención institucional pendiente de aprobación.**

En [52076233283](https://github.com/agustinc08/Galilei/actions/runs/52076233283) se extendió la conciliación por identidad anterior y contenido. Las 743 referencias correspondieron a 752 objetos físicos con 3.973.901 B totales. Los 14 objetos sin referencia actual sumaban 781 B y los 14 se vincularon con bajas lógicas. Cero claves sin conciliar, cero faltantes, cero inválidos y cero temporales. Se mantuvieron todos los objetos. El tamaño conjunto de los referenciados fue de 3.973.120 B. No interpretar la existencia de una baja lógica como autorización de borrado físico.

## Incidentes de escaneo de fuentes

Registrar las señales SOURCE_SCAN_RECOVERY_REQUIRED y SOURCE_SCAN_AUDIT_UNAVAILABLE de la aplicación sin añadir rutas, contenido, errores internos ni datos de sesión al registro. La primera indica que no se pudo confirmar el estado fallido. La segunda, que el registro de cierre no pudo guardarse. Verificar primero disponibilidad de PostgreSQL y el estado de las ejecuciones y la fuente mediante una cuenta habilitada. Comparar fecha de última actividad, resultado del escaneo, contadores, errores e historial. Si hay señales de interrupción conservar evidencia y confirmar con operaciones que el propietario anterior se detuvo. No liberar el bloqueo manualmente ni duplicar el escaneo mientras haya trabajo activo.

La recuperación de inicio supone un único proceso responsable. Al volver al servicio, comprobar que los trabajos realmente interrumpidos quedaron identificados y que los completados conservaron el estado final. Antes de reintentar revisar que la raíz de la fuente es la prevista. Conciliar archivos, hashes y alcance, reintentar una sola vez y seguir el progreso hasta confirmar el registro final. Si hay discrepancias o falta trazabilidad escalar al responsable de custodia y conservar ambas evidencias. La caída de la base durante todo el cierre puede requerir intervención. No se promete reparación automática de operaciones entre nodos.
