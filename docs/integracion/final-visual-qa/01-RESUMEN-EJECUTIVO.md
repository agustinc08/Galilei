# 01 · Galilei · Cierre de calidad visual en TEST

**Resultado global PARTIAL.** El mantenimiento técnico se apoya en las pruebas de aplicación, el control de dependencias y la recuperación en TEST. La beta abierta queda **BLOCKED**. La aceptación de una institución y las ocho horas continuas pertenecen al Sprint B.

[Abrir el panel local](PANEL.html) · [Acta](12-ACTA-FINAL.md) · [Bitácora UTC](BITACORA.md)

## Qué cambió para la persona que usa Galilei

- **Sala y documentos.** Al cambiar de carpeta se evita usar el selector de la ubicación anterior. Los envíos por arrastre reconocen una carga en curso. Los resúmenes de importación, los avisos de error y las opciones de recuperación se distinguen.
- **Búsqueda y gestión.** Las vistas con datos extensos adaptan filtros, tablas, paginación y diálogos. Se conservaron borradores y se corrigieron respuestas tardías que podían sustituir una selección más reciente.
- **OCR y PDF.** Se conserva la referencia al PDF al actualizar el OCR. Los borradores pendientes se detectan entre páginas. Se ofrece un lector compatible y se mantiene la barra de Corpus en su sitio cuando llega el número de páginas.
- **Teclado y lectura.** Se corrigieron el foco de menú y diálogos, el contraste en vistas de trabajo y las etiquetas accesibles. Se mantuvieron la navegación y la identidad institucionales.

Las [123 correcciones verificadas](05-HALLAZGOS-Y-CORRECCIONES.md) se distribuyen en 21 P1, 66 P2 y 36 P3. No se detectaron P0. El [registro](registro-defectos.csv) distingue 19 casos funcionales, 86 de experiencia y 18 de accesibilidad. Hay una ficha adicional de entorno con impacto potencial P1.

## Decisiones de cierre

| Área | Resultado y alcance |
|---|---|
| Composición | 52 rutas y la vista 404. En las 4.770 combinaciones medidas no hubo desbordamiento de la raíz ni recortes señalados por la sonda. |
| Lectura del PDF | Tres vistas comparten una reserva sobre el complemento de Edge. A 844 × 390, tras desplazar la página, la captura visible puede mostrarse gris incluso en HTML independiente. El visor compatible mostró el mismo PDF y la nueva pestaña permitió leer los originales. |
| Accesibilidad | Cero infracciones informadas por axe en la matriz de cierre. Quedan resultados inconclusos, prueba con tecnología de asistencia y escalado de Windows en un escritorio aislado. |
| Trabajo judicial | Se observaron 25 acciones de interfaz con identidades y archivos sintéticos. Las pruebas integradas de servicios son independientes. |
| Rendimiento | La carga del PDF dejó de mover los controles observados. Los filtros y el paso a cien filas tardaron más en algunas muestras. No se estableció un objetivo de latencia institucional. |
| Validación | La paridad con los cuatro casos de corpus histórico requiere el material autorizado. No se utilizaron originales privados. |

## Cómo consultar el expediente

El panel incluye filtros por pantalla, navegador, resolución, prioridad y estado. «Antes y después» conserva el contexto de cada hallazgo. El navegador puede abrir el archivo directamente y no necesita un servicio web. Los datos tabulares están integrados. Las imágenes de laboratorio se sirven desde sus ubicaciones locales. Para recorrerlas se requiere el paquete VQ29 con su volumen de capturas. La copia junto a `ACTA-CIERRE.md` identifica el último SHA y su CI. La versión guardada en Git identifica el último SHA de aplicación.

| Interés | Informe | Datos |
|---|---|---|
| Rutas y componentes | [02 · Inventario](02-INVENTARIO-PANTALLAS.md) | [Pantallas](inventario-pantallas.csv) |
| Anchura, orientación y zoom | [03 · Responsive](03-MATRIZ-RESPONSIVE.md) | [4.770 combinaciones](matriz-cobertura.csv) |
| Perfiles | [04 · Roles](04-MATRIZ-ROLES.md) | [Resultados](roles-observados.csv) |
| Casos y reparación | [05 · Hallazgos](05-HALLAZGOS-Y-CORRECCIONES.md) | [Comparativas](comparativas.csv) |
| Uso sin ratón | [06 · Accesibilidad](06-ACCESIBILIDAD.md) | [Registro de defectos](registro-defectos.csv) |
| Lectores de PDF | [07 · Navegadores](07-NAVEGADORES.md) | [Matriz](matriz-cobertura.csv) |
| Tareas diarias | [08 · Jornada judicial](08-EXPERIENCIA-USUARIO-JUDICIAL.md) | [Acta](12-ACTA-FINAL.md) |
| Diferencias visuales | [09 · Regresión](09-REGRESION-VISUAL.md) | [Referencias](../../../client/ux-qa/visual/baselines) |
| Recursos y fluidez | [10 · Rendimiento](10-RENDIMIENTO-FRONTEND.md) | [36 recorridos](rendimiento.csv) |
| Repetición y límites | [11 · Pruebas](11-RESULTADOS-PRUEBAS.md) | [Verificador autónomo](verificar.mjs) |

### Ubicación de los archivos

En los CSV, las rutas que empiezan por `D/` parten del directorio de evidencia `Galilei-TEST-VQ29-114243` en el volumen D. Las demás referencias de prueba parten de VQ29. En la matriz de cobertura, el nombre de PNG corresponde a `D/fotografias/entrega/`. Los archivos de la aplicación se leen desde la raíz del repositorio. El panel no inicia servidores ni transmite evidencia. La navegación al CI abre GitHub únicamente al seleccionar su enlace.

Los conteos de capturas del acta versionada corresponden al corte de aplicación. El acta que acompaña al panel externo registra también los artefactos recibidos al verificar el SHA documental. En ambos casos se distingue el inventario de archivos del número de inspecciones visuales.

El único destino de publicación es la rama test de Galilei. No se modificaron main, dev ni la referencia histórica. No se usaron Office, producción, Docker compartido ni configuraciones institucionales.
