# Auditoría de dependencias del cierre TEST

La auditoría de producción registró **0 avisos** con `pnpm audit --prod`. El árbol completo registró **21 altos, 5 moderados, 0 bajos y 0 críticos**, frente a 23 altos, 5 moderados y 1 bajo en la base `b5ee51c`. La rama aplica overrides sobre los consumidores directos de Effect, mysql2 y minimatch de TypeScript ESLint. El gate de CI exige cero avisos de producción de cualquier severidad.

| Aviso | Paquete | Severidad | Versión corregida |
| --- | --- | --- | --- |
| [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) | glob | moderate | >=14.0.0 |
| [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) | glob | moderate | >=14.0.6 |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | minimatch | moderate | >=11.0.8 |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | minimatch | moderate | >=11.0.1 |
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

## Exposición y mitigación

- `@prisma/config` recibe Effect 3.22.1 y `prisma` recibe mysql2 3.25.0. Los avisos [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) y [GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9) desaparecieron de la auditoría. Prisma, el generador y el adaptador PostgreSQL siguen en 7.10.1.
- `@typescript-eslint/typescript-estree` recibe minimatch 11.0.10. El aviso [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w) desapareció. Los dos moderados restantes afectan otras ramas de minimatch del tooling.
- Jest 30.5.2 y test-exclude 7.0.2 a través de Istanbul usan glob 13.0.6 y 10.5.0. Para eliminar los avisos quedan pendientes migraciones mayores, con verificación de descubrimiento y exclusiones de tests, cobertura y lint. Los patrones de CI son versionados.
- sqlite3 6.0.1 y su compilador opcional node-gyp 12.4.0 usan tar 7.5.24. Los 22 avisos residuales de tar requieren tar 8. El salto mayor queda pendiente de certificar para instalaciones nativas y compilación desde fuentes tanto en Windows como en Linux. Las pruebas ordinarias con el binario precompilado de SQLite no ejercitan todas esas rutas.
- La exportación ZIP de aplicación usa yazl para archivos generados en memoria. La actualización de semver se mantuvo dentro de cada versión mayor solicitada.
