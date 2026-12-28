# Recuperación y estabilidad

La integración reserva una restauración independiente, con su PostgreSQL y almacenamiento controlados por el runner. Verifica bytes y metadatos, relaciones archivadas, acceso permitido y denegado, revisión anterior y retorno a la candidata. La reconstrucción V4 y los reinicios contrastan el testigo y el documento del escáner. Revisar recovery.json, scanner.json y search-restart.json junto al registro de sesión. Un tiempo observado en estos datos sintéticos no constituye un RTO o RPO institucional.

En otro runner se ejercita el perfil existente de 12 identidades durante 30 minutos. El verificador evalúa ventanas, peticiones, latencia, errores, recursos, cola OCR, descargas, conexiones y período de reposo. Los ensayos de ráfagas son independientes. Revisar trial.json y el resultado de test-soak-verifier.cjs.

Los 40 autocontroles del verificador de la jornada pasaron en Windows, con cero omisiones. Se conserva en el paquete previo la instrumentación para ocho horas, sin lanzarla. Los datos de 30 minutos no se extrapolan a una jornada ni a 500 personas.
