# Contratos HTTP y control de acceso

El job aislado genera el catálogo de controllers y el OpenAPI efectivo de la API iniciada. Consolida casos Jest observados, Playwright y contratos contra la instancia de TEST. El paso final ejecuta `http-contract-inventory.cjs --check-coverage` sobre el artefacto descargable. El verificador negativo se ejecuta por separado.

| Control | Referencia exigida |
|---|---|
| Operaciones | 338, incluidas 304 protegidas y 34 públicas |
| Resultado aplicable | 337 respuestas 2xx y una conservación 409 |
| Roles y decisiones | 6 × 304, con 793 exclusiones y 1031 autorizaciones contractuales |
| Validación | 291 operaciones aplicables |

`test-judicial-preservation.cjs` ejecuta once solicitudes a Nest en loopback con JWT y datos sintéticos. Comprueba 401 anónimo, cinco 403 de roles, 400 de ADMIN con id inválido, dos 409 por id existente e inexistente, y dos 401 por revocación y desactivación. Mide hash, longitud, metadatos, relaciones y ausencia de acceso al adaptador. El control con persistencia real pertenece a la integración independiente. El inventario debe mantener DELETE /api/archivos/{id} y su extensión judicial-preservation-v1.

Además de la matriz global, se prueban propietarios, membresías, revocación, carpeta restrictiva heredada, colecciones privadas, búsquedas tras cambios de permisos, documentos archivados, originales y descargas directas. Verificar resultados y cobertura en el JSON de esta revisión.
