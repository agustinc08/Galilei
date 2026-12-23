# Preparación institucional de Galilei

La certificación HTTP y ACL en TEST y la preparación institucional tienen gates propios. [Cierre técnico](GALILEI-HTTP-ACL-FINAL-CERTIFICATION.md)

Los cuatro parches de mantenimiento amplían los ensayos de permisos, HTTP, OCR y SQLite en TEST. Las decisiones institucionales conservan su circuito de aprobación y el perfil k6 queda reservado para infraestructura independiente. [Certificación técnica](GALILEI-MAINTENANCE-CERTIFICATION.md)

La validación institucional y la beta abierta siguen pendientes. Esta rama aporta una candidata y evidencias TEST con datos sintéticos. El uso institucional requiere decisiones de responsables y recursos aprobados.

| Pendiente | Evidencia requerida | Responsable por designar |
| --- | --- | --- |
| Capacidad de 500 usuarios concurrentes | Ensayo con infraestructura TEST independiente y representativa, perfil de uso acordado, métricas, recuperación posterior, umbrales y acta. | Infraestructura y operación. |
| Corpus histórico | Autorización y entorno institucional separado con SQLite original y PostgreSQL del mismo universo. Ejecutar los cuatro casos optativos versionados. | Titular del corpus. |
| Retención y preservaciones | Aprobación de tipos, plazos, bases de cómputo, holds, custodia, roles de aprobación, auditoría y recuperación. | Responsables de datos, archivo y seguridad. |
| Validación institucional | Matriz funcional y de permisos completa, gestión de incidentes, monitoreo, soporte y aceptación del riesgo residual de tooling cuando corresponda. | Propietario del servicio y seguridad. |
| Aceptación de usuarios | Recorridos de referencia por perfil con datos autorizados, accesibilidad y aceptación registrada. | Representantes de las dependencias usuarias. |
| Beta abierta y despliegue | Aprobación explícita, ventana, responsables, artefactos exactos, plan de comunicación, observabilidad y rollback ensayado. | Autoridad de cambio. |

## Retención y conservación

| Categoría | Decisión necesaria antes de activar |
| --- | --- |
| Telemetría | Tipos de evento, granularidad, antigüedad máxima, corte UTC y titulares o eventos preservados. El mecanismo técnico actual produce un conteo previo sin texto. |
| Auditoría y búsquedas guardadas | Períodos propios, acceso de supervisión, exportación autorizada y preservación de evidencia. |
| Documentos y archivos | Plazos por clase de documento, custodia, referencia compartida por hash y preservaciones legales. |
| OCR y revisiones humanas | Duración de derivados, vínculo con el original, preservación de la revisión y trazabilidad de cambios. |
| Colas | Política de intentos y antigüedad de trabajos completados, fallidos e interrumpidos. Proteger trabajos activos y referencias a archivos y revisiones. |
| Backups e índices | Ventana de recuperación, retención, control de acceso, alias activos, generaciones anteriores y condiciones para retirar cada copia. |

La activación de retención requiere política explícita y evidencia de simulación, exclusiones, auditoría, verificación referencial e idempotencia. La prueba de telemetría para TEST revierte su transacción y usa eventos sintéticos. Las demás categorías requieren un ensayo propio antes de aprobar su política.

## Plan de capacidad

`CAPACITY_500_USERS=CAPACITY_NOT_CERTIFIED`.

1. Reservar cómputo TEST dedicado con API, proxy, PostgreSQL, OpenSearch V4, almacenamiento y workers equivalentes a la propuesta institucional. Aislar red, volúmenes, datos y cuentas, y registrar topología y límites de recursos. Confirmar que se puede descartar el entorno.
2. Preparar un manifiesto de 500 usuarios sintéticos distintos, con permisos diferenciados y consultas, archivos y PDFs sembrados. Fijar un SHA, seed, volumen y distribución de datos. Establecer la identidad del destino, permitir sólo el origen privado TEST aprobado, rechazar redirecciones y confirmar readiness y backend antes de iniciar una etapa.
3. Medir etapas de 10, 25, 50, 100, 250 y 500 usuarios activos. Para cada una registrar 2 minutos de preparación, 10 minutos sostenidos y hasta 5 minutos de recuperación. Como perfil inicial para revisión, distribuir 10 % de operaciones en autenticación, 22 % búsqueda simple, 18 % búsqueda avanzada, 10 % paginación, 12 % visor, 8 % descargas, 8 % Workspace, 10 % consultas privadas y 2 % OCR. Usar operaciones de duración y tamaño realistas, sesiones propias y tiempos de lectura reproducibles.
4. Registrar p50/p95/p99 por operación, solicitudes por segundo, errores por clase, CPU y RAM por servicio, conexiones y esperas PostgreSQL, índices y latencia OpenSearch, saturación, backlog OCR y recuperación tras cada etapa. Comparar conteos y hashes antes y después. El responsable de capacidad debe fijar umbrales, pausa y aborto antes de ejecutar. Explorar un nivel adicional únicamente si el nivel anterior cumple los límites y se recupera.
5. Publicar el manifiesto sin credenciales, metodología, SHA, telemetría y alcance. Los scripts DEV existentes aportan ejemplos de medición base sobre objetivos de desarrollo. [Mediciones históricas de concurrencia](85-CONCURRENCIA-Y-CAPACIDAD-DEV.md)

### Preparación del escenario reproducible

- Usar [el escenario k6](../../server/scripts/dev/galilei-capacity-test.mjs) en el host dedicado y autorizado. El selector `CAPACITY_USERS` acepta una sola etapa. El escenario mide la rampa, el período sostenido y la recuperación. Registrar los resultados por operación y acompañarlos de telemetría de los servicios. [Escenarios de k6](https://grafana.com/docs/k6/latest/using-k6/scenarios/)
- Exponer el proxy del TEST dedicado en `http://127.0.0.1:4630`. El proxy de la prueba debe devolver `galilei-capacity-test <identificador-de-corrida> <SHA>` con salto de línea desde `/__galilei_capacity_test`. Configurar `CAPACITY_RUN` y `CAPACITY_SHA` con esos valores antes de la ejecución. El script rechaza un destino sin ese comprobante y requiere readiness antes de crear carga.
- Configurar `CAPACITY_ERROR_LIMIT` como fracción y `CAPACITY_P95_MS` en milisegundos según la aprobación. `CAPACITY_FIXTURES` apunta al manifiesto local, fuera de Git, con la lista `users`. Cada usuario tiene `email` único del dominio `capacity.galilei.test`, `password` descartable, `workspaceId`, `folderId`, `documentId`, `internalSearch`, `terms` y al menos 20 `ocrDocumentIds` diferentes. Sembrar archivos y permisos efectivos antes de cada etapa o restaurar el fixture inicial. `internalSearch` habilita el recorrido que requiere rol global `JURISPRUDENCIA`.
- Ejecutar `k6 run server/scripts/dev/galilei-capacity-test.mjs` para cada valor aprobado, con la telemetría activa y los recursos descartables. El perfil queda preparado para validarse en esa infraestructura. Su rendimiento y funcionamiento integral están pendientes de un ensayo representativo autorizado.

La aprobación de beta abierta requiere esta capacidad representativa, paridad histórica autorizada, decisiones de retención, validación funcional por las dependencias, aceptación de usuarios y autorización de despliegue. [Certificación técnica](GALILEI-MAINTENANCE-CERTIFICATION.md)
