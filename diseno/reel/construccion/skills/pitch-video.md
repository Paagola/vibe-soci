# pitch-video
**Procedencia:** repo `https://github.com/codeswithroh/pitch-video`, commit `5c099f14f2a8d88eaa537596664604d829ff7272` (short `5c099f1`), en `vendor/skills/pitch-video@5c099f1/`. Ruta de la skill **en la copia local**: `_agents_desactivado/skills/pitch-video/` (la ficha anterior decía `.agents/skills/pitch-video/`; esa ruta no existe en la copia. Los hashes sí coinciden con los de la copia de `_agents_desactivado/`).
- Archivos leídos completos en esta verificación: `_agents_desactivado/skills/pitch-video/SKILL.md` (134 líneas); `scripts/verify.py` (255); `scripts/check_take.py` (124); `scripts/common.py` (207); `scripts/prep.py` (215); `scripts/setup.sh` (34); `scripts/clean.py` (44); `references/house-style.md` (78); `docs/lessons.md` (50); `LICENSE`. Los 16 archivos restantes (`edit.py`, `cine.py`, `sfx.py`, `script_plan.py`, `compose_vertical.py`, `compose.py`, `words.py`, `retakes.py`, `rules.py`, `build_bg.py`, `draft_posts.py`, `render_anim.mjs`, `render_overlays.mjs`, `references/ideas.md`, `cinematic.md`, `scripts.md`) se leyeron completos mediante un subagente de solo lectura; su resumen se recoge en §3.
- Licencia: MIT (`LICENSE:1`, «Copyright (c) 2026 codeswithroh», `LICENSE:3`), SPDX `MIT`.
- sha256: `SKILL.md` `73d9e70abd22330b86aec41d2aab5262f92bc37a5c87ba12d56e1d7a35b0120b` (coincide); `scripts/verify.py` `18bca9c4fb80f0010981121a2d998c0e77ee3c15f6e056d6601c34946b071a5c` (coincide); `scripts/check_take.py`, `scripts/common.py`, `scripts/prep.py`: no recalculados en esta verificación (sin cambios respecto a la ficha; pendiente).
- Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Productor (QC final, comprobación previa de toma) y Montador (sonido y render, reglas de audio). Crítico de fidelidad (comprobación de sincronía si hay persona). Contrato: `VisualReviewReport` / registro de QC del máster; checklist de toma previa.

## 1. Qué decisión o tarea de nuestro flujo mejora
- Verificación objetiva del máster antes de entregar: pico real, sonoridad, muestras de audio frente a duración, saltos de un fotograma, texto tapando la boca.
- Lecciones de sincronía y audio que ya nos afectan: resamplear a 48 kHz, separar render de imagen y sonido antes del mux, cortar en la rejilla de fotogramas.
- Toma previa (5 s) que mide tasa de fotogramas real, congelaciones, luz y encuadre antes de grabar.

## 2. Qué contiene de valor
- `docs/lessons.md` § «Sync», línea 13: «**Timestamps say 114 s, but there are only 105 s of audio.** `loudnorm` outputs 192 kHz.»; línea 14 (*Prevention*): «every audio branch is resampled to 48 kHz, intermediate audio stays PCM, and picture and sound render in separate passes before being muxed.» (verificadas). Corregido: la ficha unía el titular y la prevención en una cita; son dos líneas.
- `docs/lessons.md` § «Sync», línea 11: «cut points snap to the 30 fps grid … (1600 samples per frame at 48 kHz) on audio.» (verificada).
- `docs/lessons.md` § «Mix», línea 33: «`verify.py` flags any line under 8 dB voice-over-background.» y «SFX duck −9 dB under every caption span» (verificadas).
- `SKILL.md` § «Pipeline» paso 10, línea 64: «must print `RESULT: PASS`», «measures true peak on the delivered file, re-transcribes the final audio and fails if a word near a cut is missing, scans every cut for one-frame flashes or pops, and checks the first 2.5 s and every face shot for a caption over the mouth» (verificadas).
- `SKILL.md` línea 64: «`UNVERIFIED` means a check could not run or was inconclusive … never call it passed.» (verificada). Regla de estado para nuestro Productor.
- `scripts/check_take.py` cabecera, líneas 6 y 12: «the REAL rate from frame timestamps (webcams drop to ~10 fps in dim light while the file still says 30)»; «Exit 0 = good to record the real take; 1 = fix the listed things and test again.» (verificadas).
- `scripts/common.py` `find_clap`, líneas 89-136: detección de palmada por **movimiento de todo el cuadro**, no por landmarks de manos. Mide la diferencia media entre fotogramas (`common.py:122`) y su pico (`:127-128`); la docstring (`:90-95`) habla de «hands». Sincronía exacta voz-imagen cuando hay palmada (`prep.py:50-72`). Corregido: la ficha decía «movimiento de manos».
- `SKILL.md` § «Pipeline» paso 1, línea 45: `minterpolate` … `tmix`: una idea útil, aunque es un comando de shell (verificada).

## 3. Qué choca con nuestro sistema
- **Comprobación de manos: no existe.** Búsqueda de `hand|finger|dedo|landmark|mano` en todo el repositorio (excepto README y binarios): MediaPipe solo se usa como `vision.FaceLandmarker` en `check_take.py:42-45`, `common.py:143-146` (lip sync), `prep.py:179-182` (cara para PiP) y `verify.py:217-220` (captions sobre la boca; la ficha anterior no lo citaba). `HandLandmarker` no aparece en ningún archivo. La palmada se detecta por movimiento de todo el cuadro (`common.py:122`). Por tanto **no hay base en esta fuente para dedos de más/de menos ni contactos imposibles en brutos Magi**. Eso sería una pieza nueva (MediaPipe HandLandmarker, con su licencia de modelo) que habría que diseñar.
- **Shell y entorno del modelo:** el pipeline se describe como comandos (`$PY $S/prep.py`, `bash setup.sh`, `node film.mjs`; `SKILL.md:37`). Choca con «Prohibido inventar shells libres desde modelos».
- **Instalación (`scripts/setup.sh`, leído entero):** no instala con `brew`: solo comprueba los binarios y sugiere `brew install` (`setup.sh:11-15`). Sí instala con `pip` (`numpy`, `mediapipe`, `opencv-python-headless`, `:20`), con `npm` (`playwright`, `:25`), instala Chromium (`:27`) y descarga los modelos con `curl` desde internet (`:30-31`). No se ejecuta; la instalación la hace el operador. Corregido.
- **Borrado (`scripts/clean.py`, leído entero):** borra «everything else» del directorio de trabajo sin confirmación (`clean.py:38-43`), pero **se niega** si `verify.py` no ha pasado sobre la salida actual (`:28-29`) o si la carpeta es el home o tiene `.git` (`:21-22`). Solo lo usaría el Productor, con lista blanca.
- **Motor de render:** `render_anim.mjs` y `render_overlays.mjs` usan Node + Playwright y HTML→PNG (`render_overlays.mjs:20-64`); `render_overlays.mjs:27` carga Google Fonts. Nuestro render de motion es HyperFrames y el compositor propio con fontkit/Sharp; no duplicar. `compose_vertical.py:43-58` usa también Playwright y Google Fonts.
- **Estado propio:** las reglas globales se guardan en `~/.pitch-video/rules.md` (`rules.py:18`; corregido: la ficha decía `~/.cache/pitch-video`, que es la caché del toolbox, no de las reglas) y `project.json` es el plan. Conflicto con el expediente único.
- **Contenido editorial fuera de alcance:** `draft_posts.py` (borradores para X, LinkedIn, Product Hunt, Reddit y Show HN, `draft_posts.py:56-98`, sin publicación por API), `references/ideas.md`, `script_plan.py`. No son del contrato del reel.
- **Horizontal y persona:** el formato `pitch` es 16:9 con burbuja de cara; `split` es 9:16 con cara abajo (`SKILL.md:33-34`). Solo aplica si hay persona hablando (ruta talking-head, opcional).
- **Atribución de terceros:** `references/house-style.md:3-4` adapta el manual de Nate Herk (herk-edit-kit, MIT). Si se usa, atribuir.
- **Resumen del subagente (16 archivos):** ninguno usa MCP, IA ni shell con `shell=True`; `edit.py` y `sfx.py` ejecutan ffmpeg por lista; `words.py` ejecuta `whisper-cli` local; `retakes.py` crea `captions.json.bak`; `cine.py` renderiza por procedimiento. Solo `compose_vertical.py`, `render_anim.mjs` y `render_overlays.mjs` usan Playwright. Los tres `.md` de `references/` son solo texto.
- **Discrepancias de la fuente que no se copian:** `verify.py:8` dice «expect -60..+100 ms» para el lip sync, pero el código acepta −70…+140 (`verify.py:61`). `docs/pipeline.md:36` dice −70…+140.

## 4. Qué se incorpora y cómo
- **C de QC del máster (Productor / Crítico):** lo que `verify.py` mide y de lo que sí hay código de referencia. Se reescribe en TypeScript con ffprobe; no se copia:
  - Pico real: `verify.py:95-96` falla si TP > −1,0 dBTP sobre el archivo entregado. Coincide con nuestra regla.
  - Duración de audio frente a vídeo: `verify.py:34`, tolerancia de 0,1 s (no de un fotograma, como decía la ficha).
  - Tasa de muestreo: `verify.py:33` la imprime pero **no falla por ella**. El 48 kHz hay que imponerlo en el montaje, no comprobarlo aquí.
  - Voz frente a fondo: `verify.py:85-87` **falla** si una línea tiene menos de 8 dB (la ficha decía «aviso»). El objetivo de 10 dB es de `SKILL.md:122` («Target ≥10 dB»); `verify.py` no comprueba los 10 dB.
  - Sonoridad integrada: `verify.py:94` solo la **imprime** con la etiqueta «target −16..−11». No aplica ningún rango. El rango −14 a −16 LUFS es nuestro y hay que implementarlo.
- **Regla de audio:** todas las ramas de audio a 48 kHz (`SKILL.md:117`); render de imagen y sonido en pases separados y mux al final (`docs/lessons.md:14`); cortes en rejilla de fotogramas por número de muestra (`docs/lessons.md:11`).
- **Regla de estado:** un chequeo sin resultado concluyente es `UNVERIFIED`, nunca `PASS` (`verify.py:248-251`: código de salida 2 para `skipped`).
- **Checklist de toma previa** (solo si hay persona): tasa real de fotogramas, congelaciones > 0,1 s (`check_take.py:33-37`), luz en cara (umbral 38 %, `:71`), tamaño y espacio sobre la cabeza (`:75-80`), nivel de voz y ruido de sala (`:93-96`). Se aplica a la toma de referencia del piloto.
- **Palmada para sincronía** como instrucción de rodaje, no como comprobación automática del reel.

## 5. Qué se descarta y por qué
- La comprobación de manos: no existe en el repo; no se atribuye a esta fuente.
- `clean.py`, `setup.sh`, `draft_posts.py`, `rules.py`, `render_anim.mjs`, `project.json` y todo el pipeline de shell.
- Interpolación `minterpolate` para tomas entrecortadas: solo como idea, sin comando de shell.
- Umbral de lip sync −60…+100 ms de la docstring: se toma el del código, −70…+140 ms.

## 6. Cómo se comprobará que aporta
- Fixture: piloto de cócteles (máster final) y una toma de 5 s de prueba de persona si existe.
- Métrica: número de fallos y de `UNVERIFIED` en el QC del Productor antes y después de incorporar las reglas de audio y de estado, sobre el mismo máster; y falsos positivos de la comprobación de toma previa sobre la toma de prueba.
- Medición: pendiente.

**Decisión provisional:** parcial — incorporar las reglas de audio, sincronía y estado `UNVERIFIED`; no incorporar la comprobación de manos (no existe en la fuente) ni nada de shell.

## Verificación 28/11/2026
- Archivos leídos completos: ver cabecera. La lectura parcial de la ficha anterior (`verify.py`, `check_take.py`, `common.py`, `prep.py`) se completó.
- Citas: 15 verificadas con `grep -n -F`; 1 corregida de ruta (`.agents/…` → `_agents_desactivado/…`); 1 cita compuesta separada en dos líneas; 0 retiradas.
- Correcciones de afirmaciones: (a) la palmada usa movimiento de todo el cuadro, no de manos; (b) `verify.py` **falla** por debajo de 8 dB, no avisa; (c) la tolerancia de duración es 0,1 s; (d) `verify.py` no verifica 48 kHz ni el rango de LUFS, solo imprime la sonoridad; (e) las reglas se guardan en `~/.pitch-video/`; (f) `setup.sh` no instala con brew; (g) `verify.py` también usa FaceLandmarker (paso 8).
- Decisión provisional: **no cambia** (parcial). Se refuerza: el QC de sonoridad −14 a −16 LUFS y la comprobación de 48 kHz son nuestros, no de la fuente.
