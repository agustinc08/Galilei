# 01 · ¿Puede Galilei pasar a mantenimiento?

**Decisión al corte del informe · BLOCKED para mantenimiento estable y BLOCKED para beta.** El sistema permitió trabajar con expedientes ficticios, localizar contenido y recuperar un respaldo. No se alcanzó la evidencia positiva exigida para una operación de conservación. La matriz mantiene esa fila abierta. Tampoco se acreditó la paridad con el corpus histórico ni hay aceptación institucional. Abrir producción requiere otra decisión.

[Certificación](18-CERTIFICACION-FINAL.md) · [Hallazgos](17-HALLAZGOS-Y-CORRECCIONES.md) · [Tiempo](19-REGISTRO-TIEMPOS-AUDITORIA.md) · [HTTP](matriz-http.csv) · [Autorización](matriz-acl.csv) · [Pantallas](visual.csv)

## Veinte respuestas para quien dirige el proyecto

1. **¿Está bien programado?** Hay una base funcional comprobable y pruebas automatizadas útiles. Se encontraron fallos importantes de permisos, integridad y fechas que la cobertura anterior no detectaba. Una interrupción de PostgreSQL reveló un problema de disponibilidad en la API. Hay servicios extensos y obligaciones de prueba pendientes. [Código](03-AUDITORIA-CODIGO.md).
2. **¿Es adecuada la arquitectura?** Sí para continuar de forma modular. PostgreSQL conserva la autoridad sobre el acceso. Los objetos guardan los originales y el índice se puede reconstruir. La consistencia entre los tres necesita conciliación y prueba de revocación en cada versión. [Arquitectura](02-INVENTARIO-GIT-Y-ARQUITECTURA.md).
3. **¿Es seguro custodiar documentación privada?** No está certificado para expedientes reales. Hay evidencia efectiva de separación entre usuarios de prueba, pero faltan el cierre de la matriz y la validación del entorno institucional, custodia y recuperación externa. No introducir material privado basándose en este informe. [Seguridad](04-AUDITORIA-SEGURIDAD.md).
4. **¿Cuánto ocupa?** El clon con dependencias, cachés propias y builds locales partió de 778.596.403 bytes lógicos, unos 742,5 MiB. Sólo 13.047.152 bytes eran ficheros versionados. Los servicios y la colección documental se miden aparte. [Inventario por corte](almacenamiento.csv).
5. **¿Cuánto puede reducirse?** No se liberaron bytes del clon. En TEST se evitó una copia física temporal de unos 22,7 MiB de capturas en una ejecución. El cliente y el servidor compilados ocupaban unos 18,4 MiB regenerables en el clon. Se conservaron. Hay enlaces físicos compartidos y no se puede prometer una liberación equivalente. [Espacio](09-AUDITORIA-ALMACENAMIENTO.md).
6. **¿Funcionan las carpetas?** Sí en las operaciones probadas, incluidas creación anidada, colisión de nombres, cambios de ámbito, consulta y persistencia. La prueba concurrente cubre dos altas rivales. Debe enseñarse a distinguir carpeta personal y de dependencia. [Jornada](07-EXPERIENCIA-USUARIO-JUDICIAL.md).
7. **¿Funciona la carga?** Sí en TEST, incluidas pérdida de conexión, repetición, cancelación y reanudación. Se cotejaron 681 ficheros en lotes de distintos tamaños, con identificación y bytes. Un lote grande de TXT pequeños no predice cómo se comportarán cientos de escaneos.
8. **¿Es útil el OCR?** Sí para localizar y revisar. La hoja limpia tuvo error de caracteres del 0 % y se encontró una frase que sólo estaba en la imagen. Dos columnas alteraron el orden pese a una confianza superior al 96 %. El ruido impidió localizar los cuatro datos de control. Cotejar contra el original antes de citar. [OCR](08-CERTIFICACION-OCR.md).
9. **¿Encuentra lo que se busca?** Las consultas conocidas con frases, tildes, ñ y filtros recuperaron resultados en la muestra. Se probó un índice de 100.000 entradas sintéticas. La relevancia jurídica de un acervo real y la paridad histórica siguen sin medirse. [OpenSearch](11-AUDITORIA-OPENSEARCH.md).
10. **¿Puede trabajar cómodamente un abogado?** Las tareas habituales se completaron en Chromium. La búsqueda dentro del documento y la conservación de la ubicación ayudan. Hay que verificar con abogados la comprensión de permisos y la facilidad de recuperación de errores. No se simuló una jornada humana de ocho horas. [Cliente](12-AUDITORIA-FRONTEND.md).
11. **¿Qué falló?** Entre los problemas de mayor impacto estuvieron cambios editoriales concurrentes, modificación indebida de estados de sumarios, alcance de la cola de Corpus, contenido aún visible tras perder acceso y fechas que aparecían el día anterior.
12. **¿Qué se corrigió?** Se validaron permisos por acción y por recurso, se protegieron escrituras concurrentes, se revalida el visor, se preserva la fecha judicial y se corrigieron cargas, filtros y controles de interfaz. [Registro con archivo, línea, commit y regresión](17-HALLAZGOS-Y-CORRECCIONES.md).
13. **¿Qué falta?** Acordar el contrato de eliminación de adjuntos. La ruta existe y rechaza con 409 incluso a ADMIN por conservación. Se corrigió su documentación. Faltan pruebas históricas autorizadas, cotejo de OCR difícil, validación de usuarios y continuidad entre equipos.
14. **¿Qué servidor conviene?** Para una Sala de 10–30 cuentas, presupuestar inicialmente 12 núcleos, 64 GiB de RAM, 1 TiB NVMe de sistema y datos, 1 TiB documental y 3 TiB de respaldo independiente, red de 2,5 Gb/s y dos procesos OCR. Verificar con la demanda local antes de comprar. [Cinco diseños y alternativas](14-DIMENSIONAMIENTO-SERVIDOR.md).
15. **¿Cuántos usuarios soportó?** En [52076233283](https://github.com/agustinc08/Galilei/actions/runs/52076233283) se alcanzaron 300 cuentas simultáneas en ráfagas, p95 de 595,57 ms, con 1.200 solicitudes en ese escalón. La reserva de vigencia de sesión detuvo la progresión antes de 350. Las ventanas de cadencia estable tuvieron pico de una sola petición simultánea. No se acreditaron 500 concurrentes durante una jornada. [Pruebas de capacidad](13-AUDITORIA-RENDIMIENTO.md).
16. **¿Cuánto espacio en cinco años?** Para 60 documentos diarios de 12 páginas en 250 jornadas anuales se estiman 869,21 GiB activos y 1.836,98 GiB para respaldo. A 650 diarios de 16 páginas son 19,17 TiB y 20,46 TiB. Se debe añadir la colección ya existente. [Proyección y supuestos](proyeccion.csv).
17. **¿Qué requiere mantenimiento?** Control diario de copias, recuperación, colas y capacidad. Revisar cambios de roles, dependencias, crecimiento e índices periódicamente. Probar recuperación y volver a medir antes de ampliar usuarios. [Plan](16-PLAN-MANTENIMIENTO.md).
18. **¿Qué riesgos siguen abiertos?** Confundir conservación con borrado, confiar en una transcripción sin cotejo, sobredimensionar la capacidad demostrada, depender de una sola máquina y no poder acreditar paridad ni tiempos de recuperación fuera del runner. [Recuperación](15-BACKUP-RESTORE-ROLLBACK.md).
19. **¿Listo para mantenimiento estable?** No. Sigue pendiente una condición obligatoria de éxito HTTP y de autorización. El resultado global de Actions debe ser íntegramente satisfactorio en el mismo SHA.
20. **¿Qué falta para producción?** Resolver por escrito conservación, habilitaciones y alcance. Completar el control técnico y la prueba histórica en un ámbito previamente autorizado. Ensayar carga mixta sostenida, restauración independiente, monitoreo y contingencia, con usuarios institucionales y autorización separada para cualquier despliegue.

## Evaluación técnica de 0 a 10

Estas notas expresan juicio técnico sobre la evidencia de TEST. Un 10 exigiría cobertura y aceptación suficientes para el escenario previsto. Las notas no sustituyen a los requisitos de aprobación.

|Área|Nota|Razón|
|---|---:|---|
|Arquitectura|8|Módulos diferenciados y reconstrucción del índice demostrada. Persistencia repartida que exige conciliación|
|Calidad del código|7|Chequeos de tipos ampliados y regresiones sobre escrituras y formularios. Persisten archivos de alta complejidad y duplicación|
|Seguridad|6|301 operaciones protegidas con denegación sin sesión y 793 exclusiones por rol verificadas. Falta acreditar todo el contrato y el entorno institucional|
|Rendimiento|7|Se midieron ráfagas y colas sin errores en la muestra de referencia. La carga sostenida es acotada y predomina lectura|
|Gestión documental|8|Cotejo de bytes, recuperación de lotes y pruebas de permisos. El contrato de borrado impide el cierre|
|OCR|6|La página limpia se transcribió con fidelidad. El orden de columnas y el ruido afectan uso probatorio|
|Búsqueda|7|Pruebas de frases, permisos, índices y reconstrucción. Sin evaluación de relevancia en el fondo histórico|
|Experiencia judicial|7|Se logró completar el recorrido en navegador y se midieron cinco tamaños. Falta uso supervisado en Sala|
|Recuperación|7|Restauración, hashes, consultas y retorno a 264f147 ensayados. La pérdida de conexión en el simulacro ampliado requiere revalidación y falta probar pérdida completa del sitio|
|Mantenibilidad|7|Inventarios, automatización y procedimientos de recuperación disponibles. Conviene reducir el tamaño de servicios y vistas con pruebas diferenciales|
|Preparación institucional|3|Existe evidencia técnica de TEST. Corpus, aceptación, conservación institucional y capacidad sostenida aún no acreditados|
