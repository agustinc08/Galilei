# 02 · Inventario de pantallas

El router de Galilei registra **52 rutas de página y un destino para URL desconocida**. Hay 13 patrones con parámetros. Dos rutas realizan redirecciones, por lo que las 52 entradas representan 50 páginas de destino potenciales. La vista de error se cuenta aparte como G404. Un filtro, una pestaña o un diálogo no incrementa la cantidad de rutas.

## Cómo se reconstruyó

Se leyó el montaje de BrowserRouter en `client/src/main.tsx`, la expansión de `import.meta.glob` y las capas de rutas de `client/src/app/App.tsx`. Se inspeccionaron los layouts, las protecciones de sesión, las importaciones normales y diferidas y los elementos JSX. Las 52 coincidencias por ruta y archivo con `docs/integracion/auditoria-integral/pantallas.csv` son un control posterior. La lista previa no se usó para decidir qué pantallas incluir.

La columna de acceso indica quién puede entrar a la ruta original o su alias. La respuesta de una acción también depende del recurso y de la API. Todos incluye visitantes. Sesión comprende los seis roles. V equivale a visitante, A a ADMIN, O a OPERADOR, L a LECTOR, R a REVISOR, J a JURISPRUDENCIA y D a DIGESTO. Con sesión activa el acceso al formulario de ingreso redirige al inicio interno.

| ID | Ruta | Módulo | Acceso | Componente principal |
|---|---|---|---|---|
| G01 | `/` | Jurisprudencia pública | Todos | `HomePage` |
| G02 | `/admin/jurisprudencia/ocr` | Corpus, ingreso y OCR | A O R J | `OcrReviewPage` |
| G03 | `/admin/logs` | Administración | A | `AdminLogsPage` |
| G04 | `/admin/reportes-problemas` | Administración | A | `ReportesProblemasPage` |
| G05 | `/admin/usuarios` | Administración | A | `AdminUsersPage` |
| G06 | `/archivos` | Gestión técnica | A O | `ArchivosPage` |
| G07 | `/busqueda` | Jurisprudencia interna | Sesión | `BusquedaPage` → `ConsultaPublicaScreen` |
| G08 | `/busqueda-avanzada` | Jurisprudencia interna | J | `BusquedaAvanzadaPage` |
| G09 | `/busqueda/sentencia/:slug` | Jurisprudencia interna | Sesión | `InternalConsultaSentenciaPage` → `ConsultaSentenciaPublicaPage` |
| G10 | `/busquedas-guardadas` | Investigación | A O J | `BusquedasGuardadasPage` |
| G11 | `/citas-pendientes` | Investigación | A O R J | `CitationReviewPage` |
| G12 | `/colecciones` | Investigación | Sesión | `ResearchCollectionsPage` |
| G13 | `/colecciones/:id` | Investigación | Sesión | `ResearchCollectionDetailPage` |
| G14 | `/comparar` | Investigación pública | Todos | `JudgmentComparisonPage` |
| G15 | `/consulta` | Jurisprudencia pública | Todos | `ConsultaPage` → `ConsultaPublicaScreen` |
| G16 | `/consulta/imprimir` | Jurisprudencia pública | Todos | `ConsultaImprimirPage` |
| G17 | `/consulta/resultados` | Jurisprudencia pública | Todos | `ConsultaResultadosPage` → `ConsultaPublicaScreen` |
| G18 | `/consulta/sentencia/:slug` | Jurisprudencia pública | Todos | `ConsultaSentenciaPublicaPage` |
| G19 | `/consulta/sentencia/:slug/documento` | Jurisprudencia pública | Todos | `ConsultaSentenciaDocumentoPage` |
| G20 | `/consulta/sentencia/:slug/ficha` | Jurisprudencia pública | Todos | `ConsultaSentenciaFichaPublicaPage` |
| G21 | `/corpus` | Corpus, ingreso y OCR | A O R J | `CorpusAdminPage` |
| G22 | `/corpus/:id` | Corpus, ingreso y OCR | A O R J | `CorpusDocumentPage` |
| G23 | `/dashboard` | Gestión técnica | A O | `DashboardPage` |
| G24 | `/digesto` | Digesto | A O D | `DigestoPage` |
| G25 | `/digesto/:id` | Digesto | A O D | `DigestoCollectionPage` |
| G26 | `/documentos` | Corpus, ingreso y OCR | A O R J | `DocumentosPage` · alias |
| G27 | `/estadisticas` | Gestión técnica | A O | `EstadisticasPage` |
| G28 | `/evolucion` | Investigación pública | Todos | `EvolutionPage` → `EvolutionWorkspacePage` |
| G29 | `/evolucion/guardada/:id` | Investigación | Sesión | `SavedEvolutionPage` → `EvolutionWorkspacePage` |
| G30 | `/fallos/:slug` | Jurisprudencia pública | Todos | `FalloPublicoPage` → `FalloPublicoViewer` |
| G31 | `/favoritos` | Investigación | A O | `FavoritosPage` |
| G32 | `/galilei` | Inicio y cuenta | Sesión | `GalileiHomePage` |
| G33 | `/institutos-juridicos` | Gestión técnica | A O | `InstitutosJuridicosPage` |
| G34 | `/jurisprudencia` | Jurisprudencia interna | Sesión | `JurisprudenciaPage` · alias |
| G35 | `/jurisprudencia/ingreso` | Corpus, ingreso y OCR | A O R J | `InstitutionalIngestionPage` |
| G36 | `/login` | Ingreso | V | `LoginPage` |
| G37 | `/normas` | Gestión técnica | A O | `NormasPage` |
| G38 | `/perfil` | Inicio y cuenta | Sesión | `PerfilPage` |
| G39 | `/personal` | Trabajo privado | Sesión | `PersonalDocumentsPage` |
| G40 | `/reportar-problema` | Inicio y cuenta | Sesión | `ReportarProblemaPage` |
| G41 | `/revision` | Corpus, ingreso y OCR | A O R J | `RevisionPage` |
| G42 | `/sentencias` | Jurisprudencia interna | A O J | `SentenciasPage` |
| G43 | `/sentencias/:id` | Jurisprudencia interna | A O J | `SentenciaDetailPage` |
| G44 | `/sentencias/:id/documento` | Jurisprudencia interna | A O J | `SentenciaDocumentoPage` |
| G45 | `/sentencias/:id/imprimir` | Jurisprudencia interna | A O J | `SentenciaFichaPrintPage` |
| G46 | `/sentencias/carga-rapida` | Jurisprudencia interna | A O J | `CargaRapidaPage` |
| G47 | `/sentencias/nueva` | Jurisprudencia interna | A O J | `NuevaSentenciaPage` |
| G48 | `/sentencias/nueva-completa` | Jurisprudencia interna | A O J | `NuevaSentenciaCompletaPage` |
| G49 | `/spaces` | Trabajo privado | Sesión | `PrivateSpacesPage` → `CopernicWorkspaceSearch` |
| G50 | `/spaces/:workspaceId/documents/:id` | Trabajo privado | Sesión | `WorkspaceDocumentViewer` |
| G51 | `/spaces/manage` | Trabajo privado | Sesión | `PrivateSpacesPage` |
| G52 | `/sumarios` | Jurisprudencia interna | A O J | `SumariosPage` |
| G404 | `*` | Error de navegación | Todos | `App (404)` |

## Navegación y componentes del corte inicial

- El inicio interno contiene accesos a jurisprudencia, espacio de trabajo y documentos personales. La barra principal agrega las colecciones. La sección Gestión cambia por perfil. Cuenta ofrece el perfil, el reporte de problemas y el cierre de sesión. La matriz 04 detalla los destinos.
- En la base se identificaron 152 archivos TSX, 88 de ellos en `components`. El análisis encontró 169 declaraciones de componentes JSX con nombre. 60 archivos intervienen en el contenido de al menos dos rutas sin contar el marco global. Los estilos e importaciones se detallan en `componentes.csv`.
- Se registraron 40 formularios HTML, 38 elementos details, 10 paneles aside o complementarios y 15 usos de elementos de visualización, incluidos el contenedor y la página de PDF. Son declaraciones de código. No representan cantidades de paneles abiertos ni de visores distintos.
- Hay 11 declaraciones de diálogo HTML o ARIA. 10 tienen una importación rastreable desde una pantalla. También se registraron 21 llamadas a diálogos nativos del navegador. Las zonas editables construidas con campos y botones fuera de un form se detallan en `controles.csv`.
- El análisis de estados registra indicios de carga, error, vacío, aviso, expansión y controles deshabilitados. Para cada estado, `estados.csv` conserva la ubicación. La presencia de una rama en el código no acredita que se haya mostrado en pantalla.

| Diálogo o región modal | Archivo dentro de client/src | Rutas que importan el componente |
|---|---|---|
| `AdminLogsPage` | `app/(admin)/admin/logs/page.tsx#L253` | G03 |
| `AdminUsersPage` | `app/(admin)/admin/usuarios/page.tsx#L357` | G05 |
| `ResearchCollectionDetailPage` | `app/(admin)/colecciones/[id]/page.tsx#L235` | G13 |
| `PersonalOrganizer` | `app/(admin)/personal/PersonalOrganizer.tsx#L78` | G39 |
| `PersonalDocumentsPage` | `app/(admin)/personal/page.tsx#L855` | G39 |
| `WorkspaceLocation` | `app/(admin)/spaces/manage/page.tsx#L2758` | G51 |
| `WorkspaceLocation` | `app/(admin)/spaces/manage/page.tsx#L2839` | G51 |
| `WorkspaceLocation` | `app/(admin)/spaces/manage/page.tsx#L2903` | G51 |
| `SearchSyntaxHelp` | `components/busqueda/SearchSyntaxHelp.tsx#L22` | Sin importación desde el router |
| `SavePublicSearchDialog` | `components/consulta/SavePublicSearchDialog.tsx#L30` | G07, G15, G17 |
| `AddToCollectionButton` | `components/research/AddToCollectionButton.tsx#L106` | G07, G08, G15, G17, G30, G31 |

## Puntos de entrada revisados

En la base `f7946e312a69`, G06, G31, G33 y G37 no tenían enlace entrante detectado. El panel técnico ofrece accesos para A y O. La entrada de D a G24 dependía de ese panel restringido. Gestión ahora permite llegar directamente. El anexo `rutas-sin-enlace-inicial.md` incluye las fuentes, las rutas dependientes y los perfiles afectados.

Las rutas G26 y G34 son alias. G17 utiliza el mismo componente de consulta que G15 y G07. Se mantiene en la matriz como destino propio aunque no se encontró un vínculo literal entrante. G09 y G18 se forman desde `ConsultaResultadoCard.tsx` según el contexto de búsqueda. Los accesos generados a partir de datos pueden requerir un elemento seleccionado o una operación previa.

## Archivos del paquete local

Desde el directorio que contiene la copia TEST y el anexo `inventario`, ejecutar `node inventario/inventario.cjs` con las dependencias del cliente ya presentes. El análisis lee el código y la documentación, sin iniciar el producto. `fuentes.csv` registra huellas SHA-256 del texto TypeScript normalizado a LF.

| Necesidad | Archivo en inventario |
|---|---|
| Ruta, módulo, acceso, parámetros, componentes y estado inicial | `pantallas-estaticas.csv`, `pantallas.json` |
| Controles, diálogos, paneles, visores y formularios | `controles.csv`, `partes.csv`, `declaraciones-jsx.csv` |
| Menús, condiciones y vínculos con origen y destino | `menus.csv`, `menus-roles.json`, `destinos.csv`, `vinculos.csv`, `entradas.csv` |
| Permisos y redirecciones previstos | `accesos-con-404.csv`, `roles-ui.csv`, `contratos-estaticos.csv` |

Los archivos estáticos conservan `NOT_RUN` en sus campos de ejecución. El cruce con navegadores, resoluciones, capturas, hallazgos y resultados se realiza por ID y compilación. No se asigna una aprobación a partir de una importación, un permiso o una prueba existente.

## Variación entre cortes

El cierre conserva las 52 entradas y la vista de error. El código de presentación pasó de 152 a 153 TSX y de 36 a 39 hojas CSS. Se incorporó `components/documento/CompatiblePdfViewer.tsx`, compartido por las vistas de documento y los originales de Sala. Las tres hojas nuevas corresponden a búsqueda avanzada, institutos jurídicos y administración de Sala. Se incorporaron los auxiliares de foco de diálogos y requisitos de referencias. Ninguna de estas altas agrega una ruta.

El [CSV consolidado](inventario-pantallas.csv) enlaza cada identificador con estados y nombres de archivo. Se completaron 90 combinaciones por identificador y se inspeccionaron imágenes de todos los destinos. En las redirecciones la captura muestra el resultado de la navegación. Las tres reservas de G19, G30 y G44 se explican en [Navegadores](07-NAVEGADORES.md).
