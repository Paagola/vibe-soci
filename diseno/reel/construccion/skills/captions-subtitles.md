# captions-subtitles
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills, commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (981466b, 2026-11-23), ruta `skills/captions-subtitles/`. Archivos leídos: `skills/captions-subtitles/SKILL.md` (104 líneas; la skill no tiene referencias, ejemplos ni scripts propios). Contexto leído: `LICENSE`, `NOTICE.md`. Carpeta local: `vendor/skills/agents-video-editing-skills@981466b/`. Licencia: MIT (`LICENSE`, SPDX `MIT`); NOTICE.md indica que deriva de claude-code-video-toolkit (MIT, Digital Samba, 2024). sha256 de SKILL.md: `f4a6cb4f0fedbb9e3a7a20f6d45ba7500be7cd32c50c1febef088c55bbe540f2`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Sonido (subtítulos y alineación de voz); Editor de voz/talking-head (solo si aplica, tiempos por palabra); Crítico editorial/social (lectura móvil sin sonido). Fase: la de sonido y montaje según la matriz de la sección 4 de PROMPT-CONSTRUCCION-SISTEMA-REELS.md; fase exacta pendiente de fijar en el plan. Contrato: lista de cues (`CueSheet`) validada, con tiempos del guion y no de la transcripción; rótulos renderizados por el compositor existente.

## 1. Qué decisión o tarea de nuestro flujo mejora
Decide cómo se transcribe la voz, cómo se parten los textos en bloques legibles y cómo se resaltan las palabras en el máster vertical. Los reels de hostelería se ven sin sonido en gran parte, así que el subtitulado forma parte del montaje.

## 2. Qué contiene de valor
- `SKILL.md § 1. Transcribe`: «**If the script already exists** (you generated the voiceover from it), do not trust the transcript's wording. Use the script text and use Whisper only for timing (forced alignment). This keeps names and numbers exact.» Encaja con nuestro flujo, donde el guion de voz existe antes del montaje.
- `§ 1`: «Extract clean audio first for better results» con `ffmpeg -vn -ac 1 -ar 16000` (receta a convertir en argumentos validados, ver § 3).
- `§ 2. Fix the text`: «Proofread proper nouns, product names, numbers.» Aplica a nombres de platos y del local, que pasan por el cotejo de `src/dominio/cotejo.ts`.
- `§ 3. Readability rules`: «Max 2 lines, about 42 characters per line (about 20 for vertical video)»; «Reading speed under 17 characters per second; minimum cue length 1 second»; «Cues must not overlap. Keep a 2 frame gap or none.» Son reglas comprobables por código.
- `§ 5`: «Generate an ASS file with one event per word group (2 to 4 words), and use the `\k` karaoke tag» y «placed in the lower-middle third, not the very bottom (platform UI covers it).»
- `§ 6`: «Burned-in version for social platforms» y SRT/VTT aparte para la entrega.
- `Translate`: «Translate cue text, not timing.» Relevante solo si hay versiones en otro idioma (no previsto).

## 3. Qué choca con nuestro sistema
- **Motores de generación/servicios:** Whisper (openai-whisper y faster-whisper) está en la matriz como C (Whisper/WhisperX). Sin choque, pero la skill no fija el motor; lo fijamos nosotros. No hay TTS en esta skill.
- **MCP:** no usa.
- **Orquestador/estado propio:** no tiene estado; escribe ficheros SRT/ASS en disco. Hay que pasar la salida al expediente (`CueSheet`) y no dejar archivos sueltos.
- **Formato:** la sección 5 usa `PlayResX 1080 / PlayResY 1920`, compatible con nuestro canvas. Los ejemplos de ffmpeg (`subtitles=`, `ass=`) son líneas de shell para filtros: el modelo no las escribe; se sustituyen por la función C del compositor (`MotorTexto`) o por la herramienta F con argumentos validados.
- **Shell libre:** las recetas `ffmpeg ...` y los heredocs de Python (`python - <<'PY'`) son shell generado a mano. Incumplen la regla «los modelos no escriben shell libre» si se dejan como instrucción al agente.
- **Licencia:** MIT, compatible con uso comercial; hay que conservar el aviso de copyright si se copia texto (en este caso, se reescribe en español).
- **Instrucciones que dejan gastar:** no se gasta; ninguna llamada de pago.
- **Tamaños:** «about 20 for vertical video» y 70–90 px de la skill de vertical-shorts se deben fijar en el `TypographySpec` de la marca, no en esta skill.

## 4. Qué se incorpora y cómo
- Regla: el texto de los subtítulos sale del guion de voz; Whisper/WhisperX solo calcula tiempos (forced alignment). Función C: `alinearGuionConVoz`.
- Checklist C (validador Zod + código): ≤ 2 líneas, ≤ 20 caracteres por línea en vertical, ≤ 17 car/s, duración mínima 1 s, sin solapes, hueco 0 o 2 fotogramas, sin cortar nombres propios.
- Resaltado por palabra: se implementa en el compositor (`MotorTexto`) como parámetro del `CatalogoDeEfectos` (grupos de 2–4 palabras, palabra activa en color de acento), no con ASS.
- Posición: franja media-inferior, parámetro compartido con safe zones (ver `vertical-shorts`).
- Entrega: SRT/VTT como fichero aparte; subtítulos quemados solo en el máster.

## 5. Qué se descarta y por qué
- Tabla de motores TTS y recetas de Whisper/faster-whisper como instrucción de agente: el motor se fija en código, no en la skill.
- Recetas ffmpeg de quemado (`subtitles=`, `ass=`) y el heredoc Python: se sustituyen por código del compositor.
- Traducción y subtítulos en varios idiomas: fuera de alcance del reel actual.
- Ejemplo de cabecera ASS con colores: se usa el `TypographySpec` de la marca.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (guion de voz existente) y Torre de Vega. Métricas: (a) 0 cues fuera de las reglas de § 3 tras validación; (b) tiempos de cada palabra dentro de ±100 ms del audio de voz; (c) ausencia de nombres de platos o del local mal escritos respecto al guion (cotejo); (d) el peor fotograma del intervalo pasa OCR legible. Medición: pendiente.

**Decisión provisional:** parcial — incorporar la regla «texto del guion + Whisper solo para tiempos» y las reglas de legibilidad; descartar las recetas ffmpeg/ASS y el motor de subtítulos de la skill.

## Verificación 28/11/2026
- Archivos leídos completos: `vendor/skills/agents-video-editing-skills@981466b/skills/captions-subtitles/SKILL.md` (104 líneas). `LICENSE` y `NOTICE.md` comprobados por grep (MIT en `LICENSE:1`).
- sha256 de `SKILL.md` coincide con la cabecera: `f4a6cb4f…540f2`.
- Citas verificadas: extracción de audio (`skills/captions-subtitles/SKILL.md:27`); guion como fuente de texto con Whisper solo para tiempos (`:35`); revisión de nombres propios (`:39`); límites de línea y caracteres (`:56`); velocidad de lectura y duración mínima (`:57`); solapes (`:59`); grupos de 2 a 4 palabras con `\k` y franja media-inferior (`:75`); traducción solo del texto (`:104`).
- Citas corregidas: ninguna. Citas retiradas: ninguna.
- Decisión provisional: sin cambios.
