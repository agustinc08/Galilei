# 11 · Resultados y repetición

## Referencia y alcance

La [candidata del Sprint A](https://github.com/agustinc08/Galilei/commit/0e2980be40fc09954d60ba8ac9fe1886f09efa43) es un antecedente. El HEAD remoto de partida verificado en test fue [f7946e3](https://github.com/agustinc08/Galilei/commit/f7946e312a693866cdd8d4e1f699d78c26235f0d). Su [CI](https://github.com/agustinc08/Galilei/actions/runs/52508226379) terminó con siete trabajos correctos. Se cotejaron los registros y los artefactos. No se dedujeron las cifras de la mera existencia de archivos de prueba.

El [CI de la revisión de aplicación](https://github.com/agustinc08/Galilei/actions/runs/52762276367) corresponde a `718c7d668e1cade3d2cd52de52691fcc943e9e78`. El commit documental posterior requiere su propia ejecución. El SHA completo de entrega y la URL de ese control se registran una vez finalizado en `ACTA-CIERRE.md`, junto al panel local. El enlace dinámico para consultar la rama está en [Actions de test](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Atest).

| Cobertura | Punto de partida | Código de cierre |
|---|---:|---:|
| Trabajos correctos | 7/7 | 7/7 |
| Backend en perfil unitario | 903 aprobadas y 10 omitidas | 903 aprobadas y 10 omitidas |
| Cliente unitario | 11 + 57 | 11 + 57 |
| Investigación | 30 | 30 |
| Integración Jest con servicios de prueba | 72 aprobadas y 1 omitida | 72 aprobadas y 1 omitida |
| Playwright contra los servicios efímeros | 77 | 77 |
| UX de API sintética en CI, dos selecciones | 26 + 58 | 30 + 160 |
| Comparaciones con referencia revisada | Sin serie | 14/14 |
| Operaciones observadas por HTTP | 338 | 338 |
| Casos de validación exigidos | 291/291 | 291/291 |
| Combinaciones ACL | 1.824 | 1.824 |
| Pantallas del inventario histórico | 52 | 52 |
| PNG del recuento histórico | 388 | 388 |
| Avisos informados por los dos controles de dependencias | 0 | 0 |

Las selecciones UX pueden compartir escenarios. Sus cifras son ejecuciones, sin afirmar que sean casos únicos. El recuento histórico de PNG suma 266 vistas de medición, 7 del recorrido J901 y 115 del informe UX. Las 14 comparaciones y la matriz local de 4.770 vistas se cuentan aparte. Las 77 pruebas integradas incluyen solicitudes y recorridos con navegador. No son 77 jornadas de personas. El conjunto completo local es el de [Navegadores](07-NAVEGADORES.md).

## Siete trabajos de la revisión de aplicación

| Trabajo | Tiempo de ejecución | Resultado |
|---|---:|---|
| [Client validation](https://github.com/agustinc08/Galilei/actions/runs/52762276367/job/163305781532) | 166 s | PASS |
| [PostgreSQL, OpenSearch and OCR integration](https://github.com/agustinc08/Galilei/actions/runs/52762276367/job/163305781641) | 1503 s | PASS |
| [Native SQLite (windows-2025)](https://github.com/agustinc08/Galilei/actions/runs/52762276367/job/163305781668) | 249 s | PASS |
| [Native SQLite (ubuntu-24.04)](https://github.com/agustinc08/Galilei/actions/runs/52762276367/job/163305781801) | 151 s | PASS |
| [Server validation](https://github.com/agustinc08/Galilei/actions/runs/52762276367/job/163305781814) | 2220 s | PASS |
| [Private workspace browser regressions](https://github.com/agustinc08/Galilei/actions/runs/52762276367/job/163305781830) | 394 s | PASS |
| [Production dependency audit](https://github.com/agustinc08/Galilei/actions/runs/52762276367/job/163305781850) | 23 s | PASS |

El cotejo independiente de las salidas arrojó 14 de 14 archivos idénticos byte por byte. La medición de CI registró 9.042 pares de contraste con un mínimo de 4,55 en la muestra.

Se usaron instalaciones congeladas en ejecutores alojados por GitHub. Se comprobó la compilación del cliente y el servidor, TypeScript, ESLint, PostgreSQL aislado, OpenSearch con el esquema de búsqueda V4 y OCR sintético. Se comprobaron instalación y reconstrucción del componente SQLite en Windows y Ubuntu. Los totales repetidos por sistema no se agregan al total de pruebas unitarias. Las auditorías de dependencias cubren los avisos que informó el registro durante la ejecución.

Las 338 operaciones se desglosan en 337 con resultado HTTP positivo y una conservación comprobada por política. Se acreditaron 304 comprobaciones de sesión sobre operaciones protegidas y 1.030 admisiones, 793 exclusiones y una preservación por política. No hubo contradicciones entre decisiones observadas. Las pruebas de recuperación sintética comprobaron la igualdad de las huellas de filas y la ausencia de cambios posteriores al punto restaurado. El ensayo de reversión verifica por separado los archivos de instalación congelada del origen histórico y de la revisión actual. El control local aceptó el par previsto y rechazó seis variaciones.

La actividad sostenida de CI cubrió 30 minutos, 30 ventanas y 4.282 muestras. Se ejecutó en un entorno efímero separado. **La certificación institucional de ocho horas sigue DEFERRED para el Sprint B**.

## Historial de recertificación

| Ejecución | Aprobados | Análisis y resolución |
|---|---:|---|
| [a85656e](https://github.com/agustinc08/Galilei/actions/runs/52523779540) | 5/7 | Falló el trabajo de navegador y el integrado terminó cancelado al agotar el tiempo con instalación lenta. Se amplió el tiempo de preparación del trabajo integrado de 35 a 60 minutos. Se preservaron las cotas de aceptación y los diagnósticos. |
| [a5289d8](https://github.com/agustinc08/Galilei/actions/runs/52530199814) | 5/7 | Se revisaron las URL locales del PDF durante OCR y el foco del menú en Vite. Se reprodujo la pérdida del destino de una carga al cambiar de subcarpeta. Se comprobó el reintento sin cambiar el destino. |
| [9f17901](https://github.com/agustinc08/Galilei/actions/runs/52743640401) | 5/7 | Integración recuperada. Se conservó la distinción entre resumen de carga y alerta, y se actualizaron minimatch y tar. Las catorce candidatas son de esta corrida. |
| [33f821d](https://github.com/agustinc08/Galilei/actions/runs/52749654756) | 2/7 | Los píxeles coincidieron. Faltaba retener una segunda lectura de StrictMode en una prueba. Al actualizar tar se sincronizó la versión del comprobador SQLite y se verificaron por separado los archivos congelados de ambas revisiones en rollback. |
| [b14b4d0](https://github.com/agustinc08/Galilei/actions/runs/52755718848) | 7/7 | Se cotejaron los artefactos y 14 PNG idénticos a sus referencias. Una pasada local posterior descubrió un orden de respuestas no garantizado en la prueba de sugerencias y movimiento en la barra de Corpus. |
| [718c7d6](https://github.com/agustinc08/Galilei/actions/runs/52762276367) | 7/7 | Se esperan ambas respuestas públicas y la vista inicial. Se añade la comprobación del tamaño y posición de los controles de Corpus durante la carga. |

## Evidencia histórica institucional pendiente

El perfil unitario declara diez omisiones y el integrado una. No se computan como éxitos. En particular siguen **BLOCKED** las cuatro pruebas que requieren un corte autorizado del corpus histórico.

| Caso | Alcance que no se reemplazó por datos sintéticos |
|---|---|
| H1 | Conteos de las 40 consultas medidas de las 55 del banco de pruebas SQLite y cabeceras donde corresponda |
| H2 | Separar 2.708 coincidencias de «daño» de la primera página de 300 filas |
| H3 | Verificar la entrada literal especial con cero coincidencias en el mismo corte |
| H4 | Paridad BJC-001 de 2.708 resultados entre SQLite y PostgreSQL con el mismo universo |

Las tres primeras pertenecen a `legacy-sqlite-search.adapter.spec.ts`. La cuarta corresponde a `postgres-jurisprudencia-search.adapter.spec.ts`. No se descargaron ni reconstruyeron archivos históricos.

## Repetir las comprobaciones

1. Comprobar el SHA de test, los tres nombres de rama y la referencia de archivo. Usar una copia independiente sin servicios compartidos ni variables de infraestructura. La ejecución de referencia usa Node 24.22.1 y pnpm 12.15.0. No reutilizar perfiles de usuario.
2. En la raíz ejecutar las pruebas del cliente con la instalación congelada. El control de imágenes de referencia requiere el entorno Linux descrito en [Regresión visual](09-REGRESION-VISUAL.md).

```sh
pnpm install --frozen-lockfile
pnpm --filter front run typecheck
pnpm --filter front run lint
pnpm --filter front run test
pnpm --filter front run build
pnpm --filter front exec playwright install --with-deps chromium
pnpm --filter front run test:e2e:research
pnpm --filter front run qa:ux:workspace-ocr
pnpm --filter front run qa:ux:responsive
pnpm --filter front run qa:visual
node docs/integracion/final-visual-qa/verificar.mjs
```

3. Para el control íntegro consultar el [workflow](../../../.github/workflows/ci.yml). Repetir la ejecución de un push autorizado a test en GitHub Actions conservando las validaciones de repositorio, referencia, evento y ejecutor. Comprobar el SHA en la cabecera, el resultado de los siete trabajos y los artefactos de HTTP, mediciones, OCR, actividad, UX y comparación de imágenes. La evidencia local se cotejó con los digest de los ZIP. No se hicieron despliegues.
4. El paquete externo VQ29 conserva el laboratorio Windows, los perfiles de prueba y compilaciones. La carpeta lógica D corresponde al volumen de evidencias indicado en el panel. Para verificar las imágenes desde esta copia, pasar ambas raíces al [verificador](verificar.mjs). El primer argumento es VQ29, que contiene el directorio test. El segundo es el directorio de evidencias que contiene fotografias. Sin argumentos se comprueban las seis tablas y las catorce referencias de Git. El verificador no inicia servicios ni modifica artefactos.
5. Para repetir la exploración ampliada sobre ese paquete usar un nombre de serie nuevo. `VQ_OUT` debe apuntar al volumen aislado y `PLAYWRIGHT_BROWSERS_PATH` a sus navegadores. El perfil usa la aplicación compilada en final14, respuestas locales, Node y las dependencias de cliente y auxiliares del laboratorio. Desde VQ29, en PowerShell, ejecutar por separado cada lote. Para el rendimiento detener antes las demás suites de navegador de prueba.

```powershell
node test/docs/integracion/final-visual-qa/verificar.mjs $PWD.Path $env:VQ_OUT
$env:VQ_NATIVE_READER = 'chromium'
$serie = 'repeticion-' + (Get-Date -Format yyyyMMddHHmmss)
node certificar.cjs final14 $serie
node zoom.cjs final14 $serie all 1366,1920
node teclado.cjs final14 $serie chromium all 1366
node inventario/roles.cjs final14 chromium $serie
node inventario/roles.cjs final14 chromium $serie all all 390x844
node paneles.cjs final14 $serie edge,chrome,chromium,firefox,webkit 390,844,768
node bordes.cjs final14 $serie chromium 1366,390,844 all
node suite.cjs final14 $serie webkit,firefox,edge,chrome,chromium '.'
node velocidad.cjs base,final14 $serie chromium 6 1366,1920,390
```

Las series nuevas quedan separadas de la evidencia de entrega. El ajuste de lector permite al perfil de Chrome cargar sus propios recursos internos para leer PDF. El laboratorio limita el tráfico HTTP a loopback. Este material externo incluye scripts específicos de Windows y no es una dependencia del CI.

## Verificación del propio informe

El verificador se ejecutó primero con los CSV del repositorio y luego con las dos raíces de evidencias. Comprobó las combinaciones únicas, el desglose de defectos y roles, las 36 muestras, los pares, los 14 archivos versionados y las huellas y dimensiones de los 4.770 PNG. Como control independiente se aceptó una lectura sin modificar y se rechazaron diez alteraciones aisladas en memoria. Se variaron cobertura, dimensiones, huella, rol, ruta de archivo, estado del caso externo, medición de lectura, resultado de axe, identificador y aprobación de una vista parcial. Los originales se conservaron. El registro de estos ensayos es `entrega/verificar-control.json` en el paquete externo.
