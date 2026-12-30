# 06 · Accesibilidad

**PARTIAL** frente al objetivo técnico de WCAG 2.2 AA. Se revisaron controles y resultados con automatización, recorridos por teclado e inspección visual. No se realizó una evaluación normativa integral ni una prueba presencial con tecnologías de asistencia.

## Resultados y alcance

| Control | Comprobación |
|---|---|
| axe-core 4.14.1 | 4.770 combinaciones, 0 con infracciones reportadas |
| Ampliación por encima del 100 % | 318 mediciones adicionales con axe y control de anchura |
| Estados extremos | 21 combinaciones de situación y tamaño, 90 capturas, 63 análisis adicionales |
| Teclado en Chromium a 1366 × 768 | 53 pantallas, 1.149 paradas Tab, 53 verificaciones en sentido inverso |
| Menú lateral | 60 ciclos dirigidos entre WebKit, Chromium y Edge, con y sin preferencia de reducción de movimiento |
| Controles sin nombre detectados por la sonda | 0 filas |
| Incidencias de producto clasificadas en accesibilidad | 18 corregidas y verificadas |

El laboratorio empleó una instalación aislada de axe-core. Se analizaron los elementos presentes después de cargar cada vista y sus fuentes. Se incluyeron las etiquetas de nivel A y AA de WCAG 2 y 2.1, AA de 2.2, buenas prácticas y reglas experimentales disponibles. Las pruebas y dependencias ordinarias de producción siguen separadas del laboratorio.

### Resultados que requieren juicio humano

El motor puede devolver «incompleto» incluso sin infracciones. La tabla cuenta cuántas evaluaciones de la matriz incluyeron cada regla en esa categoría. Una misma evaluación puede aparecer bajo varias reglas.

| Regla | Evaluaciones |
|---|---:|
| `color-contrast` | 3.844 |
| `hidden-content` | 3.888 |
| `aria-prohibited-attr` | 720 |
| `duplicate-id-aria` | 180 |
| `label-content-name-mismatch` | 180 |
| `frame-tested` | 108 |
| `form-field-multiple-labels` | 90 |

Se contrastaron en pantalla rótulos, estados deshabilitados, contrastes y capas de texto. Se corrigieron, entre otros, el contraste de las diferencias en comparación (CMP-1), los textos de auditoría (LOG-1) y los nodos de Sala (SALA-6). Se recuperó la indicación de error al pasar el puntero sobre un campo inválido (FORM-1) y se asoció el error del rango de fechas (DATE-1). La medición puntual de colores de texto tampoco acredita por sí sola todos los fondos, gráficos, estados y superposiciones. Los marcos nativos tienen restricciones de inspección.

## Navegación sin ratón

Se siguió el foco por la interfaz y se comprobó que el control activo estuviera dentro del área útil, visible, sin quedar tapado, sin estar oculto de la semántica y con contorno de foco. La sonda no señaló anomalías en el recorrido final. Se hizo una comprobación hacia atrás por ruta. Los recorridos dirigidos ampliaron la prueba a cierre, regreso al control de origen y redimensionamiento en pleno uso.

- En el menú, el foco permanece dentro del panel durante la interacción. Escape y el retorno al ancho de escritorio se probaron por separado.
- En la confirmación de Sala se empieza en Cancelar. En los diálogos intervenidos se vuelve al disparador al cerrar cuando sigue disponible. Se corrigió el caso en que WebKit no enfocaba el botón al pulsarlo.
- En el documento, Escape permite abandonar la búsqueda y volver al control. Se probó el cambio de lector por teclado y se preservaron los títulos y las regiones de lectura.
- Se revisó la jerarquía de encabezados y el área principal en las vistas públicas y en las que ya disponen de un área principal interna. Los avisos de resumen y los fallos que requieren intervención conservan semánticas distintas.
- En el perfil con movimiento reducido se limitan animaciones, se suprimen transiciones heredadas y el desplazamiento deja de ser suave. Los ciclos del menú se repitieron con preferencia normal para comprobar también las transiciones.

## Tamaño de objetivos

En 934 combinaciones hubo alguna caja activa con ancho o alto menor que 24 px. Es un indicador geométrico. Se encontraron enlaces dentro de texto, controles de archivo representados por una etiqueta visible y casillas con su rótulo pulsable. Se revisaron los usos en G07, G12, G13, G15, G17, G29, G34, G35, G39, G51, G52. Las acciones compactas de documentos intervenidas pasaron a medir al menos 32 px de alto. Hay que evaluar también el espacio libre alrededor y las excepciones aplicables a cada objetivo para determinar el cumplimiento formal.

Queda pendiente un examen individual de los resultados inconclusos, lectura con tecnología de asistencia, ampliación y DPI de escritorio autorizados, objetivos táctiles en dispositivos físicos y comportamiento del lector nativo de Edge. No se adjudica una aprobación integral a WCAG.

[Registro de defectos](registro-defectos.csv) · [Matriz](03-MATRIZ-RESPONSIVE.md) · [Lectores](07-NAVEGADORES.md)
