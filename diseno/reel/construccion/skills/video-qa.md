# video-qa
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills · commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (`981466b`, 2026-11-23) · ruta `skills/video-qa/` · carpeta local `vendor/skills/agents-video-editing-skills@981466b/` · archivos leídos: `skills/video-qa/SKILL.md`; `skills/video-qa/scripts/probe.py`; `LICENSE`; `NOTICE.md`; `package.json` (campo `license`) · licencia: `LICENSE` (MIT, SPDX `MIT`) · sha256 SKILL.md: `7cf1825dd06897448c99baf9561f47564f0884793c9c3c8b44a5917d980a9571` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Productor (QC final antes de entrega), Crítico de fidelidad (hojas y detectores), Crítico editorial (preview). Contrato: `VisualReviewReport` con incidencias, tiempos, responsable y reparación.

## 1. Qué decisión o tarea de nuestro flujo mejora
Decidir si un máster o una exportación pasa a entrega. Es la comprobación objetiva que el sistema necesita antes de aprobar, y la que más se parece a las comprobaciones de «lo objetivo va a código».

## 2. Qué contiene de valor
- § «4. Pass criteria», tabla (`SKILL.md:49-59`): contenedor abre y duración coincide con el plan (±1 s); resolución y aspecto del destino; fps constante y el planificado; `yuv420p`, H.264 + AAC; «Integrated loudness near target (-14 LUFS online) and true peak at most -1 dBTP» (verificada: `SKILL.md:55`); «No unintended black, silent or frozen sections» (`SKILL.md:56`); «Captions present where required and inside safe area» (verificada: `SKILL.md:57`); «Spelling of names, numbers, URLs verified»; «File size under platform limit» (verificada: `SKILL.md:59`).
- § «3. Automated detectors» (`SKILL.md:30-42`): `blackdetect=d=0.5:pix_th=0.10` (verificada: `SKILL.md:32`); `silencedetect=noise=-40dB:d=1.5` (verificada: `SKILL.md:35`); `freezedetect=n=-60dB:d=2` (verificada: `SKILL.md:38`); `ebur128=peak=true` (verificada: `SKILL.md:41`); `volumedetect` (verificada: `SKILL.md:42`).
- § «1. Run the probe script» (`SKILL.md:12-14`): `probe.py` con `--expect-width`, `--expect-height`, `--expect-fps`, `--max-mb`. El `--max-seconds` no aparece en la skill; existe en el script (`scripts/probe.py:46`). Corregido: la ficha citaba cinco opciones como de la skill.
- `scripts/probe.py` (leído entero, 130 líneas): comprueba duración > 0 (`:110`); tamaño máximo (`:112`); dimensiones impares (FAIL, `:86`); pix_fmt distinto de `yuv420p` (WARN, `:88`); códec de vídeo no habitual (WARN, `:90`); ausencia de audio (WARN, `:104`); VFR sospechado si `r_frame_rate` difiere de `avg_frame_rate` (WARN, `:100`); fps y dimensiones esperadas (FAIL, `:92-97`); códec de audio no habitual (WARN, `:107`); duración máxima (`:114`).
- § «5. Report» (`SKILL.md:63`): ruta, duración, resolución, fps, códecs, tamaño, loudness y lo no comprobable.
- § «Common fixes» (`SKILL.md:67-73`): `scale=trunc(iw/2)*2:trunc(ih/2)*2` para dimensiones impares; `-fps_mode cfr -r 30` para VFR (la fila usa 30, no 25; se descarta por la especificación).

**Criterios de aceptación que pueden pasar a código** (fila a fila de la tabla de § 4 y de los detectores):
1. Duración del máster frente al plan, tolerancia ±1 s (`SKILL.md:51`).
2. Dimensiones 1080×1920 y aspecto 9:16 (`SKILL.md:52`; el valor 1080×1920 viene de `platform-export/SKILL.md:24`).
3. fps constante 25 (`avg_frame_rate` = `r_frame_rate`). La skill no fija 25; viene de nuestra especificación (`SKILL.md:53`).
4. `yuv420p`, H.264 + AAC (`SKILL.md:54`).
5. LUFS integrado dentro del rango del reel (−14 a −16) y TP ≤ −1 dBTP (`ebur128`). Rango y TP de nuestra especificación; la skill dice «near target -14» y «at most -1 dBTP» (`SKILL.md:55`).
6. Sin negro, silencio ni congelado fuera de lo permitido (`blackdetect`, `silencedetect`, `freezedetect`) (`SKILL.md:56`).
7. Tamaño ≤ 4 GB (Reels). El límite viene de `platform-export/SKILL.md:24`, no de esta skill.
8. Sin dimensiones impares ni pix_fmt distinto (`probe.py:86-89`).
9. Ausencia de audio si el plan lo exige (`probe.py:104`).

No automatizables (quedan para críticos o persona): ritmo subjetivo, licencia musical, subtítulos en zona segura (requiere OCR), ortografía de nombres.

## 3. Qué choca con nuestro sistema
- **Shell para el modelo:** § «1» indica ejecutar `python scripts/probe.py` (`SKILL.md:13-14`) y § «3» indica `ffmpeg ... 2>&1 | grep` (`SKILL.md:32-42`). Choca con «FFmpeg con argumentos validados desde código» y con «Prohibido inventar shells libres».
- **Discrepancia interna:** § «1» dice que el script marca «no faststart hint» (`SKILL.md:17`), pero `probe.py` no lo comprueba (`grep -c -F faststart` devuelve 0). El criterio de `faststart` no está implementado.
- **Discrepancia de TP:** § «4» «at most -1 dBTP» (`SKILL.md:55`) frente a `platform-export` (−1,5, `platform-export/SKILL.md:51`). Se toma −1 de nuestra especificación.
- **Loudness no implementado en el script:** la medición LUFS es solo de shell en § «3» (`SKILL.md:41`); `probe.py` no mide loudness.
- **Fps 30 de ejemplo** y `--expect-fps 30` en la línea de uso (`SKILL.md:14`): se usa 25.
- **Remite a `audio-mixing`** en § «Common fixes» (`SKILL.md:72`; skill no incorporada).
- **Licencia:** MIT (`LICENSE:1`).

## 4. Qué se incorpora y cómo
- Criterios 1-9 → validador C `comprobarEntrega` en TypeScript con Zod, que devuelve `VisualReviewReport` con incidencias y tiempos.
- Detectores `blackdetect`, `silencedetect`, `freezedetect`, `ebur128` → herramienta F con argumentos validados; salida parseada por código, no por `grep`.
- Lógica FAIL/WARN de `probe.py` → reglas de `comprobarEntrega` (FAIL bloquea, WARN informa).
- Hoja de contacto de § «2» (`SKILL.md:23`) → la hace la herramienta de `thumbnails`.
- Implementar `faststart` como criterio propio (`moov` al inicio, comprobación con `ffprobe` o lectura de cabecera).

## 5. Qué se descarta y por qué
- Llamadas a `python scripts/probe.py` y a `grep` desde el modelo: choca con la regla de shell.
- Fps 30 y TP −1,5 de otras skills: contradicen la especificación.
- «Common fixes» con `audio-mixing`: fuera de la ruta de este reel.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles y Torre de Vega (másters exportados). Métrica: 100 % de másters con `comprobarEntrega` ejecutado antes de la aprobación; detección de los defectos sembrados (un fotograma negro, un tramo mudo, una pista a −10 LUFS, un fps de 24 y un tamaño de más) en 5 de 5 casos. Medición: pendiente.

**Decisión provisional:** incorporar — criterios 1-9 pasan a código con FFprobe/FFmpeg y Zod; se descartan las llamadas de shell y se corrige la discrepancia de TP.

## Verificación 28/11/2026
- Archivos leídos completos: `skills/video-qa/SKILL.md` (73 líneas), `skills/video-qa/scripts/probe.py` (130 líneas), `LICENSE`, `NOTICE.md`, `package.json` (campo `license`: MIT, `package.json:31`).
- SHA-256 de `SKILL.md`: coincide (`7cf1825d…a9571`).
- Citas: 17 verificadas con `grep -n -F`; 1 corregida (opciones de la línea de uso: `--max-seconds` no está en la skill, solo en el script); 0 retiradas.
- Afirmaciones sobre el script: verificadas línea a línea (sin `faststart`, sin loudness, FAIL/WARN como en la lista).
- Decisión provisional: **no cambia** (incorporar).
