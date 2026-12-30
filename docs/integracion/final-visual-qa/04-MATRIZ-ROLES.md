# 04 · Matriz de roles

## Qué se espera al abrir una URL

Los seis perfiles proceden de `server/src/auth/constants.ts`. El visitante se mide por separado. Se contrastaron las reglas de `client/src/hooks/use-auth.tsx`, `components/layout/ProtectedContent.tsx`, los layouts y los controles internos de cada página. Se cuentan las primeras decisiones de navegación de las 52 rutas. La URL desconocida agrega una comprobación de error por identidad.

| Identidad | Render directo | Denegación directa | Redirección con sesión | Requiere ingreso | Total |
|---|---:|---:|---:|---:|---:|
| Visitante | 11 | 0 | 0 | 41 | 52 |
| ADMIN | 48 | 0 | 4 | 0 | 52 |
| OPERADOR | 45 | 2 | 5 | 0 | 52 |
| LECTOR | 22 | 26 | 4 | 0 | 52 |
| REVISOR | 28 | 19 | 5 | 0 | 52 |
| JURISPRUDENCIA | 38 | 10 | 4 | 0 | 52 |
| DIGESTO | 24 | 24 | 4 | 0 | 52 |

- G08 habilita la búsqueda avanzada solo para JURISPRUDENCIA. Los demás usuarios con sesión vuelven a la búsqueda común.
- G26 redirige a Corpus para los perfiles admitidos. G34 elige búsqueda avanzada o común según el rol. G36 redirige al inicio interno si ya hay sesión.
- G05 usa la protección de administración y puede redirigir a una ruta con su propio control. Se comprueba el destino final, además de la decisión inicial.
- G35 agrega una comprobación local. REVISOR consulta la cola y el detalle. ADMIN, OPERADOR y JURISPRUDENCIA tienen funciones de edición. Para la administración de Salas también se aplica la pertenencia y el rol del espacio. Un rol global no basta para certificar cada recurso.

## Opciones previstas en la navegación lateral

Todos los perfiles comparten el enlace de inicio, Jurisprudencia, Mi Sala / Juzgado, Mis documentos, Mis colecciones, Mi perfil y Reportar un problema. Cerrar sesión es un botón y se controla por separado. La tabla suma destinos distintos, incluido el inicio.

| Perfil | Destinos | Gestión |
|---|---:|---|
| ADMIN | 15 | `/dashboard`, `/admin/logs`, `/admin/usuarios`, `/admin/reportes-problemas`, `/jurisprudencia/ingreso`, `/busquedas-guardadas`, `/citas-pendientes`, `/admin/jurisprudencia/ocr` |
| OPERADOR | 12 | `/dashboard`, `/jurisprudencia/ingreso`, `/busquedas-guardadas`, `/citas-pendientes`, `/admin/jurisprudencia/ocr` |
| LECTOR | 7 | Sin opciones de gestión |
| REVISOR | 11 | `/jurisprudencia/ingreso`, `/corpus`, `/citas-pendientes`, `/admin/jurisprudencia/ocr` |
| JURISPRUDENCIA | 14 | `/jurisprudencia/ingreso`, `/busquedas-guardadas`, `/corpus`, `/sentencias/carga-rapida`, `/sumarios`, `/citas-pendientes`, `/admin/jurisprudencia/ocr` |
| DIGESTO | 8 | `/digesto` |

La barra se obtiene de `components/layout/AdminShell.tsx`. El panel técnico ofrece enlaces adicionales a ADMIN y OPERADOR. La consulta incorpora acciones contextuales de revisión y gestión. Dentro de la búsqueda interna solo JURISPRUDENCIA recibe el enlace a la búsqueda avanzada. El anexo registra las variantes de escritorio y menú compacto sin contarlas como módulos nuevos.

## Alcance del contraste de permisos

Se localizaron 40 controladores en 33 archivos. Los 338 contratos HTTP incluyen 34 públicos y 304 protegidos. La comparación de las declaraciones de ruta y rol con `docs/integracion/final-maintenance/matriz-http.csv` y `matriz-acl.csv` dio 0 diferencias. La clasificación contempla los decoradores de clase y de método. No ejecuta peticiones al servidor.

| Rol | Admitido por la regla de rol | Excluido por la regla de rol |
|---|---:|---:|
| ADMIN | 290 | 14 |
| OPERADOR | 258 | 46 |
| LECTOR | 90 | 214 |
| REVISOR | 112 | 192 |
| JURISPRUDENCIA | 180 | 124 |
| DIGESTO | 101 | 203 |

Los 1824 cruces de contrato protegido por rol son un control estático. La aceptación depende además de la sesión, el objeto, el estado de la operación y otras restricciones de servicio. Ocultar un botón evita una acción inútil en esa pantalla y no demuestra la autorización efectiva del backend.

## Regresiones de interfaz con datos sintéticos

Se verificaron los enlaces de colecciones a Corpus, la consulta de citas pendientes, el ingreso institucional, la carga rápida y el asistente completo. Los archivos `client/tests/ux-linked-roles.spec.cjs` y `client/tests/ux-ingreso-roles.spec.cjs` incluyen pruebas con perfiles que pueden y que no pueden realizar las acciones. Usan respuestas locales y no validan persistencia ni ACL por HTTP.

## Resultado observado con cada sesión

Con la compilación de cierre se recorrieron las 53 direcciones en Chromium a 1366 × 768 y 390 × 844. La tabla presenta los resultados de **cada** tamaño. Las 318 observaciones coinciden en ambos, con 636 capturas comprobadas. Los 246 menús observados por tamaño concuerdan con los destinos previstos. Los perfiles son identidades sintéticas distintas. Los controles de la API real se informan en [Resultados](11-RESULTADOS-PRUEBAS.md).

| Perfil | Contenido | Acceso denegado | Redirección | 404 | Menús visibles | Destinos distintos |
|---|---:|---:|---:|---:|---:|---:|
| ADMIN | 48 | 0 | 4 | 1 | 41 | 15 |
| OPERADOR | 45 | 2 | 5 | 1 | 41 | 12 |
| LECTOR | 22 | 27 | 3 | 1 | 41 | 7 |
| REVISOR | 28 | 20 | 4 | 1 | 41 | 11 |
| JURISPRUDENCIA | 38 | 11 | 3 | 1 | 41 | 14 |
| DIGESTO | 24 | 25 | 3 | 1 | 41 | 8 |
| Total de observaciones por tamaño | 205 | 85 | 22 | 6 | 246 | — |

La diferencia de una denegación en cuatro perfiles se debe al destino protegido de la redirección de G05. La tabla inicial describe el primer salto. Aquí se registra el resultado al terminar la navegación. Los casos de acceso denegado son respuestas esperadas. La [tabla de resultados por tamaño](roles-observados.csv) conserva también las opciones del menú. En el paquete local, `inventario/resumen-roles/entrega/chromium` contiene los registros de pantalla, identidad y captura.
