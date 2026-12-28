# Escáner documental del Sprint A

## Defecto y garantía

En la referencia `3b23815e75a10e37f29ad7ab1d5609de98b75159`, `DocumentSourceService.executeScan` podía reasignar la identidad de un original aún presente a una copia de igual SHA-256. El recorrido había detectado la copia y perdido acceso antes de ver el original. La comprobación de ausencias ya requería un recorrido completo. La inferencia de renombres aceptaba el conjunto incompleto.

El parche recuperado aplaza el cambio de ruta y la incorporación del candidato a renombre hasta un inventario completo. Conserva el tratamiento de renombres auténticos. La regresión unitaria en `document-source-consistency.spec.ts` distingue corte, omisión de una ruta y recorrido completo. La comprobación de persistencia descrita abajo utiliza archivos sintéticos propios de la pila restaurada.

La entrega es repetible. Cada reclamación cambia el titular y el intento mediante una escritura condicional en PostgreSQL. La mutación valida titular, intento, plazo y autorización con bloqueo de la fila. Una lectura puede repetirse. El objetivo es un único efecto confirmado por identidad lógica. Ruta de origen, documento, fila de archivo, ingesta y extracción se contrastan con la base. Dos rutas válidas del mismo contenido deben conservar dos identidades y compartir los bytes. Un objeto de almacenamiento sin vínculo tras un fallo exige conciliación.

## Matriz de comprobaciones exigidas

| Caso | Instrumento | Evidencia exigida |
|---|---|---|
| 1. Dos instancias | Integración PostgreSQL | Dos clientes arrancan recuperación, un solo ingreso al hash, intento 1 y conflicto 409 ante otro pedido |
| 2. Tres instancias | Integración y restauración | Tres clientes reclaman la misma fila en paralelo. Tres procesos separados compiten además por dos escaneos vencidos |
| 3. Lectura interrumpida | Restauración | Tras procesar el primer bloque de la segunda lectura queda una sola fila PROCESSING sin documento. Se recupera su mismo identificador |
| 4. Hash interrumpido | Restauración | El lector consume el primer bloque y calcula el hash parcial antes del corte. No se publica un documento ni se crea una fila de origen |
| 5. Expiración | Ambos | Vencimiento inducido en la prueba de carrera y natural, por reloj de PostgreSQL, tras el corte real |
| 6. Renovación | Integración | Aumenta el vencimiento mientras el lector espera, se mantiene el titular |
| 7. Otra instancia | Ambos | Nuevos consumidores completan el intento 2 y liberan titular, bloqueo y vencimiento |
| 8. Escritura tardía | Integración | El titular anterior no renueva ni puede ejecutar la actualización. La fila final queda intacta |
| 9. Reintento parcial | Restauración | Una copia real seguida de ENETDOWN inyectado exige PARTIAL, cero ausencias y cero renombres. El reintento conserva el original y crea el único vínculo nuevo. Una repetición conserva ambos sin recalcular hashes |
| 10. Reinicio PostgreSQL | Restauración | Se detiene el clúster TEST restaurado tras los cortes y se exige cambio de hora de inicio del servidor antes de recuperar |
| 11. Reinicio OpenSearch | Servicios hospedados | Se comprueban dos ciclos del nodo TEST, indisponibilidad, primarios activos y conservación exacta del documento restringido y del testigo |
| 12. Cancelación y recuperación | Integración | Deshabilitar la fuente invalida el titular y libera la fila fallida. Al rehabilitarla, un nuevo pedido termina sin otra extracción |

## Ejecución y controles adicionales

- `run-hosted-integration.cjs` activa `document-source.integration.spec.ts` en el perfil de PostgreSQL. El indicador `HOSTED_SCAN_LEASE` requiere que pasen las comprobaciones del caso multiinstancia.
- `hosted-backup-drill.sh` invoca `hosted-scanner-crash.cjs` en los modos `interrupt` y `recover` a ambos lados del reinicio del destino restaurado. Se conservan las restricciones del ejecutor, directorios, almacenamiento, base y alias. Se aceptan únicamente las dos raíces sintéticas exactas para la lectura local.
- El ensayo anterior pausaba al regresar del hash. `hosted-scanner-stream.cjs` instrumenta sólo el proceso hijo seleccionado y el descriptor del archivo esperado. Usa el flujo del sistema operativo y suspende al pedirse el segundo bloque. El padre comprueba 16 bytes, un trabajo activo y titular antes de enviar SIGKILL a su propio hijo. La prueba local de la barrera leyó 16 bytes y comprobó la restitución de la apertura de archivos. No se usaron variables de GitHub simuladas.
- `hosted-scanner-reconcile.cjs` exige dos documentos tras recuperar, dos tras el inventario parcial y tres tras reintentar. Son cinco trabajos de escaneo, cuatro completos y uno parcial. Dos requieren un segundo intento. Para cada ruta exige un documento, un vínculo de espacio, una versión, una extracción vigente, una ingesta y un evento de alta. Los TXT no generan trabajos OCR. Se cotejan dos objetos físicos, bytes originales, SHA-256 almacenado y descarga permitida. Un usuario ajeno debe recibir 404.
- Se solicita la proyección explícita sobre el alias restaurado V4. Se vuelve a indexar por identidad y se verifica mediante GET y búsqueda de texto restringida al espacio, sin fallos de fragmentos y sin resultados repetidos. Los identificadores deben coincidir con PostgreSQL. La consulta técnica a OpenSearch comprueba la proyección. El servicio documental aplica la denegación al usuario ajeno.
- `hosted-test-services.sh` reinicia el nodo TEST y compara el testigo del escáner. Los artefactos `scanner.json` y `search-restart.json` deben corresponder al mismo SHA. Los registros deben incluir `HOSTED_SCANNER_INTERRUPTED` para ambas etapas, `HOSTED_SCANNER_P1`, `HOSTED_SCANNER_RECOVERED` y ambos `HOSTED_SEARCH_RESTART`.

## Alcance del dictamen

La matriz especifica aserciones y criterios de aceptación. El resultado corresponde al CI del SHA que figure en el acta final. La verificación local del instrumental no acredita PostgreSQL, OpenSearch ni reinicios. El corte de acceso al inventario se inyecta sobre archivos locales y no acredita una red institucional. No se requiere iniciar la jornada de ocho horas.
