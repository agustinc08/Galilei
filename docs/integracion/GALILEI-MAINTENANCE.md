# Mantenimiento de Galilei

Para revisar una candidata, consultar el inventario sanitizado del job aislado y confirmar el SHA del reporte y el gate posterior de HTTP y ACL. [Procedimiento y alcance](GALILEI-HTTP-ACL-FINAL-CERTIFICATION.md)

Para validar cambios del addon SQLite, usar los jobs `Native SQLite` de la rama de certificación. El smoke comprueba el módulo cargado, la extracción del tarball del paquete y la distinción entre binario precompilado y compilación fuente. Para una revisión de permisos, consultar los casos observados del inventario HTTP del mismo SHA y reproducir los recorridos desde el runner aislado. El ensayo de recuperación usa `1f06a5305174ae680c18caf7fb6b84478c03ee7c` como referencia anterior.

## Primera revisión

1. Registrar el SHA, la hora UTC, el entorno, el identificador de incidente y el síntoma. Consultar primero `GET /api/health/live` y `GET /api/health/ready` en el entorno que corresponda y con acceso autorizado. El segundo distingue API, base, storage y búsqueda. Un `503` puede indicar una dependencia no disponible.
2. Verificar que cliente, API y mapa de migraciones correspondan a la release registrada. Comparar el momento del fallo con cambios recientes y con los resultados de CI.
3. Recoger método, ruta parametrizada, estado, duración y correlación de API y proxy. En los registros excluir credenciales, cookies, texto de consultas, nombres de documentos, paths internos e identificadores judiciales. Guardar evidencia de incidentes en el sistema autorizado.
4. Reproducir el recorrido con cuentas y documentos sintéticos en TEST. Confirmar si el problema afecta una función, un rol, una dependencia o todo el servicio antes de decidir una intervención.

## HTTP 500

Buscar la excepción correlacionada en los registros internos. Revisar respuesta del proxy, entradas ordinarias, DTO, transacción y estado de las dependencias. Comparar con un caso válido, luego conservar una regresión para la entrada que falló. El cliente debe recibir el estado y mensaje correspondiente para cada error esperado. Conservar el detalle del diagnóstico en registros internos restringidos. Para `429`, revisar `Retry-After`, identidad y cupos. Para `503`, revisar readiness y la dependencia degradada. El informe de [certificación](GALILEI-MAINTENANCE-CERTIFICATION.md) identifica qué rutas tienen pruebas dinámicas.

## Diagnóstico por servicio

| Servicio | Comprobaciones |
| --- | --- |
| OpenSearch | Confirmar que `ready` resuelve search, versión del mapping V4, alias de lectura y destino de escritura. Comparar conteos y fuentes con PostgreSQL, generación activa y errores de indexación. Si un registro privado sigue indexado tras revocar, comprobar que la API aplica la ACL vigente. Toda reconstrucción o cambio de alias exige una ventana autorizada y verificación antes de retirar el índice anterior. |
| PostgreSQL | Confirmar conexión al entorno previsto, versión, base, migraciones, pool, bloqueos y transacciones antiguas. En una copia TEST, comparar planes y tiempos de lectura con las consultas versionadas. Los cambios de configuración, índices o migraciones se tramitan como cambios de release. |
| OCR | Comprobar rutas a Poppler y Tesseract, idioma, espacio temporal, límites de recursos, versión de extracción, duración y códigos de error. Probar PDF escaneado e híbrido sintéticos. Comparar hash del original, páginas producidas y revisión humana preservada. |
| Colas | Revisar atraso por estado, antigüedad del `QUEUED` más viejo, número de intentos y leases vencidos. Correlacionar dueño, intento, heartbeat y progreso. Si un intento venció, usar el recuperador existente y verificar una única reclamación y una única publicación de resultado. Cambiar estados manualmente requiere procedimiento autorizado. |
| Storage | Verificar capacidad, permisos y escritura en el área de prueba. Contrastar registro, archivo, tamaño y SHA-256. Verificar una respuesta de rango y su ACL. Antes de retirar el blob, contabilizar todas las referencias al hash, incluidos otros espacios, revisiones y respaldos. |
| Dependencias | Repetir instalación congelada y `pnpm audit --prod`. Registrar la auditoría completa y la cadena responsable de cada aviso. Probar Windows y Linux para cambios de compilación nativa, incluyendo instalación con binario y desde fuentes. [Auditoría y riesgo residual](GALILEI-FINAL-STABILITY-DEPENDENCIES.md) |

## Backup, restauración y regreso de versión

1. En TEST, usar el workflow de certificación sobre la rama autorizada. `hosted-test-services.sh` prepara PostgreSQL, OpenSearch V4, OCR, archivos y usuarios efímeros. `hosted-backup-drill.sh` exige el runner hospedado y el destino TEST de loopback. Conservar el SHA, los logs y la duración de cada ensayo.
2. El ensayo genera `pg_dump -Fc`, un archivo de storage y sus manifiestos SHA-256. Para un respaldo operativo, establecer primero el mecanismo autorizado de consistencia entre DB y storage y la ventana de copia. Registrar inventario, versión de Prisma y servicio, retención aprobada, ubicación de cifrado y mecanismo de recuperación de claves.
3. Verificar integridad antes y después del traslado. Restaurar en una instancia vacía independiente, con storage separado, y verificar relaciones, tamaños y hashes de una muestra trazable. Reconstruir V4 desde PostgreSQL con un alias de destino propio y verificar conteos, paridad y ACL. Comprobar también colas, OCR, revisiones y documentos privados.
4. Iniciar la candidata contra la copia restaurada. Verificar readiness, sesión, frontend contra API, rutas críticas, estado de los trabajos y acceso a archivos. Comparar la candidata y la versión de referencia con los mismos datos. Exigir igualdad de esquema y migraciones en un rollback que conserve datos. Si difieren, ensayar primero una estrategia compatible en una copia y obtener autorización.
5. Volver a la candidata y repetir las comprobaciones. Registrar tiempo medido y datos incluidos. El ensayo sintético acredita recuperación del fixture. Los objetivos institucionales de tiempo y pérdida de datos requieren infraestructura, procedimientos y responsables aprobados.

## Frecuencias y revisión de releases

| Frecuencia orientativa | Actividad |
| --- | --- |
| Continua | Readiness, degradación de búsqueda, errores HTTP, leases vencidos, cola y capacidad de almacenamiento. |
| Semanal | Revisar tendencias de latencia y errores, antigüedad de respaldos, fallos OCR y auditorías de dependencias. |
| Mensual o según política | Ensayar restauración y verificar manifiestos, integridad, observabilidad y responsables de respuesta. |
| Cada release | Verificar SHA, diff, lockfile, secretos, fixtures, migraciones, permisos de workflow, aislamiento, CI y compatibilidad de rollback. Comparar la candidata con la estable, y revisar resultados y omisiones. |

Requieren autorización institucional la apertura de beta y el despliegue, los cambios de red o de servicios compartidos, la aplicación de migraciones, la restauración de datos reales, el uso del corpus histórico, pruebas de capacidad y la activación de políticas de retención. Usar la vista previa de telemetría con corte UTC, alcance y exclusiones explícitas antes de evaluar una operación. La política institucional debe identificar quién autoriza, quién verifica y cómo se conserva la evidencia. [Preparación institucional](GALILEI-INSTITUTIONAL-READINESS.md)
