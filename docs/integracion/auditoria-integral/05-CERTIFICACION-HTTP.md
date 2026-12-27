# 05 · Certificación HTTP

**Estado parcial. Gate obligatorio no aprobado.** [Matriz de 335 operaciones](matriz-http.csv). La columna run identifica la corrida que respalda cada fila. El artefacto `galilei-http-contract-inventory` conserva los casos individuales y el SHA. Los resultados de esta página comparan cortes identificados, sin sumar casos de versiones distintas para obtener cobertura.

## Qué se midió

- Se compararon los métodos y rutas del catálogo de controladores, OpenAPI en el proceso real y las rutas registradas por Express al levantar Nest completo en TEST. La comparación requiere igualdad del conjunto, no sólo coincidencia numérica. Se normaliza `:id` como `{id}`. Los 33 archivos de controladores declararon 175 GET, 89 POST, 46 PATCH y 25 DELETE.
- En `server/scripts/dev/hosted-contracts.cjs`, Supertest ejerce AppModule en loopback, con preflight, pipes, permisos, límite de solicitudes, filtro de excepciones y servicios reales. Las sesiones se obtienen por login. En Chromium la aplicación usa Vite y otra instancia de la API. La prueba automatizada diferencia los casos con página y los que usan el cliente HTTP de Playwright.
- El informe también guarda pruebas de controladores con sustitutos y módulos limitados con PostgreSQL. No se cuentan para las condiciones de cobertura de la aplicación completa. Una prueba unitaria o un mock aporta evidencia sobre el componente correspondiente. No acredita rutas reales por sí solo.

## Comparación de corridas

|Indicador|[264f147 · 51382098945](https://github.com/agustinc08/Galilei/actions/runs/51382098945)|[5695ac3 · 52071984190](https://github.com/agustinc08/Galilei/actions/runs/52071984190)|
|---|---:|---:|
|Operaciones del inventario|335|335|
|Con HTTP observado|97|335|
|Sin HTTP real|238|0|
|Con respuesta 2xx|91|334|
|Sin validación exigible demostrada|260|0|
|Con alguna respuesta negativa|48|323|
|Protegidas|302|301|
|Con caso negativo de autorización|14|301|
|Sin mapeo / conflicto declarado|0 / 0|0 / 0|

Se conservan las definiciones del baseline para su columna. La clasificación original no reconocía el alias de `@Public` en la resolución de comparaciones. Se corrigió la interpretación del código, sin hacer pública ninguna operación adicional. La evidencia de 5695ac3 contiene 2.591 solicitudes de aplicación completa con Supertest, 119 casos registrados desde Playwright, 203 casos en módulos PostgreSQL y 52 con sustitutos. La corrida falló en otras aserciones de navegador. Esos resultados no equivalen a certificar el CI.

## Lectura de la matriz

**A** abrevia ACL-SUPERTEST-, **S** abrevia SUPERTEST-. El número posterior al signo igual es la respuesta observada. Los otros identificadores son los registrados en el ensayo de navegador. **H** indica `server/scripts/dev/hosted-contracts.cjs` y los módulos `hosted-*-cases.cjs` que invoca. **E** indica `client/tests/final-stability.real.e2e.spec.ts`. La referencia de cada controlador parte de server. La columna OpenAPI es la declaración de la interfaz, distinta de los estados esperados y observados de los ensayos. Los servicios son dependencias detectadas en el controlador. La matriz abrevia por clase y el JSON completo permite comprobar los demás ejemplos en `routes[].executedCases`.

El denominador de validación es 288. Hay 47 operaciones sin entrada vinculada a cuerpo, archivo, parámetro o consulta en el catálogo. En ellas no se inventa un 400 por parámetro inexistente. Una operación aplicable requiere una respuesta esperada 400, 404, 409, 413, 416 o 429 fuera de una denegación ACL. Se incluyeron ausencias, formato, tipos, identificadores inexistentes, límites, duplicación, paginado, estados y conflictos. La proporción mide presencia de casos por operación, no todas las combinaciones de campos o particiones del dominio. Las 12 operaciones sin negativo en el corte son los tres catálogos públicos, salud, disponibilidad, vida, salud IA, tres listas de filtros públicos y dos listados recientes. No se asigna un código artificial a un GET público sin argumentos. Las pruebas de disponibilidad con caída se informan también en el documento 15.

## Operación bloqueante

`DELETE /api/archivos/{id}` requiere ADMIN. Se verifican 401 sin sesión, 403 con rol excluido, 400 para identificador inválido y 409 con archivo válido y administrador. En `server/src/archivos/archivos.service.ts` el método remove interrumpe la operación por conservación de procedencia. La ficha permite retirar el fallo de consulta con archivado. El conflicto no implica que el PDF haya sido eliminado. En fadac16 se corrigió la descripción de OpenAPI y se añadió la comparación de bytes tras el rechazo.

Se mantiene el resultado **334/335 = 99,70 %** para éxito y la operación en el denominador. Hacerla eliminable, retirar la ruta, o introducir una excepción para contratos que siempre rechazan son decisiones de producto y de custodia. Esta auditoría no adopta ninguna. El criterio sigue exigiendo una respuesta 2xx y autorización efectiva.

## Aplicación completa y control posterior

En [020c5d6](https://github.com/agustinc08/Galilei/actions/runs/52076233283) se observaron las 335 rutas, con 334 respuestas positivas por operación, evidencia de rechazo de entrada en las 288 con parámetros y 301 comprobaciones sin sesión en las 301 protegidas. No se encontró ningún 500 inesperado entre los casos registrados. Las otras 47 no declaran parámetros, DTO, cuerpo ni adjunto enlazado por el controlador. Esto permite excluirlas del criterio de validación de entrada, manteniéndolas en los demás controles.

La comprobación independiente sobre el inventario recalculó 1012/1013 permisos por par de rol y operación. Las afirmaciones del resumen no se usan como prueba por sí solas. Se cotejaron origen AppModule o navegador, operación, SHA, identidad no repetida de la evidencia, rol, membresía, respuesta esperada y observada. Tras 9b13645 y 50c0646 el control automático contrasta el resultado con las rutas, permisos y entradas de la fuente y exige también el universo de pares de rol.

El criterio de validación es por operación. Acredita un rechazo real de entrada, formato o estado. No significa que en cada una de las 288 operaciones se hayan ensayado todas las combinaciones de campos ausentes, nulos, repetidos, extremos y tipos erróneos. Se mantienen estos límites al interpretar los porcentajes. El simulacro posterior de desconexión impidió llegar al último paso del job. La comprobación del inventario descargado se realizó por separado y confirma las carencias de autorización y respuesta positiva.

En 020c5d6 hubo 3.402 registros observados, de los cuales 3.150 se atribuyen a aplicación completa. Son 3.031 de AppModule y 119 que proceden de la suite de Playwright. Se conservaron 200 casos de módulo con base y 52 con sustitutos fuera del cálculo. Los 3.150 se distribuyeron en 1.516 GET, 447 PATCH, 229 DELETE y 958 POST. Se observaron 977 respuestas 200, 484 de creación y dos parciales 206. Una de las 200 ocultó correctamente un recurso revocado. Hubo 309 respuestas 400, 319 de estado 401, 830 de estado 403, 201 de estado 404, 23 conflictos 409 y un caso de cada tipo 413, 416 y 429. Los dos 503 fueron esperados al desconectar la dependencia de IA para dos operaciones de reseña. No se atribuyen a la caída en el simulacro independiente de PostgreSQL. El conteo es por solicitud documentada. No equivale al tráfico de todos los sensores, cargas y pantallas del runner.

## Control sobre f674c3d

[52078981647](https://github.com/agustinc08/Galilei/actions/runs/52078981647) produjo 3.404 registros. Se conservaron fuera del cálculo pleno 201 de módulo y 52 con sustitutos. De las 3.151 observaciones de aplicación completa, 3.032 proceden de Supertest y 119 del conjunto de Playwright. Frente al corte anterior se agregó una lectura exitosa. Se repitió el control local sobre el artefacto descargado. Se constató igualdad del inventario, evidencia coherente, 335 operaciones ejercidas, 334 éxitos distintos, 288/288 validaciones, 323 negativas y ningún 500 inesperado. El control devolvió error por el único positivo y permiso ausentes. Los dos 503 de inducción controlada siguen siendo los de la dependencia IA.
