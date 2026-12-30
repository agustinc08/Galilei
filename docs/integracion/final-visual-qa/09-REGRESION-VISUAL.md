# 09 · Regresión visual

## Qué queda vigilado en test

El flujo de prueba general conserva las mediciones de diseño y los recorridos con API sintética. La comparación de píxeles se ejecuta además con [Playwright](../../../client/ux-qa/visual/pixel.spec.cjs) dentro del trabajo de regresiones del espacio privado. El control es independiente del número de capturas generadas por la medición general. El nuevo escenario de Corpus retiene la respuesta del PDF, mide el campo de página, el zoom, la descarga y el avance y exige que posición, ancho y alto cambien como máximo 1 px. La prueba fallaba en la compilación anterior por 99 px.

La referencia de píxeles es Chromium de Playwright en Linux, en el ejecutor alojado de GitHub. El [archivo de configuración](../../../client/ux-qa/pixel.config.ts) exige loopback. Se fijan idioma, huso horario, reloj, datos, fuente cargada, escala CSS y dimensiones. Se espera la carga de cada escenario, la red y la pintura. Sin animación, caret, máscaras ni reintentos. Hay seis páginas completas y ocho encuadres de componentes o de vista. El límite de diferencia de color es 0,04 y el de píxeles distintos es 12 para toda la imagen. Es el 0,0042 % de la más pequeña. Una línea claramente distinta de trece píxeles ya lo supera.

## Procedencia y aprobación

La [corrida de candidatos](https://github.com/agustinc08/Galilei/actions/runs/52743640401) generó catorce imágenes. Se examinaron visualmente antes de incorporar las seleccionadas con el commit 8e39ddd. ZIP original SHA-256 `2397bd2322ebf56cdc9f1ede5d0cfb976ff1f28fc20365aa26f9d2da77e84dde`. Hubo fallos ajenos a las imágenes en esa ejecución. Se documentan en [resultados](11-RESULTADOS-PRUEBAS.md). Los primeros catorce cotejos en Linux no tuvieron diferencias de bytes. Se verificaron de nuevo al descargar los artefactos del [CI de b14b4d0](https://github.com/agustinc08/Galilei/actions/runs/52755718848).

Las catorce referencias ocupan 1.037.465 bytes en conjunto. Las capturas independientes de los cinco navegadores en Windows conservan sus resultados por plataforma. Una diferencia de fuente entre sistemas operativos no autoriza a reemplazar una referencia de Linux.

| Escena y tamaño | Bytes | SHA-256 |
|---|---:|---|
| [acceso-390x844.png](../../../client/ux-qa/visual/baselines/acceso-390x844.png) | 45066 | `99692af0239560f86e1fcf4d21d95cc20f42fd600a372183cfa90c030de375cf` |
| [cola-ocr-1366x768.png](../../../client/ux-qa/visual/baselines/cola-ocr-1366x768.png) | 143818 | `70039959d6b5bbd510964fa156fbf152a588684f43d35d673ab4a4c15a124097` |
| [consulta-1366x768.png](../../../client/ux-qa/visual/baselines/consulta-1366x768.png) | 94446 | `ca36ac40324140bf7047ea8774d4e74541f10865617458ab9a5be7d3b2bc9143` |
| [detalle-768x1024.png](../../../client/ux-qa/visual/baselines/detalle-768x1024.png) | 88821 | `3128634f7751d0a7663ab716c2e4e9a463e036833e492ead0943e715d5851629` |
| [digesto-390x844.png](../../../client/ux-qa/visual/baselines/digesto-390x844.png) | 57505 | `1d17b89acff6513dbda31487ab9e826edfe61eef52c7451d5409d6850f5b8c00` |
| [documentos-1024x768.png](../../../client/ux-qa/visual/baselines/documentos-1024x768.png) | 133245 | `e67a60afedabf6960c878b5c67030ed6778edddc05e99c5b2f1c39d07bd2ade6` |
| [impresion-vacia-360x800.png](../../../client/ux-qa/visual/baselines/impresion-vacia-360x800.png) | 18045 | `dda074c1bf3b67e4c87cae930f6ef62481b8b72c608516197eddb3f9f726a0f8` |
| [inicio-1366x768.png](../../../client/ux-qa/visual/baselines/inicio-1366x768.png) | 48887 | `0faa97c84ce173d7eb8cc43a5780828d9ee08429885628520b41a797d9c090da` |
| [inicio-personal-1920x1080.png](../../../client/ux-qa/visual/baselines/inicio-personal-1920x1080.png) | 92402 | `9adf1665388e579c487222ff06dfce10d5e50a789b509236e11be960245dcb0f` |
| [menu-390x844.png](../../../client/ux-qa/visual/baselines/menu-390x844.png) | 49735 | `703619b526ba9a6aac73f13b65c425e623e36a94478e0399a0ee6a2637bbc995` |
| [no-encontrada-360x800.png](../../../client/ux-qa/visual/baselines/no-encontrada-360x800.png) | 14862 | `8615dff180cad729edf51839a3e6d793bac6e44533e7cfef935acea93101f758` |
| [reporte-1366x768.png](../../../client/ux-qa/visual/baselines/reporte-1366x768.png) | 120342 | `efe268e3a5bbc093404d77996a78e8591fa00d26c1a454c30a6266d2bae4f0a9` |
| [resultados-390x844.png](../../../client/ux-qa/visual/baselines/resultados-390x844.png) | 68663 | `ebf8352b0addd5c0ff47fbd106d0c1a610ad25c9a5275a90b90bb43becbe365b` |
| [seleccion-390x844.png](../../../client/ux-qa/visual/baselines/seleccion-390x844.png) | 61628 | `c43e0d2be43c6885b7c3640746fcf6cced228950914df7a1f3b6ffd71ce67447` |

## Cómo repetir y resolver una diferencia

En una copia de test sin datos privados, con Node y pnpm fijados por el repositorio y un ejecutor Linux descartable equivalente al de CI, seguir la [guía del conjunto visual](../../../client/ux-qa/visual/README.md). El servidor y los datos sintéticos se generan en la prueba.

```sh
pnpm install --frozen-lockfile
pnpm --filter front exec playwright install --with-deps chromium
pnpm --filter front run qa:visual
```

1. Conservar el artefacto `galilei-visual-pixel`, el SHA, la versión de navegador, el tamaño y las imágenes real, de referencia y diferencial.
2. Verificar el estado visible y las condiciones del escenario. Clasificar la diferencia como cambio intencional, regresión, variación inevitable del entorno o falso positivo. Repetir en el mismo ejecutor y corregir el origen.
3. Para una modificación intencional usar `pnpm --filter front run qa:visual:candidates`. Las imágenes se guardan aparte. El flujo de comparación mantiene `updateSnapshots: 'none'`.
4. Inspeccionar cada candidata en su contexto. Registrar motivo y revisión, versionar únicamente las imágenes aprobadas y volver a comparar. Las imágenes nuevas de diagnóstico se guardan fuera de Git.

Las vistas del lector nativo se documentan en [Navegadores](07-NAVEGADORES.md). Las barras del complemento, su pintura asíncrona y el contenido desplazado se examinan en pruebas específicas, fuera de estas catorce referencias.
