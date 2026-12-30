# Regresión visual en TEST

Se revisaron en pantalla las 14 referencias de [esta ejecución de Linux](https://github.com/agustinc08/Galilei/actions/runs/52743640401) del commit `9f179014e0d20d973a80a6c45910d2f046f89a1d`. La generación de imágenes aprobó sus 14 casos. La corrida completa tuvo fallos independientes en la auditoría de dependencias y en la prueba de resumen de cargas. Se conservaron por separado. La huella SHA-256 del ZIP de imágenes es `2397bd2322ebf56cdc9f1ede5d0cfb976ff1f28fc20365aa26f9d2da77e84dde`.

## Comparación

Desde la raíz, en un entorno TEST efímero equivalente al job de navegador de `.github/workflows/ci.yml`, ejecutar con las versiones de Node y pnpm del repositorio.

```sh
pnpm install --frozen-lockfile
pnpm --filter front exec playwright install --with-deps chromium
pnpm --filter front run qa:visual
```

El proceso inicia Vite y una API sintética en puertos temporales de loopback. Chromium usa la compilación de Playwright fijada en el lockfile. La referencia es Linux GitHub-hosted, en castellano de Argentina y zona horaria de Buenos Aires. Las pruebas de Windows evalúan composición y funcionamiento por separado. Sus fuentes y su rasterización pueden diferir.

Se fija la fecha y se esperan el contenido propio de cada escenario, la red inactiva, las fuentes y dos cuadros de pintura. Sin máscaras, cursor de texto, animaciones ni reintentos. Se comparan píxeles CSS a escala 1. Las vistas de inicio, acceso, impresión sin selección, reporte, Digesto y 404 se capturan enteras. Las demás fijan el primer encuadre. Hay comprobaciones adicionales de posición, solapamiento y recorte.

El umbral de color de 0,04 admite variación pequeña de suavizado. Se permiten como máximo 12 píxeles distintos en toda una imagen, incluso en 1920 × 1080. En la imagen menor (360 × 800) equivalen al 0,0042 % redondeado. Una línea de 13 píxeles claramente diferenciada ya excede ese tope. El orden, los textos y el encuadre son parte del contrato.

## Revisión de cambios

1. Ante una discrepancia, descargar `galilei-visual-pixel`. Comparar la referencia, el resultado y el diferencial, anotando el navegador, el tamaño, el SHA y la causa.
2. Clasificar el cambio como intencional, regresión, variación del entorno o falso positivo. Corregir el producto o estabilizar el escenario si corresponde. No ensanchar los umbrales para lograr una aprobación.
3. Para inspeccionar un cambio intencional, `pnpm --filter front run qa:visual:candidates` exporta imágenes a `results/candidates` bajo `GALILEI_VISUAL_OUTPUT` o el directorio temporal de la prueba. Nunca cambia las referencias.
4. Solo tras inspección visual, copiar individualmente las imágenes aprobadas del entorno de referencia, registrar la justificación y revisar el diff. Exigir otra ejecución de comparación en el SHA publicado. CI usa `qa:visual` y conserva resultados en `results/compared` o adjuntos de Playwright ante errores.
