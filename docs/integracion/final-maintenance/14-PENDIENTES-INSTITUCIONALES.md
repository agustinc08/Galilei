# Decisiones y evidencias pendientes de la institución

|Punto|Estado|Evidencia que falta|Responsable propuesto|
|---|---|---|---|
|Paridad histórica|BLOCKED|Corpus autorizado con versión, índice correspondiente, consultas de control y criterios de comparación. Tres pruebas en `legacy-sqlite-search.adapter.spec.ts` y una en `postgres-jurisprudencia-search.adapter.spec.ts` siguen identificadas. Las pruebas SQLite nativas y las búsquedas sintéticas de PostgreSQL no las sustituyen.|Custodia de los datos y QA|
|Retención, archivo y expurgo|BLOCKED|Acto formal que establezca alcances, facultades, plazos, suspensión por litigio, recuperación y eventual expurgo. Sigue vigente la protección de originales y no se crea un plazo para los personales.|Autoridad documental y asesoría jurídica|
|Aceptación de uso|BLOCKED|Acta de dos o más Salas con perfiles no técnicos. Probar expedientes autorizados, cotejo de citas, lectura inclusiva, permisos, contingencias y circuitos de reclamo.|Responsables de Sala y usuarios designados|
|Capacidad de 500 usuarios activos|NOT_CERTIFIED|Hardware objetivo, distribución horaria, tamaños y tasas reales autorizadas, perfil de concurrencia medido y repetición estable con margen.|Infraestructura|
|Recuperación institucional|BLOCKED|Objetivos aprobados de punto y tiempo de recuperación, copia externa protegida, responsables de claves, conservación de bitácoras, simulacro en el entorno destinado al servicio.|Infraestructura, seguridad y DBA|
|Prueba de jornada completa|NOT_CERTIFIED|Mediciones durante ocho horas o más. La duración informada en TEST sólo acredita el periodo medido.|QA y operación|
|Acceso a almacenamiento de red|BLOCKED|Raíz UNC de ensayo autorizada y prueba con los permisos, latencias y fallos reales del recurso. El ejercicio hospedado usa directorios sintéticos.|Infraestructura y administrador de la fuente|
|Apertura de beta y despliegue|BLOCKED|Resolución de pendientes aplicables, aceptación formal, entorno y cambio autorizados. Ninguna ejecución de esta rama promueve código.|Responsable institucional|

## Límites de producto que conviene conservar

- Las carpetas, copias y archivos recuperables personales no amplían la política judicial. Compartir genera un ámbito distinto. La eliminación anterior de una referencia personal no se convierte retroactivamente en un archivo recuperable.
- El Corpus institucional general tiene alta y aprobación editorial. El acceso a la consulta depende de los roles existentes. No se introducen carpetas privadas ni concesiones individuales para ese conjunto. El flujo con carpeta y revocación de membresía se acredita en Workspace. En Corpus se comprueban el borrador, la publicación interna tras revisión, la exclusión pública y la pérdida de acceso al cerrar sesión.
- Una copia independiente puede conservar bytes compartidos. La definición de cuotas acumuladas, purga o penalización por almacenamiento necesita una decisión. No se automatizó ninguna.
- El tratamiento OCR ayuda a localizar una página. Su salida no reemplaza el cotejo de una fecha, nombre, monto, artículo o cita. Las muestras de validación son artificiales. Un nuevo corpus para ajuste debe mantenerse separado de la evaluación final.
- Las metas de latencia, memoria y ocupación del ensayo son controles técnicos. No constituyen un SLA firmado ni autorización para intervenir en otros sistemas.

El dictamen de mantenimiento corresponde al alcance técnico reproducible. La beta institucional se mantiene bloqueada aunque se satisfagan todos los controles de ingeniería.
