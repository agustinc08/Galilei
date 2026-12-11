# Galilei — preparación para beta abierta de Salas y Juzgados

Actualizado: 11 de diciembre de 2026

## Alcance y resguardos

Trabajo realizado en el worktree aislado `D:\_codex-worktrees\galilei-open-beta-integrated-certification`, sobre la rama `codex/open-beta-integrated-certification`, incorporando los commits existentes de `origin/feature/open-beta-workspace-hardening-20261211` hasta `b0be678bf4bddd1ff50a5aade28474105724b0a6`.

No se desplegó en Office, no se aplicaron migraciones, no se modificaron datos ni cuentas, y no se ejecutaron pruebas de carga. `origin/main` no se modificó. Las pruebas de navegador descritas abajo usan datos sintéticos y APIs simuladas; no constituyen validación en Office.

## Hallazgos corregidos

1. **Búsqueda en Mis documentos no se enviaba.** El componente compartido `Button` tiene `type="button"` como valor predeterminado. El botón Buscar del formulario personal no indicaba `type="submit"`, por lo que el formulario nunca llamaba su manejador. Se hizo explícito `type="submit"`.
2. **El fixture de indisponibilidad devolvía una respuesta HTTP mal formada.** `route.fulfill({ json: null })` se interpretaba como texto y no como JSON en este escenario. El fixture ahora simula `null` con `Content-Type: application/json`, que sí corresponde al contrato tipado.
3. **Pruebas de investigación estaban desalineadas con la interfaz actual.** Se actualizó el rol de la búsqueda de Corpus, la búsqueda del PDF que ya abre desde el query string, y los rótulos/estado estable de exportación de colecciones. Se evitó depender de un estado transitorio de exportación.
4. **Audit de dependencias de producción.** Se fijó `cross-spawn` en `7.1.2`, `react-router-dom` en `7.18.7` y `tar` en `7.5.24` (compatible con el rango 7.x que solicita `sqlite3`). `sqlite3` pasó a dependencia de desarrollo: el rastreo encontró su uso en scripts heredados de importación/diagnóstico y tests, no en providers, módulos HTTP registrados ni rutas de arranque. Continúa instalado para esas herramientas y las pruebas.

El repositorio `node-sqlite3` está archivado y su `sqlite3@6.0.1` requiere `tar ^7.5.10`; las alertas restantes de `tar` se corrigen en `8.0.0`. No se forzó esa versión incompatible. La comprobación de producción queda sin alertas altas/críticas; permanecen cinco moderadas.

## Evidencia local

| Comprobación | Resultado | Alcance |
| --- | --- | --- |
| Auditoría `pnpm audit --prod --audit-level high` | PASS; 0 altas, 0 críticas, 5 moderadas | Árbol de dependencias de producción |
| E2E de Corpus, búsqueda dentro de PDF y exportación de colecciones | PASS, 4/4 | Chromium/Edge local con APIs simuladas |
| UX de preview personal y búsqueda/paginación | PASS, 6/6 | Fixture de PDF y APIs sintéticas |
| Unit tests frontend | PASS, 53/53 | Sin backend institucional |
| Lint frontend | PASS | Código y tests frontend |
| Typecheck + build frontend | PASS | Build Vite completado; conserva aviso existente de chunks mayores a 500 KiB |
| Tests backend dirigidos | PASS, 33; 3 omitidos por condiciones de fixture | SQLite heredado, exportación de colecciones y servicio de colecciones; el test de servicio pasó tras generar Prisma Client |
| Lint backend | PASS | Reejecutado después de generar Prisma Client |
| Build backend | PASS | Incluye generación Prisma y `nest build` |

El workflow de GitHub observado en `b0be678` (`Galilei CI`, ejecución `48782654664`) confirmaba que servidor y cliente pasaban, y que fallaban el audit previo y dos casos nuevos de búsqueda personal. Tras las correcciones locales, se repitieron y pasaron los tests afectados y el umbral de audit. `Galilei CI` para el SHA `3fc8d288f9481391ab1362131d729a5c21685dd4` completó PASS en su ejecución `48787569379`: server validation, production dependency audit, client validation y private workspace browser regressions.

## Pendiente para declarar beta lista

- **Office real:** sin verificar en esta ejecución. Debe probarse el SHA que finalmente se despliegue, en el horario acordado con los testers y mediante el updater oficial.
- **Funciones de búsquedas guardadas, alertas y reportes:** no se alteraron ni se probaron en Office en esta fase.
- **OCR dentro de Sala/Juzgado:** permanece sujeto a validación humana en Office, según la decisión previa; estas pruebas sintéticas no la reemplazan.
- **Capacidad para 500 usuarios:** `NOT_TESTED`; no se hizo carga sobre Office ni sobre una base compartida.
- **Migraciones, backup/restore y operación de servicios Office:** no ejecutados; requieren su procedimiento y autorización específicos antes del despliegue.
- **Auditoría completa de dependencias:** el gate CI configurado para altas/críticas pasa, pero quedan cinco avisos moderados. No se elevaron ni se ocultaron.
- **Prueba integral de regresión del producto en Office:** pendiente. La evidencia local es dirigida y no equivale a `PASS_REAL`.

## Estado de Git al registrar

- `origin/dev`: `b8cafc47a1fc0129466ad3b4474158477415ccc8` (sólo lectura durante esta tarea).
- `origin/main`: `83947656420a9d6f6c3cfb12b353eb7f2c293a28` (sin cambios).
- Punta existente de la rama feature antes de integrar: `b0be678bf4bddd1ff50a5aade28474105724b0a6`.
- No se promueve a `origin/dev` ni se despliega automáticamente al pasar los tests locales.
