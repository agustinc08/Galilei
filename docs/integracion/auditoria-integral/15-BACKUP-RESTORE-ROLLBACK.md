# 15 · Recuperación y reversión

## Prueba ejecutada

[CI 52068115482](https://github.com/agustinc08/Galilei/actions/runs/52068115482), bf748ae22e345b4a24bc6595e5a755d8b5c743fe. Los pasos HOSTED_FULL_RESTORE y HOSTED_APP_ROLLBACK terminaron correctamente. La corrida global falló en otros controles. Referencias de código en server/scripts/dev/hosted-backup-drill.sh, hosted-table-manifest.sql, hosted-recovery-fixtures.cjs, hosted-search-rebuild.cjs y client/scripts/hosted-rollback-smoke.cjs.

|Medida del simulacro|Resultado|
|---|---:|
|Usuarios, documentos Corpus, referencias a archivos|6, 3, 3|
|Documentos de dependencia, carpetas, concesiones, membresías|2, 1, 1, 3|
|Trabajos de OCR de dependencia|2, uno completo y otro pendiente al tomar la copia|
|Dump PostgreSQL y tar documental|971.488 B y 3.317.760 B|
|De la parada a la base restaurada|1.701 ms|
|De la parada a la verificación del simulacro|4.412 ms|
|Desde el comienzo del respaldo hasta completar las comprobaciones de restauración|5.296 ms|

**Interpretación.** La prueba se hizo sobre la base de recuperación, distinta del entorno del navegador y de las decenas de miles de proyecciones usadas para carga. El tiempo excluye reconstruir las aplicaciones anteriores, provisionar otro servidor y transportar respaldos. No es un RTO institucional. El punto recuperado fue el de la copia, confirmado por ausencia de una tabla testigo creada después. El RPO de servicio depende de la frecuencia y de la recuperación coordinada de WAL y archivos. No se certifica pérdida cero.

1. Se prepararon datos con ACL, texto, originales y metadatos y se fijó la versión de cada tabla mediante conteo y resumen de filas. Se guardó pg_dump de formato personalizado sin propietarios ni ACL nativas de PostgreSQL y un tar separado. Hashes de los dos archivos y de los contenidos originales. Los permisos funcionales de Galilei son filas de la base.
2. Se inicializó un directorio PostgreSQL independiente, se detuvo exclusivamente el clúster temporal comprobado y se verificó que dejó de responder. El segundo clúster usó el puerto de loopback permitido y otro almacenamiento. Se compararon manifiestos y claves foráneas, también con una referencia inexistente que debía rechazarse.
3. Se reconstruyó V4 en un alias de recuperación distinto en el mismo nodo efímero. Se compararon la proyección testigo y el ámbito de los documentos de la dependencia. El lector autorizado recuperó el archivo. Al revisor sin concesión se le devolvió 404. El trabajo pendiente se procesó de nuevo sobre sus páginas y se verificaron texto y hash.
4. Se compiló desde el archivo Git de 264f1479f7bd147fcab82a6cfbe0b042e25046b1. Se probó esta versión y después la candidata sobre los datos restaurados. Se inició sesión en Chromium, se abrió Mis documentos y se repitieron los controles de acceso y archivos. Esto acredita compatibilidad de esa pareja concreta con el esquema probado.

## Límites y procedimiento de recuperación

El proceso suministra parámetros de TEST al levantar los servicios. No incluye claves institucionales, certificados, configuración de red, usuarios del sistema, propietarios de PostgreSQL, repositorio externo de respaldos ni una réplica en otro centro. La parada de PostgreSQL es controlada. El regreso de la API en dos versiones no cubre por sí solo un corte eléctrico en mitad de una escritura. Tampoco se probó pérdida de todo el clúster de búsqueda. Se reconstruyó el índice derivado desde el origen. La certificación de continuidad institucional sigue pendiente.

Para repetir, ejecutar el workflow en una candidata autorizada y en un runner hospedado nuevo. Exigir que el guard de entorno valide raíces, servidor, alias y puertos. Si falla, detener esa operación. No reutilizar URLs, claves, carpetas o nodos de otro servicio. Revisar recovery.json, etiquetas de recuperación, tabla testigo, autorizaciones y denegaciones antes de aceptar el simulacro.

Para una futura contingencia institucional se propone detener escrituras y consumidores de forma coordinada, conservar la fuente dañada, restaurar una copia verificada en un destino independiente, instalar los secretos mediante el custodio, restaurar permisos de infraestructura y conciliar filas, bytes y colas. Reconstruir en índice nuevo y comparar acceso, revocación, búsqueda y descarga antes de cualquier cambio de tráfico. Si las versiones no son compatibles con el esquema, conservar el destino aislado y escalar. El regreso a una versión anterior requiere autorización operativa y una prueba sobre copia. Nada de ese protocolo institucional se ejecutó.

## Interrupción de servicios en la segunda copia

La [corrida 52076233283](https://github.com/agustinc08/Galilei/actions/runs/52076233283) recuperó la copia en 4.116 ms, con 1.206 ms hasta recuperar la base y 3.562 ms hasta verificarla desde la interrupción. La comparación de filas y la ausencia del testigo posterior fueron correctas. Se verificaron el navegador de la versión base, sus datos y la navegación al regresar a la candidata. La comprobación adicional de caída de base detectó pérdida de conexión al puerto de la API en el runner. Se interrumpió la verificación final de rollback de esa corrida. Se conserva el éxito anterior con su SHA, sin trasladarlo automáticamente al nuevo ensayo.

Se corrigió el tratamiento de errores de conexiones ociosas en 15d1aa3. También se verifica ahora un login tras devolver la base al servicio y antes de simular el cierre del proceso Node. En el ensayo separado de OpenSearch se comprobó que el proceso identificado dejó de responder, volvió a estar disponible y conservó índice, identificador, versión y contenido del testigo en 8.952 ms. La comparación usó un hash. El archivo search-restart.json conserva el resultado. El simulacro no afecta al hardware ni a las credenciales de una instalación externa.

## Repetición de la interrupción tras la corrección

En [f674c3d](https://github.com/agustinc08/Galilei/actions/runs/52078981647) el proceso recibió el error de la conexión ociosa y respondió a la comprobación de vida con 200, y a la de disponibilidad con 503 durante el corte. Al recuperar PostgreSQL se verificaron la disponibilidad y un nuevo inicio de sesión antes de forzar el cierre del proceso de API. En outages.json se registraron 257 ms para la fase de base y 2.072 ms para la de API, con reautenticación. Se comprobó el retorno a 264f147 y la vuelta a la candidata.

La restauración independiente duró 6.219 ms en total. Desde el corte transcurrieron 1.822 ms hasta recuperar la base y 5.360 ms hasta terminar de verificarla. Coincidieron las huellas de las filas y no se recuperó el testigo creado después del respaldo. En OpenSearch el reinicio llevó 13.049 ms y conservó el mismo documento de control. Los archivos recovery.json, outages.json y search-restart.json corresponden al mismo SHA. Estos periodos son mediciones de laboratorio. No fijan objetivos de recuperación institucionales.

## Interrupción intermitente y ensayo reforzado

En [316d5bd](https://github.com/agustinc08/Galilei/actions/runs/52081608447) se recuperaron los datos en 6.284 ms, con huellas coincidentes y sin el testigo posterior. La prueba separada de interrupción registró HOSTED_DISRUPTION=FAIL al detener PostgreSQL. OpenSearch superó su reinicio en 13.119 ms. La verificación completa del retorno de aplicación y el último paso remoto de cobertura quedaron sin completar en esa corrida.

Se reprodujo un error sin receptor en las conexiones que el proyector mantiene fuera del pool durante el trabajo. Con esto se identificó otra causa viable de salida del proceso. Sin el stack original no se puede afirmar que explique cada interrupción observada. Se exige que la versión siguiente atraviese tres cortes consecutivos con una instantánea real abierta en un proceso testigo, rechazo de la lectura interrumpida, comprobación de vida y disponibilidad, reconexión y login en cada ciclo. El fichero outages.json guarda los tiempos individuales y el máximo. La instrumentación de TEST no absorbe excepciones de Node ni publica textos de errores o rutas privadas.
