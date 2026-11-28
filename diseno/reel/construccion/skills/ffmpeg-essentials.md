# ffmpeg-essentials
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills · commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (`981466b`, 2026-11-23) · ruta `skills/ffmpeg-essentials/` · carpeta local `vendor/skills/agents-video-editing-skills@981466b/` · archivos leídos: `skills/ffmpeg-essentials/SKILL.md`; `LICENSE`; `NOTICE.md`; `package.json` (campo `license`) · licencia: `LICENSE` (MIT, SPDX `MIT`) · sha256 SKILL.md: `87057a21ea007b579359a935efbcef10c93f700ae98e1413c1e93853a646017d` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Montador (transformaciones, corte limpio), Sonido (mezcla y `loudnorm`), Productor (QC y exportación, sin shell). Contrato: `TimelineManifest` y registro de `ffprobe` en el expediente.

## 1. Qué decisión o tarea de nuestro flujo mejora
Resolver problemas de reproducción y sincronía del máster (dimensiones impares, VFR, audio que deriva, recorte con copia de flujo) y dar a las herramientas F recetas de referencia para construir argumentos validados.

## 2. Qué contiene de valor
- § «Probe»: `ffprobe -v quiet -print_format json -show_format -show_streams input.mp4`.
- § «Trim»: «Re-encode instead of stream copy» (en Troubleshooting: «Black first frames after `-c copy` trim»); «Fast, no re-encode. Only lands on keyframes».
- § «Troubleshooting», tabla: `height not divisible by 2` → `scale=trunc(iw/2)*2:trunc(ih/2)*2`; «Audio drifts on variable frame rate phone clips» → `-vsync cfr -r 30` o `-fps_mode cfr`; «Plays in VLC, not in browser or phone» → `-c:v libx264 -pix_fmt yuv420p -movflags +faststart`.
- § «Compress», tabla CRF: Master/archive 16-18 slow; Production 20-22 medium; Web/preview 23-26 fast.
- § «Speed»: «`setpts` multiplier = 1 / speed. `atempo` accepts 0.5 to 2.0 per filter».
- § «Fades» y § «Images» (`ffmpeg -loop 1 -i still.png -t 5 ... -r 30`).

## 3. Qué choca con nuestro sistema
- **Shell redactado para el modelo:** todos los bloques son comandos de shell. Choca con «Prohibido inventar shells libres desde modelos» y con «FFmpeg se ejecuta con argumentos validados desde código».
- **Fps de referencia 30:** `-r 30`, `fps=30`, `-vsync cfr -r 30` y `CRF` de ejemplo. Choca con 25 fps.
- **Formato horizontal:** ejemplos con 1920×1080. Solo cambia el tamaño, no la lógica.
- **Salida a `out/`:** compatible con la regla de no sobrescribir, si se fija en código.
- **Licencia:** MIT. FFmpeg tiene licencia propia (LGPL/GPL según build), a revisar en la distribución.

## 4. Qué se incorpora y cómo
- Tabla de Troubleshooting → reglas de validación en `sondearVideo` y en el constructor de filtros (script envuelto como herramienta F, argumentos Zod).
- Tabla CRF → parámetros por finalidad (master, producción, preview) en el perfil de exportación.
- `setpts`/`atempo` → receta de velocidad para el Montador, solo con argumentos validados.
- `-fps_mode cfr` → argumento fijo del máster, no opcional.

## 5. Qué se descarta y por qué
- Recetas en forma de shell para ejecución por modelo: prohibidas.
- Ejemplos con 30 fps y 1920×1080: sustituidos por la especificación del reel.
- Recetas de GIF, speed-ramp y `-c copy` como ruta normal: fuera del reel.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (máster con fps y audio reales). Métrica: 0 errores de `ffprobe` tras el constructor de argumentos; fps constante 25 en el 100 % de los másters; deriva de audio < 40 ms en tramos de cambio de velocidad. Medición: pendiente.

**Decisión provisional:** parcial — tabla de Troubleshooting y CRF como reglas; se descartan los comandos de shell.

## Verificación 28/11/2026
- Leído completo: `skills/ffmpeg-essentials/SKILL.md` (135 líneas). sha256 `87057a21…6017d` coincide.
- Citas verificadas: «Probe» (`:10-17`); «Trim» (`:20-26`); «Compress» con la tabla CRF (`:60-72`: master/archive 16-18 slow; production 20-22 medium; web/preview 23-26 fast); «Speed» (`:75-86`); «Images» (`:110-115`); «Troubleshooting» (`:118-126`, incluidas las filas de `height not divisible by 2`, VLC/navegador, VFR y `-c copy`).
- Corregidas: la cita de Trim «Only lands on keyframes» se completa con el texto original: «Fast, no re-encode. Only lands on keyframes, so the start can be off by seconds.» (`:26`).
- Retiradas: ninguna.
- Decisión provisional: sin cambio.
