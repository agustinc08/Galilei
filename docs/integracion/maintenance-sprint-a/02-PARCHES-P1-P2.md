# Recuperación de los tres parches

El paquete anterior validó 264 entradas de manifiesto. Huellas verificadas por SHA-256.

| Objeto | Huella |
|---|---|
| ZIP de validación | 40438e9101399d40aae64fd8db7158425f250bdba0b3629e3b6e9be3dffd34da |
| Parche conjunto | 7042421a8d30680023ce1be1ae54a940fbe5401f4fabe3461ff496c2d33878fa |
| Revisión local recuperada | f54c075df63f7217c5cf627afbc947c7d1a2b925 |
| Árbol Git de producto reproducido | a42334e40295e9c69a81252b160c3966c2477ed5 |

En clon independiente, `git apply --check` y `git am` sobre la base exacta reprodujeron el árbol en 58e77de54ec1d053e4698c2c19d81b650f7d06fd. Cinco archivos en server/src/corpus, 279 inserciones y siete eliminaciones. La suite unitaria aumenta en quince casos.

| Prioridad | Reproducción y causa | Cambio y regresión |
|---|---|---|
| P1 | Una copia con hash idéntico aparece antes que el original. ENETDOWN u omisión deja el inventario parcial. executeScan tomaba la ausencia provisional como renombre y cambiaba el vínculo. | document-source.service.ts espera un inventario completo para inferir renombre o incorporar la copia dudosa. document-source-consistency.spec.ts cubre corte, omisión y renombre legítimo. |
| P2 | Una página con columnas o encabezado conserva confianza media alta incluso con orden incierto. | readLayout y readingQuality en ocr-layout.ts detectan la geometría dudosa. ocr-layout.spec.ts protege la advertencia de revisión. |
| P2 | La puntuación ambigua de un importe o una referencia se ocultaba en la confianza global. | readingQuality marca el riesgo, document-local-processors.ts actualiza la identidad del proceso. ocr-layout.spec.ts protege las señales y los controles negativos. |

El P1 afecta la trazabilidad y la ubicación mostrada. Los P2 afectan la decisión de revisar texto y la fiabilidad de su búsqueda. Los avisos preservan el texto obtenido. Una transcripción marcada puede requerir cotejo humano antes de utilizarse.
