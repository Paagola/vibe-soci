# platform-export
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills · commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (`981466b`, 2026-11-23) · ruta `skills/platform-export/` · carpeta local `vendor/skills/agents-video-editing-skills@981466b/` · archivos leídos: `skills/platform-export/SKILL.md`; `skills/platform-export/scripts/export_platforms.py`; `LICENSE`; `NOTICE.md`; `package.json` (campo `license`) · licencia: `LICENSE` (MIT, SPDX `MIT`) · sha256 SKILL.md: `95e6a8c2a9a012ab0d33779ad8a296aa54670fa2ab29f7779d8962bb77fa51f8` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Productor (fase de entrega, código) y Montador (preview). Contrato: perfil de entrega de Instagram Reels dentro de la comanda y registro de la exportación.

## 1. Qué decisión o tarea de nuestro flujo mejora
Decidir cómo se exporta el máster aprobado para Instagram Reels: resolución, códec, audio y tamaño. Sustituye parámetros improvisados por un perfil fijo.

## 2. Qué contiene de valor
- § «Master settings» (`SKILL.md:12`): «H.264 (`libx264`), `yuv420p`, 30 fps (or source fps), CRF 16 to 18, AAC 192 to 256 kbps at 48 kHz, `-movflags +faststart`.» (verificada)
- § «Targets», fila Instagram Reels (`SKILL.md:24`): «9:16 | 1080x1920 | up to 90 s | 4 GB». (verificada)
- § «Recipes», receta «Vertical» (`SKILL.md:35-36`): `scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2` con `-c:v libx264 -crf 18 -c:a aac -b:a 192k -movflags +faststart`. (verificada). La receta no fija `-profile:v` ni `-preset` ni `loudnorm`.
- § «Loudness» (`SKILL.md:51-57`): «Normalize speech content to about -14 LUFS integrated (streaming norm), true peak -1.5 dB» (verificada: `SKILL.md:51`), con `loudnorm=I=-14:TP=-1.5:LRA=11` (verificada: `SKILL.md:54`); «run `loudnorm` twice» (verificada: `SKILL.md:57`, junto con `print_format=json`).
- § «Checklist» (`SKILL.md:70-73`): abre en `<video>` (H.264, yuv420p, faststart) (verificada: `SKILL.md:70`); tamaño bajo límite; subtítulos quemados o SRT; miniatura aparte (verificada: `SKILL.md:73`, remite a `thumbnails`).
- `scripts/export_platforms.py` (leído entero, 112 líneas): CLI con `subprocess.run(cmd)` (verificada: `export_platforms.py:102`) y lista de argumentos (`build_command`, `:58-63`), sin shell; destino en `out/` (`:70`); comprobación «would overwrite the source» (verificada: `:94`); `--dry-run` (`:71`). Objetivos: `youtube`, `vertical`, `x`, `linkedin`, `web`, `webm` (`:22-55`).

**Perfil exacto de Instagram Reels que propone la skill:**
- Resolución 1080×1920, aspecto 9:16, duración hasta 90 s, tamaño hasta 4 GB (`SKILL.md:24`).
- Fps: 30 o el fps de origen (`SKILL.md:12`); no fija 25. La fila de la tabla no lo indica.
- Códec: H.264 `libx264`, `yuv420p`; `-profile:v` no fijado en la receta «vertical» (`SKILL.md:36`).
- Calidad: CRF 18 (`SKILL.md:36`); sin `preset` en la receta vertical; la skill no fija bitrate de vídeo.
- Audio: AAC 192 kbps, 48 kHz (`export_platforms.py:18`, `AAC = [..., "-ar", "48000"]`; la receta vertical de `SKILL.md:36` no fija `-ar`). Corregido: la ficha decía «48 kHz» sin separar que el 48 kHz viene del script, no de la receta.
- `+faststart` (`SKILL.md:36`; `export_platforms.py:19`).
- LUFS: la skill no tiene perfil de Reels. Su regla general para voz es −14 LUFS integrado, true peak −1,5 dB (`SKILL.md:51`); la receta «vertical» **no aplica `loudnorm`** (`SKILL.md:36`), y el script tampoco (`export_platforms.py:28-33`, vertical; ningún objetivo del script usa `loudnorm`).

## 3. Qué choca con nuestro sistema
- **Fps:** «30 fps (or source fps)» (`SKILL.md:12`). Choca con 25 fps del reel; se fija 25 en la especificación.
- **True peak:** −1,5 dBTP en la skill (`SKILL.md:51`) frente a «≤ −1 dBTP» de nuestra especificación (`video-qa/SKILL.md:55`, que también dice −1). Prevalece la nuestra.
- **Rango de loudness:** la skill fija −14 para voz (`SKILL.md:51`); nuestra especificación pide −14 a −16 LUFS. Se toma el rango propio.
- **Lenguaje de shell:** la receta y el CLI son para ejecución directa (`SKILL.md:31-46`). El CLI en Python choca con la pila (TypeScript/Node) y con «FFmpeg con argumentos validados desde código».
- **Formato horizontal por defecto:** el script y la tabla incluyen YouTube, X, LinkedIn y web (`SKILL.md:18-27`; `export_platforms.py:22-55`); no se usan.
- **Licencia:** MIT (`LICENSE:1`; `package.json:31`). Atribución de `NOTICE.md` (`claude-code-video-toolkit`, MIT, Digital Samba, `NOTICE.md:3-5`) si se copia texto.

## 4. Qué se incorpora y cómo
- Perfil `instagram_reels` en el Productor (código): 1080×1920, 9:16, ≤ 90 s, ≤ 4 GB, 25 fps (del máster), libx264 `yuv420p`, CRF 18, AAC 192 kbps 48 kHz, `+faststart`, sin `loudnorm` aplicado por la skill: la medición de LUFS y TP la hace `video-qa` contra la especificación.
- Receta «vertical» → función C con argumentos validados (Zod), sin shell.
- Regla «derivar de un máster; no volver a renderizar por plataforma» (`SKILL.md:8`) → principio del Productor.

## 5. Qué se descarta y por qué
- Perfiles YouTube, X, LinkedIn, web y WebM: fuera del alcance del reel.
- CLI Python: se reescribe en TypeScript dentro del Productor.
- Fps 30, TP −1,5 y LUFS sin medir: contradicen la especificación.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles y Torre de Vega, exportados a perfil Reels. Métrica: 100 % de exportaciones con 1080×1920, 25 fps, yuv420p, H.264 + AAC 48 kHz, `faststart`, duración ≤ 90 s y tamaño ≤ 4 GB, verificado por `video-qa`. Medición: pendiente.

**Decisión provisional:** parcial — perfil de Reels y receta vertical como parámetros del Productor; se descarta el CLI Python y el fps 30.

## Verificación 28/11/2026
- Archivos leídos completos: `skills/platform-export/SKILL.md` (73 líneas), `skills/platform-export/scripts/export_platforms.py` (112 líneas), `LICENSE`, `NOTICE.md`, `package.json`.
- SHA-256 de `SKILL.md`: coincide (`95e6a8c2…fa51f8`).
- Citas: 14 verificadas con `grep -n -F`; 1 precisada (el 48 kHz del perfil viene del script, no de la receta vertical); 0 retiradas.
- Afirmaciones sobre el script: verificadas (`subprocess.run` con lista, sin shell; `--dry-run`; comprobación de sobrescritura; objetivos).
- Decisión provisional: **no cambia** (parcial).
