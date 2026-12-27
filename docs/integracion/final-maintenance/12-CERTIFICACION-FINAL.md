# Certificación de una revisión exacta

La firma se emite **después** de la ejecución. El acta externa `ACTA-FINAL.md` identifica el SHA de 40 caracteres, enlace de Actions, siete identificadores de job, resultados y referencia remota. Está acompañada de `indicadores.txt`, los manifiestos y sus hashes. Incorporar ese SHA al propio commit después de certificarlo generaría otra revisión. Si la referencia no coincide se requiere otra evaluación.

## Identificación independiente

En el clon de la rama autorizada, estas consultas son de solo lectura.

```powershell
$repo = 'agustinc08/Galilei'
$branch = 'feature/galilei-final-stability-certification'
$sha = git rev-parse HEAD
git status --porcelain
git ls-remote origin "refs/heads/$branch" refs/heads/dev refs/heads/main
gh run list --repo $repo --branch $branch --commit $sha --event push --json databaseId,headSha,status,conclusion,url
```

Comprobar el SHA y el árbol limpio. La referencia de main al inicio fue `83947656420a9d6f6c3cfb12b353eb7f2c293a28` y la de dev fue `b8cafc47a1fc0129466ad3b4474158477415ccc8`. Verificar que sólo existe el workflow de CI sin pasos de entrega, webhooks de despliegue ni promociones. Abrir el enlace de esa revisión en el [historial de la rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-final-stability-certification).

## Evidencia previa a la congelación

- [52084792654](https://github.com/agustinc08/Galilei/actions/runs/52084792654) dio 6/7 sobre la base. [52113549222](https://github.com/agustinc08/Galilei/actions/runs/52113549222) dio 7/7 al exigir custodia positiva y negativa. Después se agregaron contratos y recorridos.
- Las matrices pequeñas de este directorio provienen de [52127682274](https://github.com/agustinc08/Galilei/actions/runs/52127682274), revisión `2258ce30bfaddda0d0e0522c4554c7560e3589a7`. El ejercicio de contratos completó 3.315 llamadas sin fallos. Se recalcularon las combinaciones a partir del inventario de 33 controladores, con 3.434 observaciones sobre aplicación completa. Se excluyeron 200 casos de módulo PostgreSQL parcial y 52 con sustitutos. El job integrado falló en el navegador antes de completar la comprobación del PDF sin OCR, por lo que el gate obligatorio de esa ejecución no quedó acreditado. M22 se corrigió después. En [52132237328](https://github.com/agustinc08/Galilei/actions/runs/52132237328) se completaron los 77 recorridos en navegador pero se detectó una lectura de Sala inconsistente en el ejercicio HTTP. No se dio por válido el resultado de ese SHA. M23 está corregido en 55018c1. Las matrices del SHA final se vuelven a generar y se entregan con el acta.
- [HTTP](matriz-http.csv) registra 176 GET, 89 POST, 48 PATCH y 25 DELETE. Coincidencia de catálogo y OpenAPI, 338/338 reales, 337/338 con 2xx, 338/338 contratos y 291/291 operaciones con entrada validada. Al menos un caso por operación aplicable, sin pretensión de probar cada combinación posible de parámetros. Cero HTTP 500 inesperados.
- [ACL](matriz-acl.csv) y [resumen por rol](roles.csv) separan 34 operaciones públicas y 304 protegidas con denegación sin sesión. Hay denegaciones autenticadas en 284 operaciones. De las 1.824 combinaciones de seis roles con operaciones protegidas, 793 quedan excluidas y 1.031 son admisibles. De las últimas, 1.030 alcanzan 2xx. ADMIN llega a la política de conservación en la restante. Los rechazos por recurso, pertenencia o propietario y los listados filtrados son controles contextuales adicionales.
- Las letras A y S abrevian `ACL-SUPERTEST-` y `SUPERTEST-`. La columna de resultado resume los casos observados. En ACL las letras P, C y D distinguen acceso concedido, conservación y rechazo. Ver el detalle de casos y el inventario JSON del run equivalente para interpretar cada identificador.

## Siete comprobaciones obligatorias

|Trabajo|Condición de aceptación|
|---|---|
|Client validation|Instalación congelada, tipos, lint, build, 68 casos de cliente y los 30 recorridos de investigación.|
|Private workspace browser regressions|26 pruebas de ámbito privado y 58 de interfaz con API simulada. Conservar capturas y evidencia de accesibilidad.|
|Server validation|Prisma, tipos, lint, build y Jest. Controles del verificador, OCR contra procesador base, 40 páginas de desarrollo y 40 reservadas, actividad real de 30 minutos más reposo.|
|Native SQLite, Ubuntu|Biblioteca precompilada y reconstruida desde fuentes, con sus comprobaciones y suites.|
|Native SQLite, Windows|Mismos modos nativos. El ensayo OCR Windows separado se detalla en 04.|
|PostgreSQL, OpenSearch and OCR integration|Migración 44, PostgreSQL y V4 aislados, OCR, pruebas de integración, los 77 recorridos reales sin fallos ni omisiones, límites de descargas sin 429 inesperados, contratos, aislamiento, recuperación y rollback. Debe concluir el paso de verificación contractual.|
|Production dependency audit|Examinar árbol de dependencias de ejecución y árbol completo con el lockfile vigente. El nombre de este job identifica el grupo de dependencias. No contacta un entorno productivo.|

Las repeticiones de la suite en varios sistemas no suman pruebas distintas. De las diez condicionadas en Jest de unidades, seis se habilitan en la suite de PostgreSQL y cuatro requieren [material histórico autorizado](14-PENDIENTES-INSTITUCIONALES.md). La prueba histórica del adaptador PostgreSQL aparece también condicionada en integración. No se ha sumado dos veces.

## Cotejo posterior al CI

1. Conservar URL, evento, rama, SHA, resultado de cada job y fragmentos pertinentes de sus registros. Exigir siete trabajos en éxito, incluido el paso de contrato y sin pasos de validación omitidos.
2. Asociar al mismo SHA los artefactos de GitHub `galilei-http-contract-inventory`, `galilei-measurements`, `galilei-recognition`, `galilei-soak` y `galilei-visual-qa`. Verificar manifiesto, archivo, vigencia y digest. Evitar depender de la permanencia del enlace una vez caducada la retención de Actions.
3. Recalcular el inventario y las coberturas por operación y por rol. El único contrato sin 2xx exige la [evidencia específica](02-CONTRATO-CONSERVACION.md). Verificar los cinco anchos sobre 52 destinos, las seis capturas adicionales de carpeta, visor, revisión de Sala y Corpus y restauración en dos anchos y los resultados del perfil con API simulada, sin confundirlos con la prueba real. Las muestras visuales y comprobaciones automáticas no reemplazan la aceptación por usuarios.
4. Cruzar los SHA de entradas y referencias OCR por plataforma y versión, las páginas indexadas y las frases recuperadas. Revisar también rechazos, orden y páginas señaladas. Conservar series de recursos por intervalo, tiempos de respuesta, topes alcanzados y motivo de parada.
5. Exigir tres procesos en la recuperación de fuente, un solo resultado duradero, permiso efectivo, índice vigente, repetición de cortes, aprobación y referencias conservadas tras restaurar. Un caso de prueba no sustituye las mediciones de infraestructura institucional.
6. Repetir la comparación remota final. Sólo la revisión probada y sin cambios posteriores puede figurar como READY para mantenimiento en TEST. La beta sigue bloqueada por las condiciones institucionales.
