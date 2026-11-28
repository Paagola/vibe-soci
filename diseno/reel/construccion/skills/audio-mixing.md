# audio-mixing
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills, commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (981466b, 2026-11-23), ruta `skills/audio-mixing/`. Archivos leídos: `skills/audio-mixing/SKILL.md` (86 líneas; sin referencias, ejemplos ni scripts propios). Contexto leído: `LICENSE`, `NOTICE.md`. Carpeta local: `vendor/skills/agents-video-editing-skills@981466b/`. Licencia: MIT (`LICENSE`, SPDX `MIT`); NOTICE.md indica origen en claude-code-video-toolkit (MIT, Digital Samba, 2024). sha256 de SKILL.md: `66acde6cb9897be5e2ac83adc50239bad3bbadfba9998a7cb10ff0af140aa809`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Sonido (mezcla, ducking, normalización). Fase: mezcla final, después de la voz y la música, antes de la entrega. Contrato: `MezclaFinal` con medidas de loudness (LUFS integrado, dBTP, LRA) y procedencia de cada pista.

## 1. Qué decisión o tarea de nuestro flujo mejora
Decide niveles de voz y música, ducking bajo la locución, fundidos y la normalización final. Es la pieza que cumple el objetivo de −14 a −16 LUFS y ≤ −1 dBTP del sistema.

## 2. Qué contiene de valor
- Tabla `§ Level targets`: «Final mix, online video | about -14 LUFS integrated, true peak at most -1.5 dBTP»; «Music under speech | 15 to 25 dB below voice, roughly volume 0.08 to 0.2»; «Music alone (intro/outro) | Raise to about 0.5 to 0.8».
- `§ Mix voice and music`: «`duration=first` ends the mix with the voice. `normalize=0` (recent FFmpeg) keeps your levels instead of dividing by input count.»
- `§ Auto-ducking`: «Tune `threshold` (lower reacts to quieter speech) and `release` (longer is smoother). Set the music base level with `volume=` first so ducking has less to do.»
- `§ Normalize loudness`: medición de dos pasadas: «Measure first for accuracy ... then pass the measured_* values as measured_I, measured_TP, measured_LRA, measured_thresh with linear=true». Es el procedimiento correcto para cumplir el objetivo.
- `§ Fades`: fundidos de entrada y salida con duración conocida.
- `§ Choosing music`: «Pick instrumental tracks for voiceover»; «royalty-free is not the same as free for commercial use. Keep attribution text if required»; «For AI-generated music, review the provider's commercial terms.»
- `§ Checks`: escucha de los primeros 10 s y un pasaje tranquilo; prueba en altavoces de portátil y auriculares.

## 3. Qué choca con nuestro sistema
- **Motores/servicios de música:** la skill no fija proveedor. La matriz permite ACE-Step (música) y ElevenLabs (SFX/voz) con registro de licencia por pista. Hay que fijarlo en código, no en la skill.
- **Shell libre:** todos los bloques son comandos `ffmpeg` con `filter_complex` escritos a mano. Ningún modelo debe escribirlos; se convierten en argumentos validados de la herramienta F.
- **Comprobación de picos:** el check `volumedetect` mide `max_volume` (dB de muestra) y no el true peak en dBTP. Nuestra regla exige ≤ −1 dBTP, así que hay que usar medida EBU R128 (`ebur128` / `loudnorm` con `print_format=json`, `measured_TP`).
- **Objetivo de LUFS:** la skill da −14 para online y −16 para podcast. Nuestro rango es −14 a −16; se fija un valor único por tipo de pieza en la config.
- **Licencia:** MIT, compatible. La música no viene con la skill; cada pista necesita su licencia registrada.
- **Gasto:** no hay llamadas de pago en la skill; si la música se genera con ACE-Step o ElevenLabs, el gasto lo hace el Productor.

## 4. Qué se incorpora y cómo
- Objetivos como parámetros de la mezcla: LUFS integrado −14 (o −15/−16 según acuerdo), TP ≤ −1,5 dBTP (queda dentro de nuestro ≤ −1 dBTP), LRA 11.
- Receta de dos pasadas como herramienta F: medir → normalizar con `linear=true` y los valores medidos. Función C `normalizarLoudness(medidas)`.
- Ducking: parámetros de `sidechaincompress` (`threshold`, `ratio`, `attack`, `release`) con valores de la skill como punto de partida, a validar en el piloto.
- Niveles: voz a unos −6 dBFS antes de normalizar; música −15 a −25 dB bajo la voz; intro/outro a 0,5–0,8 de volumen.
- Fundidos: parámetros de la escena (`afade` in/out) calculados a partir de la duración medida.
- Comprobación final C: TP ≤ −1 dBTP, LUFS en rango, sin clipping; registro en `MezclaFinal`.
- Checklist de escucha (humana) en la revisión final, no como paso automático.

## 5. Qué se descarta y por qué
- Recetas `ffmpeg` literales como instrucción del agente: shell libre.
- `volumedetect` como criterio de salida: no mide dBTP.
- Podcast a −16 y broadcast EBU R128 a −23: fuera de nuestro objetivo de reels.
- Consejo genérico de «royalty-free»: sustituido por registro de licencia en expediente.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles y Torre de Vega (mezcla con voz y música). Métricas: (a) LUFS integrado entre −16 y −14 y TP ≤ −1 dBTP medidos con EBU R128 en el máster final; (b) diferencia de nivel voz–música entre 15 y 25 dB en tramos con voz; (c) ninguna pista sin licencia registrada; (d) la medida de la segunda pasada coincide con la objetivo ±0,5 LU. Medición: pendiente.

**Decisión provisional:** incorporar — objetivos de loudness, receta de dos pasadas y ducking como parámetros; sustituir el criterio `volumedetect` por medida EBU R128 y quitar el shell.

## Verificación 28/11/2026
- Archivos leídos completos: `vendor/skills/agents-video-editing-skills@981466b/skills/audio-mixing/SKILL.md` (86 líneas). `LICENSE` y `NOTICE.md` comprobados por grep: MIT (`LICENSE:1`) y origen en claude-code-video-toolkit (`NOTICE.md:3`).
- sha256 de `SKILL.md` coincide con la cabecera: `66acde6c…aa809`.
- Citas verificadas: tabla de niveles (`skills/audio-mixing/SKILL.md:14, 17, 18, 19`); `duration=first` y `normalize=0` (`:29`); `threshold` y `release` (`:41`); `measured_*` con `linear=true` (`:64`); instrumentales (`:77`); royalty-free y atribución (`:79`); `volumedetect` con `max_volume` (`:86`).
- Citas corregidas: ninguna. Citas retiradas: ninguna.
- Decisión provisional: sin cambios.
