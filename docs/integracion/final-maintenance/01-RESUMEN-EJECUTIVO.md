# Galilei · Mantenimiento técnico

**Alcance.** Candidata de la rama `feature/galilei-final-stability-certification` a partir de [82d599a](https://github.com/agustinc08/Galilei/commit/82d599ac60c5ef0138b073dbee80d83dac429938). Todo el trabajo operativo se hizo con datos sintéticos en TEST. No se concedió autorización de beta, instalación institucional ni despliegue.

**Cómo decidir.** El resultado pertenece al SHA remoto exacto y a sus siete trabajos. Este resumen documenta los cambios y la evidencia previa a la congelación. Para declarar mantenimiento listo hay que verificar la [certificación](12-CERTIFICACION-FINAL.md) y el acta externa con el mismo SHA. Un trabajo obligatorio fallido bloquea la entrega. No se reutiliza como certificación final el 7/7 conseguido al principio de la serie.

|Frente|Al iniciar|Resultado medido o control añadido|
|---|---|---|
|Custodia|La validación exigía 2xx aun ante la protección del original.|[Contrato explícito](02-CONTRATO-CONSERVACION.md) y conservación probada con bytes, huellas, relaciones y permisos. El 409 permanece separado del éxito de mutación.|
|HTTP y ACL|335 operaciones, 334 positivas y una autorización contractual no acreditada.|[Inventario de 338](matriz-http.csv), 337 con 2xx y una conservación. [Seis roles](roles.csv), 1.030 autorizaciones con 2xx, una de acceso a la política y 793 exclusiones. Ver ejecución de referencia en 12.|
|OCR|En 40 páginas reservadas Linux, CER de 24,974 % y WER de 33,277 %.|[CER de 5,077 % y WER de 5,497 %](04-OCR-CORPUS-VALIDACION.md). Orden correcto en 38. Dos ilegibles rechazadas y contabilizadas. Frase recuperada en 37. La página sellada restante requiere cotejo.|
|Revisión y búsqueda|La búsqueda de Sala podía omitir OCR y el visor institucional dependía de una ejecución ya iniciada.|[Procesamiento por página](03-OCR-BASELINE-Y-MEJORAS.md), original visible antes de procesar, revisiones protegidas por versión, aprobación y búsqueda de textos vigentes, con pruebas de revocación.|
|Escáner|Recuperación al arrancar sin prueba de propiedad entre procesos.|[Tres procesos con renovación](05-COORDINACION-MULTIINSTANCIA.md), exclusión de escrituras tardías, recuperación tras muerte del hijo y reinicio de PostgreSQL. Se pueden repetir lecturas.|
|Privados|Faltaban operaciones reversibles y comprobaciones de concurrencia.|[Organización personal](06-GESTION-DOCUMENTAL.md), cambio de nombre, copia de referencia, traslado, archivo privado y restauración con conflictos explícitos.|
|Mantenimiento|Concentración de decisiones en extracción y gestión documental.|[Separación de responsabilidades](07-CALIDAD-Y-OPTIMIZACION.md), menos trabajo repetido, sin añadir dependencias. Queda complejidad en pantallas y servicios grandes.|
|Estabilidad|Ráfagas de sesiones y cortes breves.|[Actividad mixta](08-RENDIMIENTO-Y-ESTABILIDAD.md) de 30 minutos más reposo y [restauración](10-RECUPERACION-Y-ROLLBACK.md) con referencias archivadas y aprobaciones. [Dimensionamiento](09-DIMENSIONAMIENTO-SERVIDOR.md) por población. Sin certificación de 500 usuarios activos.|

La validez técnica se limita a los ensayos observados. Cotejar siempre el original antes de citar, incluso con alta confianza de OCR. La restauración operativa de una copia de prueba no aprueba plazos de custodia ni demuestra continuidad ante averías físicas.

Para operar y mantener, consultar [correcciones](11-HALLAZGOS-Y-CORRECCIONES.md), [plan de mantenimiento](13-PLAN-DE-MANTENIMIENTO.md), [decisiones institucionales](14-PENDIENTES-INSTITUCIONALES.md) y [registro de trabajo](15-REGISTRO-PROGRESO.md).
