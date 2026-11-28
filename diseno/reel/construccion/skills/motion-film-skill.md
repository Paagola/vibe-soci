# motion-film-skill
**Procedencia:** repo https://github.com/Iziedking/motion-film-skill · commit b2dcf5c (2026-11-18) · ruta `vendor/skills/motion-film-skill@b2dcf5c/skills/motion-film/`.
Archivos leídos completos: `skills/motion-film/SKILL.md`; 16 de las 17 referencias de `references/` (`process`, `motion-grammar`, `generative`, `qc-checklist`, `product-demo`, `formats`, `cinematography`, `legal-provenance`, `reference-study`, `sound-design`, `engines-2d`, `finishing`, `delivery`, `live-action-edit`, `style-atlas`, `toolchain`). `LICENSE` (cabecera).
Completadas en la verificación del 28/11/2026: `references/engines-3d.md`; `templates/` completo; `bin/install.js`; `README.md`; `examples/prompts.md`. Ver «Verificación 28/11/2026».
**Licencia:** MIT (archivo `LICENSE`, «Copyright (c) 2026 Israel Dominic»). Las licencias de las herramientas que la skill recomienda (Remotion, Blender, Manim, etc.) no están cubiertas.
**sha256 SKILL.md:** fe775f4952d6d4b39409a3449fc5c94158cc2f8aecd03857bbf881842f0f5b9f
**Fecha de revisión:** 27/11/2026 · **revisado por:** subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Director (proceso: puertas de aprobación; la matriz lo lista como «proceso»), Director de movimiento (prueba de movimiento corta antes de la pieza). Contrato: `qc.json` y prueba de 6–8 s aprobada antes de gastar.

## 1. Qué decisión o tarea de nuestro flujo mejora
Introduce una prueba de movimiento corta (6–8 s) antes de construir la pieza completa, y una comprobación de calidad medida (`qc.json`) que el Productor puede ejecutar sin modelo. Mejora la decisión de cuándo gastar en Nano o Magi.

## 2. Qué contiene de valor
- `SKILL.md` § Non-negotiables 1: «Approval gates … then a 6 to 8 second motion study at final finish, then the full build. Never render the full film before the study is approved.» Puerta de estudio de movimiento antes del render completo.
- `SKILL.md` § Non-negotiables 5: «Every shot has a source type and a licence … Each asset gets a row in `provenance.json` … No row, no place in the film.» Coincide con el expediente de activos.
- `SKILL.md` § Non-negotiables 8: «Render frames, then encode; never render straight to a video file.» Render determinista por fotograma.
- `SKILL.md` § Non-negotiables 10: «After every material statement, hold about 0.3 s per word and never under 1.2 s.»
- `SKILL.md` § Non-negotiables 11: «Measure, then look. Deliver `qc.json`, `audio-qc.txt`, contact sheet and transition strips.»
- `references/qc-checklist.md` § Measured: «Colour tags present: primaries, transfer and matrix are bt709, range is limited» y «No black frames and no frozen runs that are not intended holds (`blackdetect`, `freezedetect`)», con el comando `blackdetect=d=0.1:pix_th=0.02,freezedetect=n=0.001:d=1.5`. Comprobación medida con FFmpeg.
- `references/qc-checklist.md` § Measured: «Integrated loudness within 1 LU of the target … true peak at or under the limit.»
- `references/qc-checklist.md` § Looked at: picture: «Every line of text is spelled correctly, readable on a phone at the size shown, and held long enough.» y «Transition strips (8 fps across 2 s) for every transition».
- `references/motion-grammar.md` § Timing (30 fps), filas de la tabla: «Element entrance (card, label, row) | 12 to 20 | 0.4 to 0.7 | ease-out quint»; «Element exit | 9 to 15 | 0.3 to 0.5 | ease-in; about a quarter shorter than the entrance»; «Object transformation or morph | 27 to 48 | 0.9 to 1.6»; «Camera move | 36 to 90 | 1.2 to 3 | ease-in-out, never linear»; «Stagger between siblings | 2 to 4 | 0.06 to 0.12 | … the last item lands within 0.6 s».
- `references/generative.md` § The workflow: «Drop the first and last 6 to 10 frames, where morphing is most common» y «QC frame by frame … Reject and regenerate; do not try to hide a bad shot in the mix». Solo aplicable al flujo Nano→Magi como criterio de descarte de brutos.
- `references/qc-checklist.md` § Looked at: generated shots: «Hands, faces, teeth and eyes hold their shape» y «Objects keep their count, shape and position». Mismo criterio que la comprobación de salida de la matriz.

## 3. Qué choca con nuestro sistema
- **Otros motores:** Remotion, Blender, Manim, three.js, p5, D3, Lottie, shaders. Solo cabe Nano y Magi como generadores, y la composición en HyperFrames (R).
- **Generación con otros modelos:** `generative.md` propone elegir modelo «at run time» entre Seedance, Wan, Kling, Veo, Sora, Luma, Runway y otros, y consultar rankings públicos. Choca frontalmente con «Generación cerrada … solo por API: Nano Banana Pro y Magi 2».
- **MCP o conectores:** `generative.md` menciona «an authorised connector». No se detecta MCP en los archivos leídos, pero el término es ambiguo.
- **Orquestador o estado propio:** la secuencia de puertas (brief, estudio de referencia, direcciones, guion, estudio, build, sonido, acabado, entrega) es un flujo humano-agente de su propia cosecha. Solo sirven las puertas de aprobación como estados del Productor.
- **Shell libre:** `npm install && npx playwright install chromium`, `node render.cjs proof|study|render|qc`, `node templates/tools/doctor.cjs`, `node templates/finish/finish.cjs qc <file>`, `ffmpeg … blackdetect …`. Choca con la regla de shell. Habría que envolver `qc` como herramienta F con argumentos validados.
- **Horizontal:** «default 1920x1080, 30/1». Nuestro reel es 1080×1920 a 25 fps.
- **React, Claude Code, Codex:** `SKILL.md` § Choosing the engine for a shot menciona «a React team» (Remotion). Parte del flujo está pensado para una máquina de desarrollo con GPU (`doctor.cjs`, Blender), que no es nuestra situación.
- **Licencia:** MIT en la prosa y los scripts. Dependencias con licencias propias sin revisar.
- **Voz:** «A synthetic voice only with approval and a recorded licence». Coherente con nuestras reglas, pero la matriz usa ElevenLabs para voz y SFX; habría que registrar la licencia de cada voz.
- **Instrucciones que dejan gastar:** «Spend and accounts need a yes» (buena regla). No deja gastar al modelo, pero el texto deja la decisión de cuenta y gasto al usuario, no al Productor.

## 4. Qué se incorpora y cómo
- `references/delivery.md` § Safe zones: «clear the top 14%, the bottom 35% and 6% at each side» (vertical). Cita de la propia skill, coincide con la regla de zonas seguras que ya usamos.
- `references/cinematography.md` § Lenses: «85 to 135 mm | Compressed, flattering | Products and portraits; the default for a packshot». Objetivo por defecto para producto.
- `references/cinematography.md` § Camera moves: «A slow move (2 to 5% scale change over the shot) keeps a still frame alive.» y «One motivated move per shot.» Regla para el prompt de Magi: un movimiento por plano.
- `references/generative.md` § The workflow: keyframe first, punto 3: «Animate the keyframe with image-to-video. Use first-and-last-frame control to chain shots or to guarantee where a move ends.» Aplicable al flujo Nano→Magi (keyframe aprobado → vídeo). Coincide con nuestra regla de no animar un fotograma no aprobado.
- `references/product-demo.md` § Two ways to show an interface y § Redrawn interface: «Never invent a screen, a result or a number. A redrawn state that does not exist yet is labelled "Planned" or cut.» Regla de veracidad de producto, afín a nuestro expediente.
- `references/legal-provenance.md` § Stop and ask y § Generated content: «raw generated shots may be free for others to copy». Advierte que el material generado puede no tener protección; afecta a la decisión de marca.
- `references/engines-2d.md` § The frame contract: «No `Date.now()`, `performance.now()` or `requestAnimationFrame` deltas in drawing code.» y «Wait for `document.fonts.ready`». Mismo contrato que nuestras reglas de determinismo y de medir texto.
- `references/finishing.md` § Texture: «Grain is the cheapest way to unify … apply it once to the assembled film, never per shot.» Un solo grano para el máster, no por plano.
- `references/sound-design.md` § Loudness: tabla «Online video and social | -14 LUFS | -1 dBTP» y «Platforms that normalise turn loud files down and rarely turn quiet ones up». Confirma el objetivo −14 LUFS / −1 dBTP de la matriz.
- **Regla (Director):** puerta de «estudio de movimiento» de 6–8 s en el estado de la comanda antes de cualquier gasto de Magi; se aprueba y queda registrada.
- **Herramienta F (`controlSalida`):** `blackdetect` y `freezedetect` con argumentos validados. Parámetros: `blackdetect.d` 0,05–0,2 s (fuente 0,1 s), `pix_th` 0,01–0,05 (fuente 0,02); `freezedetect.n` 0,0005–0,002 (fuente 0,001), `freezedetect.d` 1,0–2,0 s (fuente 1,5 s). Salida en `qc.json`.
- **Herramienta F (`controlSonido`):** sonoridad integrada dentro de 1 LU del destino y pico verdadero bajo el límite (nuestro destino: −14 a −16 LUFS y ≤ −1 dBTP, según la matriz).
- **Checklist de revisión (Crítico de fidelidad):** ítems de texto legible en móvil, transiciones en tiras de 8 fps durante 2 s, sin fotogramas en blanco, y los de «generated shots» aplicados a los brutos Magi.
- **Tabla de timing (CatalogoDeEfectos)**, convertida a 25 fps (frames = round(s × 25)): entrada 0,4–0,7 s con `easeOutQuint`; salida 0,3–0,5 s, un cuarto más corta que la entrada; transformación 0,9–1,6 s; cámara 1,2–3 s, nunca lineal; escalonado 0,06–0,12 s, último elemento antes de 0,6 s.
- **Regla de lectura:** 0,3 s por palabra, mínimo 1,2 s tras asentarse (fuente de la skill; la matriz de motion-film ya la recoge).
- **Zona segura 9:16 (C/F):** `zonaSegura.superior` 14 %, `zonaSegura.inferior` 35 %, `zonaSegura.lateral` 6 % (fuente `delivery.md`; a confirmar en la plataforma en la fecha de entrega).
- **Movimiento de cámara en el `ShotContract` de Magi:** `camara.zoomLento` 2–5 % en todo el plano (fuente `cinematography.md`); un movimiento por plano.
- **Lente del ShotContract:** `lente.producto` 85–135 mm (fuente `cinematography.md`), usada como texto en el prompt de Magi.
- **Provenance (expediente):** cada activo con fila de procedencia; sin fila, no entra en el máster.

## 5. Qué se descarta y por qué
- Lista de modelos generativos y la elección «en tiempo de ejecución»: choca con la política de solo Nano y Magi.
- Motores 2D/3D y CLI (Remotion, Blender, Manim, three.js, Playwright, `doctor.cjs`): fuera de R y F.
- `bin/install.js` y las plantillas `templates/`: instalan herramientas en la máquina del usuario.
- Flujo de puertas humanas como estructura: el Productor es código.
- `formats.md` (estructuras de anuncio, lanzamiento y social) y `style-atlas.md` (familias de estilo): leídos; no se incorporan como reglas porque son estructuras de anuncio de 15–30 s y familias de estilo, no decisiones de nuestro flujo. Se toman solo como vocabulario para el brief.
- `references/live-action-edit.md`, `reference-study.md`, `legal-provenance.md` (salvo las reglas citadas arriba) y `toolchain.md`: leídos; sus herramientas (After Effects, Resolve, Houdini, Unreal, Cinema 4D, Nuke, MCP de DCC) quedan fuera de R y F.

## 6. Cómo se comprobará que aporta
- **Fixture:** piloto de cócteles; se prueba la puerta de estudio de 6–8 s en el tramo más difícil antes de gastar en Magi.
- **Métricas:** falsos positivos y negativos de `blackdetect`/`freezedetect` frente a una revisión manual de 10 cortes; coste de Magi evitado por brutos rechazados en el estudio; tiempo hasta la aprobación.
- Medición: pendiente.

**Decisión provisional:** parcial — puerta de estudio de movimiento, controles F medidos y tabla de timing; sin motores ni selección de modelos.

## Verificación 28/11/2026
**Archivos leídos completos:** `skills/motion-film/SKILL.md`; las 17 referencias de `references/` (incluida `engines-3d.md`); `examples/prompts.md`; `README.md`; `bin/install.js`; `LICENSE`; y `templates/` completo. Los archivos de código de `templates/` y `bin/install.js` los leyó un subagente de solo lectura, y solo se usan sus `ruta:símbolo` con las citas comprobadas abajo. `finish/finish.cjs` y `render.cjs` se contrastaron a mano.
**SHA-256 de SKILL.md:** `fe775f4952d6d4b39409a3449fc5c94158cc2f8aecd03857bbf881842f0f5b9f` (coincide con la cabecera).

**Citas verificadas** (`grep -n -F` sobre `vendor/skills/motion-film-skill@b2dcf5c/skills/motion-film/`):
- `SKILL.md:20` (puerta de estudio de 6 a 8 s; «Never render the full film before the study is approved.»), `SKILL.md:24`, `SKILL.md:27`, `SKILL.md:29`, `SKILL.md:30`, `SKILL.md:25`, `SKILL.md:28`, `SKILL.md:55` («a React team»).
- `references/qc-checklist.md:8`, `:11` (blackdetect/freezedetect), `:12` (LUFS), `:23`, `:24`, `:41`, `:43`.
- `references/generative.md:41`, `:42`, `:40` (keyframe, corregida), `:10` («an authorised connector»), `:5` y `:15` («at run time»).
- `references/motion-grammar.md:12` a `:16` (timing, corregida a filas literales).
- `references/delivery.md:36`, `references/cinematography.md:26` y `:44`, `references/product-demo.md:12`, `references/legal-provenance.md:47`, `references/engines-2d.md:16` y `:18`, `references/finishing.md:100`, `references/sound-design.md:73` y `:79`.
- `templates/finish/finish.cjs:134` (blackdetect/freezedetect con los parámetros citados) y `:142` (ebur128 con `peak=true`).

**Correcciones aplicadas:**
- Frases de timing de `motion-grammar.md`: no había cita literal con «…»; se reemplazan por las filas exactas de la tabla (`:12` a `:16`).
- Keyframe de `generative.md`: la cita del punto 3 se corrige a `:40` (sin negritas).
- Sección «The engine table» no existe en SKILL.md; es «Choosing the engine for a shot» (`:49`).

**Lectura de la parte pendiente:** `engines-3d.md` confirma Blender headless (`blender -b --factory-startup`, `-P`) y three.js como motores de otro flujo, fuera de R y F. Las plantillas usan `ffmpeg`, `ffprobe`, Node y Chromium por `playwright-core` (`render.cjs:33`). `capture/capture.cjs` y `capture/demo-capture.cjs` tocan red o `storageState` (sesión guardada), y `bin/install.js` copia la skill en el directorio del usuario. Todo ello queda en «Qué se descarta».

**Decisión provisional:** sin cambios; sigue «parcial». Lo nuevo confirma lo ya descartado (motores 3D, plantillas, instalador) y no añade ninguna herramienta que haya que registrar.
