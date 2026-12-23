# Auditoría de dependencias del cierre TEST

La certificación HTTP y ACL vuelve a ejecutar los dos modos de SQLite y ambas auditorías sobre el lockfile certificado. [Evidencia por SHA](GALILEI-HTTP-ACL-FINAL-CERTIFICATION.md)

## Parche 4 — extracción y compilación nativa

El lockfile anterior resolvía `tar` 7.5.24 por dos caminos de desarrollo, `sqlite3@6.0.1 → tar` y `sqlite3@6.0.1 → node-gyp@12.4.0 → tar`. La auditoría de partida devolvió 21 altos y uno moderado. El paquete SQLite vigente conserva los rangos anteriores. Se mantiene ese addon y se fijan únicamente sus rutas de compilación y extracción a `node-gyp@13.2.0` y `tar@8.1.12`. El compilador 13.2.0 ya usa `tar` 8 y admite el Node 24 del repositorio. [Manifiesto de SQLite3](https://github.com/TryGhost/node-sqlite3/blob/master/package.json), [release de node-gyp](https://github.com/nodejs/node-gyp/releases/tag/v13.2.0)

`pnpm audit --prod` y la auditoría completa informaron cero avisos en el lockfile actualizado. La matriz GitHub de Linux y Windows comprueba instalación reproducible, un binario precompilado, el extractor original sobre el archivo SQLite distribuido, compilación forzada desde fuentes, escritura y lectura en SQLite sintética, consulta literal y paginación. Después ejecuta las regresiones y builds. `prebuild-install` conserva su propio extractor `tar-fs`, que queda en el árbol auditado. La verificación de compilación se registra en los dos jobs `Native SQLite` de cada SHA. Las cuatro pruebas históricas siguen sujetas al corpus autorizado.

La corrida `51368238051` encontró en ambos sistemas que el archivo `VERSION` quedaba después de extraer el código fuente. Con `tar` 8.1.12, la llamada antigua a `extract({ sync: true })` devuelve una promesa. La limpieza ejecutada inmediatamente después corre antes de que se instale el archivo. El parche versionado de SQLite llama a `extractSync` para conservar el orden original. Se verificó la extracción del archivo distribuido con esa API. El parche carece de reglas de supresión de avisos. [API de tar](https://github.com/isaacs/node-tar/blob/main/README.md), [corrida de incompatibilidad](https://github.com/agustinc08/Galilei/actions/runs/51368238051)

La corrida `51370830903` de `5f7f3f06a6a11c19a74c2648b738eada0f02b454` verificó SQLite 3.52.0 precompilado y compilado desde fuentes en Ubuntu 24.04 y Windows 2025. Ubuntu completó las regresiones. Windows terminó la ejecución al iniciar el comando de Jest que pasaba el marcador `<rootDir>` en la línea de comandos. La corrección mantiene el mismo reporter con una ruta relativa que Jest resuelve desde el directorio raíz configurado. [Job de Linux](https://github.com/agustinc08/Galilei/actions/runs/51370830903/job/158714941143), [job de Windows](https://github.com/agustinc08/Galilei/actions/runs/51370830903/job/158714941714)

## Auditoría del corte anterior

La auditoría de la candidata de mantenimiento registró **0 avisos de producción** con `pnpm audit --prod`. El árbol completo registró **21 altos, 1 moderado, 0 bajos y 0 críticos**, todos en `tar`. El corte de partida `2a5c854` registraba 21 altos y 5 moderados. El anterior `b5ee51c` registraba 23 altos, 5 moderados y 1 bajo. El gate de CI exige cero avisos de producción de cualquier severidad.

## Avisos corregidos en mantenimiento

| Aviso | Paquete | Severidad | Versión corregida |
| --- | --- | --- | --- |
| [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) | glob | moderate | >=14.0.0 |
| [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) | glob | moderate | >=14.0.6 |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | minimatch | moderate | >=11.0.8 |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | minimatch | moderate | >=11.0.1 |

## Avisos de desarrollo del corte anterior

| Aviso | Paquete | Severidad | Versión corregida |
| --- | --- | --- | --- |
| [GHSA-25mm-r35j-6hgm](https://github.com/advisories/GHSA-25mm-r35j-6hgm) | tar | high | >=8.0.0 |
| [GHSA-343g-5v7x-x325](https://github.com/advisories/GHSA-343g-5v7x-x325) | tar | high | >=8.0.0 |
| [GHSA-3wwj-8j6r-q339](https://github.com/advisories/GHSA-3wwj-8j6r-q339) | tar | high | >=8.0.0 |
| [GHSA-4pf9-5fpx-xmr6](https://github.com/advisories/GHSA-4pf9-5fpx-xmr6) | tar | high | >=8.0.0 |
| [GHSA-5qxq-cgm8-6j7r](https://github.com/advisories/GHSA-5qxq-cgm8-6j7r) | tar | high | >=8.0.0 |
| [GHSA-6wwr-g865-f46r](https://github.com/advisories/GHSA-6wwr-g865-f46r) | tar | high | >=8.0.0 |
| [GHSA-72fp-85cc-g945](https://github.com/advisories/GHSA-72fp-85cc-g945) | tar | high | >=8.0.0 |
| [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp) | tar | high | >=8.0.2 |
| [GHSA-9239-v992-p74f](https://github.com/advisories/GHSA-9239-v992-p74f) | tar | high | >=8.0.0 |
| [GHSA-98v3-7xjr-fg83](https://github.com/advisories/GHSA-98v3-7xjr-fg83) | tar | high | >=8.0.0 |
| [GHSA-9hmx-4f52-v64x](https://github.com/advisories/GHSA-9hmx-4f52-v64x) | tar | high | >=8.0.0 |
| [GHSA-ffhw-4r4q-5cwv](https://github.com/advisories/GHSA-ffhw-4r4q-5cwv) | tar | high | >=8.0.0 |
| [GHSA-gvrf-jx37-rjv5](https://github.com/advisories/GHSA-gvrf-jx37-rjv5) | tar | high | >=8.0.0 |
| [GHSA-hqgx-p3r3-2cfg](https://github.com/advisories/GHSA-hqgx-p3r3-2cfg) | tar | high | >=8.0.0 |
| [GHSA-jmj2-9c5q-vw73](https://github.com/advisories/GHSA-jmj2-9c5q-vw73) | tar | high | >=8.0.0 |
| [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) | tar | high | >=8.0.0 |
| [GHSA-mpg7-vg3p-wc3m](https://github.com/advisories/GHSA-mpg7-vg3p-wc3m) | tar | high | >=8.0.0 |
| [GHSA-p96f-8xj2-g85p](https://github.com/advisories/GHSA-p96f-8xj2-g85p) | tar | moderate | >=8.0.0 |
| [GHSA-qv2w-fc3h-pm27](https://github.com/advisories/GHSA-qv2w-fc3h-pm27) | tar | high | >=8.0.0 |
| [GHSA-rgjp-p5j7-w36x](https://github.com/advisories/GHSA-rgjp-p5j7-w36x) | tar | high | >=8.0.0 |
| [GHSA-wpwg-r92p-fjjh](https://github.com/advisories/GHSA-wpwg-r92p-fjjh) | tar | high | >=8.0.0 |
| [GHSA-xm6h-2993-3ch9](https://github.com/advisories/GHSA-xm6h-2993-3ch9) | tar | high | >=8.0.0 |

## Exposición y mitigación del corte anterior

- `@prisma/config` recibe Effect 3.22.1 y `prisma` recibe mysql2 3.25.0. Los avisos [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) y [GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9) desaparecieron de la auditoría. Prisma, el generador y el adaptador PostgreSQL siguen en 7.10.1.
- `@typescript-eslint/typescript-estree` ya recibía `minimatch` 11.0.10 y había eliminado [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w). El corte de mantenimiento lleva a 11.0.10 también las referencias 9.0.9 y 10.2.6 del tooling.
- Las referencias `glob` 13.0.6 y 10.5.0 que usaban Jest e Istanbul quedan acotadas a 14.0.6. Las pruebas y los comandos de lint conservan sus patrones versionados. Se verificó la instalación en Windows y se mantiene el lockfile congelado en el workflow Linux.
- `sqlite3` 6.0.1 y su compilador opcional `node-gyp` 12.4.0 resuelven `tar` 7.5.24 por sus rangos declarados. Los 22 avisos requieren `tar` 8 y uno requiere al menos 8.0.2. Se conservó la ruta existente para los adaptadores y fixtures de SQLite. El salto mayor requiere certificar extracción e instalación nativa, incluyendo la compilación desde fuentes en Windows y Linux. El binario precompilado que ejecuta la suite ordinaria de SQLite cubre sólo una ruta de instalación.
- Hasta completar esa certificación, usar el lockfile y material de origen controlado para instalaciones y builds. Mantener CI aislado, con credenciales efímeras y permisos de lectura. La aceptación del tooling residual queda pendiente de revisión. Los 22 avisos están fuera del árbol que mide `pnpm audit --prod`.
- La exportación ZIP de aplicación usa yazl para archivos generados en memoria. La actualización de semver se mantuvo dentro de cada versión mayor solicitada.
