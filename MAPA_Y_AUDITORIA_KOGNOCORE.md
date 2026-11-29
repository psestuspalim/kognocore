# Kognocore — mapa funcional y plan de auditoría

Fecha de corte: **7 de noviembre de 2026**. Fuente: código local de este proyecto.

**Objetivo:** mapear pantallas, funcionalidades, módulos y dependencias para auditarlos uno por uno, corregir errores y cerrar cada módulo con evidencia. Este documento no certifica que toda la aplicación funcione.

**Alcance:** revisión estática de rutas, componentes, cliente de datos, API, migraciones y pruebas. No se comprobaron el esquema remoto ni los recorridos de producción. Existir en el código no implica estar conectado a una pantalla.

## 1. Cómo usar este archivo

1. Elegir un módulo por su identificador, por ejemplo **AUD-01**.
2. Ejecutar sus casos con datos de prueba y registrar resultado esperado y observado.
3. Corregir el error; repetir el caso y una comprobación de regresión relacionada.
4. Actualizar estado, evidencia y versión. La publicación y su verificación se registran aparte.

Estados: **Pendiente**, **En revisión**, **Con errores**, **Corregido local**, **Verificado**, **Publicado y verificado**, **Bloqueado**. Todos empiezan pendientes: los hallazgos estáticos no sustituyen pruebas funcionales.

Prioridades: **P0** acceso, datos, calificación y permisos; **P1** operación habitual; **P2** funciones complementarias.

### Condiciones acordadas

- Sólo dos grupos de intentos: **Completados** e **Incompletos**, según finalización, no puntuación.
- Los intentos sin respuestas son incompletos. Un intento terminado con cero aciertos es completado.
- No reintroducir la depuración de “intentos fallidos”. Auditar aparte la eliminación individual existente.
- Revisar toda la experiencia móvil, especialmente Chrome, no sólo las preguntas.
- Trabajar por módulo y no dar por funcional una pantalla sólo porque compila.

### Evidencia previa y límites

En este chat se registraron compilaciones correctas y pruebas de dimensiones en Chrome con datos ficticios: acceso, preguntas, tarjetas, pestañas, resultados, revisión y diálogos. Se retiró la purga y se incluyeron intentos vacíos. No cubre recorridos completos con sesión, sincronización entre dispositivos ni teclado de teléfono real. Los cambios se reportaron locales y sin publicar; confirmar la versión desplegada antes de comparar.

## 2. Arquitectura y recorridos

- Navegador → main.jsx → App.jsx → AuthProvider + QueryClientProvider + Router.
- /login → ingreso por código, cuenta de estudiante o administrador.
- / y /Quizzes → curso → materia → carpeta → cuestionario → intento → resultados.
- /Progress → historial e indicadores.
- Administración → contenido, cuentas, cursos/códigos, progreso y mantenimiento.
- Complementos → tareas, retos, salas, torneos, insignias y Adivino.
- Pantallas → client.js: mezcla de endpoints remotos, caché/semillas locales, operaciones pendientes y entidades sólo locales.
- API → autorización → datos remotos y función administrativa.

Roles detectados: visitante, estudiante por código con learner_id, estudiante con cuenta administrada y administrador. Verificar tanto permisos visuales como autorización del servidor.

### Recorridos completos obligatorios

- [ ] Crear curso y cuestionario → asignar acceso → alumno responde → termina → administrador ve el mismo resultado.
- [ ] Salir a mitad → cerrar navegador → reanudar → terminar sin duplicados ni pérdida de avance.
- [ ] Responder sin conexión → reconectar → comprobar guardado y resultado desde otro dispositivo.
- [ ] Revisar respuesta → validar/corregir → actualizar puntuación e indicadores.
- [ ] Reportar pregunta → corregir → recalcular intentos → revisar los no recalificables.
- [ ] Cambiar acceso de estudiante → comprobar alcance efectivo y aislamiento de datos.

## 3. Hallazgos iniciales del código

Observaciones estáticas; no se corrigieron durante esta entrega documental ni demuestran por sí solas fallos en producción.

| ID | Observación y evidencia | Auditoría |
|---|---|---|
| H-01 | [client.js](src/api/client.js): Core devuelve respuestas fijas para LLM, correo, SMS, imágenes, subida y extracción. analytics/appLogs contienen funciones vacías. | AUD-25, AUD-27 |
| H-02 | [AudioUploader](src/components/audio/AudioUploader.jsx), ImageQuizCreator y TissueQuizCreator esperan file_url, pero UploadFile devuelve url de ejemplo. Confirmar alcance de consumidores. | AUD-24, AUD-25 |
| H-03 | [AdminQuestionReviews](src/pages/AdminQuestionReviews.jsx) existe sin entrada en PAGES ni ruta explícita en App.jsx. No se encontraron importaciones consumidoras de ReportQuestionButton en la búsqueda estática. | AUD-02, AUD-14 |
| H-04 | [Home](src/pages/Home.jsx) renderiza un div vacío; Quizzes2 está vacío y sin ruta. index reexporta Quizzes y conserva un enrutador alternativo con imports lazy. | AUD-02, AUD-30 |
| H-05 | GameRoom, Tournament, Challenge, AssignedTask, QuizSession y otras entidades usan la ruta genérica local de [client.js](src/api/client.js). No asumir sincronización entre usuarios/dispositivos. | AUD-03, AUD-17 a AUD-22 |
| H-06 | LiveSessions no figura en ADMIN_PAGES, aunque [su componente](src/components/admin/LiveSessions.jsx) restringe consulta y contenido a admin. Verificar las capas de permisos; no se afirma exposición demostrada. | AUD-02, AUD-17 |
| H-07 | [mockAIService](src/services/mockAIService.js) devuelve un diagnóstico fijo de programación Java. Confirmar si se consume antes de considerarlo tutor académico real. | AUD-25 |
| H-08 | [learning-activity](api/learning-activity.mjs) referencia learning_activity, sin CREATE TABLE encontrado en las migraciones listadas. Contrastar con esquema desplegado antes de concluir que falta. | AUD-29 |
| H-09 | [manifest.json](public/manifest.json) tiene icons vacío; no se identificó service worker en el inventario. No asumir instalación/offline completos. | AUD-30 |
| H-10 | [client.js](src/api/client.js) mezcla copias locales/remotas y algunos errores vuelven a la caché. Comprobar errores visibles, sincronización e identidad. | AUD-03 |

## 4. Tablero de auditoría

Orden propuesto: AUD-01 → 02 → 03 → 16 → 04 → 06 → 07 → 08 → 09 → 11 → 13 → 14; después completar P1 y P2. AUD-28 y AUD-29 acompañan los demás módulos cuando corresponda.

| ID | Módulo | Prioridad | Estado |
|---|---|---|---|
| [AUD-01](#aud-01) | Acceso e identidad | P0 | Pendiente |
| [AUD-02](#aud-02) | Rutas, navegación y permisos | P0 | Pendiente |
| [AUD-03](#aud-03) | Persistencia y sincronización | P0 | Pendiente |
| [AUD-04](#aud-04) | Catálogo y exploración | P1 | Pendiente |
| [AUD-05](#aud-05) | Edición y organización de contenido | P1 | Pendiente |
| [AUD-06](#aud-06) | Importación, edición y exportación de cuestionarios | P0 | Pendiente |
| [AUD-07](#aud-07) | Inicio y configuración del estudio | P0 | Pendiente |
| [AUD-08](#aud-08) | Preguntas de opción múltiple | P0 | Pendiente |
| [AUD-09](#aud-09) | Preguntas abiertas y motor de calificación | P0 | Pendiente |
| [AUD-10](#aud-10) | Preguntas con imagen y modo V/F | P1 | Pendiente |
| [AUD-11](#aud-11) | Intentos, reanudación y resultados | P0 | Pendiente |
| [AUD-12](#aud-12) | Progreso del estudiante | P1 | Pendiente |
| [AUD-13](#aud-13) | Progreso y revisión administrativa | P0 | Pendiente |
| [AUD-14](#aud-14) | Reporte y corrección de preguntas | P0 | Pendiente |
| [AUD-15](#aud-15) | Cuentas y estudiantes | P0 | Pendiente |
| [AUD-16](#aud-16) | Cursos, códigos e inscripciones | P0 | Pendiente |
| [AUD-17](#aud-17) | Dashboard y sesiones activas | P1 | Pendiente |
| [AUD-18](#aud-18) | Tareas asignadas | P1 | Pendiente |
| [AUD-19](#aud-19) | Retos y usuarios conectados | P2 | Pendiente |
| [AUD-20](#aud-20) | Salas de juego | P2 | Pendiente |
| [AUD-21](#aud-21) | Torneos | P2 | Pendiente |
| [AUD-22](#aud-22) | Gamificación y clasificación | P2 | Pendiente |
| [AUD-23](#aud-23) | Calculadora Adivino | P2 | Pendiente |
| [AUD-24](#aud-24) | Recursos y audio | P1 | Pendiente |
| [AUD-25](#aud-25) | IA, tutor y generación asistida | P2 | Pendiente |
| [AUD-26](#aud-26) | Papelera y mantenimiento | P1 | Pendiente |
| [AUD-27](#aud-27) | Configuración y analítica de uso | P2 | Pendiente |
| [AUD-28](#aud-28) | Interfaz, móvil y accesibilidad | P1 | Pendiente |
| [AUD-29](#aud-29) | Backend, permisos y esquema | P0 | Pendiente |
| [AUD-30](#aud-30) | Calidad, despliegue y operación | P1 | Pendiente |

## 5. Fichas por módulo

<a id="aud-01"></a>

### AUD-01 — Acceso e identidad

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Ingreso con código, cuenta de estudiante y administrador; recuperación de contraseña; restauración y cierre de sesión.

**Código:** [src/pages/Login.jsx](src/pages/Login.jsx), [src/lib/AuthContext.jsx](src/lib/AuthContext.jsx), [src/lib/admin-session.js](src/lib/admin-session.js), [src/lib/auth-storage.js](src/lib/auth-storage.js), [api/admin-login.mjs](api/admin-login.mjs), [api/redeem.mjs](api/redeem.mjs), [api/me.mjs](api/me.mjs).

**Casos de prueba:**

- [ ] **AUD-01.01** — Ingresar con cada modalidad válida e inválida.
- [ ] **AUD-01.02** — Recargar, cerrar y reabrir; comprobar identidad y curso.
- [ ] **AUD-01.03** — Expirar/revocar sesión y cambiar de cuenta sin conservar datos del usuario anterior.
- [ ] **AUD-01.04** — Recuperar contraseña y salir sin bucles ni pantallas de carga permanentes.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-02"></a>

### AUD-02 — Rutas, navegación y permisos

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Ruta inicial, menús, navegación atrás, enlaces directos y restricciones por rol.

**Código:** [src/App.jsx](src/App.jsx), [src/pages.config.js](src/pages.config.js), [src/components/auth/ProtectedRoute.jsx](src/components/auth/ProtectedRoute.jsx), [src/components/admin/AdminShell.jsx](src/components/admin/AdminShell.jsx), [src/components/admin/AdminMenu.jsx](src/components/admin/AdminMenu.jsx).

**Casos de prueba:**

- [ ] **AUD-02.01** — Abrir cada ruta del inventario como visitante, estudiante y administrador.
- [ ] **AUD-02.02** — Comprobar enlaces desde menús y volver desde cada pantalla.
- [ ] **AUD-02.03** — Resolver Home vacío, alias index y página AdminQuestionReviews no registrada.
- [ ] **AUD-02.04** — Verificar permisos en API además de los controles visuales; revisar LiveSessions.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-03"></a>

### AUD-03 — Persistencia y sincronización

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Cliente híbrido: datos remotos, caché local, escrituras pendientes, borrados pendientes y mezcla de registros.

**Código:** [src/api/client.js](src/api/client.js), [src/lib/learning-progress.js](src/lib/learning-progress.js), [src/lib/learner-id.js](src/lib/learner-id.js), [src/lib/supabase.js](src/lib/supabase.js), [api/_auth.mjs](api/_auth.mjs).

**Casos de prueba:**

- [ ] **AUD-03.01** — Crear/modificar desde un navegador y comprobar desde otro.
- [ ] **AUD-03.02** — Responder sin red, recargar y reconectar sin perder ni duplicar respuestas.
- [ ] **AUD-03.03** — Comprobar aislamiento entre estudiantes, cursos y cuentas en el mismo dispositivo.
- [ ] **AUD-03.04** — Revisar prioridades de merge, registros antiguos, almacenamiento lleno y errores 401/403/500.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-04"></a>

### AUD-04 — Catálogo y exploración

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Cursos → materias → carpetas → cuestionarios/recursos; navegación, búsqueda, visibilidad y explorador.

**Código:** [src/pages/Quizzes.jsx](src/pages/Quizzes.jsx), [src/components/course/CourseCard.jsx](src/components/course/CourseCard.jsx), [src/components/quiz/SubjectCard.jsx](src/components/quiz/SubjectCard.jsx), [src/components/quiz/FolderCard.jsx](src/components/quiz/FolderCard.jsx), [src/components/explorer](src/components/explorer), [src/components/utils/contentTree.jsx](src/components/utils/contentTree.jsx).

**Casos de prueba:**

- [ ] **AUD-04.01** — Recorrer jerarquías vacías, profundas y con nombres largos.
- [ ] **AUD-04.02** — Ver sólo cursos asignados y contenido permitido.
- [ ] **AUD-04.03** — Comprobar conteos, progreso y destino del botón volver.
- [ ] **AUD-04.04** — Buscar, seleccionar y abrir elementos sin confundir ids ni padres.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-05"></a>

### AUD-05 — Edición y organización de contenido

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Crear, editar, mover, reordenar, cambiar tipo, ocultar y eliminar contenido; operaciones múltiples.

**Código:** [src/pages/AdminContent.jsx](src/pages/AdminContent.jsx), [src/pages/Quizzes.jsx](src/pages/Quizzes.jsx), [src/components/course/CourseEditor.jsx](src/components/course/CourseEditor.jsx), [src/components/quiz/SubjectEditor.jsx](src/components/quiz/SubjectEditor.jsx), [src/components/quiz/FolderEditor.jsx](src/components/quiz/FolderEditor.jsx), [src/components/utils/moveItems.jsx](src/components/utils/moveItems.jsx), [src/components/dnd](src/components/dnd).

**Casos de prueba:**

- [ ] **AUD-05.01** — Crear curso, materia y carpeta; recargar y comprobar persistencia.
- [ ] **AUD-05.02** — Mover elementos entre ramas y cursos sin ciclos ni referencias huérfanas.
- [ ] **AUD-05.03** — Comprobar selección múltiple y arrastre con ratón y pantalla táctil.
- [ ] **AUD-05.04** — Confirmar efectos de ocultar o eliminar un padre sobre sus hijos.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-06"></a>

### AUD-06 — Importación, edición y exportación de cuestionarios

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** JSON individual/múltiple/pegado, formato compacto y expandido, validación, destino y exportación.

**Código:** [src/pages/AdminJsonManager.jsx](src/pages/AdminJsonManager.jsx), [src/components/quiz/QuizEditor.jsx](src/components/quiz/QuizEditor.jsx), [src/components/quiz/FileUploader.jsx](src/components/quiz/FileUploader.jsx), [src/components/quiz/BulkSectionUploader.jsx](src/components/quiz/BulkSectionUploader.jsx), [src/components/utils/quizFormats.jsx](src/components/utils/quizFormats.jsx), [src/components/admin/QuizExporter.jsx](src/components/admin/QuizExporter.jsx), [src/lib/quiz-normalization.js](src/lib/quiz-normalization.js).

**Casos de prueba:**

- [ ] **AUD-06.01** — Importar bancos válidos de cada formato y comparar preguntas/opciones/respuestas.
- [ ] **AUD-06.02** — Rechazar JSON roto y preguntas inválidas con mensaje útil, sin guardado parcial silencioso.
- [ ] **AUD-06.03** — Importar al destino correcto; comprobar course_id, subject_id y folder_id.
- [ ] **AUD-06.04** — Exportar y reimportar conservando datos y sin duplicaciones involuntarias.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-07"></a>

### AUD-07 — Inicio y configuración del estudio

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Elegir cuestionario, cantidad y conjunto de preguntas; ajustes de opciones, pistas y feedback; alias.

**Código:** [src/pages/Quizzes.jsx](src/pages/Quizzes.jsx), [src/components/quiz/useQuizSettings.jsx](src/components/quiz/useQuizSettings.jsx), [src/components/admin/QuizSettingsPanel.jsx](src/components/admin/QuizSettingsPanel.jsx), [src/components/quiz/UsernamePrompt.jsx](src/components/quiz/UsernamePrompt.jsx).

**Casos de prueba:**

- [ ] **AUD-07.01** — Iniciar una sola sesión pese a doble toque.
- [ ] **AUD-07.02** — Comprobar cantidad elegida, orden y selección de preguntas.
- [ ] **AUD-07.03** — Revisar herencia de ajustes y estado del tutor.
- [ ] **AUD-07.04** — Validar bancos vacíos, eliminados o cambiados desde la última visita.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-08"></a>

### AUD-08 — Preguntas de opción múltiple

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Selección, corrección, explicación, pista, imagen ampliada, marcación y navegación.

**Código:** [src/components/quiz/QuestionView.jsx](src/components/quiz/QuestionView.jsx), [src/components/quiz/MathText.jsx](src/components/quiz/MathText.jsx).

**Casos de prueba:**

- [ ] **AUD-08.01** — Responder correcta/incorrecta y comparar explicación con la opción elegida.
- [ ] **AUD-08.02** — Bloquear doble respuesta y conservar respuesta al ir atrás.
- [ ] **AUD-08.03** — Revisar primera/última pregunta, resultados y atajos de teclado.
- [ ] **AUD-08.04** — Probar texto largo, fórmulas e imágenes sin ocultar controles.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-09"></a>

### AUD-09 — Preguntas abiertas y motor de calificación

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Respuesta corta, definición, numérico, enumeración, secuencia, cloze y relación; sinónimos y comparación.

**Código:** [src/components/quiz/OpenEndedQuestionView.jsx](src/components/quiz/OpenEndedQuestionView.jsx), [src/components/quiz/OpenEndedAnswerComparison.jsx](src/components/quiz/OpenEndedAnswerComparison.jsx), [src/lib/normalizador.js](src/lib/normalizador.js), [src/lib/sinonimos.json](src/lib/sinonimos.json), [src/lib/quiz-normalization.js](src/lib/quiz-normalization.js).

**Casos de prueba:**

- [ ] **AUD-09.01** — Probar por separado los siete tipos con acierto, error, vacío y límites.
- [ ] **AUD-09.02** — Revisar tildes, mayúsculas, sinónimos, unidades, tolerancias y orden cuando corresponda.
- [ ] **AUD-09.03** — Comparar calificación inicial, reanudada y recalculada por servidor.
- [ ] **AUD-09.04** — Abrir teclado móvil; comprobar escritura, validación y botones visibles.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-10"></a>

### AUD-10 — Preguntas con imagen y modo V/F

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Selección de elementos sobre imagen, marcadores, varias respuestas y tarjetas verdadero/falso.

**Código:** [src/components/quiz/ImageQuestionView.jsx](src/components/quiz/ImageQuestionView.jsx), [src/components/quiz/SwipeQuizMode.jsx](src/components/quiz/SwipeQuizMode.jsx), [src/components/quiz/ImageQuizCreator.jsx](src/components/quiz/ImageQuizCreator.jsx), [src/components/quiz/TissueQuizCreator.jsx](src/components/quiz/TissueQuizCreator.jsx).

**Casos de prueba:**

- [ ] **AUD-10.01** — Seleccionar/deseleccionar múltiples elementos y comprobar puntuación.
- [ ] **AUD-10.02** — Probar imágenes faltantes, grandes y orientación horizontal.
- [ ] **AUD-10.03** — Deslizar en ambas direcciones; comparar con los botones alternativos.
- [ ] **AUD-10.04** — Comprobar que respuestas y resultado se guardan como en el modo normal.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-11"></a>

### AUD-11 — Intentos, reanudación y resultados

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Guardar avance, salir, reanudar, reiniciar, terminar, repetir todo y repasar errores.

**Código:** [src/pages/Quizzes.jsx](src/pages/Quizzes.jsx), [src/components/quiz/ResumeQuizModal.jsx](src/components/quiz/ResumeQuizModal.jsx), [src/components/quiz/ResultsView.jsx](src/components/quiz/ResultsView.jsx), [src/lib/quiz-progress.js](src/lib/quiz-progress.js), [api/attempts.mjs](api/attempts.mjs).

**Casos de prueba:**

- [ ] **AUD-11.01** — Salir sin responder: conservar intento incompleto con cero respuestas.
- [ ] **AUD-11.02** — Salir a mitad y reanudar en la pregunta y puntuación correctas.
- [ ] **AUD-11.03** — Completar incluso con puntuación cero: clasificar como completado por is_completed.
- [ ] **AUD-11.04** — Recargar tras la última respuesta; no duplicar intento ni perder resultado.
- [ ] **AUD-11.05** — Comprobar grupos Completados/Incompletos y ausencia de purga de fallidos.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-12"></a>

### AUD-12 — Progreso del estudiante

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Resumen, historial, materias, debilidades, preguntas difíciles, recomendaciones, radar, tiempo, velocidad e insignias de finalización.

**Código:** [src/pages/Progress.jsx](src/pages/Progress.jsx), [src/components/progress](src/components/progress).

**Casos de prueba:**

- [ ] **AUD-12.01** — Comparar cada indicador con un conjunto de intentos conocido.
- [ ] **AUD-12.02** — Separar completados e incompletos sin descartar intentos vacíos.
- [ ] **AUD-12.03** — Comprobar tiempos cero, sin datos, múltiples materias y fechas.
- [ ] **AUD-12.04** — Abrir detalle/revisión desde historial y volver conservando filtros.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-13"></a>

### AUD-13 — Progreso y revisión administrativa

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Buscar estudiante, resumen por materia/quiz, revisar respuestas, validar respuesta, exportar informes y eliminar intento individual.

**Código:** [src/pages/AdminProgress.jsx](src/pages/AdminProgress.jsx), [src/components/admin/StudentProgressModal.jsx](src/components/admin/StudentProgressModal.jsx), [src/components/admin/AttemptDetailModal.jsx](src/components/admin/AttemptDetailModal.jsx), [src/components/admin/StudentAttemptsList.jsx](src/components/admin/StudentAttemptsList.jsx), [src/components/admin/AnswerReviewPanel.jsx](src/components/admin/AnswerReviewPanel.jsx), [src/components/quiz/AttemptQuizReviewer.jsx](src/components/quiz/AttemptQuizReviewer.jsx), [src/lib/answer-report.js](src/lib/answer-report.js), [src/lib/answer-review.js](src/lib/answer-review.js), [api/_answer-review.mjs](api/_answer-review.mjs).

**Casos de prueba:**

- [ ] **AUD-13.01** — Comparar datos de estudiante con lo que ve el administrador.
- [ ] **AUD-13.02** — Ver ambos grupos de intentos, incluidos cero respuestas y cero aciertos.
- [ ] **AUD-13.03** — Validar respuesta con motivo; comprobar nota, historial e indicadores sin doble suma.
- [ ] **AUD-13.04** — Probar intentos antiguos sin answer_log y respuestas abiertas.
- [ ] **AUD-13.05** — Exportar PDF/informe con nombres, fechas y cifras correctos.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-14"></a>

### AUD-14 — Reporte y corrección de preguntas

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Reportar pregunta, pendientes/corregidas, edición, recálculo y reintento de recálculo.

**Código:** [src/components/quiz/ReportQuestionButton.jsx](src/components/quiz/ReportQuestionButton.jsx), [src/pages/AdminQuestionReviews.jsx](src/pages/AdminQuestionReviews.jsx), [src/api/question-reviews.js](src/api/question-reviews.js), [src/lib/question-review.js](src/lib/question-review.js), [api/_question-reviews.mjs](api/_question-reviews.mjs), [api/_question-review.mjs](api/_question-review.mjs).

**Casos de prueba:**

- [ ] **AUD-14.01** — Confirmar entrada accesible al botón y a la pantalla administrativa (conexión pendiente).
- [ ] **AUD-14.02** — Enviar reporte como estudiante y verlo como administrador.
- [ ] **AUD-14.03** — Corregir sin cambiar el significado de respuestas guardadas; revisar conflictos concurrentes.
- [ ] **AUD-14.04** — Recalcular intentos afectados y preservar los no recalificables; repetir sin duplicar efectos.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-15"></a>

### AUD-15 — Cuentas y estudiantes

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Listado, detalle, generación de cuentas, credenciales, cursos asignados y administración de cuentas.

**Código:** [src/pages/AdminStudents.jsx](src/pages/AdminStudents.jsx), [src/pages/AdminStudentDetail.jsx](src/pages/AdminStudentDetail.jsx), [src/pages/AdminUserGenerator.jsx](src/pages/AdminUserGenerator.jsx), [src/components/admin/StudentAccounts.jsx](src/components/admin/StudentAccounts.jsx), [src/lib/student-generator.js](src/lib/student-generator.js), [api/students.mjs](api/students.mjs), [api/_students.mjs](api/_students.mjs).

**Casos de prueba:**

- [ ] **AUD-15.01** — Generar una cuenta y lote sin colisiones; verificar ingreso real.
- [ ] **AUD-15.02** — Cambiar asignación/estado de cuenta y comprobar acceso efectivo.
- [ ] **AUD-15.03** — Buscar y abrir estudiante sin intentos ni primer ingreso.
- [ ] **AUD-15.04** — Revisar reinicio de estudiantes, alcance y efectos antes de ejecutarlo.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-16"></a>

### AUD-16 — Cursos, códigos e inscripciones

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Crear/administrar códigos, canjear, inscribir, consultar solicitudes/usos y limitar acceso por curso.

**Código:** [src/pages/CourseManagement.jsx](src/pages/CourseManagement.jsx), [src/components/admin/CourseCodesPanel.jsx](src/components/admin/CourseCodesPanel.jsx), [src/components/admin/EnrollmentRequests.jsx](src/components/admin/EnrollmentRequests.jsx), [src/components/course/CourseJoinModal.jsx](src/components/course/CourseJoinModal.jsx), [api/access-codes.mjs](api/access-codes.mjs), [api/enrollments.mjs](api/enrollments.mjs), [api/redeem.mjs](api/redeem.mjs), [api/invites-usage.mjs](api/invites-usage.mjs), [api/_invite-redemption.mjs](api/_invite-redemption.mjs).

**Casos de prueba:**

- [ ] **AUD-16.01** — Crear código, canjear y abrir únicamente su curso.
- [ ] **AUD-16.02** — Probar inválido, vencido, revocado, límite de uso y canje simultáneo.
- [ ] **AUD-16.03** — Evitar duplicar inscripción al reintentar o recargar.
- [ ] **AUD-16.04** — Comprobar cambio de curso y aislamiento de contenido e intentos.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-17"></a>

### AUD-17 — Dashboard y sesiones activas

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** KPIs, accesos rápidos, inscripciones recientes, actividad y sesiones de cuestionario.

**Código:** [src/pages/AdminHome.jsx](src/pages/AdminHome.jsx), [src/pages/LiveSessions.jsx](src/pages/LiveSessions.jsx), [src/components/admin/LiveSessions.jsx](src/components/admin/LiveSessions.jsx), [src/components/admin/AdminKpiCard.jsx](src/components/admin/AdminKpiCard.jsx), [src/components/ui/SessionTimer.jsx](src/components/ui/SessionTimer.jsx), [api/learning-activity.mjs](api/learning-activity.mjs).

**Casos de prueba:**

- [ ] **AUD-17.01** — Contrastar contadores con datos de origen.
- [ ] **AUD-17.02** — Abrir sesión en otro dispositivo y verificar si realmente aparece en monitor.
- [ ] **AUD-17.03** — Comprobar caducidad de actividad y cierre de sesión.
- [ ] **AUD-17.04** — Distinguir QuizSession local de learning_activity remota; documentar conexión efectiva.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-18"></a>

### AUD-18 — Tareas asignadas

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Asignar cuestionarios, consultar tareas, avance y acceso al cuestionario.

**Código:** [src/pages/AdminTasks.jsx](src/pages/AdminTasks.jsx), [src/pages/MyTasks.jsx](src/pages/MyTasks.jsx), [src/components/tasks/TaskProgressFloat.jsx](src/components/tasks/TaskProgressFloat.jsx).

**Casos de prueba:**

- [ ] **AUD-18.01** — Asignar desde administrador y abrir con estudiante en otro navegador.
- [ ] **AUD-18.02** — Verificar destinatario, fechas, estado y porcentaje.
- [ ] **AUD-18.03** — Iniciar desde tarea, reanudar y completar actualizando el avance.
- [ ] **AUD-18.04** — Probar eliminación y cuestionario no disponible.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-19"></a>

### AUD-19 — Retos y usuarios conectados

**Estado:** Pendiente · **Prioridad:** P2

**Funcionalidades:** Presencia, invitaciones a reto, aceptación, respuestas, resultado y salida.

**Código:** [src/pages/ChallengePlay.jsx](src/pages/ChallengePlay.jsx), [src/components/challenge/OnlineUsersPanel.jsx](src/components/challenge/OnlineUsersPanel.jsx), [src/components/challenge/ChallengeNotifications.jsx](src/components/challenge/ChallengeNotifications.jsx).

**Casos de prueba:**

- [ ] **AUD-19.01** — Confirmar que existe entrada visible a esta función.
- [ ] **AUD-19.02** — Probar con dos usuarios en dispositivos distintos.
- [ ] **AUD-19.03** — Aceptar/rechazar, desconectarse y finalizar sin resultados divergentes.
- [ ] **AUD-19.04** — Comprobar identidad del contrincante y permisos de actualización.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-20"></a>

### AUD-20 — Salas de juego

**Estado:** Pendiente · **Prioridad:** P2

**Funcionalidades:** Crear/unirse a sala, participantes, anfitrión, inicio, avance y resultado.

**Código:** [src/pages/GameLobby.jsx](src/pages/GameLobby.jsx), [src/pages/GamePlay.jsx](src/pages/GamePlay.jsx).

**Casos de prueba:**

- [ ] **AUD-20.01** — Crear sala y entrar con segundo dispositivo.
- [ ] **AUD-20.02** — Impedir inicio por participante no autorizado.
- [ ] **AUD-20.03** — Responder simultáneamente y comprobar avance consistente.
- [ ] **AUD-20.04** — Salir, reconectar y cerrar sala sin jugadores fantasma.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-21"></a>

### AUD-21 — Torneos

**Estado:** Pendiente · **Prioridad:** P2

**Funcionalidades:** Crear/unirse, iniciar, temporizador, preguntas, puntuación y clasificación.

**Código:** [src/pages/TournamentLobby.jsx](src/pages/TournamentLobby.jsx), [src/pages/TournamentPlay.jsx](src/pages/TournamentPlay.jsx).

**Casos de prueba:**

- [ ] **AUD-21.01** — Unirse desde otro navegador y verificar lista de participantes.
- [ ] **AUD-21.02** — Probar expiración del tiempo y respuesta en el límite.
- [ ] **AUD-21.03** — Verificar orden de clasificación, empates y finalización.
- [ ] **AUD-21.04** — Recargar/reconectar sin reiniciar tiempo ni duplicar puntuación.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-22"></a>

### AUD-22 — Gamificación y clasificación

**Estado:** Pendiente · **Prioridad:** P2

**Funcionalidades:** Puntos, estadísticas, logros, desbloqueo de insignias y rankings.

**Código:** [src/pages/Badges.jsx](src/pages/Badges.jsx), [src/pages/Leaderboard.jsx](src/pages/Leaderboard.jsx), [src/components/gamification](src/components/gamification).

**Casos de prueba:**

- [ ] **AUD-22.01** — Otorgar puntos una sola vez por evento.
- [ ] **AUD-22.02** — Comprobar umbrales de insignias, rachas y estados vacíos.
- [ ] **AUD-22.03** — Comparar ranking entre cuentas/dispositivos y filtros.
- [ ] **AUD-22.04** — Evitar que reintentos de guardado inflen puntos o posiciones.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-23"></a>

### AUD-23 — Calculadora Adivino

**Estado:** Pendiente · **Prioridad:** P2

**Funcionalidades:** Materias, grupos, ponderaciones, parciales, trabajos y examen final; cálculo de nota necesaria; guardado local por identidad.

**Código:** [src/pages/Adivino.jsx](src/pages/Adivino.jsx).

**Casos de prueba:**

- [ ] **AUD-23.01** — Configurar porcentajes y comprobar cálculo manual.
- [ ] **AUD-23.02** — Probar suma distinta de 100, nota imposible, coma decimal y límites.
- [ ] **AUD-23.03** — Guardar/recargar y cambiar de usuario sin mezclar materias.
- [ ] **AUD-23.04** — Distinguir catálogo académico de materias personales locales.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-24"></a>

### AUD-24 — Recursos y audio

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Recursos de video, imagen, HTML, Mermaid y enlaces; subida/listado/reproducción de audio; fechas de exámenes.

**Código:** [src/components/resources](src/components/resources), [src/components/audio](src/components/audio), [src/components/course/ExamOverview.jsx](src/components/course/ExamOverview.jsx).

**Casos de prueba:**

- [ ] **AUD-24.01** — Crear/editar/abrir cada tipo y comprobar asociación al contenido.
- [ ] **AUD-24.02** — Verificar URLs, archivos reales, errores de carga y persistencia entre dispositivos.
- [ ] **AUD-24.03** — Probar HTML aislado y enlaces/iframes con permisos apropiados.
- [ ] **AUD-24.04** — Confirmar accesos a audio y calendario de exámenes; no asumir que los componentes están conectados.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-25"></a>

### AUD-25 — IA, tutor y generación asistida

**Estado:** Pendiente · **Prioridad:** P2

**Funcionalidades:** Generación desde tema/texto, análisis de errores y tutor; integraciones actualmente simuladas.

**Código:** [src/components/quiz/AIQuizGenerator.jsx](src/components/quiz/AIQuizGenerator.jsx), [src/components/quiz/TextQuizCreator.jsx](src/components/quiz/TextQuizCreator.jsx), [src/components/quiz/AIErrorFeedback.jsx](src/components/quiz/AIErrorFeedback.jsx), [src/components/quiz/ErrorAnalysis.jsx](src/components/quiz/ErrorAnalysis.jsx), [src/hooks/useAIAnalysis.js](src/hooks/useAIAnalysis.js), [src/services/mockAIService.js](src/services/mockAIService.js), [src/api/integrations.js](src/api/integrations.js).

**Casos de prueba:**

- [ ] **AUD-25.01** — Definir cuáles funciones se conservan, conectan o retiran.
- [ ] **AUD-25.02** — Verificar contrato JSON y mensajes cuando el servicio no está configurado.
- [ ] **AUD-25.03** — Evitar mostrar respuestas fijas como análisis real.
- [ ] **AUD-25.04** — Validar contenido generado antes de guardar y manejo de fallos/costos si se integra proveedor.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-26"></a>

### AUD-26 — Papelera y mantenimiento

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Restaurar/eliminar definitivamente, vaciar papelera, deduplicar, reparar y generar estructuras/exámenes.

**Código:** [src/pages/AdminTrash.jsx](src/pages/AdminTrash.jsx), [src/components/admin/MaintenanceToolsModal.jsx](src/components/admin/MaintenanceToolsModal.jsx), [src/components/admin/RemoveDuplicatesButton.jsx](src/components/admin/RemoveDuplicatesButton.jsx), [src/components/admin/RemoveDuplicateQuestionsButton.jsx](src/components/admin/RemoveDuplicateQuestionsButton.jsx), [src/components/admin/FixQuizzesButton.jsx](src/components/admin/FixQuizzesButton.jsx), [src/components/admin/GenerateStructureButton.jsx](src/components/admin/GenerateStructureButton.jsx), [src/components/admin/GenerateExamsButton.jsx](src/components/admin/GenerateExamsButton.jsx).

**Casos de prueba:**

- [ ] **AUD-26.01** — Probar con datos descartables y conocer alcance antes de operaciones masivas.
- [ ] **AUD-26.02** — Restaurar jerarquía y relaciones sin duplicar ids.
- [ ] **AUD-26.03** — Comprobar que coincidencia de nombres no elimina contenido distinto.
- [ ] **AUD-26.04** — Revisar respaldo, confirmación, resultado parcial y persistencia de papelera.
- [ ] **AUD-26.05** — Mantener fuera la depuración de intentos fallidos retirada por solicitud.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-27"></a>

### AUD-27 — Configuración y analítica de uso

**Estado:** Pendiente · **Prioridad:** P2

**Funcionalidades:** Ajustes globales/por entidad, tutor, seguimiento de navegación, uso de funciones y agente visual.

**Código:** [src/components/admin/GlobalSettingsModal.jsx](src/components/admin/GlobalSettingsModal.jsx), [src/components/admin/QuizSettingsPanel.jsx](src/components/admin/QuizSettingsPanel.jsx), [src/components/admin/FeatureTracker.jsx](src/components/admin/FeatureTracker.jsx), [src/components/admin/FeatureAnalytics.jsx](src/components/admin/FeatureAnalytics.jsx), [src/lib/NavigationTracker.jsx](src/lib/NavigationTracker.jsx), [src/lib/VisualEditAgent.jsx](src/lib/VisualEditAgent.jsx).

**Casos de prueba:**

- [ ] **AUD-27.01** — Guardar configuración y comprobar efecto y alcance entre navegadores.
- [ ] **AUD-27.02** — Verificar si hay emisor y consumidor real de cada evento.
- [ ] **AUD-27.03** — Identificar funciones de analítica vacías o sin conexión.
- [ ] **AUD-27.04** — Revisar que herramientas internas no aparezcan ni actúen indebidamente en producción.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-28"></a>

### AUD-28 — Interfaz, móvil y accesibilidad

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Componentes compartidos, diálogos, pestañas, tablas, avisos, botones, formularios y adaptación móvil.

**Código:** [src/index.css](src/index.css), [src/App.css](src/App.css), [src/components/ui](src/components/ui), [src/hooks/use-mobile.jsx](src/hooks/use-mobile.jsx), [index.html](index.html).

**Casos de prueba:**

- [ ] **AUD-28.01** — Probar 320/360/390/430 px, horizontal, escritorio y zoom de texto.
- [ ] **AUD-28.02** — Usar Chrome Android real con teclado y barras del navegador.
- [ ] **AUD-28.03** — Comprobar foco, etiquetas, navegación por teclado y objetivos táctiles.
- [ ] **AUD-28.04** — Verificar estados vacío/cargando/error y scroll sin controles inaccesibles.
- [ ] **AUD-28.05** — Revisar todas las páginas con datos reales; las pruebas de componentes previas no cubren todo.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-29"></a>

### AUD-29 — Backend, permisos y esquema

**Estado:** Pendiente · **Prioridad:** P0

**Funcionalidades:** Autorización, endpoints, validación, tablas, políticas y función administrativa.

**Código:** [api](api), [supabase/migrations](supabase/migrations), [supabase/functions/kognocore-admin/index.ts](supabase/functions/kognocore-admin/index.ts), [supabase/tests/invite_security.sql](supabase/tests/invite_security.sql).

**Casos de prueba:**

- [ ] **AUD-29.01** — Contrastar migraciones locales con esquema desplegado y permisos efectivos.
- [ ] **AUD-29.02** — Probar cada endpoint sin sesión, con alumno y con administrador.
- [ ] **AUD-29.03** — Rechazar ids/curso/identidad ajenos y payloads inválidos.
- [ ] **AUD-29.04** — Verificar operaciones atómicas, conflictos y respuestas de error.
- [ ] **AUD-29.05** — Confirmar existencia de learning_activity en el entorno; no inferirla sólo del endpoint.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

<a id="aud-30"></a>

### AUD-30 — Calidad, despliegue y operación

**Estado:** Pendiente · **Prioridad:** P1

**Funcionalidades:** Build, pruebas, análisis estático, rutas API, recursos públicos, manifiesto e instalación.

**Código:** [package.json](package.json), [vite.config.js](vite.config.js), [vercel.json](vercel.json), [tests](tests), [public/manifest.json](public/manifest.json), [public/vector-chart-pro.html](public/vector-chart-pro.html), [.github](.github).

**Casos de prueba:**

- [ ] **AUD-30.01** — Ejecutar test, build, lint y typecheck; registrar resultados por separado.
- [ ] **AUD-30.02** — Probar rutas directas y API en entorno desplegado, no sólo Vite.
- [ ] **AUD-30.03** — Revisar tamaño de bundle e imports estáticos/dinámicos repetidos.
- [ ] **AUD-30.04** — Comprobar manifiesto, iconos y expectativas offline; no prometer PWA completa.
- [ ] **AUD-30.05** — Registrar versión desplegada, prueba de humo y forma de volver a versión anterior.

**Cierre:** casos anteriores verificados; sin errores abiertos que impidan estas funciones; evidencia y regresión registradas.

**Resultado / errores / evidencia / versión:** por registrar.

## 6. Inventario completo de páginas y rutas

Registro efectivo: [src/pages.config.js](src/pages.config.js) y [src/App.jsx](src/App.jsx). Ruta registrada no implica enlace desde menú ni funcionamiento comprobado.

| Archivo | Ruta | Protección en router | Función / situación |
|---|---|---|---|
| [src/pages/Adivino.jsx](src/pages/Adivino.jsx) | /Adivino | Sesión requerida | Calculadora de ponderaciones |
| [src/pages/AdminContent.jsx](src/pages/AdminContent.jsx) | /AdminContent | Administrador | Gestión de contenido |
| [src/pages/AdminHome.jsx](src/pages/AdminHome.jsx) | /AdminHome | Administrador | Dashboard y herramientas |
| [src/pages/AdminJsonManager.jsx](src/pages/AdminJsonManager.jsx) | /AdminJsonManager | Administrador | Gestión JSON |
| [src/pages/AdminProgress.jsx](src/pages/AdminProgress.jsx) | /AdminProgress | Administrador | Progreso y revisión |
| [src/pages/AdminQuestionReviews.jsx](src/pages/AdminQuestionReviews.jsx) | Sin ruta registrada | No aplica hasta conectar ruta | Reportes y corrección de preguntas |
| [src/pages/AdminStudentDetail.jsx](src/pages/AdminStudentDetail.jsx) | /AdminStudentDetail | Administrador | Detalle de estudiante |
| [src/pages/AdminStudents.jsx](src/pages/AdminStudents.jsx) | /AdminStudents | Administrador | Gestión de estudiantes |
| [src/pages/AdminTasks.jsx](src/pages/AdminTasks.jsx) | /AdminTasks | Administrador | Asignación de tareas |
| [src/pages/AdminTrash.jsx](src/pages/AdminTrash.jsx) | /AdminTrash | Administrador | Papelera |
| [src/pages/AdminUserGenerator.jsx](src/pages/AdminUserGenerator.jsx) | /AdminUserGenerator | Administrador | Generación de cuentas |
| [src/pages/Badges.jsx](src/pages/Badges.jsx) | /Badges | Sesión requerida | Insignias |
| [src/pages/ChallengePlay.jsx](src/pages/ChallengePlay.jsx) | /ChallengePlay | Sesión requerida | Retos |
| [src/pages/CourseManagement.jsx](src/pages/CourseManagement.jsx) | /CourseManagement | Administrador | Cursos, códigos e inscripciones |
| [src/pages/GameLobby.jsx](src/pages/GameLobby.jsx) | /GameLobby | Sesión requerida | Salas |
| [src/pages/GamePlay.jsx](src/pages/GamePlay.jsx) | /GamePlay | Sesión requerida | Juego |
| [src/pages/Home.jsx](src/pages/Home.jsx) | /Home | Sesión requerida | Placeholder vacío |
| [src/pages/index.jsx](src/pages/index.jsx) | /index | Sesión requerida | Alias Quizzes; enrutador alternativo exportado |
| [src/pages/Leaderboard.jsx](src/pages/Leaderboard.jsx) | /Leaderboard | Sesión requerida | Clasificaciones |
| [src/pages/LiveSessions.jsx](src/pages/LiveSessions.jsx) | /LiveSessions | Sesión requerida | Monitor administrativo con control de rol interno |
| [src/pages/Login.jsx](src/pages/Login.jsx) | /login | Pública; redirección si hay sesión | Acceso y recuperación |
| [src/pages/MyTasks.jsx](src/pages/MyTasks.jsx) | /MyTasks | Sesión requerida | Tareas del alumno |
| [src/pages/Progress.jsx](src/pages/Progress.jsx) | /Progress | Sesión requerida | Indicadores e historial |
| [src/pages/Quizzes.jsx](src/pages/Quizzes.jsx) | / y /Quizzes | Sesión requerida | Catálogo, edición y ejecución de quizzes |
| [src/pages/Quizzes2.jsx](src/pages/Quizzes2.jsx) | Sin ruta registrada | No aplica hasta conectar ruta | Archivo vacío |
| [src/pages/TournamentLobby.jsx](src/pages/TournamentLobby.jsx) | /TournamentLobby | Sesión requerida | Torneos |
| [src/pages/TournamentPlay.jsx](src/pages/TournamentPlay.jsx) | /TournamentPlay | Sesión requerida | Partida de torneo |

Ruta desconocida: PageNotFound. Las ventanas modales y estados internos están incluidos en las fichas. La lista incorpora también archivos vacíos y no registrados para que no se pierdan del alcance.

## 7. Datos y contratos

### Entidades consumidas

| Entidad | Persistencia identificada en client.js | Consumidores directos (muestra) |
|---|---|---|
| AssignedTask | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/tasks/TaskProgressFloat.jsx](src/components/tasks/TaskProgressFloat.jsx), [src/pages/AdminTasks.jsx](src/pages/AdminTasks.jsx), [src/pages/MyTasks.jsx](src/pages/MyTasks.jsx) |
| Audio | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/audio/AudioList.jsx](src/components/audio/AudioList.jsx), [src/components/audio/AudioUploader.jsx](src/components/audio/AudioUploader.jsx) |
| Challenge | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/challenge/ChallengeNotifications.jsx](src/components/challenge/ChallengeNotifications.jsx), [src/components/challenge/OnlineUsersPanel.jsx](src/components/challenge/OnlineUsersPanel.jsx), [src/pages/ChallengePlay.jsx](src/pages/ChallengePlay.jsx) |
| Course | /api/catalog + caché/semillas | [src/components/admin/GenerateStructureButton.jsx](src/components/admin/GenerateStructureButton.jsx), [src/components/admin/QuizExporter.jsx](src/components/admin/QuizExporter.jsx), [src/components/admin/StudentAccounts.jsx](src/components/admin/StudentAccounts.jsx) y otros |
| CourseAccessCode | /api/access-codes + caché | [src/components/admin/CourseCodesPanel.jsx](src/components/admin/CourseCodesPanel.jsx), [src/components/course/CourseJoinModal.jsx](src/components/course/CourseJoinModal.jsx) |
| CourseEnrollment | /api/enrollments + caché y pendientes offline | [src/components/admin/AdminShell.jsx](src/components/admin/AdminShell.jsx), [src/components/admin/EnrollmentRequests.jsx](src/components/admin/EnrollmentRequests.jsx), [src/components/course/CourseJoinModal.jsx](src/components/course/CourseJoinModal.jsx) y otros |
| DeletedItem | Ruta genérica localStorage; sin mapeo remoto explícito | [src/pages/AdminContent.jsx](src/pages/AdminContent.jsx), [src/pages/AdminTrash.jsx](src/pages/AdminTrash.jsx) |
| ExamDate | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/course/ExamOverview.jsx](src/components/course/ExamOverview.jsx), [src/utils/generateSampleExams.js](src/utils/generateSampleExams.js) |
| FeatureUsage | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/admin/FeatureAnalytics.jsx](src/components/admin/FeatureAnalytics.jsx), [src/components/admin/FeatureTracker.jsx](src/components/admin/FeatureTracker.jsx) |
| Folder | /api/catalog + caché/semillas | [src/components/admin/GenerateStructureButton.jsx](src/components/admin/GenerateStructureButton.jsx), [src/components/admin/QuizExporter.jsx](src/components/admin/QuizExporter.jsx), [src/components/admin/StudentAccounts.jsx](src/components/admin/StudentAccounts.jsx) y otros |
| GameRoom | Ruta genérica localStorage; sin mapeo remoto explícito | [src/pages/GameLobby.jsx](src/pages/GameLobby.jsx), [src/pages/GamePlay.jsx](src/pages/GamePlay.jsx) |
| OnlineUser | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/challenge/OnlineUsersPanel.jsx](src/components/challenge/OnlineUsersPanel.jsx) |
| Query | Ruta genérica localStorage; sin mapeo remoto explícito | [src/api/entities.js](src/api/entities.js) |
| Quiz | /api/quizzes + caché | [src/components/admin/FixQuizzesButton.jsx](src/components/admin/FixQuizzesButton.jsx), [src/components/admin/QuizExporter.jsx](src/components/admin/QuizExporter.jsx), [src/components/admin/RemoveDuplicateQuestionsButton.jsx](src/components/admin/RemoveDuplicateQuestionsButton.jsx) y otros |
| QuizAttempt | /api/attempts + caché y pendientes offline | [src/pages/AdminHome.jsx](src/pages/AdminHome.jsx), [src/pages/AdminProgress.jsx](src/pages/AdminProgress.jsx), [src/pages/AdminStudentDetail.jsx](src/pages/AdminStudentDetail.jsx) y otros |
| QuizSession | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/admin/LiveSessions.jsx](src/components/admin/LiveSessions.jsx), [src/components/quiz/QuestionView.jsx](src/components/quiz/QuestionView.jsx), [src/pages/AdminHome.jsx](src/pages/AdminHome.jsx) y otros |
| QuizSettings | Ruta genérica localStorage; sin mapeo remoto explícito | [src/components/admin/GlobalSettingsModal.jsx](src/components/admin/GlobalSettingsModal.jsx), [src/components/admin/QuizSettingsPanel.jsx](src/components/admin/QuizSettingsPanel.jsx), [src/components/quiz/useQuizSettings.jsx](src/components/quiz/useQuizSettings.jsx) |
| Resource | Ruta genérica localStorage; sin mapeo remoto explícito | [src/pages/Quizzes.jsx](src/pages/Quizzes.jsx) |
| Subject | /api/catalog + caché/semillas | [src/components/admin/GenerateStructureButton.jsx](src/components/admin/GenerateStructureButton.jsx), [src/components/admin/LiveSessions.jsx](src/components/admin/LiveSessions.jsx), [src/components/admin/QuizExporter.jsx](src/components/admin/QuizExporter.jsx) y otros |
| Tournament | Ruta genérica localStorage; sin mapeo remoto explícito | [src/pages/TournamentLobby.jsx](src/pages/TournamentLobby.jsx), [src/pages/TournamentPlay.jsx](src/pages/TournamentPlay.jsx) |
| User | Listado especial /api/students; revisar escritura por consumidor | [src/components/admin/StudentAccounts.jsx](src/components/admin/StudentAccounts.jsx), [src/pages/AdminHome.jsx](src/pages/AdminHome.jsx), [src/pages/AdminProgress.jsx](src/pages/AdminProgress.jsx) y otros |
| UserStats | Ruta genérica localStorage; sin mapeo remoto explícito | [src/pages/AdminStudentDetail.jsx](src/pages/AdminStudentDetail.jsx), [src/pages/Badges.jsx](src/pages/Badges.jsx), [src/pages/Leaderboard.jsx](src/pages/Leaderboard.jsx) |

Las referencias dinámicas pueden añadir entidades no detectadas. Adivino guarda además por identidad en localStorage. Ser local no es necesariamente un error, pero requiere una decisión explícita si la funcionalidad debe compartirse entre usuarios o dispositivos.

### API y ayudantes

| Archivo | Métodos exportados / papel | Tablas literales referenciadas |
|---|---|---|
| [api/_answer-review.mjs](api/_answer-review.mjs) | Interno | Indirectas/dinámicas o ninguna literal |
| [api/_auth.mjs](api/_auth.mjs) | Interno | profiles, sessions |
| [api/_invite-redemption.mjs](api/_invite-redemption.mjs) | Interno | Indirectas/dinámicas o ninguna literal |
| [api/_learning.mjs](api/_learning.mjs) | Interno | Indirectas/dinámicas o ninguna literal |
| [api/_question-review.mjs](api/_question-review.mjs) | Interno | quiz_attempts, quizzes |
| [api/_question-reviews.mjs](api/_question-reviews.mjs) | Interno: GET, POST, PATCH | quizzes |
| [api/_students.mjs](api/_students.mjs) | Interno | Indirectas/dinámicas o ninguna literal |
| [api/access-codes.mjs](api/access-codes.mjs) | GET, POST, PATCH, DELETE | access_codes, invites |
| [api/admin-login.mjs](api/admin-login.mjs) | POST | Indirectas/dinámicas o ninguna literal |
| [api/attempts.mjs](api/attempts.mjs) | GET, POST, PATCH, DELETE | quiz_attempts, quizzes |
| [api/catalog.mjs](api/catalog.mjs) | GET, POST, DELETE | Indirectas/dinámicas o ninguna literal |
| [api/enrollments.mjs](api/enrollments.mjs) | GET, POST, PATCH, DELETE | enrollments |
| [api/invites-usage.mjs](api/invites-usage.mjs) | POST | invites |
| [api/learning-activity.mjs](api/learning-activity.mjs) | GET, POST | learning_activity |
| [api/me.mjs](api/me.mjs) | GET | Indirectas/dinámicas o ninguna literal |
| [api/quizzes.mjs](api/quizzes.mjs) | GET, POST, PATCH, DELETE | quizzes |
| [api/redeem.mjs](api/redeem.mjs) | POST | Indirectas/dinámicas o ninguna literal |
| [api/students.mjs](api/students.mjs) | GET, POST, PATCH | Indirectas/dinámicas o ninguna literal |

- Reportes de preguntas usan /api/quizzes?resource=question-reviews; el cliente está en src/api/question-reviews.js y los handlers en _question-reviews.mjs.
- vercel.json reescribe /api/invites-validate a /api/redeem?create_session=false.
- supabase/functions/kognocore-admin/index.ts forma parte del recorrido administrativo: comprobar despliegue y contratos.
- Las exportaciones de código no prueban que el hosting tenga cada handler desplegado.
- Tablas declaradas en migraciones: invites, sessions, quiz_attempts, enrollments, quizzes, access_codes, profiles y learning_catalog. Contrastar con el entorno remoto.

## 8. Pruebas y comprobaciones disponibles

No se ejecutó la batería durante esta entrega documental. Tener una prueba no implica que pase ni que cubra un recorrido completo.

| Comando | Propósito | Estado en esta entrega |
|---|---|---|
| rtk npm test | Pruebas Node | No ejecutado |
| rtk npm run build | Compilación | No repetido; pasó en trabajo previo |
| rtk npm run lint | Análisis ESLint | No ejecutado |
| rtk npm run typecheck | Revisión TypeScript/JS | No ejecutado |

- [ ] [tests/admin-answer-review-api.test.mjs](tests/admin-answer-review-api.test.mjs)
- [ ] [tests/admin-answer-review.test.mjs](tests/admin-answer-review.test.mjs)
- [ ] [tests/admin-data.test.mjs](tests/admin-data.test.mjs)
- [ ] [tests/anatomy-bank.test.mjs](tests/anatomy-bank.test.mjs)
- [ ] [tests/answer-correction.test.mjs](tests/answer-correction.test.mjs)
- [ ] [tests/answer-outcome.test.mjs](tests/answer-outcome.test.mjs)
- [ ] [tests/answer-report.test.mjs](tests/answer-report.test.mjs)
- [ ] [tests/answer-review.test.mjs](tests/answer-review.test.mjs)
- [ ] [tests/auth-session.test.mjs](tests/auth-session.test.mjs)
- [ ] [tests/auth-storage.test.mjs](tests/auth-storage.test.mjs)
- [ ] [tests/html-security.test.mjs](tests/html-security.test.mjs)
- [ ] [tests/invite-redemption.test.mjs](tests/invite-redemption.test.mjs)
- [ ] [tests/question-review.test.mjs](tests/question-review.test.mjs)
- [ ] [tests/quiz-block-import.test.mjs](tests/quiz-block-import.test.mjs)
- [ ] [tests/quiz-import-destination.test.mjs](tests/quiz-import-destination.test.mjs)
- [ ] [tests/quiz-membership.test.mjs](tests/quiz-membership.test.mjs)
- [ ] [tests/quiz-normalization.test.mjs](tests/quiz-normalization.test.mjs)
- [ ] [tests/quiz-progress.test.mjs](tests/quiz-progress.test.mjs)
- [ ] [tests/student-generator.test.mjs](tests/student-generator.test.mjs)
- [ ] [supabase/tests/invite_security.sql](supabase/tests/invite_security.sql) — ejecutar en entorno de prueba apropiado.

Casos transversales: vacío, carga, error, red lenta/cortada, sesión expirada, doble toque, recarga, cambio de cuenta, permisos, segundo dispositivo, fechas y zona horaria, teclado móvil y escritorio.

## 9. Registro de errores, decisiones y verificación

Copiar una fila por error reproducido. Los H-xx iniciales pasan a errores confirmados después de determinar su comportamiento y alcance.

| Error | Módulo/caso | Entorno/rol | Pasos | Esperado | Observado | Severidad | Corrección/archivos | Evidencia | Estado/versión |
|---|---|---|---|---|---|---|---|---|---|
| ERR-001 | Por asignar | — | — | — | — | — | — | — | Pendiente |

| Decisión | Módulo | Conservar / conectar / simplificar / retirar | Motivo |
|---|---|---|---|
| DEC-001 | AUD-11 / AUD-13 | Simplificar a completados e incompletos | Solicitud del usuario; retirar purga de fallidos |

### Ficha para registrar una revisión

- Módulo/caso:
- Fecha y responsable:
- Versión local / desplegada:
- Entorno, navegador, tamaño y rol:
- Datos de prueba (sin credenciales):
- Pasos y resultado esperado:
- Resultado observado:
- Error asociado:
- Corrección y archivos:
- Prueba repetida y evidencia:
- Regresión comprobada:
- Estado final y pendientes:

## 10. Inventario de archivos por área

Archivos de implementación bajo src, API, migraciones/funciones, recursos públicos y configuración seleccionada. Los bancos y fixtures se enumeran por carpeta. Este índice cubre presencia de código; no afirma que todos los componentes estén activos.

### .github

- [.github/pull_request_template.md](.github/pull_request_template.md)

### .github/ISSUE_TEMPLATE

- [.github/ISSUE_TEMPLATE/bug_report.md](.github/ISSUE_TEMPLATE/bug_report.md)
- [.github/ISSUE_TEMPLATE/feature_request.md](.github/ISSUE_TEMPLATE/feature_request.md)

### api

- [api/_answer-review.mjs](api/_answer-review.mjs)
- [api/_auth.mjs](api/_auth.mjs)
- [api/_invite-redemption.mjs](api/_invite-redemption.mjs)
- [api/_learning.mjs](api/_learning.mjs)
- [api/_question-review.mjs](api/_question-review.mjs)
- [api/_question-reviews.mjs](api/_question-reviews.mjs)
- [api/_students.mjs](api/_students.mjs)
- [api/access-codes.mjs](api/access-codes.mjs)
- [api/admin-login.mjs](api/admin-login.mjs)
- [api/attempts.mjs](api/attempts.mjs)
- [api/catalog.mjs](api/catalog.mjs)
- [api/enrollments.mjs](api/enrollments.mjs)
- [api/invites-usage.mjs](api/invites-usage.mjs)
- [api/learning-activity.mjs](api/learning-activity.mjs)
- [api/me.mjs](api/me.mjs)
- [api/quizzes.mjs](api/quizzes.mjs)
- [api/redeem.mjs](api/redeem.mjs)
- [api/students.mjs](api/students.mjs)

### public

- [public/manifest.json](public/manifest.json)
- [public/vector-chart-pro.html](public/vector-chart-pro.html)

### src

- [src/App.jsx](src/App.jsx)
- [src/main.jsx](src/main.jsx)
- [src/pages.config.js](src/pages.config.js)

### src/api

- [src/api/client.js](src/api/client.js)
- [src/api/entities.js](src/api/entities.js)
- [src/api/integrations.js](src/api/integrations.js)
- [src/api/question-reviews.js](src/api/question-reviews.js)

### src/components

- [src/components/UserNotRegisteredError.jsx](src/components/UserNotRegisteredError.jsx)

### src/components/admin

- [src/components/admin/AdminDashboardCard.jsx](src/components/admin/AdminDashboardCard.jsx)
- [src/components/admin/AdminKpiCard.jsx](src/components/admin/AdminKpiCard.jsx)
- [src/components/admin/AdminMenu.jsx](src/components/admin/AdminMenu.jsx)
- [src/components/admin/AdminPageHeader.jsx](src/components/admin/AdminPageHeader.jsx)
- [src/components/admin/AdminShell.jsx](src/components/admin/AdminShell.jsx)
- [src/components/admin/AnswerOutcome.jsx](src/components/admin/AnswerOutcome.jsx)
- [src/components/admin/AnswerReviewPanel.jsx](src/components/admin/AnswerReviewPanel.jsx)
- [src/components/admin/AttemptDetailModal.jsx](src/components/admin/AttemptDetailModal.jsx)
- [src/components/admin/ContentManager.jsx](src/components/admin/ContentManager.jsx)
- [src/components/admin/CourseCodesPanel.jsx](src/components/admin/CourseCodesPanel.jsx)
- [src/components/admin/EnrollmentRequests.jsx](src/components/admin/EnrollmentRequests.jsx)
- [src/components/admin/FeatureAnalytics.jsx](src/components/admin/FeatureAnalytics.jsx)
- [src/components/admin/FeatureTracker.jsx](src/components/admin/FeatureTracker.jsx)
- [src/components/admin/FixQuizzesButton.jsx](src/components/admin/FixQuizzesButton.jsx)
- [src/components/admin/GenerateExamsButton.jsx](src/components/admin/GenerateExamsButton.jsx)
- [src/components/admin/GenerateStructureButton.jsx](src/components/admin/GenerateStructureButton.jsx)
- [src/components/admin/GlobalSettingsModal.jsx](src/components/admin/GlobalSettingsModal.jsx)
- [src/components/admin/LiveSessions.jsx](src/components/admin/LiveSessions.jsx)
- [src/components/admin/MaintenanceToolsModal.jsx](src/components/admin/MaintenanceToolsModal.jsx)
- [src/components/admin/QuizExporter.jsx](src/components/admin/QuizExporter.jsx)
- [src/components/admin/QuizMasterDocs.jsx](src/components/admin/QuizMasterDocs.jsx)
- [src/components/admin/QuizSettingsPanel.jsx](src/components/admin/QuizSettingsPanel.jsx)
- [src/components/admin/RemoveDuplicateQuestionsButton.jsx](src/components/admin/RemoveDuplicateQuestionsButton.jsx)
- [src/components/admin/RemoveDuplicatesButton.jsx](src/components/admin/RemoveDuplicatesButton.jsx)
- [src/components/admin/StudentAccounts.jsx](src/components/admin/StudentAccounts.jsx)
- [src/components/admin/StudentAttemptsList.jsx](src/components/admin/StudentAttemptsList.jsx)
- [src/components/admin/StudentProgressModal.jsx](src/components/admin/StudentProgressModal.jsx)
- [src/components/admin/StudentTrendChart.jsx](src/components/admin/StudentTrendChart.jsx)
- [src/components/admin/StudentWeakPointsList.jsx](src/components/admin/StudentWeakPointsList.jsx)
- [src/components/admin/academicData.js](src/components/admin/academicData.js)

### src/components/audio

- [src/components/audio/AudioList.jsx](src/components/audio/AudioList.jsx)
- [src/components/audio/AudioPlayer.jsx](src/components/audio/AudioPlayer.jsx)
- [src/components/audio/AudioUploader.jsx](src/components/audio/AudioUploader.jsx)

### src/components/auth

- [src/components/auth/LogoutButton.jsx](src/components/auth/LogoutButton.jsx)
- [src/components/auth/ProtectedRoute.jsx](src/components/auth/ProtectedRoute.jsx)

### src/components/challenge

- [src/components/challenge/ChallengeNotifications.jsx](src/components/challenge/ChallengeNotifications.jsx)
- [src/components/challenge/OnlineUsersPanel.jsx](src/components/challenge/OnlineUsersPanel.jsx)

### src/components/course

- [src/components/course/CourseCard.jsx](src/components/course/CourseCard.jsx)
- [src/components/course/CourseEditor.jsx](src/components/course/CourseEditor.jsx)
- [src/components/course/CourseJoinModal.jsx](src/components/course/CourseJoinModal.jsx)
- [src/components/course/ExamOverview.jsx](src/components/course/ExamOverview.jsx)

### src/components/dnd

- [src/components/dnd/DraggableItem.jsx](src/components/dnd/DraggableItem.jsx)
- [src/components/dnd/DroppableArea.jsx](src/components/dnd/DroppableArea.jsx)

### src/components/explorer

- [src/components/explorer/ExplorerNode.jsx](src/components/explorer/ExplorerNode.jsx)
- [src/components/explorer/FileExplorer.jsx](src/components/explorer/FileExplorer.jsx)

### src/components/gamification

- [src/components/gamification/BadgeCard.jsx](src/components/gamification/BadgeCard.jsx)
- [src/components/gamification/BadgeUnlockModal.jsx](src/components/gamification/BadgeUnlockModal.jsx)
- [src/components/gamification/GamificationService.jsx](src/components/gamification/GamificationService.jsx)
- [src/components/gamification/Leaderboard.jsx](src/components/gamification/Leaderboard.jsx)
- [src/components/gamification/PointsDisplay.jsx](src/components/gamification/PointsDisplay.jsx)

### src/components/progress

- [src/components/progress/AttemptHistory.jsx](src/components/progress/AttemptHistory.jsx)
- [src/components/progress/DifficultQuestionsAnalysis.jsx](src/components/progress/DifficultQuestionsAnalysis.jsx)
- [src/components/progress/OverviewStats.jsx](src/components/progress/OverviewStats.jsx)
- [src/components/progress/PerformanceRadarChart.jsx](src/components/progress/PerformanceRadarChart.jsx)
- [src/components/progress/QuizCompletionBadges.jsx](src/components/progress/QuizCompletionBadges.jsx)
- [src/components/progress/QuizTimeStats.jsx](src/components/progress/QuizTimeStats.jsx)
- [src/components/progress/Recommendations.jsx](src/components/progress/Recommendations.jsx)
- [src/components/progress/SpeedAnalysis.jsx](src/components/progress/SpeedAnalysis.jsx)
- [src/components/progress/StudentDashboard.jsx](src/components/progress/StudentDashboard.jsx)
- [src/components/progress/StudentSelector.jsx](src/components/progress/StudentSelector.jsx)
- [src/components/progress/SubjectProgress.jsx](src/components/progress/SubjectProgress.jsx)
- [src/components/progress/TimeVsPerformance.jsx](src/components/progress/TimeVsPerformance.jsx)
- [src/components/progress/TrendAnalysis.jsx](src/components/progress/TrendAnalysis.jsx)
- [src/components/progress/WeakPoints.jsx](src/components/progress/WeakPoints.jsx)

### src/components/quiz

- [src/components/quiz/AIErrorFeedback.jsx](src/components/quiz/AIErrorFeedback.jsx)
- [src/components/quiz/AIQuizGenerator.jsx](src/components/quiz/AIQuizGenerator.jsx)
- [src/components/quiz/AttemptQuizReviewer.jsx](src/components/quiz/AttemptQuizReviewer.jsx)
- [src/components/quiz/BulkSectionUploader.jsx](src/components/quiz/BulkSectionUploader.jsx)
- [src/components/quiz/ErrorAnalysis.jsx](src/components/quiz/ErrorAnalysis.jsx)
- [src/components/quiz/FileUploader.jsx](src/components/quiz/FileUploader.jsx)
- [src/components/quiz/FolderCard.jsx](src/components/quiz/FolderCard.jsx)
- [src/components/quiz/FolderEditor.jsx](src/components/quiz/FolderEditor.jsx)
- [src/components/quiz/ImageQuestionView.jsx](src/components/quiz/ImageQuestionView.jsx)
- [src/components/quiz/ImageQuizCreator.jsx](src/components/quiz/ImageQuizCreator.jsx)
- [src/components/quiz/MathText.jsx](src/components/quiz/MathText.jsx)
- [src/components/quiz/MoveQuizModal.jsx](src/components/quiz/MoveQuizModal.jsx)
- [src/components/quiz/OpenEndedAnswerComparison.jsx](src/components/quiz/OpenEndedAnswerComparison.jsx)
- [src/components/quiz/OpenEndedQuestionView.jsx](src/components/quiz/OpenEndedQuestionView.jsx)
- [src/components/quiz/QuestionView.jsx](src/components/quiz/QuestionView.jsx)
- [src/components/quiz/QuizEditor.jsx](src/components/quiz/QuizEditor.jsx)
- [src/components/quiz/QuizListItem.jsx](src/components/quiz/QuizListItem.jsx)
- [src/components/quiz/QuizProgressIndicator.jsx](src/components/quiz/QuizProgressIndicator.jsx)
- [src/components/quiz/QuizReviewBar.jsx](src/components/quiz/QuizReviewBar.jsx)
- [src/components/quiz/ReportQuestionButton.jsx](src/components/quiz/ReportQuestionButton.jsx)
- [src/components/quiz/ResultsView.jsx](src/components/quiz/ResultsView.jsx)
- [src/components/quiz/ResumeQuizModal.jsx](src/components/quiz/ResumeQuizModal.jsx)
- [src/components/quiz/SelfCorrectionButton.jsx](src/components/quiz/SelfCorrectionButton.jsx)
- [src/components/quiz/SubjectCard.jsx](src/components/quiz/SubjectCard.jsx)
- [src/components/quiz/SubjectEditor.jsx](src/components/quiz/SubjectEditor.jsx)
- [src/components/quiz/SwipeQuizMode.jsx](src/components/quiz/SwipeQuizMode.jsx)
- [src/components/quiz/TextQuizCreator.jsx](src/components/quiz/TextQuizCreator.jsx)
- [src/components/quiz/TissueQuizCreator.jsx](src/components/quiz/TissueQuizCreator.jsx)
- [src/components/quiz/UsernamePrompt.jsx](src/components/quiz/UsernamePrompt.jsx)
- [src/components/quiz/useQuizSettings.jsx](src/components/quiz/useQuizSettings.jsx)

### src/components/resources

- [src/components/resources/ResourceCard.jsx](src/components/resources/ResourceCard.jsx)
- [src/components/resources/ResourceEditor.jsx](src/components/resources/ResourceEditor.jsx)
- [src/components/resources/ResourceViewer.jsx](src/components/resources/ResourceViewer.jsx)

### src/components/tasks

- [src/components/tasks/TaskProgressFloat.jsx](src/components/tasks/TaskProgressFloat.jsx)

### src/components/ui

- [src/components/ui/ColorPopover.jsx](src/components/ui/ColorPopover.jsx)
- [src/components/ui/DoubleConfirmationModal.jsx](src/components/ui/DoubleConfirmationModal.jsx)
- [src/components/ui/Icon.jsx](src/components/ui/Icon.jsx)
- [src/components/ui/SessionTimer.jsx](src/components/ui/SessionTimer.jsx)
- [src/components/ui/accordion.jsx](src/components/ui/accordion.jsx)
- [src/components/ui/alert-dialog.jsx](src/components/ui/alert-dialog.jsx)
- [src/components/ui/alert.jsx](src/components/ui/alert.jsx)
- [src/components/ui/aspect-ratio.jsx](src/components/ui/aspect-ratio.jsx)
- [src/components/ui/avatar.jsx](src/components/ui/avatar.jsx)
- [src/components/ui/badge.jsx](src/components/ui/badge.jsx)
- [src/components/ui/breadcrumb.jsx](src/components/ui/breadcrumb.jsx)
- [src/components/ui/button.jsx](src/components/ui/button.jsx)
- [src/components/ui/calendar.jsx](src/components/ui/calendar.jsx)
- [src/components/ui/card.jsx](src/components/ui/card.jsx)
- [src/components/ui/carousel.jsx](src/components/ui/carousel.jsx)
- [src/components/ui/chart.jsx](src/components/ui/chart.jsx)
- [src/components/ui/checkbox.jsx](src/components/ui/checkbox.jsx)
- [src/components/ui/collapsible.jsx](src/components/ui/collapsible.jsx)
- [src/components/ui/command.jsx](src/components/ui/command.jsx)
- [src/components/ui/context-menu.jsx](src/components/ui/context-menu.jsx)
- [src/components/ui/dialog.jsx](src/components/ui/dialog.jsx)
- [src/components/ui/drawer.jsx](src/components/ui/drawer.jsx)
- [src/components/ui/dropdown-menu.jsx](src/components/ui/dropdown-menu.jsx)
- [src/components/ui/form.jsx](src/components/ui/form.jsx)
- [src/components/ui/hover-card.jsx](src/components/ui/hover-card.jsx)
- [src/components/ui/input-otp.jsx](src/components/ui/input-otp.jsx)
- [src/components/ui/input.jsx](src/components/ui/input.jsx)
- [src/components/ui/label.jsx](src/components/ui/label.jsx)
- [src/components/ui/menubar.jsx](src/components/ui/menubar.jsx)
- [src/components/ui/navigation-menu.jsx](src/components/ui/navigation-menu.jsx)
- [src/components/ui/pagination.jsx](src/components/ui/pagination.jsx)
- [src/components/ui/popover.jsx](src/components/ui/popover.jsx)
- [src/components/ui/progress.jsx](src/components/ui/progress.jsx)
- [src/components/ui/radio-group.jsx](src/components/ui/radio-group.jsx)
- [src/components/ui/resizable.jsx](src/components/ui/resizable.jsx)
- [src/components/ui/scroll-area.jsx](src/components/ui/scroll-area.jsx)
- [src/components/ui/select.jsx](src/components/ui/select.jsx)
- [src/components/ui/separator.jsx](src/components/ui/separator.jsx)
- [src/components/ui/sheet.jsx](src/components/ui/sheet.jsx)
- [src/components/ui/sidebar.jsx](src/components/ui/sidebar.jsx)
- [src/components/ui/skeleton.jsx](src/components/ui/skeleton.jsx)
- [src/components/ui/slider.jsx](src/components/ui/slider.jsx)
- [src/components/ui/sonner.jsx](src/components/ui/sonner.jsx)
- [src/components/ui/switch.jsx](src/components/ui/switch.jsx)
- [src/components/ui/table.jsx](src/components/ui/table.jsx)
- [src/components/ui/tabs.jsx](src/components/ui/tabs.jsx)
- [src/components/ui/textarea.jsx](src/components/ui/textarea.jsx)
- [src/components/ui/toast.jsx](src/components/ui/toast.jsx)
- [src/components/ui/toaster.jsx](src/components/ui/toaster.jsx)
- [src/components/ui/toggle-group.jsx](src/components/ui/toggle-group.jsx)
- [src/components/ui/toggle.jsx](src/components/ui/toggle.jsx)
- [src/components/ui/tooltip.jsx](src/components/ui/tooltip.jsx)
- [src/components/ui/use-toast.jsx](src/components/ui/use-toast.jsx)

### src/components/utils

- [src/components/utils/contentTree.jsx](src/components/utils/contentTree.jsx)
- [src/components/utils/moveItems.jsx](src/components/utils/moveItems.jsx)
- [src/components/utils/quizFormats.jsx](src/components/utils/quizFormats.jsx)

### src/hooks

- [src/hooks/use-mobile.jsx](src/hooks/use-mobile.jsx)
- [src/hooks/useAIAnalysis.js](src/hooks/useAIAnalysis.js)
- [src/hooks/useAutoInitialize.js](src/hooks/useAutoInitialize.js)

### src/lib

- [src/lib/AuthContext.jsx](src/lib/AuthContext.jsx)
- [src/lib/NavigationTracker.jsx](src/lib/NavigationTracker.jsx)
- [src/lib/PageNotFound.jsx](src/lib/PageNotFound.jsx)
- [src/lib/VisualEditAgent.jsx](src/lib/VisualEditAgent.jsx)
- [src/lib/admin-session.js](src/lib/admin-session.js)
- [src/lib/answer-correction.js](src/lib/answer-correction.js)
- [src/lib/answer-report.js](src/lib/answer-report.js)
- [src/lib/answer-review.js](src/lib/answer-review.js)
- [src/lib/app-params.js](src/lib/app-params.js)
- [src/lib/auth-storage.js](src/lib/auth-storage.js)
- [src/lib/learner-id.js](src/lib/learner-id.js)
- [src/lib/learning-progress.js](src/lib/learning-progress.js)
- [src/lib/mock-data.js](src/lib/mock-data.js)
- [src/lib/normalizador.js](src/lib/normalizador.js)
- [src/lib/query-client.js](src/lib/query-client.js)
- [src/lib/question-review.js](src/lib/question-review.js)
- [src/lib/quiz-display-text.js](src/lib/quiz-display-text.js)
- [src/lib/quiz-membership.js](src/lib/quiz-membership.js)
- [src/lib/quiz-normalization.js](src/lib/quiz-normalization.js)
- [src/lib/quiz-progress.js](src/lib/quiz-progress.js)
- [src/lib/student-generator.js](src/lib/student-generator.js)
- [src/lib/supabase.js](src/lib/supabase.js)
- [src/lib/utils.js](src/lib/utils.js)

### src/pages

- [src/pages/Adivino.jsx](src/pages/Adivino.jsx)
- [src/pages/AdminContent.jsx](src/pages/AdminContent.jsx)
- [src/pages/AdminHome.jsx](src/pages/AdminHome.jsx)
- [src/pages/AdminJsonManager.jsx](src/pages/AdminJsonManager.jsx)
- [src/pages/AdminProgress.jsx](src/pages/AdminProgress.jsx)
- [src/pages/AdminQuestionReviews.jsx](src/pages/AdminQuestionReviews.jsx)
- [src/pages/AdminStudentDetail.jsx](src/pages/AdminStudentDetail.jsx)
- [src/pages/AdminStudents.jsx](src/pages/AdminStudents.jsx)
- [src/pages/AdminTasks.jsx](src/pages/AdminTasks.jsx)
- [src/pages/AdminTrash.jsx](src/pages/AdminTrash.jsx)
- [src/pages/AdminUserGenerator.jsx](src/pages/AdminUserGenerator.jsx)
- [src/pages/Badges.jsx](src/pages/Badges.jsx)
- [src/pages/ChallengePlay.jsx](src/pages/ChallengePlay.jsx)
- [src/pages/CourseManagement.jsx](src/pages/CourseManagement.jsx)
- [src/pages/GameLobby.jsx](src/pages/GameLobby.jsx)
- [src/pages/GamePlay.jsx](src/pages/GamePlay.jsx)
- [src/pages/Home.jsx](src/pages/Home.jsx)
- [src/pages/Leaderboard.jsx](src/pages/Leaderboard.jsx)
- [src/pages/LiveSessions.jsx](src/pages/LiveSessions.jsx)
- [src/pages/Login.jsx](src/pages/Login.jsx)
- [src/pages/MyTasks.jsx](src/pages/MyTasks.jsx)
- [src/pages/Progress.jsx](src/pages/Progress.jsx)
- [src/pages/Quizzes.jsx](src/pages/Quizzes.jsx)
- [src/pages/Quizzes2.jsx](src/pages/Quizzes2.jsx)
- [src/pages/TournamentLobby.jsx](src/pages/TournamentLobby.jsx)
- [src/pages/TournamentPlay.jsx](src/pages/TournamentPlay.jsx)
- [src/pages/index.jsx](src/pages/index.jsx)

### src/services

- [src/services/mockAIService.js](src/services/mockAIService.js)

### src/utils

- [src/utils/folderColors.js](src/utils/folderColors.js)
- [src/utils/generateSampleExams.js](src/utils/generateSampleExams.js)
- [src/utils/index.ts](src/utils/index.ts)
- [src/utils/theme.js](src/utils/theme.js)

### supabase/functions/kognocore-admin

- [supabase/functions/kognocore-admin/index.ts](supabase/functions/kognocore-admin/index.ts)

### supabase/migrations

- [supabase/migrations/20260221_init_invites_sessions.sql](supabase/migrations/20260221_init_invites_sessions.sql)
- [supabase/migrations/20260222_create_quiz_attempts.sql](supabase/migrations/20260222_create_quiz_attempts.sql)
- [supabase/migrations/20260223_create_enrollments.sql](supabase/migrations/20260223_create_enrollments.sql)
- [supabase/migrations/20260224_create_quizzes_and_access_codes.sql](supabase/migrations/20260224_create_quizzes_and_access_codes.sql)
- [supabase/migrations/20260828020125_setup_auth_profiles.sql](supabase/migrations/20260828020125_setup_auth_profiles.sql)
- [supabase/migrations/20260828020338_harden_profiles_privileges.sql](supabase/migrations/20260828020338_harden_profiles_privileges.sql)
- [supabase/migrations/20260828021521_remove_inferred_admin_bootstrap.sql](supabase/migrations/20260828021521_remove_inferred_admin_bootstrap.sql)
- [supabase/migrations/20260918000000_create_learning_catalog.sql](supabase/migrations/20260918000000_create_learning_catalog.sql)
- [supabase/migrations/20261002155234_harden_backend_tables_and_atomic_invites.sql](supabase/migrations/20261002155234_harden_backend_tables_and_atomic_invites.sql)

### supabase/tests

- [supabase/tests/invite_security.sql](supabase/tests/invite_security.sql)

### Configuración y documentación

- [src/App.css](src/App.css)
- [src/index.css](src/index.css)
- [src/lib/sinonimos.json](src/lib/sinonimos.json)
- [package.json](package.json)
- [package-lock.json](package-lock.json)
- [vite.config.js](vite.config.js)
- [vercel.json](vercel.json)
- [jsconfig.json](jsconfig.json)
- [eslint.config.js](eslint.config.js)
- [postcss.config.js](postcss.config.js)
- [index.html](index.html)
- [README.md](README.md)
- [README_local.md](README_local.md)
- [SECURITY-REVIEW-2026-10-22.md](SECURITY-REVIEW-2026-10-22.md)
- [PROMPT_GENERADOR_QUIZZES_PDF.md](PROMPT_GENERADOR_QUIZZES_PDF.md)
- [start_project.sh](start_project.sh)

### Bancos y fixtures

- [src/data](src/data): 8 archivos. Revisar formatos, ids, duplicación y asociación al importar; contenido académico no auditado por completo.
- [tests/fixtures](tests/fixtures): 16 archivos. Revisar formatos, ids, duplicación y asociación al importar; contenido académico no auditado por completo.
- [sample-quizzes](sample-quizzes): 11 archivos. Revisar formatos, ids, duplicación y asociación al importar; contenido académico no auditado por completo.
- [quizzes](quizzes): 7 archivos. Revisar formatos, ids, duplicación y asociación al importar; contenido académico no auditado por completo.
- [scripts](scripts): 0 archivos. Sin archivos detectados.

## 11. Criterio de aplicación funcional

- [ ] Acceso, permisos y persistencia validados con cuentas separadas.
- [ ] Recorrido curso → cuestionario → respuesta → reanudación → resultado → revisión probado.
- [ ] Calificación coherente entre interfaz, guardado y recálculo para todos los tipos de pregunta.
- [ ] Cada módulo visible verificado; los no operativos se conectan, simplifican o retiran con decisión registrada.
- [ ] No se presentan simulaciones como servicios reales.
- [ ] Chrome móvil real y escritorio probados con sesión y datos representativos.
- [ ] Pruebas del repositorio registradas y errores resueltos o limitaciones explícitas.
- [ ] Versión publicada identificada y recorridos críticos comprobados en el sitio desplegado.
