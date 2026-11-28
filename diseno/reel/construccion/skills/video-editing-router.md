# video-editing-router
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills · commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (`981466b`, 2026-11-23) · ruta `skills/video-editing-router/` · carpeta local `vendor/skills/agents-video-editing-skills@981466b/` · archivos leídos: `skills/video-editing-router/SKILL.md`; `LICENSE`; `NOTICE.md`; `package.json` (campo `license`) · licencia: `LICENSE` (MIT, SPDX `MIT`) · sha256 SKILL.md: `69ae09c5c45afb077aaff3f3ef52c3b6a40ae507f31282552e7fea21f86959de` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Montador (fase de montaje, rutas de transformación), entrada para `TimelineManifest`. Matriz sección 4: Montador. Sin contrato propio: sería una regla de entrada, no una herramienta.

## 1. Qué decisión o tarea de nuestro flujo mejora
Elegir ruta de montaje y comprobar que el máster no se sobrescribe y que se sondea la entrada antes de procesar. En nuestro flujo esa decisión ya la toma el Productor (comanda y tipos de tarea), así que el router solo aporta reglas de higiene del Montador.

## 2. Qué contiene de valor
- `SKILL.md` § «Step 3: Rules that apply to every route», reglas 1-6: «**Never overwrite the source.** Write to a new path (`out/`, `build/`). Keep raw footage read-only.»; «**Probe before processing.** Resolution, fps, codec, duration, audio streams.»; «**Draft first, final second.**»; «**Text must be deterministic.** AI video models garble in-frame text. Add names, prices, and captions as an overlay step.»; «**One master, many exports.**»; «**Report what you made.**»
- `SKILL.md` § «Step 4»: lista de datos mínimos antes de empezar (objetivo, plataforma, duración, activos, marca).

## 3. Qué choca con nuestro sistema
- **Shell libre para el modelo:** § «Step 2: Check the environment» indica ejecutar `ffmpeg -version`, `ffprobe -version`, `node --version`, `python --version`. Choca con «Prohibido inventar shells libres desde modelos». Solo podría valer como comprobación de arranque hecha por código.
- **Formato horizontal por defecto:** § «Step 4»: «Assume sensible defaults (1920x1080, 30 fps, H.264 + AAC)». Choca con 1080×1920, 9:16 y 25 fps del reel.
- **Rutas de otros motores:** Remotion, moviepy, `captions-subtitles`, `voiceover-tts`, `screen-recording-demos`, `remotion-programmatic-video`. Choca con la lista de herramientas (C, F, G, H, R) y con «Las librerías de motion graphics no generan vídeo» (HyperFrames). Remotion tiene licencia comercial restringida (ver NOTICE.md y sección 4 de la especificación).
- **Estado propio:** «Ask only what is missing» y «Assume sensible defaults» dejan decisiones al modelo sin registro en el expediente.
- **Licencia:** MIT (sin conflicto). `NOTICE.md` indica que los textos derivan de `claude-code-video-toolkit` (MIT, Digital Samba 2024): si se copia texto, debe conservarse ese aviso.

## 4. Qué se incorpora y cómo
- Reglas 1, 2, 3, 4, 5 y 6 como **checklist del Montador** en la skill interna `recursos/reel/skills/montaje/`, reescritas en español, con «máster» y «TimelineManifest».
- Regla 2 («sondear antes de procesar») → función C `sondearVideo` (FFprobe con argumentos validados, Zod).
- Regla 1 («no sobrescribir») → comprobación en código: la ruta de salida no puede ser la de entrada (ver `dest == source` en `export_platforms.py`, sección 2 de `platform-export.md`).
- Regla 4 («texto determinista») → fijada como regla de `TypographySpec`: los rótulos se pintan con `MotorTexto`, nunca dentro del vídeo generado.

## 5. Qué se descarta y por qué
- Tabla de rutas y skills de otros motores: no aplica a Nano/Magi/HyperFrames.
- Paso «Check the environment» (shell): choca con la regla de shell.
- Valores por defecto 1920×1080 y 30 fps: contradicen la especificación del reel.
- Idea de «router» como entrada: el encaminamiento lo hace el `SkillResolver` y el Productor.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles y Torre de Vega. Métrica: en cada fase de montaje, el 100 % de los másters tienen sondeo previo registrado en el expediente y ninguna salida sobrescribe la entrada (comprobación automática). Medición: pendiente.

**Decisión provisional:** parcial — solo las reglas 1-6 como checklist del Montador; se descarta el router y su paso de shell.

## Verificación 28/11/2026
- Leído completo: `skills/video-editing-router/SKILL.md` (51 líneas). sha256 `69ae09c5…959de` coincide. `LICENSE`, `NOTICE.md` y `package.json` leídos en la fase anterior (MIT).
- Citas verificadas: reglas 1-6 en `SKILL.md:42-47`; «Step 2» (`:27-32`, incluye `ffmpeg -version`); «Step 4» (`:49-51`, incluye «Assume sensible defaults (1920x1080, 30 fps, H.264 + AAC)»).
- Corregidas: ninguna. Retiradas: ninguna.
- Decisión provisional: sin cambio.
