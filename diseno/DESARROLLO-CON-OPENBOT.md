# Desarrollo de Society con OpenBot

## Poner en marcha el equipo

1. Abre **OpenBot de openbot.run** y elige **Este ordenador**. En **Ajustes del servidor → Proveedores**, comprueba que **Claude** y **ChatGPT (Codex)** muestran tu sesión. Si falta una, usa el botón de inicio de sesión de ese proveedor. Las cuentas de proveedores y sus límites se gestionan por separado.
2. Ve a **Ajustes del servidor → Transferir → Importar en este servidor → Elegir archivo**. Selecciona `Society-equipo-openbot-v2.zip` en **Descargas** o usa el [paquete v2 del proyecto](../.openbot/society/Society-equipo-openbot-v2.zip). Marca los siete perfiles y confirma. Si lo importas otra vez, comprueba primero los nombres que ya existen. El paquete contiene siete perfiles y el canal **Society · Desarrollo v2**, dirigido por **Society · Dirección**.
3. Abre el canal y entra en **Ajustes del canal → Carpetas**. Añade `/Users/padre/Documents/victor/pantallas/pase-hydrogen`. La carpeta del agente y la carpeta del proyecto son distintas. Una carpeta añadida al canal queda disponible para sus miembros, también para ediciones. Empieza con un encargo explícito de solo lectura y usa un worktree asignado al pasar a edición. Para trabajo simultáneo con cambios, asigna áreas disjuntas y worktrees separados.
4. Verifica los modelos en el perfil de cada agente. OpenBot puede sustituir un modelo importado si la cuenta conectada carece de él. Elige un **Haiku disponible** para Exploración, un **Sonnet disponible** para Dirección e Investigación y un **modelo Codex disponible** para ingeniería y revisión. Conserva **Solo espacio de trabajo** como punto de partida y otorga acceso a las carpetas concretas del encargo.

El ZIP v2 incluye las instrucciones, dos subagentes Haiku y las 12 fuentes de skills en el espacio de Dirección. Adjunta el [catálogo de skills](../.openbot/society/catalogo-skills-society.md) al chat directo de Dirección y pídele aplicar la tabla y verificar cada asignación. Las conexiones, sesiones de proveedor, carpetas externas y tareas programadas se gestionan en la app. [Guía de OpenBot](https://openbot.run/guides/openbot-101) · [Transferencia](https://github.com/nightly-labs/openbot/blob/v0.82.0/docs/architecture/agents.md#instance-transfer) · [Canales con carpetas](https://openbot.run/changelog)

## Reparto inicial

| Perfil | Motor propuesto | Trabajo que recibe |
| --- | --- | --- |
| Dirección | Claude Sonnet 5.5 | Una fase, criterios, asignaciones, decisiones y resumen del resultado. |
| Exploración | Claude Haiku 5.5 | Localizar símbolos, mapear un flujo, leer un log o resumir un documento acotado. |
| Investigación | Claude Opus 5.5 | Comparar herramientas, verificar documentación primaria y proponer una prueba o decisión. |
| Backend | Codex GPT-6.2 Sol | TypeScript, Zod, Productor, contratos, proveedores y montaje. |
| Frontend | Codex GPT-6.2 Sol | React, chat, El Pase, calendario y editor de reels. |
| Revisión | Codex GPT-6.2 Sol | Diff, regresiones, evidencia de pruebas y estado previo. |
| Implementación acotada | Codex GPT-6 Luna | Cambios pequeños con archivos, worktree y comprobación definidos. |

Si falta GPT-6.2 Sol en el selector, usa GPT-6.1 Sol. Para Investigación, si Opus 5.5 no figura, usa el Sonnet disponible. Astra se reserva para un bloqueo delicado de dominio o revisión. Haiku conserva las búsquedas acotadas y Luna ejecuta las ediciones con alcance y prueba definidos. [Modelos de Codex](https://learn.chatgpt.com/docs/models) · [Modelos de Claude](https://platform.claude.com/docs/en/models/overview)

### Skills de OpenBot por rol

| Perfil | Skills del catálogo que aportan al encargo |
| --- | --- |
| Dirección | **Working With Teammate Agents** para asignar y recoger resultados, **Project Plan** para alcance y aceptación, junto a `encargos-con-evidencia`. |
| Investigación | **Evidence Brief** para hechos e inferencias, **Competitor Comparison** cuando haya una decisión entre productos o proveedores. |
| Backend | **Bug Triage** y **Comprobar el flujo del Productor** para investigar fallos y validar invariantes de producción. |
| Frontend | **Interface Critique**, **Accessibility Audit** y **Acceptance Check** para revisar el flujo en navegador. |
| Revisión | **Change Review**, **Acceptance Check**, **Comprobar el flujo del Productor** y **Verificar una entrega de Society** para contrastar el diff con resultados observables. |
| Exploración e Implementación acotada | **Encargos con evidencia** para devolver hallazgos o cambios con el contexto justo. |

**Working With Teammate Agents** también se asigna a Backend, Frontend y Revisión para acotar y comprobar los encargos que deleguen.

Research Desk, Change Reviewer y Scope Writer aportan patrones que encajan en Investigación, Revisión y Dirección. Si una tarea requiere accesibilidad avanzada, lanzamiento o interrogar a un cliente, añade el especialista al encargo concreto. Pstack trae 58 skills y encaja como herramienta bajo demanda. Las rutinas de salud resultan más útiles cuando hay historial suficiente para comparar. [Catálogo de OpenBot](https://openbot.run/marketplace)

### Claude coordina a Haiku y Codex

- **Dentro de Claude Code**, [localizador-society](../.claude/agents/localizador-society.md) y [resumen-evidencia-society](../.claude/agents/resumen-evidencia-society.md) son subagentes `model: haiku` con `Read`, `Glob` y `Grep`. Se pueden despachar por separado para búsquedas independientes. La prueba local de `localizador-society` usó `claude-haiku-5-5` y localizó la regla de una fase por sesión en `AGENTS.md`. Para comprobar que OpenBot también los carga, pide a Dirección que anuncie los perfiles de Claude Code disponibles antes de delegar. Los archivos están en el workspace de Dirección y en el repositorio. [Subagentes de Claude Code](https://code.claude.com/docs/en/sub-agents)
- **Entre Claude y Codex**, la asignación va por el canal de OpenBot. Dirección asigna Backend, Frontend o Revisión; el resultado vuelve al canal con su responsable. Una mención sirve para dirigir un mensaje. Pide una asignación explícita cuando quieras ejecutar una tarea. [Canales y asignaciones](https://openbot.run/guides/openbot-101#channels-more-than-one-agent-on-one-thing)
- Un Haiku basta para una búsqueda sencilla. Usa varios cuando cada uno tenga rutas o preguntas independientes, por ejemplo, mapa de servidor, mapa de UI y mapa de pruebas. Para un cambio de contrato, de estado o de gasto, envía los hallazgos a Codex o Sonnet junto con el criterio de aceptación.

### Primer mensaje para el canal

> Dirección, prepara la revisión de R0 de reels. Usa la carpeta local del canal. Lee AGENTS.md y ESTADO.md. Asigna a Exploración el mapa del código y a Revisión la lista de pruebas que ya existen para la tarea 7. Trabajad en solo lectura y en modo simulado cuando corresponda. Devuélveme qué se puede demostrar, qué falta y un único encargo de código con criterio de aceptación.

Para implementar, indica resultado observable, área editable, rama base o worktree y comprobación de aceptación. Pide una revisión del diff y el cierre en el documento de la fase. Una tarea conocida puede ir directamente al agente especialista.

## Conexiones del usuario

| Conexión | Uso en Society |
| --- | --- |
| GitHub | Dirección y Revisión consultan ramas, diffs y PR. Para publicar cambios, identifica repositorio, rama y acción en el encargo. |
| Jira | Dirección consulta la prioridad y puede preparar la actualización. Para escribir, confirma el proyecto y la incidencia concretos. |
| Dropbox | Adjuntos de referencia que indiques y entregables aprobados. Los contratos, decisiones y el estado del código se guardan en Git. |
| Vercel | Frontend y Revisión pueden contrastar previews que indiques. El despliegue tiene su propio encargo. |
| Higgsfield | `AGENTS.md` prohíbe el MCP en Society. Los proveedores de medios del producto se manejan por los adaptadores ya definidos. |

## Skills de Society con evidencia de uso

| Skill o grupo | Evidencia y cuándo usarla |
| --- | --- |
| `antialgorithm` | Se usó para contrastar alternativas y orientar el rediseño hacia una biblioteca de trabajo. Reservarla para decisiones creativas abiertas. |
| `design-taste-frontend` | Se usó para ritmo, imágenes y comprobación de desbordamiento en el rediseño. Para diseño integral y revisión visual. |
| `ui-anti-slop-codex` | Contrato visual y controles del rediseño. Para cambios de interfaz que requieran contrastar el resultado con el diseño. |
| `impeccable` | Revisión del render y detector estático. El repo tiene un hook de Codex configurado. Seleccionar la tarea concreta y la zona afectada. |
| `ui-ux-pro-max` | Orden, densidad, foco y móvil. Consultar el aspecto que falta con una búsqueda específica. |
| `banner-design`, `brand`, `design`, `design-system`, `slides`, `ui-styling` | Versionadas en `.agents/skills`. Su uso en el rediseño revisado carece de evidencia directa. |
| Skills de reels | El índice contiene 17. `direccion-reel` y `analisis-por-tramo` figuran aprobadas, cuatro pendientes tras medir y once pendientes de medición. La carga en la vía web real requiere verificación específica. `analisis-por-tramo` pasó de 9 a 10 en un único par de prueba. Estas skills son del producto y se consultan al desarrollar ese flujo. |

Evidencia en [revisión visual](estudio-redesign/README.md#revisión-y-comprobaciones), [skills fijadas](../skills-lock.json), [catálogo de reels](../recursos/reel/skills/indice.json) y [auditoría de skills de vídeo](reel/construccion/skills/README.md). Playwright, Chrome y Axe aparecen en la verificación visual como herramientas.

## Skills que merece la pena usar a diario

| Cuándo | Skill y criterio de uso |
| --- | --- |
| Delegar o retomar con poco contexto | [Encargos con evidencia](../.agents/skills/encargos-con-evidencia/SKILL.md), incluida en Dirección. Pasa rutas, contrato y prueba pequeña en cada asignación. |
| Fallo que aún carece de causa | `systematic-debugging` de Superpowers. Reproduce el fallo y compara con la base antes de tocar código. |
| Cierre con evidencia | `verification-before-completion` de Superpowers. Declara qué comandos se ejecutaron y sus resultados reales. |
| Comprobar interfaz de punta a punta | [`playwright-cli` de Microsoft](https://playwright.dev/agent-cli/skills). Usa snapshots acotados, selectores y capturas justo donde importan. |
| Revisar rendimiento o composición React | [`vercel-react-best-practices`](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices). Selecciona la regla que encaja con el diff. |
| Investigar una decisión o revisar un diff | `Research Desk` y `Code Review Partner` son referencias del [Marketplace de OpenBot](https://openbot.run/marketplace). Ya hay perfiles de Investigación y Revisión con contexto de Society. |

Carga la skill específica cuando aparezca su tarea. Para trabajo rutinario, entrega un recorte del diff, una sección del estado o un fixture. En OpenBot, mira **Usage** y separa los tokens nuevos de las lecturas de caché. Compara dos encargos semejantes con la misma prueba de aceptación antes de atribuir ahorro a un modelo o una skill. [Notas de uso y caché de OpenBot](https://openbot.run/changelog)

## Aprendizaje y control

Registra una corrección repetida con la fase, el resultado que motivó el cambio y su prueba. Dirección propone la regla y su alcance. Una preferencia de trabajo puede quedar en la memoria del agente. Una regla compartida del proyecto se confirma y versiona en `AGENTS.md` o el documento responsable. Una técnica repetible se prueba en un caso previo antes de promoverla a skill. Usa las rutinas después de observar que hay un encargo repetible con una señal de entrada y un resultado comprobable.
