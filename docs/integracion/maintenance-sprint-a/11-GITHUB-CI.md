# GitHub Actions

La única definición en esta revisión es .github/workflows/ci.yml. Se inspeccionó el evento push de feature/**, los permisos contents: read, los pasos y su alcance. No hay publicación de aplicaciones ni despliegue. Las migraciones de prueba, los reinicios y la restauración se limitan a recursos efímeros propios. La rama se identifica de forma exacta en seis condiciones del workflow y en hosted-certification-guard.cjs, que controla ambos lanzadores, run-hosted-integration y hosted-soak. Se requiere push de este repositorio en GitHub-hosted Linux para los servicios. Hay diecinueve controles negativos de identidad, sin cambiar el entorno del ejecutor.

| Trabajo | Evidencia necesaria |
|---|---|
| Client validation | Tipos, lint, unidad, build y navegador de investigación |
| Private workspace browser regressions | Workspace y pantallas sintéticas |
| Server validation | Prisma, tipos de aplicación y pruebas, lint, unidad, build, verificadores, reserva OCR y actividad sostenida |
| Production dependency audit | Producción y árbol completo del workspace, en el CI existente del proyecto |
| Native SQLite (ubuntu-24.04) | Instalación, driver, compilación desde fuentes y regresión |
| Native SQLite (windows-2025) | Mismos controles en Windows |
| PostgreSQL, OpenSearch and OCR integration | Servicios reales, migraciones, navegador, HTTP, ACL y recuperación |

[Historial de esta rama](https://github.com/agustinc08/Galilei/actions/workflows/ci.yml?query=branch%3Afeature%2Fgalilei-maintenance-sprint-a). El acta externa identifica la ejecución exacta y sus resultados.
