# 06 · Autorización y revocación

**Certificación parcial.** El [inventario de permisos](matriz-acl.csv) mantiene las 301 operaciones protegidas como filas y los seis roles como columnas. Los 34 contratos públicos permanecen en [HTTP](matriz-http.csv). Roles y membresías en una dependencia son dos ejes distintos. Un administrador de Sala no obtiene automáticamente el rol global ADMIN, ni ADMIN habilita todas las funciones de investigación.

|Rol global|Admitidas por el primer control|Excluidas|Alcance relevante|
|---|---:|---:|---|
|ADMIN|287|14|Usuarios y mantenimiento. Hay 14 operaciones de búsqueda reservadas a JURISPRUDENCIA.|
|OPERADOR|255|46|Edición y publicación, sin administración global de cuentas.|
|JURISPRUDENCIA|177|124|Búsqueda avanzada, exportación jurídica y tareas editoriales definidas. No tiene todas las acciones de OPERADOR.|
|REVISOR|109|192|Colas, corrección y decisiones que admita el recurso. No requiere el resumen de administración.|
|DIGESTO|98|203|Catálogo de documentos, temas y etiquetas según alcance.|
|LECTOR|87|214|Acceso de sesión, trabajo personal y permisos explícitos o heredados.|
|Total|1.013|793|1.806 pares de rol y operación.|

## Cómo contrastar un permiso

En la celda, **P** señala un permiso ejercido y **D** un rechazo comprobado. Después figuran membresía y estado si condicionan el ensayo y el identificador de evidencia. Las abreviaturas de pruebas se definen en el documento 05. El recurso se identifica por la ruta y el manejador. Las solicitudes etiquetadas sólo como contrato no se promueven a un permiso acreditado. El CSV agrupa ejemplos por estado y membresía. El JSON del mismo run conserva los demás casos con `role`, `membership`, `resourceState`, `expected`, `observed`, `test`, `permission` y `suite`.

1. **Sesión**. Cada operación protegida recibe una solicitud sin credencial antes de resolver el recurso. Se exige 401. También se verifican expiración real de cookie, cierre de sesión, cambio de clave, cambio de rol y cuenta deshabilitada. La protección de una sesión no prueba aislamiento entre usuarios válidos.
2. **Rol**. Para las 793 combinaciones excluidas por la política global se comprueba 403 con sesión válida. No se necesitan todos los estados de un expediente cuando la política deniega antes de buscarlo. Las combinaciones admitidas necesitan otra prueba, con un recurso válido y una operación efectiva. No se considera permiso un 400 posterior al guard.
3. **Propiedad y alcance**. Se alternan propietario, otro titular, lector, editor, administrador de dependencia, otra Sala, usuario con concesión y miembro revocado. Se prueban carpetas padre e hijas, herencia y restricción, documentos personales y compartidos, carga, listado, traslado, conversión, investigación y exportación. Un 404 por ocultamiento se registra con un recurso conocido que existe para el titular. Una consulta que descarta filas ajenas puede devolver 200 con conjunto vacío. No cuenta como 403.
4. **Estado**. Se prueban borrador, publicación, retirada, archivo, baja lógica y referencias conservadas. Se vuelve a consultar la URL anterior y se contrasta la autorización en el servidor con la proyección de búsqueda. En un movimiento concurrente la decisión debe usar el vínculo y los permisos dentro de la transacción.
5. **Pantalla abierta**. En una dependencia ficticia un lector abre el archivo, se revoca la concesión y se vuelve a pedir la misma URL. El servidor deniega la nueva lectura. La interfaz vuelve a comprobar al recuperar foco y cada 15 s con la vista visible. No se promete desaparición instantánea de bytes que el usuario ya recibió. Un archivo que ya se descargó no puede retirarse del equipo del destinatario.

## Control intermedio

En [5695ac3](https://github.com/agustinc08/Galilei/actions/runs/52071984190) se midieron 301/301 rechazos sin sesión, 282 operaciones con rechazo autenticado adicional, 300 con alguna autorización efectiva y 757/1.013 pares admitidos con resultado positivo. Las 793 exclusiones globales se probaron en su totalidad. Las 19 operaciones sin 403 o 404 autenticado adicional en ese corte admiten los seis roles. Incluyen acciones sobre la propia sesión, listas de ámbito personal, catálogos de lectura y recursos de sesión. No hay un rol global excluido que ensayar allí. Se debe separar la ausencia de ese rechazo de la verificación de titularidad en los endpoints que sí reciben un identificador.

La equivalencia por política no demuestra todas las posibles combinaciones de concesión, carpeta y estado. La operación de borrado de adjuntos carece de permiso efectivo con éxito incluso para ADMIN. El rechazo de custodia no se reclasifica como autorización. No se habilita el cierre del control por contar sólo los 401.

## Evidencia desglosada por perfil

En [020c5d6](https://github.com/agustinc08/Galilei/actions/runs/52076233283) el recálculo de solicitudes de la aplicación completa dio **1012/1013** combinaciones admitidas con autorización y éxito HTTP, **793/793** exclusiones globales comprobadas y **301/301** rechazos por ausencia de sesión. Hubo 282 operaciones con algún rechazo autenticado adicional de tipo 403 o 404. No se observó un permiso exitoso para un rol excluido. Las 301 operaciones multiplicadas por seis perfiles suman 1.806 decisiones globales. Los estados de pertenencia se verifican además de esa cuadrícula.

|Rol|Admitidas|2xx autorizado|Falta|Excluidas|403 de rol|Rechazo contextual|Lectura filtrada|
|---|---:|---:|---:|---:|---:|---:|---:|
|ADMIN|287|286|1|14|14|28|0|
|OPERADOR|255|255|0|46|46|11|0|
|LECTOR|87|87|0|214|214|35|1|
|REVISOR|109|109|0|192|192|8|0|
|JURISPRUDENCIA|177|177|0|124|124|10|0|
|DIGESTO|98|98|0|203|203|0|0|

El rechazo contextual cuenta operaciones admitidas por el rol global donde también hubo un 403 o un 404 por alcance o estado. Puede coexistir con una lectura exitosa de otro objeto. La lectura filtrada de LECTOR devolvió 200 sin entregar el documento revocado. Se cuenta únicamente como acreditación de exclusión de ese objeto. La identificación de 401, ocultamiento y autorizaciones se verifica por separado. Las celdas P de la matriz identifican permisos y las D, denegaciones. A y S abrevian los mismos casos que en el informe HTTP.

El control añadido en 50c0646 calcula los pares desde las constantes de rol y los decoradores vinculados al método, y exige evidencia completa sin compartir crédito entre roles. [Detalle agregado en CSV](roles.csv). Para comprobar un caso, buscar el identificador expandido en executedCases del artefacto de su corrida y contrastar método, ruta, actor, membresía, estado y respuesta.

## Evidencia en la matriz versionada

En [52078981647](https://github.com/agustinc08/Galilei/actions/runs/52078981647), ADMIN obtuvo un éxito verificable en 286 de sus 287 operaciones y un rechazo en las 14 excluidas. Todos los demás perfiles alcanzaron las operaciones admitidas y las excluidas de su fila. Se repitió el control de aplicación completa con los mismos totales de autorización y denegación del corte anterior. Sigue sin acreditarse DELETE /api/archivos/{id} para ADMIN. La decisión de conservación impide certificar esa fila como permitida. No se cambió su respuesta ni se omitió la combinación.
