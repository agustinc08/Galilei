# Sprint A · Dependencias y seguridad

## Alcance y privacidad

El control local se ejecutó sin red. No se envió el árbol a npm, proxies, consultores de paquetes ni servicios externos. Se analizaron los tres manifiestos privados del workspace y las dos secciones del lockfile pnpm 12.15.0. No se encontraron dependencias de ruta, enlace, repositorio Git, tarball con URL propia ni registros privados declarados en las resoluciones. La propiedad `private: true` de raíz, cliente y servidor impide publicarlos accidentalmente como paquetes. Esa propiedad no establece por sí sola la procedencia de sus dependencias.

Cada una de las 1.084 resoluciones externas usa una versión semántica y solo `integrity`. Esto permite identificar el inventario sin revelar su contenido. La existencia de un paquete en un registro público y la vigencia de sus avisos no se deducen del formato del lock. La revisión local no acreditó un catálogo externo actualizado. El SBOM, los metadatos por componente y los logs quedan fuera de Git.

## Resultados del inventario local

| Alcance de pnpm | Componentes distintos | Directos en ese alcance | Instalados en TEST Windows | Manifiestos de caché comprobados |
| --- | ---: | ---: | ---: | ---: |
| Ejecución, incluidas rutas opcionales | 396 | 28 | 346 | 352 |
| Desarrollo, incluidas rutas compartidas | 981 | 37 | 914 | 924 |
| Solo desarrollo | 673 | 31 | 637 | 641 |
| Aplicación completa | 1.069 | 65 | 983 | 993 |
| Gestor y distribuciones de plataforma | 15 | 1 | Se contabilizan aparte | 2 |

Se cuentan identidades paquete y versión. Hay 308 compartidas entre ejecución y desarrollo. Se verificaron todos los enlaces de los grafos. La aplicación tiene 1.004 identidades solo transitivas. Se incluyeron las dependencias opcionales del lock aunque no correspondan al equipo de prueba.

Se contrastaron los tres manifiestos, workspace, parche y lockfile de la rama con una instalación anterior del mismo proyecto en TEST. Su snapshot de pnpm coincide íntegramente con la sección de aplicación. Las 86 identidades ausentes del árbol instalado están declaradas en `skipped` de pnpm. Este contraste es independiente de la [instalación desde cero](05-INSTALACION-REPRODUCIBLE.md).

- Se verificaron formato, longitud y codificación canónica de las 1.084 integridades SHA-512. Los hashes del SBOM corresponden a los tarballs declarados. No se revalidaron localmente los bytes de todos esos tarballs.
- Se consultó en solo lectura la caché pnpm v11 por coincidencia exacta de identidad e integridad. Se recalculó SHA-512 para 995 manifiestos recuperables. Se verificaron nombre y versión. Los 983 instalados coincidieron con sus manifiestos de caché al normalizar finales de línea, sin diferencias. Los otros 89 del lock total no estaban en ese índice.
- El SHA-256 del parche SQLite normalizado a LF corresponde al lock. La ruta efectiva de SQLite del servidor de TEST usa `tar.extractSync`. La compilación nativa de Linux y Windows requiere confirmación de sus trabajos específicos.

## Licencias y mantenimiento

De las 1.069 identidades de aplicación se obtuvieron 993 declaraciones de licencia, incluidas las 983 instaladas en Windows. En un caso se verificó MIT en el archivo de licencia del README. Quedan 76 sin evidencia local, además de 13 de las 15 entradas del gestor. Las principales declaraciones fueron MIT (815), ISC (58) y Apache-2.0 (57). El inventario conserva las expresiones compuestas y registra MPL-2.0, EPL-2.0 y CC-BY-4.0 para revisión al redistribuir. No equivale a un dictamen legal.

Tres componentes de desarrollo están marcados como deprecados en el lock. ESLint 9.39.5 alcanzó fin de soporte según el registro. `node-abort-controller` 3.1.1 llega por `fork-ts-checker-webpack-plugin` y su funcionalidad existe en el runtime actual. `prebuild-install` 7.1.3, declarado sin mantenimiento, llega por SQLite. Planificar cambios compatibles a través del responsable directo y repetir lint, compilación y pruebas nativas. No se forzaron actualizaciones. Ninguno de los tres pertenece al árbol de ejecución calculado. Esto no determina el estado de mantenimiento de todos los demás paquetes.

## Avisos conocidos y límite de la certificación

Se revisó el [registro de avisos y correcciones](../GALILEI-FINAL-STABILITY-DEPENDENCIES.md). En el grafo efectivo, SQLite 6.0.1 y node-gyp 13.2.0 resuelven tar 8.1.12, superior al mínimo 8.0.2 de las 22 entradas históricas de tar. Se mantienen glob 14.0.6 y minimatch 11.0.10 en los caminos corregidos. También existe otra línea de minimatch 3.1.5, a la que no se extrapolaron umbrales de otra versión mayor. Se mantienen Effect 3.22.1 bajo la configuración de Prisma y mysql2 3.25.0 bajo Prisma. Es un cotejo de correcciones históricas, sin inferir ausencia de avisos nuevos.

El [trabajo de la candidata anterior](https://github.com/agustinc08/Galilei/actions/runs/52136860163/job/161216381603) consta como exitoso en la evidencia previa. Para la nueva rama, el trabajo existente `dependency-audit` del [workflow](../../../.github/workflows/ci.yml) exige instalación congelada y dos comprobaciones independientes, primero el árbol de ejecución y después el workspace completo. Su resultado solo se puede atribuir al SHA exacto examinado por Actions. El acta externa y el [informe de CI](11-GITHUB-CI.md) registran dicho cierre. Ninguna auditoría remota se ejecutó desde el instrumental local.

**Dictamen local.** Inventario y conciliación del lock completados. Alcance de seguridad local limitado al registro versionado y a los controles de integridad descritos. No se acredita desde este control una cifra de vulnerabilidades actuales del árbol completo, del productivo o de componentes privados. Quedan fuera del SBOM pnpm el sistema operativo, herramientas OCR externas, servicios PostgreSQL y OpenSearch y sus dependencias de sistema.

La evidencia retenida en `evidencia-deps/` incluye `inventario.cjs`, `sbom.cdx.json` en CycloneDX 1.5, `componentes.json` y `resultado-inventario.json`. Para repetir localmente, ejecutar `node inventario.cjs <raíz-de-instalación-TEST>` desde esa carpeta junto al clon `src`, con Node 24. Se exige la misma configuración exacta de dependencias.
