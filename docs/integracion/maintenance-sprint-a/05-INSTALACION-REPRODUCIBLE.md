# Instalación reproducible

La copia offline anterior contenía paquetes sin todos los metadatos del registro que pnpm necesita para verificar la antigüedad. Se identificó la consulta de @babel/plugin-syntax-top-level-await en metadata-full. Copiar archivos del store de otra instalación no resuelve esa falta. No se retiró el lock ni se relajaron los controles.

El clon Windows independiente sin node_modules, con caché y almacén nuevos, completó `pnpm install --frozen-lockfile` en 4 min 43 s. Se resolvieron 983 paquetes, cero reutilizados, 983 descargados y 983 añadidos. Los scripts de instalación de SQLite, bcrypt y motores Prisma finalizaron. Se usaron el registro público del proyecto y los paquetes de herramientas node-win-x64@24.22.1 y pnpm@12.15.0 instalados aparte, sin auditoría externa local. La configuración del workspace incluye los builds permitidos, excepciones de antigüedad con versiones específicas, overrides y el parche sqlite3@6.0.1.

Para reproducir sobre la revisión publicada usar un clon nuevo del SHA sin archivos de entorno ni credenciales y con Node indicado en .node-version. Seleccionar pnpm según packageManager. Desde la raíz, con rutas vacías de uso exclusivo, ejecutar

```sh
pnpm install --frozen-lockfile --store-dir="$TEST_ROOT/store" --config.cacheDir="$TEST_ROOT/cache"
git diff --exit-code -- pnpm-lock.yaml
```

Los dos runners nativos instalan desde cero sin restaurar la caché de pnpm. Comprueban el binario precompilado, la extracción del archivo fuente y la recompilación local de SQLite. La validación de Prisma, compilaciones, tipos, ESLint, arranque, conexiones y OCR se acreditan por los trabajos y registros de ese SHA. No ejecutar el perfil de servicios fuera de Actions.
