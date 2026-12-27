# 09 · Qué ocupa espacio y qué se puede recuperar

## Medición del clon aislado en Windows

El primer corte lógico fue de **778.596.403 B** en 264f147. El segundo, a las 06:52:41 UTC con cab486a, arrojó **780.099.202 B** (+1.502.799 B, ahorro realizado en este clon 0 B). Se contó el árbol de trabajo una sola vez, incluido .git. Se descartaron junctions y symlinks y se deduplicaron enlaces físicos por dispositivo e identificador de archivo. No se siguieron rutas de configuración externas. Los archivos versionados incluyen pruebas, recursos y documentación en la codificación del checkout. Las compilaciones presentes en ese momento son preexistentes. No imputar su tamaño al build limpio de la candidata.

|Grupo|Archivos segundo corte|Antes, B|Segundo corte, B|Asignación NTFS, B|
|---|---:|---:|---:|---:|
|Versionado|1.355|13.047.152|13.215.006|15.755.096|
|Git|1.012|9.613.232|10.905.227|12.579.968|
|Dependencias|40.550|728.910.412|728.911.394|815.303.504|
|Cliente dist|152|4.567.578|4.567.578|4.834.224|
|Servidor dist|1.406|14.695.895|14.695.895|16.626.376|
|Generado|76|7.718.611|7.718.611|7.872.512|
|Logs|1|43.523|55.241|57.344|
|Otros ignorados y trabajo en curso|6|0|30.250|49.152|

El barrido físico con FileStandardInfo de los 44.558 identificadores del segundo corte terminó a las 07:00:13 UTC. Registró 873.078.176 B asignados, 0 archivos inaccesibles y 780.104.739 B lógicos durante la lectura. La diferencia de 5.537 B respecto de la foto lógica se produjo en archivos de trabajo que seguían en edición. No es una instantánea atómica ni incluye directorios o la MFT. **728.988.952 B asignados tienen enlaces múltiples**. Eliminar la referencia local no garantiza liberar esos bloques. Hay un solo worktree. No se midieron ni alteraron almacenes globales de pnpm, navegadores, imágenes, contenedores o volúmenes compartidos.

### Principales responsables

Las dependencias suman el 93,44 % del segundo corte. En esta plataforma destacan canvas nativo (76.518.240 B), Prisma Client (74.196.721), pdfjs-dist (60.421.673), Prisma Studio (44.053.100) y Prisma (42.043.752). En dist destacan el worker PDF de 1.265.413 B, la clase Prisma de 644.562 B y el chunk PDF de 599.634 B. El wasm quickjs-eval de 469.105 B y el fallback openjpeg de 451.607 B se copian de public a dist para el visor. La búsqueda SHA-256 de duplicados en archivos versionados mayores de 512 B fuera de docs y test-fixtures encontró el par de PDF controlados de scripts/dev/fixtures/corpus. Es la muestra de deduplicación por contenido, conservarla. Sin evidencia de imágenes prescindibles. No se construyeron imágenes de despliegue.

## Datos y artefactos TEST

Los tamaños siguientes corresponden a etapas y bases diferentes de [52068115482](https://github.com/agustinc08/Galilei/actions/runs/52068115482). No sumarlos al clon ni entre sí como si fueran una sola instalación activa.

|Recurso|Tamaño actual medido|Parte optimizable|Recuperable acreditado|Riesgo y método|
|---|---:|---|---|---|
|Código e historia|24.120.233 B lógicos en Windows|Sin exceso comprobado|0|Alto al reescribir historia, no hacer|
|Dependencias|728.911.394 B|Separar herramientas de dev en un futuro empaquetado|0 en el clon|Medio, verificar Prisma, PDF y SQLite antes de separar|
|Compilados locales|19.263.473 B|Generados reproducibles|0 aplicado|Bajo únicamente en un runner desechable. No suprimir mapas en uso|
|Caché de compilador|620.329 y 576.652 B dentro de server/dist|Recreable|0 aplicado|Bajo, ya incluida. Limitar cachés por SHA y cuota|
|Capturas y controles|24.180.813 B en 524 archivos|Segunda copia idéntica del ensayo|Una copia local por ejecución si se comprueban enlaces|Bajo, conservar bytes y evidencia. Ver HOSTED_SCREENSHOTS|
|PostgreSQL|83.164.183 B fresh y 26.508.311 B browser|Outbox y tuplas muertas sujetos a medición|0|Alto, ver 10 y 16|
|Índice V4 sintético|11.637.409 B primarios para 50.000|≈233 B/doc con texto repetido|0|Alto, conservar índice anterior y rollback. No extrapolar ese ratio a fallos largos|
|Documentos browser|3.019.282 B en 727 archivos físicos|123 B sin referencia actual|0|Alto. Dos bajas lógicas en dry-run, no autorizar purga|
|Texto y temporales OCR|184 B de texto y pico transitorio 390.838 B para el PDF limpio de 122.950 B|Volver a medir por resolución y concurrencia|0|Preservar fuente, orden, revisión y hashes. Cero temporales documentales residuales en la foto|
|Logs y telemetría|1.094 filas de actividad en browser y log local en la tabla anterior|Rotación y exportación con aprobación|0|Alto, cumplir trazabilidad. No se verificó rotación institucional|
|Backup TEST|971.488 B de dump y 3.317.760 B de tar|Sin deducir compresión futura|0|Alto, conservar completos y comprobar restore|

Los 3.019.159 B referenciados entre 727 referencias dan unos 4.153 B por referencia. Predominan TXT diminutos y dos referencias comparten contenido físico. Dimensionar con páginas y originales en lugar de este promedio. Una ejecución de CI separa los archivos duraderos de los derivados y nunca publica el dump. El script de capturas reutiliza los mismos inodos dentro del mismo RUNNER_TEMP mediante cp -al después de Playwright. Verifica igualdad y asignación adicional sin borrar los originales. No cambia retención ni tamaño del artefacto descargado. La comparación final se complementa con [almacenamiento.csv](almacenamiento.csv) y el control posterior al último commit.

## Compilación comparable y ahorro puntual

En el mismo [runner 52071984190](https://github.com/agustinc08/Galilei/actions/runs/52071984190) se reconstruyeron la base 264f147 y 5695ac3 con sus dependencias. Resultados de `client-build.json` y `server-build.json`.

|Directorio|Base B|Cambios B|Diferencia B|Asignado base B|Asignado con cambios B|
|---|---:|---:|---:|---:|---:|
|Cliente|4.566.651|4.572.995|+6.344|4.947.968|4.960.256|
|Servidor|14.131.752|14.163.139|+31.387|18.059.264|18.149.376|

La preparación de 516 archivos de capturas y mediciones, de 23.854.653 B lógicos en conjunto, consumió 32.768 B adicionales en disco. Frente a duplicar físicamente los contenidos se evitó una segunda copia temporal de unos 22,7 MiB por ejecución. No sumar ese ahorro transitorio al espacio libre del clon. Cada descarga de evidencias del runner vuelve a requerir su propio espacio. La estrategia requiere un mismo sistema de archivos y capturas inmutables. Si cambiase el flujo de edición posterior habría que copiar antes de escribir.

En la misma ejecución, 733 objetos de 1.951.677 B, 721 referencias, 1.950.896 B físicos referenciados y 781 B en 14 candidatos conservados. Se contaron siete bajas personales y siete de dependencia en el registro. La cantidad de objetos varía con los fixtures y con las pruebas alcanzadas. No interpretar la diferencia entre corridas como ahorro. No se encontraron referencias rotas, contenidos inválidos ni temporales en esa inspección.

El corte fe597aa con los ficheros del informe preparados, antes de completar el commit, dio 782.089.902 B lógicos. Frente a los 778.596.403 B iniciales son 3.493.499 B más. Se mide el checkout completo y su historial. El acta posterior al commit vuelve a calcularlo. La evidencia de TEST descargada en el directorio independiente de auditoría queda fuera de ese recuento. No se compactó Git ni se borraron dependencias.

El corte local bfec352 volvió a medir el clon completo con los cambios de escaneo y sus pruebas. Total lógico de 782.342.694 B, de los que 13.919.448 B corresponden a 1.399 rutas versionadas. Frente a la apertura son 3.746.291 B más para el clon y 872.296 B más para los archivos registrados. Ahorro físico realizado por limpieza del clon, 0 B. No se incluyen los artefactos externos ni se atribuye a la aplicación el consumo de servicios ajenos a TEST.

Al medir 316d5bd con instalación y compilados locales se obtuvieron 782.470.736 B lógicos en el clon, incluidos 13.927.217 B versionados. Las cifras de Linux del CSV comparan el baseline con 316d5bd en el mismo runner. La siguiente medición local se conserva fuera del árbol para evitar que el propio informe invalide la comparación.
