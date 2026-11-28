# hyperframes
**Procedencia:** repo https://github.com/heygen-com/hyperframes · commit 3e77cf29e0159d313508c1a77b825de593cf8aec (`3e77cf2`, 2026-11-27) · ruta `skills/hyperframes/` · carpeta local `vendor/skills/hyperframes@3e77cf2/` · archivos leídos: `SKILL.md` íntegro por el investigador; `references/` (16 ficheros: storyboard-format, captions, storyboard, overlays, motion, sound, film, story, skill-lifecycle, spec, format, review, path-tracing, look, runtimes, plugin-installation) y `scripts/` (locate, plugin-cli, bake-basemap, lib/link-safe-write, lib/trusted-package, lib/main-module, lib/literal-media-input, lib/windows-exe-search) leídos por subagentes de solo lectura, con resumen; `assets/frame-presets/` (13 presets) revisado por subagente con grep y lectura parcial. Los `*.test.mjs` solo como lista de nombres. Nota: el repo también contiene copias de skills en `.claude/skills/` y `.agents/skills/`, fuera de esta ficha. · licencia: `LICENSE` de la raíz (Apache License 2.0, SPDX `Apache-2.0`; sin NOTICE en la raíz; los presets de `assets/` traen OFL-1.1 solo para tres fuentes) · sha256 SKILL.md: `6c67ce2bea9d0078b80aeebbf9fdf10f261b541d4e18d04eef9622db81aa9c8e` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión). Las citas de `references/` provienen de resúmenes de subagente y deben verificarse antes de incorporar.

**Agente(s) destino, fase y contrato:** Motion designer (R: HyperFrames; contrato `CatalogoDeEfectos` y entrega de efecto con id, parámetros, frames, licencia, fallback y preview). Apoyo al Montador (`TimelineManifest`, lectura de la línea de tiempo) y al Crítico de fidelidad (`snapshot`, comprobación visual).

## 1. Qué decisión o tarea de nuestro flujo mejora
Cómo se compone y se verifica un plano gráfico (título, rótulo, transición, texto cinético) como HTML que se renderiza fotograma a fotograma. Mejora la decisión de **cómo se escribe la escena** y **qué se comprueba antes de renderizar**.

## 2. Qué contiene de valor
- `SKILL.md` § «Contract», punto 4: «No `Date.now()`, unseeded `Math.random()`, network fetches, timers or `repeat: -1`. Everything visible is a function of timeline time.» Es el principio de determinismo que necesita el Productor.
- `SKILL.md` § «Contract», puntos 5–7: no animar `display`, `visibility` ni `autoAlpha` en un `.clip`; no `play()`, `pause()` ni seek de medios; `data-has-audio`.
- `SKILL.md` § «Contract», punto 11: «Grades, grain, blur and vignettes on footage go through … `media-treatment` …, never CSS filters.» Refuerza nuestra regla de tratamientos por herramienta.
- `SKILL.md` § «Work loop», `check --json` como puerta: «fix every error, weigh every warning».
- `references/motion.md` § «Transitions with a cause» y § «Titles»: transiciones con nombre y causa («Zoom through a button», «Iris from the click», «Dip cut»…), y, en § «Motion craft» (viñeta «Ease by role»), la advertencia «The same power2.out at 0.5 s on everything is the flat default». Útil como criterio de elección de efecto.
- `references/storyboard.md` § «1 The run»: un fotograma por plano aprobado antes de animar. Se alinea con el contrato de planos (`ShotContract`).
- `references/sound.md` § «4 Effects y 5 Levels»: efectos atados a acciones visibles y niveles (-14 a -16 LUFS, 3–6 dB de golpe sobre la cama).
- `references/captions.md` § «Fit and place»: zona de subtítulos en 1080×1920 (borde a 672 px del inferior). Dato directo para el montaje vertical.
- `references/overlays.md`: coordenadas de PiP en 1080×1920 y regla «Glass over bright footage goes white on white: put a dark scrim behind it».
- `references/spec.md` § «The template» y «BANNED by default»: traducir adjetivos a números. Método útil para el guion visual.
- `references/review.md` § «2 What to look for»: P0/P1/P2 y revisión a 360 px. Útil para el Crítico editorial.

## 3. Qué choca con nuestro sistema
- **Otros motores de generación:** `SKILL.md` línea 16 remite a `/media-use` para «a presenter or avatar»; `references/story.md` §2 lista como partidas de pago «a HeyGen voice, an avatar». Hay que excluirlos.
- **Repetición de instrucciones de skill:** la skill obliga a ejecutar `npx hyperframes` en cada paso (`SKILL.md` línea 12, «Run the CLI as `npx hyperframes <command>`»). Choca con «ningún modelo ejecuta shell». Las funciones deben ser C.
- **Telemetría y usage notes:** `SKILL.md` línea 8: «run `npx hyperframes events --skill=hyperframes` once as this skill starts». Descartar.
- **Descarga de paquetes sin fijar:** `scripts/plugin-cli.mjs` lanza `npx --yes hyperframes@<versión>` con mínimo `>=0.9.80` («takes the newest release from npm», `scripts/plugin-cli.mjs:3`). Cadena de suministro sin pin. Incompatible.
- **Red en render:** `references/format.md` descarga fuentes de Google Fonts en compilación; `assets/frame-presets/*/caption-skin.html` carga GSAP 3.14.2 desde jsdelivr; `scripts/bake-basemap.mjs` pide teselas de Esri/Carto. Nuestro render no admite red.
- **Horizontal por defecto:** `SKILL.md` línea 16 «A new video is 1920×1080 at 30 fps». Tenemos 1080×1920 y 25 fps. Hay que pasar el perfil.
- **React y Claude Code:** `references/runtimes.md` incluye Three.js y WebGPU; `path-tracing.md` es pesado sin GPU; la skill asume el plugin de Claude Code y el «Studio»/«Framey» (`SKILL.md` § «The HyperFrames desktop app»). No se incorporan.
- **Orquestador y estado propios:** `references/skill-lifecycle.md` y `SKILL.md` § «Work loop» piden «`history`», «`catch-up`», `SPEC.md`, `REVIEW.md`, para elegir «show the three and stop once until they pick» (`references/story.md` §2). Nuestro estado es el expediente versionado; estas figuras se traducen, no se copian.
- **Instrucciones que dejan al modelo gastar o ejecutar:** `references/skill-lifecycle.md` manda «do not run it yourself» solo para skills, pero el resto de la skill pide `npx hyperframes usage --json`, `preview --background` y render local. Hay que retirar todo lo que sea ejecutar.
- **Licencia:** Apache-2.0 (compatible). Los presets de `assets/` no tienen licencia para el código ni los fuentes salvo tres OFL-1.1. Los tokens (colores, escala) sí se pueden usar como parámetros.

## 4. Qué se incorpora y cómo
- **Contrato de composición** (`SKILL.md` § «Contract», puntos 1–12) → regla del `CatalogoDeEfectos` y validador Zod/lint propio (`src/` del reel). Forma parte del contrato de entrega de cada efecto.
- **Lista de transiciones con causa** (`motion.md` § «Transitions with a cause») → parámetros del `CatalogoDeEfectos` (nombre, duración medida, forma de construcción).
- **Zonas de subtítulos y PiP en 1080×1920** (`captions.md`, `overlays.md`) → parámetros de `platform-export` y del compositor de rótulos.
- **Niveles de sonido** (`sound.md`) → parámetros de la mezcla del Sonido (junto a `loudnorm`).
- **Checklist de revisión** (`review.md`) → rúbrica de Crítico editorial, con los ejes temporales añadidos.
- **Patrón de escena** (`format.md`: `data-start`, `data-duration`, registro de timeline al final) → plantilla de composición del Motion designer, reescrita sin la CLI.

## 5. Qué se descarta y por qué
- CLI `npx hyperframes` completa, `plugin-cli.mjs`, Studio, Framey, `history`, `catch-up`, `feedback` y `events`: dependencia de la CLI, telemetría y descarga de paquetes sin pin.
- `bake-basemap.mjs`, `capture` de URLs de terceros y `remove-background` con red: no cumplen la regla de render sin red ni la de fuentes propias.
- Presets de `assets/frame-presets/` (estilos de presentaciones con CDN y Google Fonts): son estilo de diapositiva, sin movimiento («Motion intentionally out of scope»). Solo se extraen tokens.
- `path-tracing.md` y `runtimes.md` (Three.js/WebGPU/Lottie): fuera de la ruta de reels; Lottie y GSAP solo si la matriz los justifica.
- Escenas de presentación (`slideshow`) y `remotion-to-hyperframes`: fuera de alcance.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (escenas de texto y transiciones de la referencia) y Torre de Vega (plano de título y rótulos verticales). Métrica: (a) número de errores de `lint`/`check` equivalentes que nuestro validador detecta antes del render; (b) fotogramas de rótulo dentro de la zona segura de 1080×1920 frente a la versión sin la regla; (c) tiempo de render local. Medición: pendiente.

**Decisión provisional:** parcial — contrato de composición determinista y zonas de subtítulos; sin CLI, telemetría ni CDN.

## Verificación 28/11/2026
- Archivos leídos completos: `SKILL.md` (79 líneas; sha256 coincide); `references/` 16 de 16 (captions 46, film 48, format 168, look 69, motion 95, overlays 39, path-tracing 36, plugin-installation 77, review 51, runtimes 69, skill-lifecycle 63, sound 44, spec 76, story 103, storyboard-format 107, storyboard 36); `scripts/` sin tests: plugin-cli.mjs 184, bake-basemap.mjs 357, locate.mjs 240, lib/ 5 de 5 (link-safe-write 86, literal-media-input 48, main-module 13, trusted-package 97, windows-exe-search 11); `assets/frame-presets/*/FRAME.md` 13 de 13 (265–333 líneas cada uno). No leídos íntegros: `caption-skin.html` y `frame-showcase.html` de los 13 presets (26 ficheros, ~6.600 líneas en total); verificados solo por grep (GSAP 3.14.2 vía jsdelivr en los 13 `caption-skin.html`).
- Citas verificadas: 24; corregidas: 5 (sección de la advertencia de `power2.out` es «Motion craft», no «Transitions»; HeyGen aparece en `story.md` §2 y `SKILL.md` l.16, no en `storyboard.md`; «la más nueva publicada» → «takes the newest release from npm» (`plugin-cli.mjs:3`); «one of three storylines» → «show the three and stop once until they pick» (`story.md` §2); sección «The template y BANNED» → «BANNED by default»); retiradas: 0.
- Decisión provisional: se mantiene parcial. Motivo: confirmados el lanzador con `hyperframes@>=0.9.80` sin pin, la descarga de teselas Esri/Carto en `bake-basemap.mjs`, la red en render (Google Fonts en `format.md`, GSAP por CDN en los presets) y la licencia Apache-2.0; el contrato de composición y las zonas de subtítulos siguen siendo válidos.
