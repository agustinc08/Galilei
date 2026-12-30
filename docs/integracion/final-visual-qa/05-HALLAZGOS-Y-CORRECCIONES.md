# 05 · Hallazgos y correcciones

Se comprobaron 123 correcciones de producto. El [registro de defectos](registro-defectos.csv) conserva 124 fichas. La adicional corresponde a PDF-14, una limitación reproducible de captura con impacto potencial P1 y atribución externa. Se distingue en el [panel](PANEL.html) con el estado BLOCKED. La [prueba de control independiente](07-NAVEGADORES.md) explica por qué el acta global es parcial.

| Prioridad de producto | Identificados | Funcionales | Experiencia | Accesibilidad | Verificados tras corregir | Abiertos |
|---|---:|---:|---:|---:|---:|---:|
| P0 | 0 | 0 | 0 | 0 | 0 | 0 |
| P1 | 21 | 10 | 11 | 0 | 21 | 0 |
| P2 | 66 | 8 | 40 | 18 | 66 | 0 |
| P3 | 36 | 1 | 35 | 0 | 36 | 0 |
| Total | 123 | 19 | 86 | 18 | 123 | 0 |

P0 indica bloqueo crítico o pérdida de datos. P1 indica que un flujo importante resulta impracticable o presenta un problema gráfico grave. P2 agrupa impedimentos de uso, composición o acceso relevantes. P3 identifica mejoras menores que se pudieron verificar sin alterar las reglas del sistema. Se cuenta cada identificador una vez aunque su efecto alcance varios tamaños, rutas o perfiles. Un hallazgo puede agrupar varios síntomas de la misma causa. Son cifras de esta auditoría sobre datos sintéticos.

## Cambios que afectan al trabajo diario

| ID | Qué sucedía | Qué se verificó |
|---|---|---|
| SALA-15 | Al cambiar de carpeta se podía seleccionar un archivo en el formulario de la ubicación anterior. | Se retira el formulario durante la transición. La prueba comprueba el destino, interrumpe la carga, reintenta y verifica la subcarpeta tras volver a entrar. |
| SALA-16 | Un segundo arrastre reemplazaba la cola que se estaba enviando. | Arrastre y selector comprueban la misma carga activa y el destino. Se conserva el resumen del envío. |
| PDF-8 | Reabrir el OCR podía descartar el borrador de otra página. | Se detectan los borradores entre páginas y se pide confirmación antes de descartar. |
| G35-2 | La segunda página de ingresos disparaba otra lectura de la primera. | Se separaron los cambios de filtro de la paginación y se comprobaron las respuestas tardías. |
| USR-2 | A 390 px un nombre largo provocaba 884 px de exceso y ocultaba el cierre del detalle. | El nombre se parte y se preservan la acción de cierre y el acceso al contenido. |
| SALA-12 | El selector desplazaba las acciones del diálogo en horizontal. | Se acotaron las columnas y el selector. El contenido largo se ajusta al espacio disponible. |
| ALT-1 | Algunos navegadores rechazaban o descargaban el PDF incrustado. | Se muestra el lector compatible cuando corresponde y se mantiene la posibilidad de abrir el original. |
| CUR-4 | Al llegar el total de páginas, la descarga cambiaba de fila. | Se reservó espacio en la barra. Se cotejaron posiciones en 25 combinaciones y se agregó una regresión de geometría. |
| A11Y-1, NAV-5 y SALA-3 | La estructura de lectura y el retorno del foco podían resultar ambiguos. | Se comprobaron regiones con nombre, cierre por teclado y retorno del foco en las superficies intervenidas. |

## Evidencia y criterio de comprobación

El CSV de defectos detalla por ID pantalla, rol, ruta, pasos, síntoma, resultado esperado, causa y corrección, archivos, prueba, conclusión y referencias locales. El [índice de 212 pares](comparativas.csv) reúne situaciones previas y posteriores, incluida la demostración de la alternativa en PDF-14. En ese par la segunda imagen corresponde al cambio de lector. La conclusión del control externo sigue abierta. En CUR-4 hay además secuencias carga → documento listo en las dos compilaciones para hacer visible el desplazamiento.

Los casos USR-3, USR-5, RED-1, DIALOG-1 y BLOB-1 tienen al menos una referencia a un registro de ejecución. La señal decisiva es el estado del control, la petición, el foco o el recurso en el tiempo. Las comparativas no se multiplican para simular la verificación de esos efectos. Se validaron los identificadores únicos, la vinculación con el inventario, las rutas de código y todos los archivos de evidencia mencionados. Una prueba fallida anterior se conserva con su revisión. La tabla toma el resultado comprobado después de corregir.

## Sistema de diseño

El inventario de cierre cubre 153 archivos TSX, 23 elementos de interfaz común, 39 hojas de estilo, 1.910 reglas, 2.354 selectores, 6.377 declaraciones y 1.748 referencias React. La verificación de tablas acabó sin clases faltantes. Los detalles quedan bajo `diseno/entrega`. También se observaron 200 repeticiones de selectores, 64 bloques idénticos y 15 declaraciones de z-index. Hay reglas por medio, estado y módulo. Esos recuentos orientan la inspección y no prueban por sí solos una anomalía. Se mantuvo `app/home.module.css`, sin importación en el grafo actual, para evitar una eliminación sin beneficio visual demostrado.

Se conservaron jerarquía, paleta y navegación. Se ajustaron específicamente el contraste, la precedencia del estado inválido en hover, las etiquetas de controles, las áreas táctiles, el reparto de columnas, los estados de espera, el formato de fechas y las acciones en diálogos. Los estados activo, deshabilitado y de carga se volvieron a recorrer con cambios de ancho y fallos sintéticos. La evidencia de [accesibilidad](06-ACCESIBILIDAD.md) y [rendimiento](10-RENDIMIENTO-FRONTEND.md) delimita los resultados.
