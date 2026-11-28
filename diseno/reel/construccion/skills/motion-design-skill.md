# motion-design-skill
**Procedencia:** repo https://github.com/theatlasteam/motion-design-skill · commit 2610180 (2026-10-18) · ruta `vendor/skills/motion-design-skill@2610180/` (SKILL.md en la raíz).
Archivos leídos completos: `SKILL.md`; `references/direction.md`; `references/deterministic-rendering.md`; `references/asset-rights.md`; `references/music.md`; `THIRD_PARTY_NOTICES.md`; `TESTING.md`; `examples/controls/README.md`; `examples/relay/README.md`; `examples/device-studio/README.md`; `examples/midi-score/README.md`; `examples/milo-launch/README.md`. `LICENSE` (cabecera). `examples/composer/index.html`: solo cabecera y el comentario inicial del script (el resto es HTML y JS minificado con fuentes embebidas).
Pendiente de lectura: `references/gemini.md` (existe en `references/`; no leído); código de `examples/relay/` (index.html, preview.html, scripts/motion-core.mjs, test-motion.mjs), `examples/controls/` (motion-components.js/css, motion-controls.html), `examples/device-studio/` y `examples/milo-launch/` (main.js, timeline.mjs, milo-screen.js, overlay.js), `examples/midi-score/` (compose.py, render.sh, master.py); `CONTRIBUTING.md`; `README.md`; `scripts/check-release.py`; `.github/workflows/ci.yml`; `package*.json`.
**Licencia:** MIT (archivo `LICENSE`, «Atlas Messenger contributors»). El propio repo advierte de que el modelo de iPhone de `examples/device-studio` no está bajo MIT y no se incluye; las fuentes Geist (SIL OFL) y el soundfont GeneralUser GS tienen términos propios.
**sha256 SKILL.md:** dae5a9ba78caf41f63c1c0de42659fc50e04a7cae654b43f7d327370fb4a2eb6
**Fecha de revisión:** 27/11/2026 · **revisado por:** subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Director de foto y arte (fases 2–4: `ShotContract`, `TypographySpec`), Motion designer (fase 6, reglas de movimiento y de render determinista). Contrato: efecto con id y parámetros, sin «shader» ni «3D» salvo aprobación.

## 1. Qué decisión o tarea de nuestro flujo mejora
Da reglas de atención y de movimiento (qué se mueve primero, cuánto rebota, cuándo se mide el texto) y reglas de render determinista para HyperFrames. Mejora la coherencia narrativa entre planos sin añadir motores.

## 2. Qué contiene de valor
- `references/direction.md` § Attention handoff: «Write the film as a sequence of connected causes. A cursor arrives at an element, presses, the UI changes, the camera follows the changed object, the next phrase explains its value.» Regla de causa-efecto por plano.
- `references/direction.md` § Type and UI entrance: «Separate opacity, blur, and position. Visibility should precede the settling, and blur should clear before the interesting overshoot.» Separación de curvas.
- `SKILL.md` § Direct motion: «Use a short, readable overshoot and settle; don't make every object wobble.» Regla anti-oscilación.
- `SKILL.md` § Direct motion: «Measure words after the actual fonts load. Reflow previous words when a new one arrives, maintaining the composition's center.» Medir texto tras cargar la fuente.
- `references/deterministic-rendering.md`: «Derive EVERY state from seconds: no accumulating transforms or random seeds.» y «Register under `window.__timelines[id]`» y «Remove independent RAF, autoplay and uncontrolled shader time from the composition.» Reglas para la composición HyperFrames.
- `references/deterministic-rendering.md` § Export: «A successful render is not a visual review. A numeric audio report is not listening.» Separa verificación técnica de revisión visual.
- `SKILL.md` § Verify and deliver, punto 3: «For MP4, actually render and verify duration, dimensions, fps, frame count, decode, and audio presence.»
- `references/asset-rights.md`: «A license on code does not cover adjacent assets.» Inventario de activos por separado (código, fuentes, modelos, sonidos).
- `examples/controls/README.md` § Video: «Calculate position from frame/fps; call `renderAt` directly.» y «Do not drive a live spring and an offline timeline simultaneously.» Separación entre muelle interactivo y muestreo por fotograma. Ejemplo de curva: `u = clamp((frame/fps − 0.4)/1.1)`, `smooth = u³(u(6u−15)+10)` (ease quintic).
- `examples/relay/README.md` § Choreography: «0–4s: kinetic typography → curved interface reveal»; «22–28s: directed UI exit and brand finish». Estructura temporal de un lanzamiento de 28 s con tipo, luego interfaz, luego cierre.
- `examples/device-studio/README.md` y `examples/milo-launch/README.md`: 9:16 de 1080×1920 y 22 s («Short 9:16 true-3D device spin»; «22-second 1080×1920 portrait launch template»). Ejemplo vertical de referencia para el formato; su modelo no se usa.
- `references/music.md`: «Keep music and event-based SFX separate. Don't sound every letter.»
- `TESTING.md` § Not performed: «No new full MP4 render, native Safari/device performance measurement, screenshot-based visual QA, or listening/subjective music acceptance was performed.» Advierte de qué no se ha verificado en el repo; la verificación visual sigue siendo nuestra.

## 3. Qué choca con nuestro sistema
- **Otros motores:** WebGL, Three.js y shaders (`device-studio`, `Shader time` en `SKILL.md`); MIDI con Python y soundfonts (`midi-score`). Choca con la matriz, que no tiene shaders ni WebGL.
- **Modelo 3D de terceros:** el iPhone de `device-studio` es un modelo de Sketchfab sin licencia MIT. Choca con «Licencia no comercial o desconocida».
- **MCP:** no detectado.
- **Orquestador o estado propio:** no define orquestación; define reglas de renderizado.
- **Shell:** las pruebas y los ejemplos son comandos de Node y Python (`TESTING.md`, `scripts/check-release.py`, `examples/*/package.json`). Los agentes del reel no ejecutan shell; esas pruebas valen solo para el mantenedor de la skill.
- **Horizontal o 16:9:** la mayoría de ejemplos son horizontales; el ejemplo `device-studio` es de 9:16 (`SKILL.md` § Choose a starting point), pero con modelo 3D de terceros.
- **React o Claude Code:** `SKILL.md` es una skill de Claude Code con HTML y JS plano. El resto no es React.
- **Licencia:** MIT en el código propio, pero con dependencias de terceros en `examples/` (Three.js, GSAP, GeneralUser GS, Geist) con términos distintos. Ni `examples/` ni los modelos se copian tal cual.
- **Instrucciones que dejan gastar o ejecutar shell:** no pide gastar; pide ejecutar tests y renders (shell).

## 4. Qué se incorpora y cómo
- **Regla (Motion designer):** «Cada plano tiene una causa visible que lleva al siguiente efecto»; se escribe en la escaleta y el crítico la comprueba.
- **Regla (Motion designer):** «Separar opacidad, desenfoque y posición con curvas independientes; el desenfoque se despeja antes del rebote.» Se implementa como parámetros de `visibilidad` (ver ficha de `product-launch-motion`).
- **Parámetro propuesto `CatalogoDeEfectos.rebote`:** sobreoscilación máxima 0–5 % del recorrido (propuesta nuestra: la fuente dice «short, readable» sin cifra; se fija en 5 % como tope).
- **Regla de render (R):** estado derivado solo de `t` (segundos o frames/25); no hay RAF, autoplay ni reloj de pared en la composición; registro único en `window.__timelines`.
- **Checklist de activos (provenance):** código, fuente, modelo, sonido y referencia en filas separadas.
- **Medición de texto (C):** tras cargar la fuente, antes de colocar el texto (encaja con `medirTexto` de la matriz).

## 5. Qué se descarta y por qué
- `examples/device-studio` y su modelo 3D: licencia y verosimilitud de producto.
- WebGL, Three.js y shaders: fuera de la matriz.
- `examples/midi-score` y su generación de partitura en Python: fuera del stack. Además, el SoundFont GeneralUser GS que usa no es MIT ni CC0 (`README.md`, sección «Rights»: «it is not relabelled MIT or CC0»; `THIRD_PARTY_NOTICES.md:9`), y el render exige aceptar su licencia.
- `examples/relay`, `controls` y `composer` como código: son demostraciones en JS; solo se toma la regla, no el código.
- Tests de la skill: son para su mantenimiento, no para los agentes.

## 6. Cómo se comprobará que aporta
- **Fixture:** piloto de cócteles, tramo con cambio de contenido sobre el mismo elemento.
- **Métricas:** número de elementos con rebote por encima del 5 % (objetivo: 0); determinismo (dos renders del mismo fotograma con el mismo hash); tiempo de la tarea con y sin la regla.
- Medición: pendiente.

**Decisión provisional:** parcial — reglas de atención causal, separación de curvas y render determinista; sin WebGL, modelos 3D ni código de ejemplo.

## Verificación 28/11/2026
- **Lectura completa de lo pendiente:** `references/gemini.md` (13 líneas): solo enlaces de referencia de terceros y una advertencia de que los vídeos no se redistribuyen; no aporta reglas. Código de ejemplo de movimiento: `examples/controls/motion-components.js`, `motion-components.css`, script de `motion-controls.html`; `examples/relay/scripts/motion-core.mjs` y `test-motion.mjs`; `examples/device-studio/main.js` (solo la lógica de tiempo; el resto es WebGL); `examples/milo-launch/milo-screen.js`. También `CONTRIBUTING.md`, `README.md`, `package.json`, `.github/workflows/ci.yml` y `scripts/check-release.py`.
- **No leídos completos:** `examples/relay/index.html` y `preview.html` (HTML minificado de 440 KB). Se revisaron con grep: `window.__timelines` aparece en `index.html:315` y `:334`. Son demos de presentación, sin reglas nuevas.
- **Citas:** 14 verificadas con ruta:línea, por ejemplo `references/direction.md:5, 11`; `references/deterministic-rendering.md:7, 24, 34`; `SKILL.md:20, 36, 38, 75`; `references/music.md:5`; `examples/controls/README.md:25, 37`; `examples/relay/README.md:25`; `examples/milo-launch/README.md:3`; `TESTING.md:17`; `references/asset-rights.md:3`.
  - Corregida: «This is not MIT/CC0» no aparece en `THIRD_PARTY_NOTICES.md`. La afirmación está en `README.md` (sección «Rights»: «it is not relabelled MIT or CC0»).
  - Retirada: «Measurements and a cue sheet are not a finished, auditioned track» no aparece en la copia.
- **Decisión:** sin cambio. Parcial. El contenido útil sigue siendo el de la ficha: reglas de atención causal, separación de curvas y render determinista. Las demos no se adoptan.
