# video-agent-skill-reel-editor
**Procedencia:** repo https://github.com/sunithvs/video-agent-skill; commit `6ccc8f2fdbd177a3306377e866c8724a512bffcb` (fecha de commit 2026-10-16); ruta `plugins/video-editor/skills/reel-editor/`. Archivos leídos: `SKILL.md`, `references/design.md`, `references/engine-api.md`, `references/stock.md` (445 líneas), `scripts/new_project.sh`, `assets/project/index.html`, `assets/project/edit.js`, `assets/project/package.json`, `assets/project/reel/engine.css`, `assets/project/reel/engine.js` (759 líneas), y todos los scripts de `assets/project/scripts/` (`assemble.py`, `capture.mjs`, `fetch_x.py`, `fonts.sh`, `frames.sh`, `kit.mjs`, `kit.py`, `mix_audio.py`, `prep.sh`, `probe.sh`, `render.mjs`, `render_variants.sh`, `stock.py`, `transcribe.py`, `verify.py`, `xmeml.py`), y `examples/artcraft/edit.js` y `examples/reel-with-claude/edit.js`. Los archivos grandes de código y referencia se leyeron por subagente de solo lectura, con resumen de ruta y símbolo. No leídos: `dist/reel-editor.skill` (paquete binario), `reel/fonts/*.woff2` (binarios) y textos OFL de fuentes; la skill hermana `youtube-editor` del mismo repo queda fuera de esta ficha. Licencia: `LICENSE` (raíz), Apache-2.0 (sha256 del LICENSE `c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4`; solo se leyeron las primeras 12 líneas, cabecera del texto Apache 2.0). sha256 de `SKILL.md`: `3c2972511d4e12e82a96ac2c1b0175e1fcfda0faccb10e8f7e285d34bebb7eb3`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Estratega (variantes de gancho sobre el mismo bruto), Montador (variantes, zonas seguras y render), Editor de voz (solo talking-head: subtítulos), Sonido (licencias y loudness). Contrato: variante = misma fuente con otro orden de segmentos; zonas seguras comprobadas por código.

## 1. Qué decisión o tarea de nuestro flujo mejora
Aporta la idea de **variantes sobre el mismo bruto**: cambiar el gancho recortando otro orden de los mismos tramos, sin regenerar. Ads Studio lo pide (PROMPT, sección 4.1: «Variantes de gancho sobre el mismo bruto»). También aporta zonas seguras de Instagram, reglas de subtítulos y un filtro de licencias de audio. Mejora la fase de montaje de ganchos y la comprobación de encuadre.

## 2. Qué contiene de valor
- `SKILL.md` § Variants: «Don't duplicate the edit. `variants({ v1: {}, v2: { segments: [[0, 5.8], [47.5, 53], [5.8, 47.45], [53, 57.1]] }, ... })` … re-cuts the same take: each segment is a stretch of source time, in output order…»
- `SKILL.md` § Variants: «Put every cut in a pause (speech runs in the outline), check stills just before and after each cut…»
- `references/design.md` § Variants: tipos de variante: «Offer first», «Cold open» (con «Make sure frame 0 already shows that beat's text»), «Short cut».
- `references/design.md` § Frame and safe zones: «top ~220px: header… bottom ~380px (y > 1540): username, caption, audio… right ~120px in the lower half (x > 960, y 1100-1750)».
- `references/design.md` § Pacing: «0-2s hook. Show it from frame 0.» y «Something changes every 2-4s.»
- `references/design.md` § Captions: «short chunks (2-6 words, 1.5-3s each)»; «Skip a caption when an on-screen card says the same sentence.»
- `SKILL.md` § Gotchas: «**Every style must be a function of t.** No CSS transitions or animations, no `setTimeout`, no state that depends on the previous frame…» Coincide con nuestro principio de determinismo.
- `SKILL.md` § Gotchas: «never rely on ffmpeg for text, the HTML draws it.» y «Motion blur needs 6 subframes» (180 grados de obturador).
- `SKILL.md` § Content honesty: «Don't invent numbers, features, quotes, prices or availability…»
- `references/stock.md` y `stock.py` (`lic_ok`): lista permitida de licencias cc0, pdm y by; excluye nc, nd y sampling+; by-sa solo si se activa.

## 3. Qué choca con nuestro sistema
- Otros motores de generación: no genera vídeo con IA. `stock.py` descarga de Pexels, Pixabay, Coverr, Wikimedia, NASA, Internet Archive, Openverse, Incompetech, ccMixter y Freesound. Fuentes de terceros, no de generación; se excluyen del expediente salvo licencia registrada.
- **MCP: choca.** `references/stock.md` cita Epidemic Sound «MCP server for subscribers». Excluido.
- Orquestador o estado propio: **choca**. La skill fija un orden de pasos (1 a 10) y guarda estado en `tmp/`, `out/`, `assets/credits.json`, `~/.cache/reel-tools`. Nuestro orden lo fija el Productor.
- Shell: **choca con fuerza**. `SKILL.md` § Workflow manda ejecutar `uv run scripts/…`, `node scripts/render.mjs …` y `bash scripts/…`. `new_project.sh` ejecuta `npm install`. `fonts.sh` descarga de Google Fonts con `curl`. `fetch_x.py` usa el endpoint no oficial `cdn.syndication.twimg.com` con un User-Agent de Chrome falsificado: **excluido** (términos y sin licencia). `capture.mjs` navega y captura webs de terceros: excluido para material de marca ajena.
- Horizontal, React o Claude Code: **choca**. Está pensada para Claude Code (`~/.claude/skills/reel-editor`, «Use this whenever the user drops a video into a folder…»), con la mascota Clawd de Claude Code en el motor (`engine.js` `clawd`) y en los ejemplos. Nada de esto entra en piezas de SOCIETY. `assemble.py` además recorta footage horizontal con `FOCUS_X`, lo cual sí es compatible si lo gestiona el código.
- Licencia: Apache-2.0, compatible para reutilizar con atribución y aviso. Pero los ejemplos usan imágenes de un tuit, iconos y capturas de terceros sin licencia documentada: no se copian.
- Instrucciones de gasto: no aparecen, aunque `stock.md` recomienda servicios de pago (Epidemic Sound, Storyblocks, Shutterstock, Artlist).
- `verify.py`: usa `eval()` sobre `r_frame_rate` de ffprobe (l. 35). No se copia.
- `assemble.py`: `avconvert` solo existe en macOS (hay fallback con zscale).

## 4. Qué se incorpora y cómo
- **Variantes:** el `TimelineManifest` admite una lista de tramos `[inicio, fin]` en orden de salida. Un gancho alternativo es otra lista sobre el mismo bruto. Validación C: cada corte cae en una pausa de voz y se revisan fotogramas antes y después.
- **Zonas seguras** (1080×1920): arriba 220 px, abajo 380 px (y > 1540), derecha 120 px en la mitad inferior. Herramienta C `comprobarZonasSeguras`, reutilizando las zonas que ya defina `ShotContract` si existen.
- **Subtítulos:** trozos de 2 a 6 palabras y 1,5 a 3 s, sin subtítulo cuando una tarjeta dice lo mismo. Herramienta C a partir de las palabras con tiempo de WhisperX/faster-whisper. Parámetro del `CatalogoDeEfectos`, no receta libre.
- **Determinismo:** regla de «todo estilo es función de t» para `Motion designer`, sin transiciones CSS ni `setTimeout`. Ya es el criterio de `CatalogoDeEfectos`.
- **Licencias:** filtro `lic_ok` (cc0, pdm, by) como validación del registro de licencias de música y SFX (`registrar la licencia de cada pista`, sección 4.1 del PROMPT).

## 5. Qué se descarta y por qué
- Scripts de descarga (`stock.py`, `fetch_x.py`, `capture.mjs`, `fonts.sh`): fuera de la ruta comercial o de los proveedores.
- Instrucciones de shell para el modelo: se reescriben como herramientas.
- `new_project.sh` y la estructura de carpetas: nuestro expediente.
- Ejemplos con mascota de Claude Code, tuits y marcas ajenas: no reutilizables.
- `verify.py` (`eval`) y `xmeml.py` (rutas absolutas): no se copian.

## 6. Cómo se comprobará que aporta
Fixture: Torre de Vega (tres ganchos sobre el mismo bruto). Métrica: número de cortes de variante fuera de una pausa de voz (objetivo 0); número de violaciones de zona segura en el máster (objetivo 0); número de ganchos que se pueden generar sin regenerar el bruto (objetivo: todos). Con y sin la regla de variantes.
Medición: pendiente.

**Decisión provisional:** parcial — variantes sobre el mismo bruto, zonas seguras, subtítulos y filtro de licencias; descartar scripts de descarga, shell del modelo y ejemplos de marca.

## Verificación 28/11/2026
- Lectura completa, por subagentes de solo lectura, de todo lo que la ficha marcaba como resumen: `LICENSE`, `SKILL.md`, `references/design.md`, `references/engine-api.md`, `references/stock.md`, `scripts/new_project.sh`, `assets/project/scripts/stock.py`, `verify.py`, `assemble.py`, `fetch_x.py`, `fonts.sh`, y además `assets/project/reel/engine.js`, `engine.css`, `index.html`, `edit.js`, `package.json`, `scripts/kit.mjs`, `kit.py`, `render.mjs`, `capture.mjs`, `mix_audio.py`, `transcribe.py`, `xmeml.py`, `prep.sh`, `probe.sh`, `frames.sh`, `render_variants.sh`, y los dos `examples/*/edit.js`. No se leyeron `dist/`, los `.woff2` ni los textos OFL.
- Licencia: `LICENSE` es Apache-2.0 completo (201 líneas). El campo de titular es el marcador sin rellenar `[name of copyright owner]` (línea 189). La atribución va a la procedencia de esta ficha, no al texto de licencia. La nota anterior de «12 líneas» queda superada.
- Citas: 24 verificadas con `grep -n -F` o `-i` (`SKILL.md:35, :47, :90, :105 a :110, :136, :137, :151, :159 a :160`; `references/design.md:16 a :18, :38, :39, :57, :60, :104, :107, :110`; `references/stock.md:34, :35, :36, :37`; `scripts/stock.py:98, :100, :127`; `verify.py:35`; `assemble.py:55 a :61, :79`; `fetch_x.py:17, :30`; `new_project.sh:20`; `fonts.sh:11`).
- Corregidas: 2. «make sure frame 0 already shows…» pasa a «Make sure frame 0 already shows that beat's text» (`references/design.md:108`, mayúscula). «con servidor MCP para suscriptores» era traducción entre comillas; la cita literal es «MCP server for subscribers» (`references/stock.md:34`).
- Retiradas: 0.
- Procesos y red confirmados en los scripts: `render.mjs` y `kit.py` ejecutan `uv run`, `capture.mjs` navega a URLs arbitrarias (`:42`, `:74`), `transcribe.py` descarga modelos (`:26`, `:33 a :36`), `package.json:6` usa playwright «latest». Sin MCP ni motores de generación en los 18 ficheros del segundo lote. Refuerza las exclusiones de esta ficha, no cambia la decisión.
- Decisión: sin cambio (parcial).
