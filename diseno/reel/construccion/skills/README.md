# Fase 3b · Auditoría de skills: resumen

**Estado (28/11/2026): fase 3b cerrada.**
- Pasos 1 y 2 (copia fijada en `vendor/skills/<id>@<commit>/`, lectura y ficha) hechos el 27/11.
- El 28/11 se verificaron las citas de las 35 fichas incorporadas o parciales contra el original. Cada ficha lleva su sección «Verificación 28/11/2026». Las 10 descartadas no se reverificaron.
- Pasos 3 y 4 cerrados el 28/11: 16 skills internas reescritas en `recursos/reel/skills/` y bloque 1 medido. El resultado está en la sección [Cierre](#cierre-de-la-fase-3b-28112026).

Investigación y reescritura las hicieron subagentes Haiku. El hilo principal revisó las skills del bloque 1 y corrigió `contrato-de-plano` y `conceptos-y-escaleta` antes de medirlas. La guía común está en [GUIA-REESCRITURA.md](GUIA-REESCRITURA.md).

La tabla siguiente es la auditoría de cada fuente externa. Lo que de verdad se carga son las skills internas de la sección de cierre.

Leyenda de decisión: **incorporar** (candidata a reescritura casi completa), **parcial** (solo las piezas que indica la ficha), **descartar** (no se carga; a lo sumo ideas para una reescritura independiente).

| Skill | Agente(s) | Decisión | Qué aporta | Licencia | Versión |
|---|---|---|---|---|---|
| [director-reels](director-reels.md) | Director, estratega, dir. foto, dir. movimiento, crítico, Productor | parcial | Contratos de tramo, puertas, límite de reparaciones, validadores y schema | Sin licencia (propia de Society) | ffdc9c2 |
| [directoria](directoria.md) | Dir. foto, dir. movimiento, documentalista, crítico, operador | parcial | Regla cero, continuidad y física, «preserve texture», precedencia de medidas | MIT + CC BY 4.0 declaradas (atribución pendiente) | ffdc9c2 |
| [reverse-any-video](reverse-any-video.md) | Analista de referencias | parcial | Detector de cortes de toma; fotogramas consecutivos en cada corte | Apache-2.0 | 3e77cf2 |
| [hyperframes](hyperframes.md) | Motion designer | parcial | Composición determinista, zonas de subtítulos | Apache-2.0 | 3e77cf2 |
| [hyperframes-cli](hyperframes-cli.md) | Motion designer, crítico, Productor | parcial | `check` como puerta, validación con ffprobe | Apache-2.0 | 3e77cf2 |
| [hyperframes-registry](hyperframes-registry.md) | Motion designer | parcial | Nombres de transiciones, reglas de integración | Apache-2.0 | 3e77cf2 |
| [media-use](media-use.md) | Sonido, motion designer, montador | parcial | Ducking, loudness, corte por transcripción | Apache-2.0 (activos aparte) | 3e77cf2 |
| [style-sampling](style-sampling.md) | — | descartar | Plantillas remotas y motores ajenos | Apache-2.0 | 3e77cf2 |
| [gl-transitions](gl-transitions.md) | Motion designer | incorporar | 10 transiciones candidatas para el `CatalogoDeEfectos` | MIT (2 ficheros BSD) | e7afea9 |
| [website-to-hyperframes](website-to-hyperframes.md) | Documentalista | parcial | Captura web y `DESIGN.md` (solo análisis) | Apache-2.0 declarada, sin LICENSE | 981b02c |
| [video-editing-router](video-editing-router.md) | Montador | parcial | Higiene: no sobrescribir, sondear, borrador | MIT | 981466b |
| [video-planning](video-planning.md) | Estratega | parcial | Duración de plano, cadencia, frames | MIT | 981466b |
| [ffmpeg-essentials](ffmpeg-essentials.md) | Montador, sonido, Productor | parcial | Tabla de problemas y CRF como reglas | MIT | 981466b |
| [platform-export](platform-export.md) | Productor, montador | parcial | Perfil de Reels como parámetros | MIT | 981466b |
| [thumbnails](thumbnails.md) | Analista, montador, críticos | parcial | Hoja de contacto, elección de fotograma | MIT | 981466b |
| [video-qa](video-qa.md) | Productor, crítico de fidelidad | incorporar | Criterios 1–9 a código (FFprobe y Zod) | MIT | 981466b |
| [captions-subtitles](captions-subtitles.md) | Sonido, editor de voz, crítico editorial | parcial | Guion como fuente, legibilidad de los subtítulos | MIT | 981466b |
| [voiceover-tts](voiceover-tts.md) | Sonido | parcial | Guion para TTS, 140–160 wpm, un fichero por escena | MIT | 981466b |
| [audio-mixing](audio-mixing.md) | Sonido | incorporar | Objetivos de loudness, dos pasadas, ducking | MIT | 981466b |
| [vertical-shorts](vertical-shorts.md) | Estratega, dir. foto, crítico editorial | parcial | Safe zones 9:16 (150/380/120 px), gancho de 0–3 s | MIT | 981466b |
| [motion-design-craft](motion-design-craft.md) | Motion designer, crítico editorial | parcial | Duraciones a 25 fps, tiempo de lectura | MIT | 981466b |
| [reel-editing-skills-create-reel-editing-brief](reel-editing-skills-create-reel-editing-brief.md) | Estratega | parcial | Modos visuales y campos por beat | MIT | e45a9fc |
| [reel-editing-skills-grill-me-reel-edit](reel-editing-skills-grill-me-reel-edit.md) | Estratega (parada humana) | parcial | Banco de preguntas, estados de decisión | MIT | e45a9fc |
| [reel-editing-skills-reel-asset-board](reel-editing-skills-reel-asset-board.md) | Productor | incorporar | Procedencia de activos y aprobación antes de usarlos | MIT | e45a9fc |
| [reel-editing-skills-do-a-rough-cut](reel-editing-skills-do-a-rough-cut.md) | Montador, editor de voz | parcial | Orden por manifiesto, verificación del render | MIT | e45a9fc |
| [reel-editing-skills-do-a-fair-cut](reel-editing-skills-do-a-fair-cut.md) | Editor de voz, montador | parcial | Comprobación de silencio máximo de 0,15 s | MIT | e45a9fc |
| [reel-editing-skills-instagram-reel-editor](reel-editing-skills-instagram-reel-editor.md) | Montador, motion designer | parcial | Checklist de entrega, audio y B-roll | MIT | e45a9fc |
| [video-agent-skill-reel-editor](video-agent-skill-reel-editor.md) | Estratega, montador, editor de voz, sonido | parcial | Variantes de gancho sobre el mismo bruto | Apache-2.0 | 6ccc8f2 |
| [motionboard](motionboard.md) | Motion designer, dir. foto | parcial | Ancla de match cut, tipografía cinética | MIT (música CC BY 4.0) | f5b0ad3 |
| [product-launch-motion](product-launch-motion.md) | Motion designer, dir. movimiento, sonido | parcial | Muelles, motion blur, retícula de beats | MIT | edbfb10 |
| [motion-film-skill](motion-film-skill.md) | Director, dir. movimiento | parcial | Prueba de movimiento de 6–8 s y QC medido | MIT | b2dcf5c |
| [motion-design-skill](motion-design-skill.md) | Dir. foto, motion designer | parcial | Atención causal, sin rebotes, render determinista | MIT | 2610180 |
| [video-shotcraft](video-shotcraft.md) | Dir. foto, analista, dir. movimiento | parcial | 4 movimientos de cámara útiles para Magi 2, reglas R1 y R2 | Apache-2.0 | 85ad62d (original) |
| [vedit](vedit.md) | Montador, editor de voz | parcial | Formato `edl.json`, anclajes por palabra | MIT | 605a3a9 (original) |
| [pitch-video](pitch-video.md) | Productor (QC), montador | parcial | Audio a 48 kHz, QC, estado UNVERIFIED | MIT | 5c099f1 |
| [remotion-render](remotion-render.md) | Montador (exportación) | parcial | Solo como referencia de formato OTIO | Remotion propietaria | a3f4098 |
| [demo-video-creator](demo-video-creator.md) | — | descartar | Formato horizontal; no trae receta de yt-dlp | MIT | 7947a8b |
| [openkatana](openkatana.md) | Motion designer, montador, analista, estratega | parcial | Reglas de ritmo; 44 efectos candidatos (Chrome + FFmpeg) | Apache-2.0 | b9282bf |
| [video-editor-hcsum](video-editor-hcsum.md) | Montador, sonido | parcial | Versionado, fotogramas fijos, ASR, LUFS | ISC (package.json) | 297cda2 |
| [onetake](onetake.md) | — | descartar | Solo ideas: energía y ritmo | PolyForm NC 1.0.0 | 4e024be |
| [onetake-videogen](onetake-videogen.md) | — | descartar | Solo ideas: quietud, texto | MIT | f2e28d8 |
| [openmontage](openmontage.md) | — | descartar | Nada nuevo; motores y MCP ajenos | AGPL-3.0 | 2e003e6 |
| [ghost-editor](ghost-editor.md) | — | descartar | Solo ideas: cara, ritmo de reacción | MIT | d71bdb6 |
| [claude-code-video-toolkit](claude-code-video-toolkit.md) | — | descartar | Solo ideas: color por acto | MIT | 463f7be |
| [claude-video-editing-skill](claude-video-editing-skill.md) | — | descartar | Nada nuevo; MCP de terceros | MIT | 8441305 |

## Hallazgos que cambian el prompt de construcción

1. **`pitch-video` no comprueba manos.** Solo usa MediaPipe FaceLandmarker. La comprobación de dedos en los brutos de Magi (secciones 4 y 4.1) hay que diseñarla desde cero, por ejemplo con MediaPipe Hand Landmarker, como herramienta C.
2. **`demo-video-creator` no trae ninguna receta de yt-dlp.** `descargarReferencia` no puede apoyarse en esa skill.
3. **`ghost-editor` tiene LICENSE MIT.** El catálogo y la sección 4.1 lo daban por «sin licencia». Se sigue descartando, pero por su contenido.
4. **`website-to-hyperframes` es de HeyGen**, aunque se publica en el repositorio de plugins de OpenAI. Usa `npx hyperframes capture` sin versión fijada y un modelo Gemini que no está en nuestra política.
5. **`gl-transitions` no forma parte de HyperFrames.** Su repositorio es `gl-transitions/gl-transitions`. Falta comprobar que HyperFrames ejecute GLSL ES 1.00 con `getFromColor`/`getToColor`.
6. **Las skills propias (`director-reels`, `directoria`) dependen del MCP de Higgsfield y de Kling o Seedance.** Magi 2 no aparece en ellas. Hay que reescribirlas, no copiarlas.
7. **Perfiles en conflicto.** `platform-export` usa −14 LUFS y −1,5 dBTP; `video-qa`, −1 dBTP. Varias skills trabajan a 30 fps. Mandan nuestras reglas: −14 a −16 LUFS, ≤ −1 dBTP y 25 fps.
8. **`OpenKatana`** (añadida a petición del usuario) es un motor de edición local, inspirado en Katana de Higgsfield pero sin su código ni su MCP. Su runtime, su MCP y ComfyUI quedan fuera. Solo se reaprovechan reglas y efectos.

## Lecturas incompletas que quedan

Cada ficha lista sus archivos leídos. Quedan a medias:
- Los scripts grandes de `vedit` y `pitch-video`.
- `engines-3d.md` y las plantillas de `motion-film-skill`.
- El código de los ejemplos de `motion-design-skill`.
- Las recetas de `motionboard` distintas de match cut y tipografía cinética.
- `studio.py` y `web/` de OpenKatana.
- La LICENSE completa de `video-agent-skill`.
- Las citas de HyperFrames tomadas de resúmenes de subagentes.

Hay que completarlas antes de reescribir cualquier skill.

## Riesgo de carga accidental (resuelto el 28/11/2026)

`vendor/` está en `.gitignore`. Las carpetas `.claude` y `.agents` de los clones se renombraron a `_claude_desactivado` y `_agents_desactivado`, para que ni Claude Code ni Codex las carguen. Afectaba a hyperframes, openmontage, onetake-videogen, claude-code-video-toolkit, gl-transitions y pitch-video.

## Cierre de la fase 3b (28/11/2026)

### Skills internas y su estado en `recursos/reel/skills/indice.json`

| Bloque | Skill interna | Fuentes | Bytes | Estado en el índice | Medición |
|---|---|---|---|---|---|
| — | `director/direccion-reel` | Fase 5 (Codex), especificación interna | 1.990 | aprobada (sin cambios) | No es de la auditoría 3b; se conserva tal cual. |
| 1 | `reference_analyst/analisis-por-tramo` | reverse-any-video, thumbnails, openkatana, video-shotcraft | 3.669 | **aprobada** | Sin skill: 9/10 y 8 contradicciones. Con skill: **10/10 y 7 contradicciones**, coste similar (0,71 → 0,67 USD). |
| 1 | `strategist/conceptos-y-escaleta` | video-planning, vertical-shorts, create-reel-editing-brief, video-agent-skill | 4.298 | pendiente | 2/10 con y sin la skill (2 repeticiones): no mejora. |
| 1 | `strategist/interrogatorio-de-gancho` | grill-me-reel-edit, video-agent-skill | 3.594 | pendiente | 2/10 con y sin la skill (2 repeticiones): no mejora. |
| 1 | `photo_art_director/contrato-de-plano` | director-reels (limpiada), video-shotcraft | 4.889 | pendiente | 2/10 con y sin la skill (2 repeticiones); con la skill, timeout de Gemini en ambas ejecuciones y casi el doble de coste (0,40 → 0,77 USD): no mejora. |
| 1 | `photo_art_director/continuidad-y-realismo` | directoria (limpiada), director-reels, motion-design-skill | 4.524 | pendiente | 2/10 con y sin la skill (2 repeticiones): no mejora. |
| 2 | `productor/tablero-de-activos` | reel-asset-board | 3.144 | pendiente_medicion | El Productor es código y no recibe skills. Sus reglas se implementan en la Fase 9. |
| 2 | `productor/qc-de-entrega` | video-qa, platform-export, pitch-video | 2.597 | pendiente_medicion | Fase 8/9 (validador técnico). |
| 2 | `visual_fidelity/critica-de-fidelidad` | video-qa, pitch-video | 2.830 | pendiente_medicion | Fase 8. |
| 2 | `editorial_social/critica-editorial` | vertical-shorts, motion-design-craft, instagram-reel-editor | 3.371 | pendiente_medicion | Fase 8. |
| 2 | `motion_director/prompt-de-movimiento` | motion-film-skill, product-launch-motion, video-shotcraft, director-reels, directoria | 4.940 | pendiente_medicion | Fase 6. |
| 2 | `editor/montaje-por-capas` | video-editing-router, ffmpeg-essentials, rough-cut, instagram-reel-editor, vedit, hcsum, remotion (formato), openkatana | 4.984 | pendiente_medicion | Fase 7. `usoComercial` pendiente por hcsum (sin licencia) y Remotion. |
| 2 | `talking_head_editor/corte-por-palabra` | fair-cut, vedit, hcsum | 3.751 | pendiente_medicion | Ruta talking-head. `usoComercial` pendiente por hcsum. |
| 2 | `motion_designer/efectos-con-funcion` | hyperframes, -cli, -registry, gl-transitions, motion-design-craft, product-launch-motion, openkatana | 4.117 | pendiente_medicion | Fase 7. |
| 2 | `motion_designer/tipografia-cinetica` | motionboard, motion-design-craft | 3.082 | pendiente_medicion | Fase 7. |
| 2 | `sound/mezcla-y-sonoridad` | audio-mixing, media-use, pitch-video, product-launch-motion | 4.147 | pendiente_medicion | Fase 7/9. |
| 2 | `sound/voz-y-subtitulos` | voiceover-tts, captions-subtitles, vertical-shorts | 4.231 | pendiente_medicion | Fase 7/9. |

`pendiente` (bloque 1): se midió y no mejoró la métrica, así que no se activa. Se vuelve a medir cuando el pipeline de Dirección produzca planes válidos (ver abajo). `pendiente_medicion` (bloque 2): reescrita, pero todavía no existe el agente con el que medirla. Ninguno de los dos estados se entrega a un agente: el `SkillResolver` solo entrega `aprobada`.

Insumo para la Fase 7: [`recursos/reel/efectos-candidatos.json`](../../../../recursos/reel/efectos-candidatos.json). Son 57 candidatos (10 de gl-transitions y 47 de OpenKatana; se excluye `local_scramble_text`). Ningún agente lo carga. Los `porDefecto` de OpenKatana están en `null` y se rellenarán con valores seguros al poblar el `CatalogoDeEfectos`.

### Cómo se midió

- **Analista:** [`src/herramientas/medirSkillAnalista.ts`](../../../../src/herramientas/medirSkillAnalista.ts) prepara una vez la referencia del pin de cócteles (público, sin datos de cliente) y alterna sin y con la skill. Usa el mismo modelo (`gemini-4-hydrogen`) y la inyecta por la fábrica [`crearAnalistaDeReferenciasReel`](../../../../src/adaptadores/gemini/crearAnalistaDeReferenciasReel.ts), opción `skills`. Puntúa con la métrica de código [`puntuarAnalisisCocteles`](../../../../src/dominio/reel/metricaAnalisisReferencia.ts), que tiene su test: el análisis bueno da 10 y el error documentado del piloto suspende. Cuenta también las contradicciones del cotejo con la hoja desplazada. Se pidieron 2 repeticiones y se completó 1 (sin y con), porque la segunda se detuvo para cerrar la fase. Con n = 1 la mejora es indicativa, no concluyente.
- **Dirección (prueba controlada):** [`src/herramientas/medirSkillDireccion.ts`](../../../../src/herramientas/medirSkillDireccion.ts) usa el pipeline real de la Fase 5 (`proponerConceptos` → `planificar` → `compilarDireccion`). La línea base es `direccion-reel`. La skill candidata se inyecta como skill del director a través de un `SkillResolver` temporal. Usa Hydrogen en modo económico, el análisis de cócteles y un inventario sintético, y simula la elección del primer concepto. Puntúa de 0 a 10: conceptos válidos (2), plan válido (3), tramo 2 en vídeo, riesgo en el tramo difícil, rótulos medidos, máscara en el texto al paso y prohibiciones de movimiento (1 cada uno).
- Los resultados detallados están en [`mediciones/`](mediciones/).
- Gasto aproximado de Gemini en las mediciones: unos 9 USD, contando los intentos fallidos.

### Incidencias para la Fase 5 (Dirección) y la Fase 4 (Analista)

1. **Límites de tokens demasiado bajos.** El `ClienteGemini` calcula `maxOutputTokens = budget.maxTokens − entrada`, y Hydrogen gasta además tokens de razonamiento.
   - `directorCreativo` fija 3.000 tokens en conceptos y 8.000 en escaleta. Con el análisis real de cócteles la entrada ya ocupa unos 9.400 tokens, así que la línea base ni siquiera se ejecuta.
   - El analista usa 12.000 tokens por encargo y la salida se corta (`fin: MAX_TOKENS`).
   - Para medir se subió el límite por igual en las dos condiciones: 40.000 en el analista y 48.000 en dirección.
2. **`planificar` no produce un plan válido con el análisis real**, con skill y sin ella. Los motivos son «el rótulo … al paso de un sujeto necesita capas y máscara en cada plano», «el plano … usa un activo ausente del brief y la referencia», JSON truncado y un timeout. Mientras el plan no valide, la métrica de Dirección se queda en 2/10 y no puede distinguir skills. Las skills del bloque 1 de Dirección se volverán a medir cuando esto se corrija.
3. **`directorCreativo` solo pide skills del rol `director`.** Las de `strategist` y `photo_art_director` no le llegan aunque se aprueben. Si la Fase 5 integra esos papeles en el Director, hay que decidir si las resuelve también.
4. **El contrato no tiene campo para la parada del gancho.** `DecisionDelDirector.peticionesAlProductor` solo admite `tipo: 'gasto'`, así que la parada que propone `interrogatorio-de-gancho` no tiene dónde registrarse.

### Confirmación de Dirección tras la refactorización

La ejecución de confirmación usa el análisis histórico de cócteles y el inventario sintético. Hydrogen ejecuta conceptos, escaleta y contratos con los perfiles de producción. La candidata pasa por el resolver con su rol y encargo del índice en modo de investigación. El modo `--confirmar` ejecuta una vez la condición con la skill, imprime el coste y el desglose, y conserva los JSON de mediciones anteriores.

```sh
GEMINI_FACTURACION=si GEMINI_TOPE_USD_REEL=1.50 npx tsx --env-file-if-exists=.env src/herramientas/medirSkillDireccion.ts photo_art_director/contrato-de-plano --confirmar
```

### Test de skills

[`test/reel-skills-internas.test.ts`](../../../../test/reel-skills-internas.test.ts), con el linter [`src/dominio/reel/lintSkillInterna.ts`](../../../../src/dominio/reel/lintSkillInterna.ts). Comprueba que ningún `SKILL.md` de `recursos/reel/skills/` mencione:
- MCP;
- generadores distintos de Nano Banana Pro y Magi 2 (Kling, Seedance, ComfyUI, Veo, Sora, Runway, Wan, Hailuo, Pika, Luma, Flux, Midjourney, DALL·E, Stable Diffusion, gpt-image, Soul, `nano_banana_2`);
- bloques de shell o líneas de comando.

Además verifica:
- que la cabecera y la ruta coincidan;
- el tamaño máximo de 5.000 bytes;
- que las herramientas citadas estén registradas y permitidas al rol;
- el SHA-256 de cada entrada del índice;
- que nada que no esté `aprobada` se entregue.

## Investigación de herramientas externas (29/11/2026)

Las nueve fuentes se cotejaron con las fichas existentes y con la documentación del sistema de reels. Los aportes son candidatos para una revisión posterior. La evaluación toma como base los contratos TypeScript y Zod del proyecto, Magi 2 API para vídeo, Nano Banana Pro vía Gemini API para imágenes y herramientas registradas con parámetros validados.

### Edición de un reel con IA (Notion)

**Primera revisión.** Es un caso práctico de Shaan Johari sobre su propio reel de una persona a cámara. Documenta el montaje con Claude Code y Remotion, el cambio de fondo con Beeble, el recorte por fotograma con BiRefNet, la transcripción con Whisper y la limpieza de voz con Adobe Podcast. La fuente es el artículo y sus bloques públicos. [Artículo de Shaan Johari](https://ruby-cotija-fb5.notion.site/How-I-edited-my-captions-reel-with-AI-40b28691eca381a3ad10cbc917160c2d)

- **Aporte y ubicación.** «3. The timing» contrasta el inicio de la palabra transcrita con la forma de onda. Es una comprobación candidata para voz y subtítulos. «2. The cut-out» y «4. The layers» muestran la pila fondo → texto posterior → sujeto recortado → subtítulos delanteros. Permite evaluar si conviene admitir rótulos por delante y por detrás del sujeto en el mismo plano, reutilizando `MascaraDelSujeto` y el montador existente. «6. The notes» documenta un storyboard de una imagen por línea y notas humanas sobre fotogramas concretos de cada versión. [Timing](https://ruby-cotija-fb5.notion.site/How-I-edited-my-captions-reel-with-AI-40b28691eca381a3ad10cbc917160c2d#9b032cdf9adf4ede892036dce931bec1) · [Capas](https://ruby-cotija-fb5.notion.site/How-I-edited-my-captions-reel-with-AI-40b28691eca381a3ad10cbc917160c2d#d4dd3e2a1ffa49fa8ae69d43243ae2c4) · [Revisión](https://ruby-cotija-fb5.notion.site/How-I-edited-my-captions-reel-with-AI-40b28691eca381a3ad10cbc917160c2d#528039be1602429eac446bd2662929ac) · [Montador actual](../../../../src/adaptadores/video/MontadorFFmpeg.ts)

### OpenMotion

**Primera revisión.** Estudio de vídeo que analiza una referencia, reconstruye planos y transiciones como una composición HTML editable, aplica un kit de marca y exporta MP4. Usa HyperFrames y admite agentes y proveedores externos. Se revisó el commit `05a2873`. El código principal usa Apache-2.0 y los recursos de terceros conservan sus licencias. [README y flujo de recreación](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/README.REVERSE-ENGINEERING.md#from-a-reference-to-an-editable-project) · [Licencia](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/LICENSE)

- **Aporte y ubicación.** `docs/motion-md.md` distingue lo observado, lo inferido y los cambios editoriales deliberados. Su apartado «Presenter-led editing» documenta el mapa de tiempo origen/destino para resincronizar subtítulos tras un recorte. `examples/reference-reveal/MOTION.md` muestra una ficha legible de intención, marca y tiempos que podría derivarse de `TimelineManifest` y del perfil de marca existente. [Formato Motion.md](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/docs/motion-md.md#L95-L109) · [Mapa de edición](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/docs/motion-md.md#L161-L191) · [Ejemplo](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/examples/reference-reveal/MOTION.md)
- **Revisión del montaje.** `shared/review-comments.ts:ReviewAnchor` y `review-comments.ts:reviewComments` documentan notas ancladas a tiempo o elemento con revisión de origen e idempotencia. Es una referencia para vincular las incidencias del reel a la versión que vio el revisor. La skill principal `skills/openmotion/SKILL.md` dirige al MCP de OpenMotion. [Anclas](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/shared/review-comments.ts#L31-L51) · [Persistencia](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/review-comments.ts#L61-L101) · [Skill principal](https://github.com/nexu-io/openmotion/blob/05a28737dc8e12da3909219b81eda812c99a112e/skills/openmotion/SKILL.md) · [Incidencias del reel](../../../../src/dominio/reel/criticaComparada.ts)

### Visual Style Builder

**Primera revisión.** Analizador local de vídeos cortos que admite un archivo o un enlace social. Mide montaje, B-roll, encuadre, texto, movimiento y color, muestra el desglose por capas y permite reunir observaciones de varios vídeos en guías y JSON. Se revisó el commit `675d853`, con licencia MIT. [README](https://github.com/KallawayContent/visual-style-builder/blob/675d853174dd04028b81605ab324c2f14e8bcbbb/README.md#how-it-works) · [Licencia](https://github.com/KallawayContent/visual-style-builder/blob/675d853174dd04028b81605ab324c2f14e8bcbbb/LICENSE)

- **Aporte y ubicación.** `analyzer/analyze.py:hist` y `peaks` detectan cambios por región, y `spoken_near` contrasta texto visible con voz. El bloque `PACE` de `analyzer/style_deep.py` mide cortes en los primeros tres segundos y duración mediana de plano. Son señales candidatas para el analizador temporal existente. Los tramos 2 y 3 de cócteles permiten comprobar si ayudan a conservar los cortes por banda. `app/src/studio/model.ts:Saved/guideJSON` conserva la referencia de origen de cada rasgo elegido. Ese patrón sirve para que cada hallazgo del expediente apunte a su evidencia. [Detección de cortes](https://github.com/KallawayContent/visual-style-builder/blob/675d853174dd04028b81605ab324c2f14e8bcbbb/analyzer/analyze.py#L62-L102) · [Texto y voz](https://github.com/KallawayContent/visual-style-builder/blob/675d853174dd04028b81605ab324c2f14e8bcbbb/analyzer/analyze.py#L373-L390) · [Ritmo](https://github.com/KallawayContent/visual-style-builder/blob/675d853174dd04028b81605ab324c2f14e8bcbbb/analyzer/style_deep.py#L148-L175) · [Exportación](https://github.com/KallawayContent/visual-style-builder/blob/675d853174dd04028b81605ab324c2f14e8bcbbb/app/src/studio/model.ts#L39-L79) · [Analizador temporal](../../../../src/adaptadores/video/AnalizadorTemporalFFmpeg.ts) · [Tramos del piloto](../../piloto-cocteles/README.md#los-tramos-segundo-y-tercero-se-analizaron-mal)

### Openverse

**Mencionado previamente como proveedor. Primera revisión del repositorio.** Buscador y catálogo de imágenes y audio con licencias abiertas o del dominio público. El monorepo incluye interfaz, API de búsqueda e ingestión de catálogos. Se revisó el commit `a61b189`, con licencia MIT para el código. Los derechos y la atribución se comprueban por activo en su fuente original. [Menciones anteriores](media-use.md) · [Repositorio](https://github.com/WordPress/openverse/tree/a61b189262cbdb1b1eec81aefc0d2fe4270b88dd) · [Condiciones del catálogo](https://docs.openverse.org/terms_of_service#3-content-and-data-available-in-the-catalog)

- **Aporte y ubicación.** `frontend/shared/types/media.ts:Media` registra la página original, el autor, el proveedor y la licencia con versión y URL. `frontend/shared/utils/attribution-html.ts:getAttribution` construye el crédito. Ambos sirven como referencia para concretar la evidencia de derechos del tablero de activos, donde cada incorporación exige procedencia documentada y aprobación humana. La utilidad inmediata es el modelo de metadatos para referencias y materiales ya autorizados. [Campos de procedencia](https://github.com/WordPress/openverse/blob/a61b189262cbdb1b1eec81aefc0d2fe4270b88dd/frontend/shared/types/media.ts#L24-L94) · [Atribución](https://github.com/WordPress/openverse/blob/a61b189262cbdb1b1eec81aefc0d2fe4270b88dd/frontend/shared/utils/attribution-html.ts#L186-L225) · [Tablero de activos](../../../../recursos/reel/skills/productor/tablero-de-activos/SKILL.md)

### Gump

**Primera revisión.** Servicio comercial de Mountains Studio LLC para descubrir vídeos virales de TikTok e Instagram Reels, adaptar guiones y editar material grabado. Super Search permite buscar por descripción y usar un perfil o producto como contexto. Sirve para observar piezas de un nicho o localizar ejemplos de un perfil. La documentación pública consultada cubre el descubrimiento de contenido. [Super Search y Library](https://gump.io/super-search) · [Funciones del producto](https://gump.io/)

- **Aporte y ubicación.** En `/super-search`, «Library» y «Find variations» sirven de referencia para una ficha manual con URL, fecha de observación, nicho, gancho y formato. La referencia seleccionada pasaría al analista de reels. «Viral formats», en la portada, muestra patrones para inspirar una escaleta propia. Los términos limitan los análisis y las plantillas al uso dentro del servicio. El repositorio del servicio no se pudo verificar públicamente. [Biblioteca y variaciones](https://gump.io/super-search) · [Formatos](https://gump.io/) · [Términos §§ 5–8](https://gump.io/legal/terms) · [Analista existente](../../../../src/aplicacion/reel/analistaDeReferencias.ts)

### MotionClone

**Primera revisión.** Aplicación local para Windows y estudio web en acceso temprano. Usa Codex para reconstruir de forma aproximada tipografía, formas y animación de un vídeo como un proyecto HyperFrames editable. Exporta la reconstrucción y permite verla en paralelo con el original. El repositorio oficial `blixvip/MotionClone` devolvió HTTP 404. La revisión de código se apoya en el commit `34bb11c` preservado en un fork. La guía pública declara ausencia de licencia global. La revisión preservada incluye un `LICENSE` MIT añadido por el autor en `dd5d182`. El estado actual del repositorio oficial queda sin verificar. [Guía oficial](https://motionclone.lol/agents) · [Repositorio oficial](https://github.com/blixvip/MotionClone) · [Licencia en la revisión preservada](https://github.com/Aaqib-OSS/MotionClone/blob/34bb11c8c4161dfaa2e39a591f5e21628fa77867/LICENSE) · [Commit de licencia](https://github.com/Aaqib-OSS/MotionClone/commit/dd5d18299a7794c62e35563a75cdcd871399b53d)

- **Aporte y ubicación.** `app/scene_pipeline.py:intervals` y `sample_indices` dividen la referencia en escenas y seleccionan muestras por intervalo. `build` guarda el resultado intermedio y acota la corrección por escena. `app/rebuild_author.py:SceneProject` y `SceneRevision` localizan el alcance de una revisión, y `app/reconstruction.py:compare_frames` compara pares de fotogramas. Estos patrones sirven para contrastar evidencia por tramo y versionar efectos reconstruidos en `CatalogoDeEfectos`, con parámetros validados y revisión del par original–resultado. [Muestreo](https://github.com/Aaqib-OSS/MotionClone/blob/34bb11c8c4161dfaa2e39a591f5e21628fa77867/app/scene_pipeline.py#L41-L91) · [Reanudación y corrección](https://github.com/Aaqib-OSS/MotionClone/blob/34bb11c8c4161dfaa2e39a591f5e21628fa77867/app/scene_pipeline.py#L163-L249) · [Escenas y revisiones](https://github.com/Aaqib-OSS/MotionClone/blob/34bb11c8c4161dfaa2e39a591f5e21628fa77867/app/rebuild_author.py#L54-L87) · [Comparación de fotogramas](https://github.com/Aaqib-OSS/MotionClone/blob/34bb11c8c4161dfaa2e39a591f5e21628fa77867/app/reconstruction.py#L58) · [Catálogo de efectos](../../../../src/dominio/reel/catalogoDeEfectos.ts)

### Ghost Editor

**Ya investigado. Revisión actualizada.** Skill local de edición para Claude Code que convierte varias tomas de una persona hablando en un reel vertical. Incluye selección por frase, cortes por palabra, subtítulos, B-roll y 19 estilos. La ficha original revisó `d71bdb6` y corrigió la atribución de licencia. El commit `a775c8a` confirma MIT para el código y documenta por separado los derechos de la biblioteca de sonido. La ficha mantiene el descarte de la skill completa por su flujo de ejecución y el uso de un generador de B-roll ajeno a la política de producción. [Ficha existente](ghost-editor.md) · [Pipeline](https://github.com/kurbaitaev/ghost-editor/blob/a775c8a0717b2fa6be0ff510501360ffaea4b8a7/SKILL.md#L40-L65) · [Licencia](https://github.com/kurbaitaev/ghost-editor/blob/a775c8a0717b2fa6be0ff510501360ffaea4b8a7/LICENSE) · [Derechos del audio](https://github.com/kurbaitaev/ghost-editor/blob/a775c8a0717b2fa6be0ff510501360ffaea4b8a7/docs/THIRD_PARTY/audio.md#L1-L19)

- **Aporte y ubicación.** `scripts/face_track.py:main` aporta un ejemplo de mapa facial para detectar subtítulos que tapan la cara, una regla ya recogida en la pauta de corte por palabra. `scripts/qa.py:main` comprueba los SFX frente a la voz usando una pista aislada. `scripts/finals.py:render` exige una vista previa vigente salvo anulación explícita. Se puede aplicar el control de mezcla y asociar la aprobación a la huella del paquete que generó esa vista previa. La receta `recipes/step-deck/README.md` acota el recorte por máscara a los tramos con texto detrás de la persona. [Seguimiento facial](https://github.com/kurbaitaev/ghost-editor/blob/a775c8a0717b2fa6be0ff510501360ffaea4b8a7/scripts/face_track.py#L28-L64) · [Control de mezcla](https://github.com/kurbaitaev/ghost-editor/blob/a775c8a0717b2fa6be0ff510501360ffaea4b8a7/scripts/qa.py#L206-L230) · [Vista previa vigente](https://github.com/kurbaitaev/ghost-editor/blob/a775c8a0717b2fa6be0ff510501360ffaea4b8a7/scripts/finals.py#L210-L216) · [Corte por palabra](../../../../recursos/reel/skills/talking_head_editor/corte-por-palabra/SKILL.md) · [Huella del montaje](../../../../src/aplicacion/reel/montarReel.ts) · [Receta Step Deck](https://github.com/kurbaitaev/ghost-editor/blob/a775c8a0717b2fa6be0ff510501360ffaea4b8a7/recipes/step-deck/README.md#L18-L26)

### Explainer Video Skills

**Primera revisión.** Paquete MIT de cinco skills de iArt para guion, storyboard y montaje de explicativos narrados, resúmenes personalizados, diagramas, pizarra e isometría. Para UGC interesa el flujo de un mensaje explicado con voz y escenas. Se revisó el commit `3c13a1b`. [Descripción del paquete](https://github.com/iart-ai/explainer-video-skills/blob/3c13a1bc360c08503f24f9c9a99fda6d3d35de56/README.md) · [Licencia](https://github.com/iart-ai/explainer-video-skills/blob/3c13a1bc360c08503f24f9c9a99fda6d3d35de56/LICENSE)

- **Aporte y ubicación.** `skills/explainer-video/references/script-to-screen-workflow.md` asigna una intención visual a cada frase y ancla la transición a una palabra concreta en la cronología compartida de voz, cortes y subtítulos. `skills/explainer-video/SKILL.md` propone revisar una captura de cada escena con sus parámetros finales. Se puede evaluar una escaleta explicativa con esos anclajes, usando `TimelineManifest`, la pauta de subtítulos y la revisión existente. Para variantes personalizadas, `skills/wrapped-video/references/batch-pipeline.md` documenta identificadores estables, validación por fila y concurrencia limitada. [Guion y storyboard](https://github.com/iart-ai/explainer-video-skills/blob/3c13a1bc360c08503f24f9c9a99fda6d3d35de56/skills/explainer-video/references/script-to-screen-workflow.md#L39-L84) · [Revisión de escenas](https://github.com/iart-ai/explainer-video-skills/blob/3c13a1bc360c08503f24f9c9a99fda6d3d35de56/skills/explainer-video/SKILL.md#L141-L164) · [Variantes](https://github.com/iart-ai/explainer-video-skills/blob/3c13a1bc360c08503f24f9c9a99fda6d3d35de56/skills/wrapped-video/references/batch-pipeline.md#L101-L117) · [Contrato de cronología](../../../../src/dominio/reel/contratos/montaje.ts)

### Awesome Claude Video Skills

**Primera revisión del índice.** Es un directorio de herramientas de vídeo para agentes, con categorías, etiquetas de seguridad editoriales y una prueba comparativa. Varias herramientas que lista, como HyperFrames y OpenMontage, ya tienen ficha en esta auditoría. Se revisó el commit `f60a4a0`. La licencia CC0 1.0 cubre el catálogo propio y cada herramienta conserva la suya. [README](https://github.com/zhuyansen/awesome-claude-video-skills/blob/f60a4a00868f245d18d8d38f08c549b06e1d8376/README.md) · [Licencia](https://github.com/zhuyansen/awesome-claude-video-skills/blob/f60a4a00868f245d18d8d38f08c549b06e1d8376/LICENSE)

- **Aporte y ubicación.** `data/skills.json` permite cruzar repositorios y categorías con nuestras fichas para detectar duplicados y candidatos. `README.md` explica su comparación contra una línea base sin skill. La prueba publicada puntúa la entrega técnica en formato horizontal. Una prueba para reels puede reutilizar el diseño A/B local y medir también fidelidad visual, legibilidad y coste. La etiqueta del catálogo es una pista de búsqueda. La evaluación local se apoya en la revisión fijada del repositorio de cada candidata. [Índice JSON](https://github.com/zhuyansen/awesome-claude-video-skills/blob/f60a4a00868f245d18d8d38f08c549b06e1d8376/data/skills.json) · [Método de evaluación](https://github.com/zhuyansen/awesome-claude-video-skills/blob/f60a4a00868f245d18d8d38f08c549b06e1d8376/README.md#L65-L79) · [Mediciones de la fase 3b](#cómo-se-midió)
