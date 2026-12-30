# 12 · Acta de resultados de la revisión de aplicación

**Galilei · TEST · PARTIAL**

Este corte se tomó antes de confirmar la documentación. WORKTREE_CLEAN queda NOT_RUN en este corte previo. La comprobación posterior del árbol, el SHA de entrega y su ejecución exacta se registran en ACTA-CIERRE.md junto al panel externo. No se atribuye el control de un SHA a otro.

| Referencia | Valor |
|---|---|
| Inicio de auditoría | 2026-12-29 11:42:43 UTC |
| Corte | 2026-12-30 14:34:49 UTC |
| Actividad acumulada | 300 minutos enteros |
| test inicial | f7946e312a693866cdd8d4e1f699d78c26235f0d |
| Código comprobado | 718c7d668e1cade3d2cd52de52691fcc943e9e78 |
| SHA en el corte | [718c7d668e1cade3d2cd52de52691fcc943e9e78](https://github.com/agustinc08/Galilei/commit/718c7d668e1cade3d2cd52de52691fcc943e9e78) |
| GitHub Actions | [Ejecución 52762276367 · 7/7](https://github.com/agustinc08/Galilei/actions/runs/52762276367) |
| main | 83947656420a9d6f6c3cfb12b353eb7f2c293a28 |
| dev | b8cafc47a1fc0129466ad3b4474158477415ccc8 |
| archive/branches-20261228 | f8a4ebfd9772b9dfe504c86a6c06b8bdf8608c22 |

Se verificaron exactamente main, dev y test en el remoto autorizado. El único destino de publicación fue test. No se realizaron fusiones ni despliegues. No se accedió a Office ni a producción. Los resultados de preservación describen el alcance de las operaciones realizadas, sin inspeccionar esos sistemas. Se excluye la interrupción entre los dos tramos y se contabiliza una sola vez el tiempo de las tareas concurrentes.

## Interpretación

- **Mantenimiento técnico READY** en el alcance de TEST. Los siete trabajos del SHA indicado completaron su ejecución. Se comprobaron los digest de los artefactos y 14 referencias coincidieron byte por byte. La actividad de CI fue de 30 minutos con 4.282 muestras. No se ejecutó la jornada institucional.
- **Aceptación visual y experiencia PARTIAL.** Hay 50 destinos sin reservas de representación y tres con reserva sobre el PDF nativo de Edge. Los controles de composición, acciones del visor alternativo y descarga se comprobaron. La captura del área visible discrepa de la toma de página completa incluso en un control independiente. PDF-14 figura como observación externa BLOCKED de impacto potencial P1, aparte de los 21 P1 de producto corregidos. El total de fichas P1 incluyéndola es 22.
- Las prioridades cuentan identificadores de producto encontrados durante esta revisión. Cero pendientes reproducibles dentro de la muestra no garantiza ausencia de defectos. El primer intento de WebKit tuvo un timeout aislado documentado. La repetición íntegra aprobó sin cambiar los criterios.
- La revisión de interfaz cubrió 25 acciones judiciales en escenarios sintéticos complementarios. La jornada continua con servicios reales, la evaluación de accesibilidad completa y la paridad con corpus institucional permanecen pendientes. La beta abierta sigue bloqueada. No se probó Safari ni el cambio del escalado del escritorio.
- El backend registró 903 aprobadas y 10 omitidas en el perfil unitario. La integración de servicios registró 72 aprobadas y 1 omitida, además de los 77 casos de Playwright. Se identificaron cuatro comprobaciones sujetas al corpus autorizado. La auditoría de dependencias refleja el registro consultado en CI. El detalle de HTTP y las 1.824 combinaciones ACL se explica en [Resultados](11-RESULTADOS-PRUEBAS.md).

## Evidencia y uso de almacenamiento

Se identificaron 33.845 PNG de ejecución conservados en las ubicaciones inventariadas al corte. Incluyen diagnósticos, repeticiones y copias de artefactos. El total no representa escenas únicas. Se revisaron visualmente 808 archivos con 741 contenidos distintos, mediante imágenes y composiciones legibles. No se contabilizaron como inspecciones los simples controles de existencia, dimensiones o hash. La matriz primaria de 4.770 vistas ocupa 264.670.475 bytes. La coincidencia de las 53 vistas de Edge a 390 × 844 con evidencia inspeccionada se documenta en entrega/trazado-390.csv. Las 53 vistas de Chrome a 1920 × 1080 fueron inspeccionadas directamente en composiciones.

| Medición local | Bytes |
|---|---:|
| Cliente final | 4.626.071 |
| Referencias de Playwright | 1.037.465 |
| Evidencias y auxiliares de análisis | 2.089.132.730 |
| VQ29, tamaño lógico | 1.220.490.255 |
| Volumen dedicado, tamaño lógico | 2.390.913.432 |
| Total lógico | 3.611.403.687 |
| Total evitando contar archivos con enlace duro más de una vez | 3.373.449.045 |
| Libres en C | 46.831.849.472 |
| Libres en D | 37.810.335.744 |

Medición de 2026-12-30T14:34:37.721Z. El cliente, las referencias y la evidencia son subconjuntos del total. La suma por archivos distingue enlaces duros por volumen e identificador y no sigue enlaces simbólicos. No representa los bloques físicos del disco. Se retiraron 4.625.907 bytes lógicos de una copia idéntica del build intermedio. Los registros originales y las diferencias se preservan fuera de Git. La variación del espacio libre del equipo no se atribuye al proyecto.

## Indicadores del corte

```text
VISUAL_QA_STATUS=PARTIAL
VISUAL_CERTIFICATION=PARTIAL
UX_CERTIFICATION=PARTIAL
AUDIT_DURATION_MINUTES=300
SCREENS_DISCOVERED=53
SCREENS_TESTED=53
SCREENS_VISUALLY_REVIEWED=53
VIEWPORTS_TESTED=18
BROWSERS_TESTED=5
ROLES_TESTED=6
SCREENSHOTS_GENERATED=33845
SCREENSHOTS_REVIEWED=808
VISUAL_REGRESSION_TESTS=14
VISUAL_REGRESSION_STATUS=PASS
RESPONSIVE_STATUS=PASS
LAYOUT_OVERFLOW_STATUS=PASS
ACCESSIBILITY_STATUS=PARTIAL
PDF_VIEWER_STATUS=PARTIAL
OCR_UI_STATUS=PASS
WORKSPACE_UI_STATUS=PASS
ADMIN_UI_STATUS=PASS
JUDICIAL_USER_JOURNEY=PARTIAL
P0_FOUND=0
P0_FIXED=0
P0_OPEN=0
P1_FOUND=21
P1_FIXED=21
P1_OPEN=0
P2_FOUND=66
P2_FIXED=66
P2_OPEN=0
P3_FOUND=36
P3_FIXED=36
P3_OPEN=0
BACKEND_TESTS=903
FRONTEND_TESTS=68
REAL_E2E_TESTS=77
HTTP_CERTIFICATION=PASS
ACL_CERTIFICATION=PASS
DEPENDENCY_AUDIT=PASS
GITHUB_CI=PASS
MAINTENANCE_READINESS=READY
OPEN_BETA_READINESS=BLOCKED
INSTITUTIONAL_8H_TEST=DEFERRED
OFFICE_UNTOUCHED=PASS
PRODUCTION_UNTOUCHED=PASS
MAIN_UNCHANGED=PASS
DEV_UNCHANGED=PASS
TEST_UPDATED=PASS
REMOTE_BRANCH_COUNT=3
WORKTREE_CLEAN=NOT_RUN
```

[Panel local](PANEL.html) · [Bitácora](BITACORA.md) · [Resumen](01-RESUMEN-EJECUTIVO.md) · [Correcciones](registro-defectos.csv) · [Cobertura](matriz-cobertura.csv)
