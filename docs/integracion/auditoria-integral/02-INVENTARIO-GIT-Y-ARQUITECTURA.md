# 02 · Línea de base y mapa de responsabilidades

Fecha de apertura 27/12/2026 05:35:31 UTC. Repositorio [agustinc08/Galilei](https://github.com/agustinc08/Galilei). Único clon de trabajo independiente Galilei-certificacion, sin diferencias ni cambios locales previos. Se consultaron las referencias remotas y se comprobaron ancestros antes de publicar en la candidata.

|Ref|SHA al inicio|Relación con la candidata inicial|
|---|---|---|
|feature/galilei-final-stability-certification|264f1479f7bd147fcab82a6cfbe0b042e25046b1|HEAD local igual al remoto|
|main|83947656420a9d6f6c3cfb12b353eb7f2c293a28|0 detrás, 264 delante. 1.543 rutas, +186.685 −67.103|
|dev|b8cafc47a1fc0129466ad3b4474158477415ccc8|0 detrás, 49 delante. 122 rutas, +8.204 −2.155|

El historial anterior incluye la validación anual y Digesto (f698cfb), los DTO autenticados (2ea7119), el conflicto de nombres repetidos (cdca5e5) y el presupuesto del login compartido en TEST (264f147). La diferencia contra dev supera el tamaño de un parche puntual. Verificar cada conjunto por separado antes de considerar una futura integración. No se fusionó ninguna rama.

El [CI inicial](https://github.com/agustinc08/Galilei/actions/runs/51382098945) cerró 6/7. La etapa de evidencia rechazó 238 operaciones sin HTTP registrado. Representaba cobertura insuficiente. Los defectos reproducidos se registran aparte en [17](17-HALLAZGOS-Y-CORRECCIONES.md). Único flujo activo al comprobar, .github/workflows/ci.yml, con permisos de lectura, pruebas por push de feature/** y dev, PR y despacho manual. Se revisaron también hooks, deployments y las referencias. La concurrencia cancela el CI anterior de la misma rama. Cada serie publicada debe tener su propia evidencia, sin mezclar artefactos.

## Qué mantiene cada capa

|Responsabilidad|Ubicación|Contrato y aspecto a vigilar|
|---|---|---|
|Arranque y API|server/src/main.ts, app.module.ts, config, health, common|Preflight de entorno, límites por IP y usuario, formato de error, prefijo /api, DTO y observabilidad. Mantener la misma política en AppModule y en el ejecutable compilado.|
|Identidad y actividad|auth, roles, usuarios, logs, reportes-problemas|La identidad vigente proviene de PostgreSQL. Un rol habilita una acción, la relación con el recurso determina su alcance.|
|Jurisprudencia|sentencias, archivos, sumarios, citas-fallo, referencias-*, normas, institutos-juridicos, catalogos|Publicación y archivo, asociaciones, texto y PDF. El acceso público depende del estado y de la procedencia del original.|
|Gestión documental|corpus, importacion|Almacenamiento por contenido, ingesta, dependencias, personal, concesiones, procesamiento y revisión humana. El hash comprueba bytes, no determina permisos.|
|Investigación|busqueda, busquedas-guardadas, research-*, favoritos, estadisticas, ia|PostgreSQL y outbox alimentan V4. Tratar resultados y sugerencias como derivados. Revisar elegibilidad antes de presentar texto, contadores o descargas.|
|Persistencia|prisma, server/prisma|43 scripts de migración en la candidata inicial. Preservar referencias, dueños y versiones. Separar restauración de reproducción de esquema.|
|Interfaz|client/src/app, components, lib, types|React y Vite. Navegación pública e interna, estado local, visor y adaptador HTTP. Revisar desmontaje, cambios de ruta, sesión y solicitudes solapadas.|
|Operación y ensayo|server/scripts/dev, client/tests, .github/workflows|Runner hospedado efímero con raíces verificadas, puertos de loopback, casos sintéticos y evidencias sin cabeceras ni credenciales.|

## Inventario reproducible

Los anexos [archivos](archivos.csv), [módulos](modulos.csv) y [pantallas](pantallas.csv) identifican archivo, agrupación, tipo, tamaño en líneas y señales de revisión. Se enumeraron las fuentes JS/TS versionadas bajo ambas carpetas src con git ls-files y se analizó su árbol sintáctico de TypeScript. El grupo es una carpeta funcional, no necesariamente un módulo de inyección de Nest. El campo de ruta de pantalla representa su patrón de página, incluyendo alias y redirecciones. Los roles efectivos están en [06](06-CERTIFICACION-ACL.md). Las pruebas externas, migraciones y herramientas se revisan por carriles separados. No se contó código generado localmente como fuente propia.

Un único pnpm-lock.yaml fija el árbol del workspace. Los archivos de entorno reales quedaron excluidos. En la verificación inicial de marcadores de claves y tokens de los archivos versionados, excluyendo fixtures sintéticos, no aparecieron coincidencias que requirieran exposición o rotación. Esto no permite certificar la totalidad del historial. Mayor blob detectado de 469.105 B correspondiente a QuickJS WASM. Los directorios de dependencias y compilación se miden aparte en [09](09-AUDITORIA-ALMACENAMIENTO.md).

## Dictamen

La separación actual permite mantenimiento incremental. Los riesgos principales son coordinar base, archivos e índice, y la concentración de lógica en unos pocos servicios y pantallas. Mantener PostgreSQL como autoridad, repetir conciliación tras incidentes y aislar por pruebas cada extracción de código. Una división en microservicios agregaría problemas de consistencia que no se justifican con estas mediciones.

## Actualización del inventario

En 6b71cdd se contaron 589 archivos en src y 84 agrupaciones funcionales. Cliente 193 fuentes con 29.596 líneas. Servidor 274 fuentes con 54.189 líneas y 122 archivos de pruebas. Se mantuvieron las 52 rutas de pantalla, incluidos los dos alias. Sin ciclos locales resueltos estáticamente, siete grupos de cuerpos repetidos y 57 nombres de exportación que requieren distinguir usos externos o por defecto. La variación de líneas incluye las 591 retiradas del servicio de búsqueda además de las incorporaciones y pruebas. Los CSV permiten actualizar los totales si el cierre posterior modifica las fuentes.

En fe597aa la incorporación de la fábrica de pools y su regresión dejó el inventario en 591 archivos, 275 fuentes de servidor con 54.213 líneas y 123 pruebas bajo server/src. El cliente conservó 193 fuentes. Se mantuvieron 84 agrupaciones y cero ciclos detectados en el grafo estático. Es el corte usado para los CSV de fuentes.

El corte 7c248d7 deja 592 archivos JS/TS versionados en src. Los [84 grupos](modulos.csv) abarcan 193 fuentes de cliente, 275 fuentes de servidor y 124 ficheros de prueba del servidor. También se revisaron los recorridos de navegador, pruebas de cliente y los scripts fuera de src, contabilizados en sus respectivas suites. Se conservan los datos de cortes anteriores para identificar diferencias entre versiones.

Tras el ajuste de conexiones en 04c62a1 se repitió el barrido. El número de archivos analizados bajo src se mantuvo en 592 y el recuento de líneas de servidor sin pruebas pasó a 54.273. La sonda de interrupción sólo se ejecuta en el runner de TEST. No forma parte del arranque de la aplicación instalada.
