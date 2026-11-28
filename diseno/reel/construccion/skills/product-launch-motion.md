# product-launch-motion
**Procedencia:** repo https://github.com/AbubakrChan/product-launch-motion · commit edbfb10 (2026-10-21) · ruta `vendor/skills/product-launch-motion@edbfb10/` (SKILL.md en la raíz).
Archivos leídos: `SKILL.md` (completo); `references/technique.md` (completo); `references/prompts.md` (completo); `NOTICE` (completo); `LICENSE` (cabecera); `legacy/SKILL.md` (cabecera, 12 líneas).
Completadas en la verificación del 28/11/2026: `README.md`, `legacy/` completo, `examples/` (imágenes webp, solo tipo y tamaño) y `.github/`. Ver «Verificación 28/11/2026».
**Licencia:** MIT (archivo `LICENSE`, «Copyright (c) 2026 Abubakr Chan»). El `NOTICE` excluye expresamente el material de muestra: los films de Cheerful, sus logotipos de clientes y las fuentes y música de los ejemplos no están cubiertos por la MIT.
**sha256 SKILL.md:** acf8bfd76b6161e14420421552589ad6ba97cd36f004b9d955fe05c37991392f
**Fecha de revisión:** 27/11/2026 · **revisado por:** subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Motion designer (fase 6 Build; contrato de efecto con id, parámetros, frames y licencia); Director de movimiento (fase 6, prueba de movimiento y cadencia); Sonido (retícula de beats para cortar a tempo). La matriz de la sección 4 cita `product-launch-motion` en las tres filas.

## 1. Qué decisión o tarea de nuestro flujo mejora
Dar al Motion designer un catálogo de movimiento con física cerrada (muelles), reemplazo de contenido con desenfoque y motion blur en el render, todo como funciones puras del tiempo. Esto permite que el mismo fotograma se reproduzca idéntico, que la matriz exige para las comprobaciones de QC.

## 2. Qué contiene de valor
- `references/technique.md` § Springs: «Damping 0.72–0.9 for a tiny overshoot, 1.0 for camera and text. A target that must *arrive* at T is issued ~0.3 s early». Función `stepR(tau,{w,z})` cerrada, sin estado entre fotogramas.
- `references/technique.md` § Content swap with blur: `vis(t, tin, tout, dOut = 0.12)`: «enter on a spring, exit short and early». Entrada con muelle, salida corta; desenfoque `(1 - e) * 10` px y desplazamiento vertical de 16 px.
- `references/technique.md` § Edge-split stretch: «Leading edge on a stiff spring, trailing edge on a soft one». Un borde más rápido que el otro para estirar un elemento (pastilla, indicador).
- `references/technique.md` § Render: `subT(i) = floor(i/4)/60 + ((i%4) − 1.5)/240` y `ffmpeg … tmix=frames=4:weights='1 1 1 1'`. Motion blur mediante submuestreo temporal y promedio de cuatro subfotogramas.
- `SKILL.md` § Non-negotiable 3: «Springs everywhere, a tiny overshoot at most. No bouncy easing.» y § Gotchas: «Never put `will-change` on anything the camera scales — text renders blurry.» Reglas de calidad de texto.
- `SKILL.md` § Non-negotiable 9: «Loops: when the piece loops, the last frame is the first frame». Útil para un reel en bucle.
- `references/technique.md` § Audio: «Song window chosen so the drop lands on the film's big beat» y `cue(g) = g · PERIOD/0.5 + PEAK_OFF`. Anclar eventos al pico medido del golpe, no a la rejilla teórica.

## 3. Qué choca con nuestro sistema
- **Otros motores:** Playwright Chromium para el muestreo, ffmpeg y Python con numpy (análisis de tempo y rejilla de beats). Python no está en el stack TypeScript; la rejilla habría que reimplementarla en TS o exponerla como herramienta C.
- **MCP:** no detectado.
- **Orquestador o estado propio:** el flujo «Ask for inputs first … Show the plan … Do not wait for approval» es conversacional y no define estado; la comanda la lleva el Productor.
- **Horizontal o cuadrado:** la técnica está pensada para 1440×1440 y 1920×1080; el reel es 1080×1920.
- **Claude Code:** es una skill del tipo Claude Code. Las referencias apuntan a rutas de la máquina del autor (`~/code/cheerful-motion/…`, un VPS y un tailnet), que no están en el repo: la implementación de referencia no es reproducible desde aquí.
- **Shell:** `python3 -m http.server 8765 --bind 127.0.0.1`, `ffmpeg … -r 60 …`, `render_chunks.sh`, «serve <dir> (tailnet URL)». Choca con la regla de shell y con la política de no publicar en red.
- **Licencia:** MIT solo para la prosa y el código del autor. Los films, logotipos de clientes, música de Mixkit y fuentes están fuera de la licencia (`NOTICE`). El `prompts.md` describe un encargo de un cliente real (Cheerful) con su marca y sus datos; no es una especificación genérica.
- **Instrucciones que dejan gastar:** ninguna llamada de pago; sí pide «real data … Pull real, defensible numbers read-only», que choca con la regla de datos de clientes (fictizar o congelar antes de capturar).
- **Logotipos de terceros:** pide «Customer logos one by one … only brands that really ran campaigns». Choca con la regla de marca (píxeles de marca solo de activos reales del cliente y con permiso).

## 4. Qué se incorpora y cómo
- **Regla (Motion designer):** «Todo cambio de estado es el mismo elemento que cambia tamaño, radio y color mientras el contenido cambia con un desenfoque corto.» Se implementa como efecto `morfoContenido` en `CatalogoDeEfectos`.
- **Función (C):** `muelle(t, {w, z})` como función pura del tiempo. Parámetros: `z` 0,72–1,0 (1,0 para cámara y texto; 0,72–0,9 para sobreoscilación leve); `w` 15–35 rad/s (los valores del ejemplo son 19, 26 y 34).
- **Función (C):** `visibilidad(t, tin, tout, dOut)`. Parámetros: `dOut` 0,08–0,15 s (fuente 0,12 s); `desenfoqueMax` 6–12 px (fuente 10 px); `desplazamientoY` 8–20 px (fuente 16 px).
- **Render (R):** motion blur con `subframes` 2–8 (fuente 4) y ventana de obturador de un fotograma; la composición a 25 fps se renderiza a subfotogramas y se promedian.
- **Regla de render (R):** no usar `will-change` en elementos que la cámara escala.
- **Regla de bucle:** si el reel loopea, último fotograma = primer fotograma (cursor incluido), comprobado por diferencia de fotogramas.
- **Retícula de beats (Sonido, C):** rango de tempo 90–140 BPM (fuente: «Aim for ~120 BPM», `SKILL.md:52`); ajuste al pico medido del golpe; tolerancia a validar en el fixture.

## 5. Qué se descarta y por qué
- `references/prompts.md` como especificación: es el encargo de un cliente concreto (marca, logotipos, números reales); se toma solo la idea de «una forma que se transforma» como regla genérica.
- Legacy v1 (GSAP, HyperFrames guion con voz en off): se descarta.
- Pipeline Python de audio (numpy) tal cual: se reimplementa o se descarta.
- Logotipos, films y música de muestra: no se reutilizan.
- Pasos de serve por tailnet y rutas de VPS.

## 6. Cómo se comprobará que aporta
- **Fixture:** piloto de cócteles, tramo 2 (cambio de fondo oscuro y luz aislada), que es donde cambia el contenido dentro del mismo elemento.
- **Métricas:** error de entrada y salida frente a la referencia (objetivo ≤ 2 fotogramas a 25 fps); legibilidad del texto en el peor fotograma del intervalo con el mismo OCR del repo; comprobación de determinismo (render dos veces, mismo hash).
- Medición: pendiente.

**Decisión provisional:** parcial — muelles cerrados, `visibilidad` y motion blur; sin prompts del cliente, sin legacy ni pipeline Python.

## Verificación 28/11/2026
**Archivos leídos completos:** `SKILL.md`; `references/technique.md`; `references/prompts.md`; `README.md`; `NOTICE`; `LICENSE`; `.github/FUNDING.yml`; `legacy/` completo (`SKILL.md`, `CASE-STUDY.md`, `references/01` a `12`, `evals/`, `assets/`, `scripts/*.mjs` y `*.sh`, y `assets/frame-skeleton.html`). El código de `legacy/` lo leyó un subagente de solo lectura, con resumen por archivo. Imágenes de `examples/` y `legacy/` (webp y jpg): solo tipo y tamaño.
**SHA-256 de SKILL.md:** `acf8bfd76b6161e14420421552589ad6ba97cd36f004b9d955fe05c37991392f` (coincide).

**Citas verificadas** (`grep -n -F` sobre `vendor/skills/product-launch-motion@edbfb10/`):
- `references/technique.md:31-32` (muelles: «Damping 0.72–0.9 for a tiny overshoot, 1.0 for camera and text. A target that must *arrive* at T is» + «issued ~0.3 s early»; la cita parte en dos líneas).
- `references/technique.md:37` (`vis`, «enter on a spring, exit short and early»); `:39` (`(1 - e) * 10`, `16`).
- `references/technique.md:47` (edge split); `:74` (ventana de la canción); `:75` (`cue(g) = g · PERIOD/0.5 + PEAK_OFF`); `:86` (`subT(i)`); `:87` (`tmix=frames=4:weights='1 1 1 1'`).
- `SKILL.md:38` (regla 3, «Springs everywhere, a tiny overshoot at most. No bouncy easing.»); `:58` (regla 9, loops); `:108` (will-change); `:84` (Ask for inputs first); `:89` y `:90` (Show the plan, Do not wait for approval); `:72` (números reales, read-only); `:75` y `:76` (logos, campañas reales); `:52` («Aim for ~120 BPM», corregido: la ficha lo tenía en minúscula).

**Correcciones aplicadas:**
- BPM: la cita se corrige a «Aim for ~120 BPM» (`SKILL.md:52`).

**Lectura de la parte pendiente:** el `legacy/` es HyperFrames + GSAP (v1), con shell, `npx hyperframes`, `ffmpeg` y `/tmp/pal.png` en `legacy/references/12-deliverables.md:125`; nada se ejecuta de ello ni se incorpora. `README.md` confirma que la v2 es la que usamos como referencia (muelles, tmix) y que `NOTICE` excluye los films de muestra. Sin cambio en la decisión provisional.
