# 10 · PostgreSQL 16 y Prisma

## Qué se comprobó

El runner crea un clúster privado con directorio de datos propio y socket en la raíz temporal y escucha sólo en loopback. Se verifican entorno, identidad, puerto y directorio. Prisma valida, genera y aplica 43 migraciones sobre una base vacía. El ensayo anterior al cambio de medición, [52068115482](https://github.com/agustinc08/Galilei/actions/runs/52068115482), proporciona dos fotografías de referencia mediante postgres.json y retention.json de galilei-measurements.

|Foto|Base, B|Tablas de public, B|Índices de public, B|Diferencia, B|
|---|---:|---:|---:|---:|
|fresh después de pruebas y volumen|83.164.183|11.714.560|61.366.272|10.083.351|
|browser después de los contratos|26.508.311|5.365.760|11.067.392|10.075.159|

Ambas enumeraciones incluyen 72 tablas. La diferencia incluye catálogos y otras estructuras de la base. Se usaron pg_table_size (incluye TOAST auxiliar), pg_indexes_size y pg_database_size. Son bases distintas, no una tasa de crecimiento. La tabla SearchIndexOutbox de fresh tenía una estimación de 90.657 filas, 10.526.720 B de datos y 5.775.360 B de índices. CorpusSearchToken retenía 27.975.680 B de índices tras carga y limpieza de fixtures y CorpusDocument 14.114.816 B. El espacio asignado puede reutilizarse. No se ha demostrado una fuga. Verificar antigüedad y acumulación neta por estado tras ciclos completos antes de definir retención.

## Integridad y planes

- 72 PK, 118 FK, 0 restricciones sin validar. La métrica de restricciones UNIQUE de pg_constraint era cero. Se encontraron 127 índices únicos y cero inválidos en browser, sin grupos de definiciones repetidas según columnas, clases, orden, predicados y expresiones. La unicidad física se comprueba por separado. Ningún archivo sin documento en el cruce de fresh. Browser sin titularidad ambigua ni carpeta de otro ámbito. El restore también verifica rechazo de FK inválida.
- De 333 índices en fresh, 180 no registraron lecturas en ese corte. CorpusDocument_pkey superó 3,48 millones de lecturas, WorkspaceDocument_documentId_idx tuvo 27.397 y CorpusSearchTokenState_pkey 36.327. Las estadísticas acumuladas no indican usuarios distintos. No retirar índices por un único perfil sintético. Examinar posibles solapamientos entre índices de prefijo y cobertura con frecuencia, tamaño, selectividad y coste de escritura de un ciclo representativo.
- Sólo SELECT de TEST con EXPLAIN ANALYZE BUFFERS. El recorte de documentos generales por id y límite 25 tardó 0,017 ms en fresh con pocos datos remanentes. El plan de documentos por Sala y carpeta en browser empleó WorkspaceDocument_workspaceId_createdAt_idx y CorpusDocument_pkey con nested loop e incremental sort por createdAt e id descendentes. Primera página de 20, 0,062 ms y 72 bloques en caché. OFFSET 100, 0,203 ms y 368 bloques en caché. Cero lecturas físicas de estos planes. El orden incluye un desempate estable. Para páginas profundas ensayar cursor compuesto y evaluar índice de ámbito, carpeta, fecha e id antes de proponer cambios de API o DDL. Este SELECT explica el acceso por carpeta, no la latencia completa con permisos.
- El adaptador Prisma usa pg.Pool, informa conexiones y cierra el pool al desconectar. Conexiones en la base incluyen clientes de medición y workers. Registrar picos y esperas durante ráfagas. No multiplicar el máximo de sesiones web por el de conexiones de cada proceso. En fresh, cero deadlocks y cero bytes temporales registrados. Esa foto no descarta conflictos serializables, bloqueos transitorios ni presión en un despliegue largo.

## Cambios de concurrencia y coste

Bloqueo por propietario al crear o renombrar carpetas y por fallo en las transiciones editoriales. Los cambios simultáneos de clasificación se condicionan al estado y versión observados. El traslado de carpeta vuelve a validar la asociación, la membresía y la visibilidad dentro de la transacción serializable. Un conflicto se informa para que el usuario recargue. Se agregó una carrera real entre traslado y pase a personal y una verificación del ámbito final.

Para 100 documentos en carpetas, la regresión instrumentada de workspace-folder-upload.security.spec.ts registró 201 invocaciones de consulta SQL de ACL y etiquetas. El listado calculaba dos veces por fila la misma cadena de ascendientes. Ahora se usa la consulta recursiva de carpetas autorizadas y el primer alcance explícito por profundidad. Se verifican ambas etiquetas con una sola consulta de ese tipo. No equivale a una consulta total del endpoint. Se conservan por separado la consulta de membresía, metadatos, relaciones y conteo. El control real incluye carpeta restringida, subcarpeta heredada y rechazo de un editor excluido.

## Evolución del esquema

El sufijo from38 de la base de navegador identifica un clon de la semilla actual. from39 se reserva para restauración. Ninguno demuestra por sí mismo una actualización desde versiones viejas. hosted-upgrade.cjs crea otra base vacía from37, aplica los SQL originales en secuencia hasta 37, 38, 39, 42, versión actual y repetición idempotente. Verifica checksum de cada migración, dominio y relaciones de consulta, usuario y rol, estado de vocabulario y valores iniciales de alertas y sesión. Verificar el resultado independiente en upgrade.json antes de declarar compatibilidad. No se ha migrado ningún corpus institucional.

## Migraciones y paginación medidas

En la [corrida 52071984190](https://github.com/agustinc08/Galilei/actions/runs/52071984190), archivo `upgrade.json`, las etapas 0→37, 37→38, 38→39, 39→42, 42→43 y repetición 43→43 finalizaron respectivamente en 1.215, 765, 769, 772, 742 y 744 ms. Las 43 sumas de migraciones coincidieron al final. El test valida una muestra relacional sembrada desde la primera etapa y valores por defecto. El ensayo no cubre cada transición histórica ni errores presentes en un corpus institucional.

El test de listado de 100 documentos reproducía 201 consultas de resolución de carpetas y permisos. En 7018ee5 quedó una consulta de resolución por página, sin reemplazar la política de herencia. No es el total de consultas de todo el endpoint. Con 682 documentos, `pages.json` registró 12,07 ms en la primera página de 100, luego 6,60, 5,90, 5,58, 5,97 y 6,94 ms para 1, 10, 20, 50 y 100. Se compararon identificadores ordenados, unicidad y destino. Son observaciones individuales, insuficientes para una distribución de latencia.

## Integridad de los escaneos

Los commits 5984140 y 7c248d7 usan transacciones de Prisma sobre el esquema existente. La creación de la ejecución, su bloqueo único, la fecha y la auditoría de inicio se confirman juntas. Un error inyectado en la operación de Prisma durante la integración permite comprobar si queda una fila al abortar y si se puede reintentar. En recuperación se reconfirma el estado mediante updateManyAndReturn. Se actualizan sólo las fuentes de las filas recuperadas. Al cerrar se verifica la propiedad del bloqueo. Estos cambios no alteran migraciones ni sustituyen una prueba de recuperación distribuida.
