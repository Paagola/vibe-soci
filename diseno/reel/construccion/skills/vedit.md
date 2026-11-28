# vedit
**Procedencia:** dos repos con el mismo nombre y misma skill (`SKILL.md` idéntico, sha256 igual).
- Espejo: `https://github.com/OpenOrbitLabs/Vedit`, commit `bffaf134e7a1b63f005cd10200c627e93939d9da` (short `bffaf13`), en `vendor/skills/vedit@bffaf13/`. Versión más pequeña: sin app ni nube; su README enlaza al repo original.
- Original (elegido como fuente de referencia): `https://github.com/onetwothird/vedit`, commit `605a3a99ddd138c1a7cab28f20ead216d5a77a6a` (short `605a3a9`), en `vendor/skills/vedit-onetwothird@605a3a9/`. Versión posterior: añade transiciones, ventanas de palabras acotadas, capas de texto ancladas a momentos de la fuente, app Tauri, `cloud/` y `cloud_*.py`.
- Archivos leídos: `SKILL.md` (completo), `references/edl.md` (completo, en OpenOrbit; diff con el de onetwothird), `scripts/edl.py` (líneas 1-60 y 25-74; resto por índice de funciones), `scripts/reframe.py` y `scripts/transcribe.py` (índice de funciones y pasajes), `scripts/render.py` (índice), `scripts/captions.py` (cabecera), `README.md` (cabecera), `LICENSE`. En onetwothird: `SKILL.md` (sha), diff de `scripts/` y `references/edl.md` y `scripts/edl.py`.
- Licencia: MIT (archivo `LICENSE`, SPDX `MIT`). Ambos repos.
- sha256: `SKILL.md` `69db2b89a4950fbeb3da20d7e5daba8b318188059dc24795c7a8d7c67738edf6`; `references/edl.md` (OpenOrbit) `c9ae2a5d213443df667d9ef40ecf37f196fde86a4f557a3539764fe154c789e8`; `scripts/edl.py` (OpenOrbit) `62d521aaed57fc1b64f0219ea256b358ee0ec0b3a843fad0686008156aea3f23`; `scripts/edl.py` (onetwothird) `bdd3e744971305dbfe58f926cd4b7deb2faa3db4320c9091e5d6e3581524417a`.
- Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Montador (fase de primer corte y TimelineManifest) y Editor de voz / talking-head (solo si el SkillResolver detecta persona hablando). Contrato: `TimelineManifest` con formato de referencia `edl.json`; mapa origen → destino.

## 1. Qué decisión o tarea de nuestro flujo mejora
- Diseño del `TimelineManifest`: el EDL de vedit separa fuentes, clips por rango de palabras o de segundos, capas (overlays) ancladas al tiempo de salida, a una palabra o a una fuente, y bloque de audio y color. Es una referencia de formato para el manifiesto, no un motor.
- Ruta talking-head: el mapeo palabra → tiempo, el relleno (`pad`) y la detección de muletillas y tomas repetidas están resueltos en código.

## 2. Qué contiene de valor
- `references/edl.md` § «Clip fields» (OpenOrbit): «`words` | `[first, last]` word numbers from transcript.<src>.txt»; «`pad` | `[before, after]` seconds around `words` clips, never overlapping neighbor words».
- `references/edl.md` § «Overlay anchors (`at`)»: «`{"word": ["main", 135]}`: when that word is spoken in the edit (skipped if the word was cut)»; «`{"src": "main", "t": 92.3}`: source time mapped through the edit». Esto encaja con capas de texto en un TimelineManifest que sobreviven a cortes.
- `references/edl.md` § «Clip fields»: «`fit` | `crop` (fill), `blur` (fit over blurred fill — screen recordings to vertical), `pad` (letterbox)». Útil para formatos 9:16 de capturas.
- `SKILL.md` § «Editing judgment»: «for YouTube talking heads, cut pauses down to ~0.3–0.45 s. For Shorts, cut tighter (~0.2–0.3 s)»; «Hide jump cuts by alternating punch-ins (1.0 ↔ 1.10–1.15)»; «Keep `normalize` on (−14 LUFS for social/YouTube)».
- `scripts/transcribe.py` (`flag_retakes`, `mark_fillers`): detección de tomas repetidas (`⚠ possible flubbed take`) y muletillas; reutilizable como C de la ruta talking-head.
- `scripts/edl.py` (onetwothird) `word_range`: «Source-time span of words a..b with the clip pad applied, clamped to the midpoint of the neighbouring gaps». Evita que el relleno pise la palabra vecina.
- `SKILL.md` § «D. Story mode»: «Never invent a real person's voice or impersonate real people.» Regla útil.

## 3. Qué choca con nuestro sistema
- **Shell libre:** `SKILL.md` § «All commands go through one CLI» pide al agente ejecutar `vedit <command>`, `python SKILL/scripts/vedit.py`, `pip install -e` y `ffmpeg`. Choca con «Prohibido inventar shells libres desde modelos». Los scripts sí usan `subprocess` con listas de argumentos, sin `shell=True` (verificado por grep: ninguna ocurrencia).
- **Orquestador y estado propios:** el flujo escribe `raw.edit/` (transcript, `edl.json`, frames, `.render_cache/`). Choca con el expediente único del Productor.
- **Motores de voz fuera de la matriz:** `scripts/tts.py` y la skill ofrecen `edge` (edge-tts, servicio externo sin licencia revisada), `openai` y `elevenlabs`. Fuera de la matriz de sonido; ElevenLabs ya está en la matriz, edge-tts no.
- **Nube y app:** onetwothird trae `cloud/`, `cloud_*.py`, `studio_server.py`, app Tauri. Fuera de alcance.
- **Formato:** orientado a vídeo horizontal por defecto (`ASPECTS` con 16:9 primero), aunque incluye 9:16 y 1:1.
- **Reencuadre:** `reframe.py` usa detector Haar de OpenCV (`cv2.CascadeClassifier`), no MediaPipe. Distinto del detector que ya usa el estudio.
- **Piezas de fábrica:** `templates/fact_reels/`, `story` (skits con voces), `reels` de «fact a day»: no encajan con SOCIETY.
- Licencia MIT: compatible, con atribución.

## 4. Qué se incorpora y cómo
- **Formato de referencia** del `TimelineManifest`: campos `sources`, `clips` (`words` o `in`/`out`, `pad`), `overlays` con `at` por palabra o por fuente. Se escribe como esquema Zod propio, versión `@1`, con conversión a `edl.json` solo para exportar.
- **Regla de anclaje:** cualquier capa de texto se ancla a una palabra o a un momento de la fuente, no a un segundo de salida (se cae si su palabra se corta).
- **Reglas de ritmo** como checklist del Montador: pausas 0.3–0.45 s en largo, 0.2–0.3 s en shorts; alternancia de punch-in en saltos de corte; no aplicar punch-in en capturas de pantalla.
- **C candidatas:** `word_range` (relleno acotado al punto medio de huecos) y `flag_retakes` (tomas repetidas) como funciones deterministas, reescritas en TypeScript, no copiadas.
- **Regla de voz:** no clonar ni atribuir frases a personas que no las dijeron.

## 5. Qué se descarta y por qué
- Su CLI, su `SKILL.md` como instrucciones al modelo (shell) y `raw.edit/` como estado.
- Todo lo de nube, app Tauri, `story`, `reels`, `multicam` y TTS externo (edge, OpenAI, ElevenLabs por esta vía): fuera del contrato.
- Pausas y «fact reels» como plantillas: no aportan.

## 6. Cómo se comprobará que aporta
- Fixture: piloto de cócteles (ruta de montaje) y, si hay persona hablando, un talking-head de prueba.
- Métrica: el `TimelineManifest` exportado a formato `edl` reproduce la duración del máster con diferencia ≤ 1 fotograma; ninguna palabra cortada a medias; ninguna capa de texto huérfana tras un corte.
- Medición: pendiente.

**Decisión provisional:** parcial — usar solo el formato de `edl.json` y la lógica de anclaje y relleno como referencia; sin CLI, sin shell del modelo y sin motores de voz fuera de la matriz.

## Verificación 28/11/2026
- Scripts de OpenOrbit leídos completos en esta verificación (subagente de solo lectura): `scripts/edl.py` (221, resto del 75 al 221), `reframe.py` (81), `transcribe.py` (200), `render.py` (381) y `captions.py` (194). `SKILL.md` tiene sha256 `69db2b89…edf6` en ambos repos (idénticos). `references/edl.md` y `SKILL.md` se comprobaron por citas con grep; `README.md` (369 líneas) solo por cabecera y búsqueda de comandos, sin lectura completa.
- Citas verificadas: `references/edl.md:63-81` (words, pad, fit, anclajes `at`); `SKILL.md:10` (CLI único); `SKILL.md:12` (`pip install`); `SKILL.md:35` (marcas `⚠ possible flubbed take`); `SKILL.md:70` (voces y «Never invent a real person's voice»), que está dentro de la sección «D. Story / skit mode» (`:62-74`); `SKILL.md:89-92` (pausas 0.3–0.45 s y 0.2–0.3 s, punch-in 1.0 ↔ 1.10–1.15, normalize −14 LUFS); `scripts/edl.py:16` (`ASPECTS`, 16:9 primero); `scripts/edl.py:29-30` (`word_range`); `scripts/transcribe.py:90,116` (`mark_fillers`, `flag_retakes`); `scripts/reframe.py:32-34` (`cv2.CascadeClassifier`, Haar).
- Verificado por grep: ninguna llamada con `shell=True` en `scripts/` (0 coincidencias); las llamadas a ffmpeg usan listas de argumentos.
- Hallazgos nuevos (no cambian la decisión, pero obligan a una regla de la skill): `render.py` pasa `-y` en el pase final (sobrescribe el destino sin aviso) y `captions.py:179` sobrescribe el `.srt` derivado. Ninguna comprobación impide que la salida sea la entrada. La skill `montaje-por-capas` lo recoge como regla de no sobrescribir.
- Corregidas: ninguna. Retiradas: ninguna.
- Decisión provisional: sin cambio.
