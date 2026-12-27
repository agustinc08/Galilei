# 07 · Experiencia de trabajo en una Sala

## Qué se probó

La simulación usa expedientes y personas ficticias, credenciales efímeras y archivos sintéticos. Se utilizaron los roles del producto. «Abogado» y «secretario» describen tareas y no constituyen roles nuevos. En TEST se crearon Sala TEST A y B, un Juzgado con acceso heredado y espacios personal y de gestión. El árbol de A incluye Expedientes/2025 y Expedientes/2026 con Daños y perjuicios, Contratos, Familia y Responsabilidad civil, además de Sentencias, Jurisprudencia, Modelos, Resoluciones, Doctrina y Documentación de trabajo. El árbol completo se creó a través de la API. En Chromium se recorrió además la creación manual de dos niveles y la importación por carpeta.

|Necesidad|Resultado|Comprobación y límite|
|---|---|---|
|Entrar y retomar trabajo|FUNCIONA|Autenticación por cookie, navegación real, cierre y nueva entrada. Se localizó el documento en la misma carpeta. Se probaron también otra pestaña y expiración real de sesión.|
|Crear y reorganizar carpetas|FUNCIONA|Alta, renombre de carpeta, herencia, restricción, traslado, nombres duplicados y altas simultáneas. Se comprobó en base destino y unicidad.|
|Cargar y recuperar el original|FUNCIONA CON OBSERVACIONES|Carga real con error de conexión antes de llegar al servidor, segundo envío y descarga idéntica. PDF cercano al límite reducido de TEST y lote mixto con error individual. No se certificó el máximo de otro entorno.|
|Cancelar una importación|FUNCIONA CON OBSERVACIONES|Directorio de 12 TXT. Se detuvieron temporalmente en el navegador las primeras solicitudes hasta pulsar cancelar pendientes. Los envíos en curso llegan al servicio real. Reanudar procesa el resto. Comprobación tras recarga sin duplicados.|
|Localizar y consultar un documento|FUNCIONA|Frase conocida dentro del original de Sala, resultado en página 1, descarga y contraste de bytes. La frase de un PDF sólo imagen se midió aparte en V4.|
|Compartir y revocar|FUNCIONA CON OBSERVACIONES|Acceso personal, conversión a Sala, herencia por carpeta y denegación al retirar la concesión. El acceso por servidor se verifica en la solicitud siguiente. La vista abierta depende de foco o sondeo.|
|Buscar jurisprudencia|FUNCIONA CON OBSERVACIONES|Consultas simples y avanzadas por rol, filtros, expediente, acentos, ñ, frases y paginación. La relevancia de jurisprudencia histórica y la exhaustividad de la búsqueda por doctrinas reales están pendientes.|
|Guardar, comparar y exportar|FUNCIONA CON OBSERVACIONES|Renombrar una consulta preserva novedades. Se conserva la selección al navegar. Exportación de colección y evolución por HTTP. La prueba visual de una vista no garantiza todas las combinaciones de exportación.|
|Revisar y citar OCR|FUNCIONA CON OBSERVACIONES|Útil para localizar sobre imágenes limpias, con corrección y aprobación humanas. Deficiente en ruido y orden de columnas. Ante una cita, comprobar página y original.|
|Procesar automáticamente la página rotada del ensayo|NO FUNCIONA|El motor devuelve baja calidad. La aplicación evita aceptar esa salida como transcripción fiable.|
|Archivar un fallo|FUNCIONA|Retiro de consulta preservando el registro y procedencia. Se prueba también la carrera con publicación.|
|Renombrar el documento original, duplicar el archivo de Sala o recuperarlo desde una papelera de usuario|NO IMPLEMENTADA|No hay acciones de ciclo equivalente para el documento privado en el inventario. La copia editorial de una sentencia y la restauración de un respaldo tienen otros fines.|
|Eliminar físicamente el PDF de jurisprudencia por API|NO APLICA|La regla preserva procedencia. El rechazo 409 se considera conflicto en el registro HTTP y sigue bloqueando el gate de éxito.|
|Relevancia jurídica histórica y utilización durante un turno real|Sin certificación|No hubo expedientes reales ni una prueba de usabilidad con personal institucional. No atribuir satisfacción, ahorro de minutos o precisión jurídica a los ensayos técnicos.|

## Carga documental de la Sala

En [52071984190](https://github.com/agustinc08/Galilei/actions/runs/52071984190), `galilei-measurements/uploads.json`, se conservaron los siguientes resultados independientes del fallo posterior del control global.

|TXT|Envíos|Tiempo ms|Bytes originales|RSS Node B al final|Verificados|
|---:|---:|---:|---:|---:|---:|
|1|1|16|37|482.476.032|1|
|10|1|690|380|483.131.392|10|
|20|1|840|770|488.460.288|20|
|50|3|3.249|1.940|495.538.176|50|
|100|5|4.130|3.990|520.704.000|100|
|500|25|15.648|20.390|566.054.912|500|

En conjunto se cotejaron 681 archivos, sus identificadores, carpeta, nombre, SHA-256 en base y bytes en almacenamiento. Cada envío admite hasta 20. El reenvío de un ejemplar debía recuperar su identificador sin duplicación. El lote de 500 TXT no es un ensayo de 500 expedientes escaneados ni de 500 usuarios. Las cifras de RSS del proceso incluyen el resto de la aplicación. No demuestran una fuga ni establecen una cuota.

Se comprobaron TXT, DOC, RTF, DOCX y ODT a través de los ensayos de Workspace y procesadores nativos. También PDFs de texto, imagen, múltiples páginas e híbridos, vacío, dañado, tipo no admitido, tildes, Unicode, espacios y nombres de 255 y 256 posiciones. La prueba multipart usa presupuesto agregado de 1 MiB en TEST. Un lote de 21 archivos supera el máximo por petición. Se probaron rangos y la novena descarga bajo cuota reducida a ocho, incluyendo Retry-After. Los rechazos parciales se comprueban en el resultado por archivo. No inferir cuotas de almacenamiento por dependencia a partir de esos límites.

## Productividad

En la jornada guiada se necesitó escribir un nombre y confirmar por nivel. Desde la gestión de una carpeta, elegir un archivo inicia la carga. Tras volver a entrar se abrieron dos niveles, el documento, la búsqueda y la descarga. Guardar una búsqueda sin editar JSON, recuperar pendientes y llegar a la página de una coincidencia reduce pasos manuales. Un usuario con poca experiencia aún debe comprender la diferencia entre Mis documentos y la Sala antes de cambiar el acceso. Conviene practicar la conversión con un ejemplo y comprobar quién puede leer el archivo antes y después.

Para trabajo continuado recomiendo una validación presencial con casos autorizados de búsqueda fallida, reubicación y control de acceso. Medir tiempo para encontrar el expediente correcto, intentos de carga, errores de destino, tasa de localización de citas y éxito sin ayuda. Las capturas y los eventos de un navegador automatizado no sustituyen a esa evaluación.

## Publicación de extremo a extremo

En [020c5d6](https://github.com/agustinc08/Galilei/actions/runs/52076233283) el archivo jurisprudencia-j901/valid-upload-e2e.json confirmó el alta del PDF, sus metadatos, cero visibilidad del borrador en resultados y 404 por acceso directo. Luego se comprobó publicación, consulta con perfil lector, detalle, descarga idéntica, edición y archivado. Tras el archivo se observaron cero resultados con el término de control. La revisión de capturas detectó dos enlaces distintos con nombre idéntico y un plural incorrecto en reader-published-result.png. En operator-published.png la cita repetía Sala. La verificación de visualización inicial por título era insuficiente. Se incorporaron comprobaciones de destino, cita, recuento y contenido de la primera página en los cambios posteriores.

## Revisión de los cambios del lector

En [316d5bd](https://github.com/agustinc08/Galilei/actions/runs/52081608447), el lote probado y los 74 casos de producto finalizaron con éxito antes del fallo posterior de infraestructura. La prueba de publicación verificó destinos distintos para la ficha y el visor, el singular, la cita sin repetición de Sala y la descarga íntegra. La coincidencia textual de la primera página se obtuvo en 1.016 ms desde el comienzo del recorrido del visor. El encabezado había aparecido a los 846 ms. En la captura del visor quedaba en blanco el área del PDF. Una búsqueda exitosa no demuestra que la hoja se haya dibujado. La prueba ampliada requiere comprobar además el contenido visual.
