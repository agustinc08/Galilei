# 03 · Matriz responsive

## Resultado de la compilación final14

Se completaron **4.770 combinaciones únicas**. Cada una tiene una captura PNG del contenido completo, medición del documento, versión de navegador, resultado de axe y huella SHA-256 en la [matriz por pantalla](matriz-cobertura.csv). En la [lista de pantallas](inventario-pantallas.csv) se detallan las rutas, estados y hallazgos. La matriz usa una identidad apropiada para mostrar cada pantalla. El cruce independiente de las seis identidades se informa en [Roles](04-MATRIZ-ROLES.md).

| Viewport en píxeles CSS | Edge | Chrome | Chromium | Firefox | WebKit | Total |
|---|---:|---:|---:|---:|---:|---:|
| 360 × 800 | 53 | 53 | 53 | 53 | 53 | 265 |
| 390 × 844 | 53 | 53 | 53 | 53 | 53 | 265 |
| 430 × 932 | 53 | 53 | 53 | 53 | 53 | 265 |
| 768 × 1024 | 53 | 53 | 53 | 53 | 53 | 265 |
| 800 × 360 | 53 | 53 | 53 | 53 | 53 | 265 |
| 844 × 390 | 53 | 53 | 53 | 53 | 53 | 265 |
| 932 × 430 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1024 × 768 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1280 × 720 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1366 × 768 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1440 × 900 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1536 × 864 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1600 × 900 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1920 × 1080 | 53 | 53 | 53 | 53 | 53 | 265 |
| 1920 × 1200 | 53 | 53 | 53 | 53 | 53 | 265 |
| 2560 × 1440 | 53 | 53 | 53 | 53 | 53 | 265 |
| 3440 × 1440 | 53 | 53 | 53 | 53 | 53 | 265 |
| 3840 × 2160 | 53 | 53 | 53 | 53 | 53 | 265 |
| **Total** | **954** | **954** | **954** | **954** | **954** | **4.770** |

Se inició cada secuencia en 1366 × 768. En la misma página se pasó por los tres tamaños móviles con sus cambios de orientación, las dos orientaciones de tableta, notebooks y monitores hasta 4K. Se regresó al primer ancho. En 265 secuencias completas, los 265 retornos se controlaron sin contarlos dos veces. No hubo excepciones en esta pasada. La orientación se ensayó variando dimensiones del viewport. No se probó el sensor de un teléfono físico.

## Geometría y uso real de los controles

| Señal | Filas | Interpretación |
|---|---:|---|
| Ancho extra en la raíz | 0 | Sin desplazamiento horizontal general detectado |
| Elementos fuera del ancho útil | 0 | Elementos activos según las condiciones de visibilidad de la sonda |
| Recorte no anunciado de texto | 0 | Se distingue el truncado intencional |
| Vista que seguía en carga | 0 | Se esperaba el estado de cada ruta y sus fuentes |
| Punto central cubierto | 100 | G19, G30 y G44 con panel lateral |
| Rectángulos que se intersectan | 105 | Las mismas tres superficies documentales |
| Desplazamiento de contenedores | 432 | G19, G22, G30, G43, G44, G49 y G50 |

Los valores representan combinaciones con al menos una señal. Una fila puede activar varias. En los paneles anidados los rectángulos geométricos incluyen controles desplazados fuera del recorte local. Se volvieron a abrir G19, G30 y G44 a anchos 390, 844 y 768 en los cinco navegadores. Se realizaron 45 recorridos con 360 verificaciones de «Copiar» y «Ver contexto», comprobando visibilidad y acceso en el interior del panel. Las copias se interceptaron en memoria. Se mantuvieron los desplazamientos locales necesarios para recorrer documentos, paneles y listados. El [caso PDF-14](07-NAVEGADORES.md) trata del dibujo interno del lector nativo.

## Ampliación

Se usó Chromium con perfil descartable y una extensión local de prueba para cambiar el zoom de la pestaña. En 1366 × 768 y 1920 × 1080 se probaron 80 %, 100 %, 125 %, 150 % y 200 % en cada pantalla. Se leyó el zoom y se comprobaron las dimensiones efectivas, la relación de píxeles y la escala del viewport visual. Se restableció el 100 % al terminar. Se observaron 530 combinaciones distintas sin fallos de ampliación ni ancho extra. En los 318 casos mayores al 100 % también se ejecutó axe.

El escalado real de Windows a 100 %, 125 % y 150 % queda **NOT_RUN**. El escritorio compartido carece de un ejecutor gráfico aislado autorizado para cambiar esas preferencias. Un cambio del zoom del navegador o de `deviceScaleFactor` no certifica DPI del sistema. Se requiere una sesión de escritorio Windows descartable por escala para verificar fuentes, redondeo, controles nativos y visor con su configuración real.

## Revisión de imágenes

Se inspeccionaron composiciones legibles y capturas individuales, incluidas las 53 pantallas a 1920 × 1080 con Chrome sobre la compilación de cierre. Los bloques anteriores incluyen una vista de cada pantalla en 1366 × 768, 390 × 844 y 3440 × 1440. Se cruzaron los hashes de las 53 vistas de Edge a 390 × 844 con material efectivamente inspeccionado. La lista local `entrega/inspeccion-visual.csv` identifica cada evidencia y el origen de la revisión. Una coincidencia de hash no suma una segunda inspección. Las capturas de página completa registran todo el contenido desplazable. La altura del PNG puede superar la del viewport.

El estado de una fila de la matriz se aplica al control automático de esa representación. La aprobación visual integral y el alcance de accesibilidad se informan por separado en el [acta](12-ACTA-FINAL.md).
