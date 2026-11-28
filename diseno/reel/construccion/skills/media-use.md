# media-use
**Procedencia:** repo https://github.com/heygen-com/hyperframes · commit 3e77cf29e0159d313508c1a77b825de593cf8aec (`3e77cf2`, 2026-11-27) · ruta `skills/media-use/` · carpeta local `vendor/skills/hyperframes@3e77cf2/` · archivos leídos: `SKILL.md` íntegro por el investigador; `references/` (13 ficheros: operations, mixing, media-treatment-recipes, media-treatments, heygen, setup-providers, meta, audio, grading, resolve, memory, telemetry-dashboard, local) y `scripts/` (37 ficheros, con lectura detallada de audio-duck, transcript-cut, dither, recipe, resolve, transcribe y lista de exportaciones del resto) leídos por subagente de solo lectura, con resumen; `audio/` (85 ficheros) y `luts/` (2) revisados por subagente: naturaleza de ficheros, `assets/sfx/CREDITS.md` íntegro. · licencia: `LICENSE` de la raíz (Apache License 2.0, SPDX `Apache-2.0`). `audio/assets/sfx/CREDITS.md` declara Pixabay Content License. `luts/README.md` no declara licencia. · sha256 SKILL.md: `4342c0a974e30faf53319ae66650b5aec0e2f4d69dbf9d79e8ee7cc13a60f11a` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Sonido (mezcla, loudness, ducking, cortes de voz; contrato: mezcla con procedencia y licencias); Motion designer (tratamientos de imagen como parámetros de `CatalogoDeEfectos`); Montador (corte por transcripción, `TimelineManifest`).

## 1. Qué decisión o tarea de nuestro flujo mejora
Cómo se mezcla el sonido de un reel (ducking bajo voz, loudness, fades de empalme) y cómo se aplican tratamientos deterministas a un fotograma o a un plano. Mejora la decisión de **parámetros de mezcla y de tratamiento**, no la de generar media.

## 2. Qué contiene de valor
- `references/operations.md` § «Publish loudness» (línea 188; con `loudnorm`): `I=-14` y `I=-16` para social. Coincide con nuestra meta de −14 a −16 LUFS, ≤ −1 dBTP.
- `references/operations.md`: ducking por `sidechaincompress=threshold=0.03:ratio=8:attack=200:release=400`. Valor concreto para la cama musical.
- `references/mixing.md` § «Music under a voice» (la cama «down to about 0.3–0.4»; la lane concreta `0.6 → 0.15` con `t 3.42/3.57/9.87/10.27` está en `references/operations.md`, línea 174, § «Ducking»); EQ de voz con highpass 80 Hz, peaking 200 Hz −4 dB, 3 kHz +2.5 dB, limitador al final.
- `scripts/lib/duck.mjs` (`speechSpans`, `duckKeyframes`, `duckLane`): funciones puras de ducking. Reutilizable como herramienta C o como función de la mezcla del Sonido.
- `scripts/lib/cutlist.mjs` (`compileCutList`): cortes desde transcripción, puro. Reutilizable para el corte por palabras del Montador.
- `scripts/dither.mjs` y `scripts/lib/error-diffusion.mjs`: difusión de error exacta sobre imagen o MP4, rechaza HDR. Útil para tratamientos de grano o de paleta, con argumentos por array.
- `scripts/lib/transcriptCutFade.mjs` (`fadeFilterFor`): cadena `afade` pura para empalmes.
- `scripts/lib/words.mjs` y `parakeet-words.mjs`: normalización de palabras y fusión de tokens. Puro.
- `scripts/lib/literal-media-input.mjs` (`assertLiteralMediaPath`): validación de rutas de entrada para ffmpeg. Útil para el Productor.
- `references/media-treatment-recipes.md`: 19 secciones «## » de receta con parámetros (por ejemplo, `skin-soft` 0,6; `chromaBleed` 0,55; `grain` 0,08; `scanlines` 0,35; `vignette` 0,12). Sin motor externo. Son presets de tratamiento, no de generación.
- `luts/index.json`: tres parámetros de color (`teal-orange`, `bleach-bypass`, `film-fade`). Solo como parámetros; el `.cube` no está en el repo.

## 3. Qué choca con nuestro sistema
- **Motores de generación ajenos:** `references/heygen.md` (imagen `nano-banana-2.1`, `gpt-image-2.6`, `minimax-h3-image`; vídeo `heygen-video-1`; música `lyria-3-pro`; lipsync; avatar). `references/operations.md`: `mflux` (FLUX) y LTX 2.3 en local. `references/audio.md`: `gemini-3.8-flash-tts`. `audio/scripts/lib/heygen.mjs` llama a `api.heygen.com/v3`; `audio/scripts/lib/gemini-tts.mjs` a `generativelanguage.googleapis.com`. Todo queda fuera.
- **Gasto y reintentos:** `references/heygen.md`: «$0.02 a second», «$4.83 a minute of speech»; «Make it without quoting a price»; «one more try … then stop and ask». Choca con el Productor como único gasto. `SKILL.md` § «Credits»: «Plan for the best result: no cheaper or free swaps».
- **Fallback a generación:** `references/setup-providers.md` líneas 27–28: «never fall back to a local or third-party generator on your own» (host; la frase va partida entre ambas líneas). `SKILL.md` línea 40 es la regla de «Credits», no esta; el propio `SKILL.md` § «Where it comes from» ofrece tabla de fuentes gratis (Openverse, theSVG, HeyGen). Hay que retirar la tabla.
- **Telemetría:** `references/meta.md` § «Telemetry»: envío a PostHog vinculado a la cuenta («your email and username stored on it», líneas 59–60); el host `us.i.posthog.com` no figura en meta.md sino en `scripts/lib/telemetry.mjs:14`. Opt-out por `DO_NOT_TRACK=1` o `HYPERFRAMES_NO_TELEMETRY=1`. Desactivar siempre.
- **Caché compartida entre proyectos:** `references/resolve.md` § «Cross-project reuse»: «Every resolved/ingested asset is auto-promoted to the global cache at `~/.media/`». Mezcla assets de cliente entre proyectos. Choca con la trazabilidad por expediente.
- **Memoria de preferencias:** `references/memory.md`: `~/.media/preferences.json` y `misses.jsonl` que incluye el texto de intención. Choca con privacidad y con el expediente.
- **Licencias de fuentes y activos:** Openverse exige atribución CC BY (`setup-providers.md`); Pixabay en `audio/assets/sfx/CREDITS.md` sin atribución exigida; LUTs descargados de `static.heygen.ai` sin licencia (`luts/README.md`); `media-treatment-recipes.md` calibra contra un «public Orange Cat source» sin procedencia clara.
- **Shell y descarga:** `scripts/resolve.mjs`, `lib/npx-sync.mjs` y el fallback de `transcribe.mjs` ejecutan `npx` (descarga de paquetes). `HYPERFRAMES_PARAKEET` y `HYPERFRAMES_OAUTH_TOKEN_URL` aceptan rutas o URL por entorno. Choca con la regla de ningún shell de modelo y con la cadena de suministro.
- **Formato:** `SKILL.md` no fija formato. Las recetas de `operations.md` incluyen un recorte a 9:16 (`crop ih*9/16`), pero los ejemplos de montaje son 16:9. Hay que fijar 1080×1920.
- **MCP:** no aparece en esta skill.
- **Licencia de la skill:** Apache-2.0 para código; activos con licencias propias (ver arriba).

## 4. Qué se incorpora y cómo
- **Ducking** (`duck.mjs`) → herramienta C de la mezcla del Sonido (`F`), con parámetros de `mixing.md` como valores por defecto.
- **Loudness y ducking por ffmpeg** (`operations.md`) → comanda F del Sonido con argumentos validados; tope −14 a −16 LUFS, ≤ −1 dBTP (de `PROMPT-CONSTRUCCION-SISTEMA-REELS.md`).
- **Corte por transcripción** (`cutlist.mjs`, `transcriptCutFade.mjs`) → herramienta C del Montador, para cortes de voz y empalmes con fade.
- **Tratamientos** (`media-treatment-recipes.md`, `dither.mjs`) → parámetros del `CatalogoDeEfectos` (id, parámetros, licencia = propia). Solo se aplican sobre material aprobado y en el Productor, nunca como CSS en el render.
- **Validación de rutas** (`literal-media-input.mjs`) → regla del Productor para toda llamada a ffmpeg.

## 5. Qué se descarta y por qué
- Todo lo de generación: `heygen.md`, `audio.md` con Gemini TTS, `operations.md` con mflux/LTX, `audio/scripts/*` que llaman a HeyGen o Google. Choque con Nano/Magi y con el Productor como único gasto.
- `resolve.mjs`, `lib/npx-sync.mjs`, `lib/media-fetch.mjs` (descarga de URL pública), Openverse, theSVG y sus caches globales (`~/.media`).
- `telemetry*.mjs`, `memory.md`, `prefs.mjs`: telemetría y memoria fuera del expediente.
- LUTs de la CDN de HeyGen: licencia desconocida. Se usan solo los parámetros de `index.json`.
- Sonidos Pixabay: sin atribución exigida, pero no son material propio; no entran al catálogo salvo aprobación.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (mezcla de la música bajo la voz en el máster) y Torre de Vega (loudness y ducking del plano final). Métrica: (a) LUFS integrado y pico verdadero dentro de −14 a −16 y ≤ −1 dBTP sin error; (b) número de pausas de voz con cama mal bajada (escucha del Sonido, no automático); (c) tiempo de la mezcla. Medición: pendiente.

**Decisión provisional:** parcial — ducking, loudness y corte por transcripción como herramientas C; sin generación, sin telemetría ni caché global.

## Verificación 28/11/2026
- Archivos leídos completos (vendor/skills/hyperframes@3e77cf2/skills/media-use/): `SKILL.md` (63); `references/` operations (336), mixing (72), heygen (69), setup-providers (93), meta (62), resolve (152), memory (41), audio (23), grading (163), local (25), media-treatments (206), telemetry-dashboard (49), media-treatment-recipes (929, en tres tramos); `luts/README.md` (29), `luts/index.json` (57); `audio/assets/sfx/CREDITS.md` (35); `scripts/`: audio-duck.mjs (116), transcript-cut.mjs (357), dither.mjs (340), recipe.mjs (111), resolve.mjs (19), transcribe.mjs (214), prefs.mjs (72); `scripts/lib/`: duck.mjs (112), cutlist.mjs (191), transcriptCutFade.mjs (21), words.mjs (18), parakeet-words.mjs (27), literal-media-input.mjs (48), npx-sync.mjs (78), media-fetch.mjs (148), telemetry.mjs (253), error-diffusion.mjs (230); `audio/scripts/lib/`: gemini-tts.mjs (135), heygen.mjs (439).
- No leídos (no citados en la ficha): resto de `audio/` (83 ficheros), `scripts/lib/prefs-store.mjs`, `recipe-store.mjs`, `manifest.mjs`, `received-env.mjs` y los `*.test.*`.
- Citas verificadas: 24; corregidas: 5 (§ «Loudness» → «Publish loudness», operations.md:188; lane `0.6 → 0.15` está en operations.md:174, no en mixing.md; «never fall back» está en setup-providers.md:27–28, no en SKILL.md:40; host `us.i.posthog.com` está en scripts/lib/telemetry.mjs:14, no en meta.md; media-treatment-recipes.md tiene 19 secciones «## », no 17 recetas); retiradas: 0.
- Decisión provisional: se mantiene parcial. Las correcciones no cambian la decisión; refuerzan los descartes de telemetría (PostHog) y de generación (HeyGen/Google en `audio/scripts/lib/`).
