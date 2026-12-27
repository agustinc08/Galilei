# Plan de mantenimiento técnico

## Punto de partida

El responsable de una intervención debe registrar SHA, versión de Prisma, migraciones aplicadas, alias y esquema de búsqueda, identidad del procesador, modo de almacenamiento, entorno y última recuperación verificada. Mantener separadas la cuenta de operación, las de revisión y las de prueba. Usar fixtures no judiciales para reproducir fallos y conservar las huellas, sin extraer contenido en los registros de soporte.

Este plan propone tareas y responsables para un entorno autorizado. No da de alta servicios, usuarios reales, automatizaciones ni despliegues.

|Cuándo|Responsable propuesto|Qué comprobar|Qué hacer si falla|
|---|---|---|---|
|Cada jornada|Operación|Preparación y vida, 5xx nuevos, tiempo de búsqueda por fuente, cola y antigüedad de OCR, renovaciones del escáner, salud de V4, conexiones y espacio|Distinguir caída de componente de falta de datos. Aislar el ingreso afectado. No volver a cargar un lote hasta cotejar sus identificadores.|
|Tras cerrar un lote|Responsable documental|Páginas pendientes, hashes, revisiones sin aprobar, archivos no soportados, reintentos y discrepancias|Ver la imagen, conservar original, documentar páginas ilegibles, corregir con la versión vigente y volver a buscar.|
|Cada semana|Soporte y desarrollo|Errores de sincronización, almacenamiento temporal, duplicados lógicos, crecimiento de logs, esperas de pool, consultas costosas y variación de p95|Comparar con la misma carga. Conservar ejemplos mínimos. No eliminar originales, archivos personales ni copias de recuperación.|
|Al cambiar permisos|Administrador de la dependencia|Rol global, membresía, permisos heredados y enlaces compartidos|Probar con la identidad afectada y otra Sala. Revisar conteos, URL directa, vista previa, API de archivos y resultados obsoletos. Una exposición suspende la liberación.|
|En cada cambio de dependencias|Desarrollo|Instalación congelada, dos auditorías de dependencias, bindings nativos y pruebas en Windows y Linux|Aislar la actualización, evaluar compatibilidad y exigir nueva evidencia antes de integrar.|
|Al cambiar OCR o búsqueda|QA y revisión|Medir versión previa y propuesta con referencias idénticas. Mantener una nueva reserva independiente si se ajusta el motor con datos ya examinados.|Investigar degradación por perfil, orden, frases, rechazos y avisos. Exigir paridad y no publicar texto de revisión pendiente.|
|Antes de una migración o cambio de versión|DBA y operación|Restauración en otro destino, hashes y manifiestos, compatibilidad de lectura, retorno al escritor vigente|Detener la operación ante pérdida, acceso indebido o migración anterior modificada. Consulte [recuperación](10-RECUPERACION-Y-ROLLBACK.md).|
|Periódicamente y tras cambiar infraestructura|Infraestructura y QA|Repetir escalones y carga prolongada, reinicios, corte de trabajadores y restauración. Registrar tendencia de RSS, heap, conexiones y colas.|Reducir admisión de tareas pesadas y medir el recurso limitante. No ampliar tiempos o límites para enmascarar fallos.|

## Triaje y verificación

- **P0.** Riesgo de pérdida o divulgación de originales, exposición entre usuarios o indisponibilidad general persistente. Contener, preservar evidencias y elevar al responsable antes de reanudar.
- **P1.** Fallo de integridad, de recuperación o de una operación esencial. Suspender esa operación hasta reproducir, corregir y demostrar recuperación en TEST.
- **P2.** Error funcional reproducible con alcance acotado o fallo de un control obligatorio. Añadir regresión y verificar la corrección antes de aprobar la candidata.
- **P3.** Presentación o documentación sin impacto material. Conservar reproducción y verificar con el control específico.

El informe de incidente debe incluir entorno, SHA, operación, rol, membresía, estado, hora UTC, expectativa, respuesta, alcance, contención, responsable, commit y evidencia de repetición. Omitir documentos, tokens, credenciales, ubicaciones sensibles y texto OCR. Separar cada causa de sus síntomas para evitar doble conteo.

## Cadena de liberación

1. Confirmar el origen y el estado de la rama de trabajo. Revisar hooks, permisos, automatizaciones y diferencias respecto al último SHA aceptado. No trabajar sobre main o dev.
2. Ejecutar pruebas dirigidas y documentar la causa. Si hay cambios de esquema, conservar los checksums previos, comprobar ampliación e idempotencia en TEST y no ejecutar dos generaciones de escritores simultáneas.
3. Verificar los siete jobs sobre el mismo SHA remoto. Revisar inventario HTTP/ACL y casos por rol, integridad de originales, métricas OCR, capturas, restauración, capacidad y reposo. Un control sin evidencia queda pendiente, aun con un proceso de CI que finalizó correctamente.
4. Conservar el acta, los digest de artefactos y los resultados compactos antes de que expiren en Actions. Si cambia el SHA, repetir los controles aplicables y congelar una nueva acta. Las autorizaciones para integrar, desplegar o abrir la beta se tramitan aparte.
