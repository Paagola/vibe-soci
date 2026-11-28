# voiceover-tts
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills, commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (981466b, 2026-11-23), ruta `skills/voiceover-tts/`. Archivos leídos: `skills/voiceover-tts/SKILL.md` (92 líneas; sin referencias, ejemplos ni scripts propios). Contexto leído: `LICENSE`, `NOTICE.md`. Carpeta local: `vendor/skills/agents-video-editing-skills@981466b/`. Licencia: MIT (`LICENSE`, SPDX `MIT`); NOTICE.md indica origen en claude-code-video-toolkit (MIT, Digital Samba, 2024). sha256 de SKILL.md: `7b8e4cb45682454909dead69e4f1c6984563aa5d2b91665ac3501bd600d82d91`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Sonido (locución por escena); el Productor ejecuta la llamada de pago. Fase: sonido, después del guion y antes del montaje; fase exacta pendiente en el plan. Contrato: `AudioEscena[]` (un fichero por escena, duración medida, palabras por minuto, procedencia y licencia de la voz).

## 1. Qué decisión o tarea de nuestro flujo mejora
Decide cómo se prepara el guion para hablarlo, cómo se genera y mide la locución por escena y cuándo hay que reescribir en vez de estirar el audio. La voz marca el ritmo del reel, así que la skill ayuda a fijar tiempos antes del montaje.

## 2. Qué contiene de valor
- `§ Prepare the script for speech`: «Split into **one file per scene** (`audio/scene-01.mp3`). Per-scene files let you re-record one line and keep timing flexible.»
- Mismo apartado: «Write numbers, units and acronyms as spoken»; «Put hard names in a pronunciation list and test them in a short sample first.»
- `§ Measure and pace`: «Target 140 to 160 words per minute»; «Re-generate ... or trim the text if a scene is above 180 wpm»; «Do not time-stretch speech by more than about 10 percent; it sounds synthetic. Rewrite instead.»
- `§ Clean up recorded voice`: `highpass=f=80`, `acompressor ... ratio=3`, `loudnorm=I=-16:TP=-1.5:LRA=11`, y recorte de silencios con `silenceremove`.
- `§ Assemble`: unión por escenas con 0,4 s de hueco (`apad=pad_dur=0.4` + `concat`).
- `§ Ethics and rights`: «Clone a voice only with the speaker's explicit permission»; «Disclose synthetic voice where platform rules or law require it»; «Check the TTS provider's license for commercial use.»

## 3. Qué choca con nuestro sistema
- **Motores de TTS (choque directo):** la tabla de motores incluye OpenAI TTS (no está en la matriz), Piper y Kokoro (la matriz los menciona solo como local, sin fijar uso) y ElevenLabs (en la matriz, por API con licencia y condiciones de datos registradas). La matriz fija ElevenLabs como servicio permitido para la fase de sonido; OpenAI TTS queda fuera.
- **Gasto:** ElevenLabs cobra por caracteres. El ejemplo de REST (`requests.post`) gasta directamente desde el código del agente. Debe ir solo por el Productor, con tope y registro, igual que Nano y Magi.
- **Shell y Python:** el fragmento de `ffmpeg` dentro de Python (`subprocess.run`) y los heredocs son ejecución libre. Se sustituyen por la herramienta F con argumentos validados (Zod).
- **Lenguaje:** el ejemplo es Python con `requests`; nuestro stack es TypeScript. Se reescribe como adaptador en `src/adaptadores/` detrás de un puerto (`ProveedorVoz`).
- **Loudness:** `loudnorm=I=-16:TP=-1.5` queda dentro de nuestro rango (-14 a -16 LUFS y ≤ -1 dBTP), pero la skill usa -16 como valor del cleanup y no lo fija como objetivo final; el objetivo final lo fija `audio-mixing`.
- **Clonado de voz:** la skill lo permite con consentimiento. Nosotros no clonamos en esta fase; si se hiciera, exige registro de consentimiento en el expediente.
- **Licencia:** MIT (compatible), pero los servicios TTS tienen sus propios términos; se registra la licencia de cada pista.

## 4. Qué se incorpora y cómo
- Regla (checklist C): números, unidades y siglas escritos como se hablan; lista de pronunciación por local; muestra corta antes de la escena completa.
- Regla de ritmo (C): 140–160 wpm objetivo; > 180 wpm → reescribir o regenerar (no estirar > 10 %). Parámetros en el `CatalogoDeEfectos` o en la config del Sonido.
- Un fichero por escena: `AudioEscena` con `duracionSegundos` medida por `ffprobe` (herramienta F).
- Unión de escenas: función C que construye el filtro con argumentos validados (no shell escrito por el modelo).
- Limpieza de voz grabada: receta F con argumentos fijos (`highpass`, `acompressor`, `silenceremove`); no se usa para TTS.
- Ética: registro de procedencia y licencia de la voz en el expediente; aviso de voz sintética si la plataforma lo exige.

## 5. Qué se descarta y por qué
- OpenAI TTS, Piper y Kokoro como motor por defecto: fuera de la matriz; Kokoro/Piper solo como alternativa local si se decide después.
- Llamada REST directa desde agente: viola el principio «solo el Productor gasta».
- Scripts Python con `subprocess` y heredocs: shell libre.
- Clonado de voz: no hace falta en el piloto.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (guion con escenas) y Torre de Vega. Métricas: (a) cada escena ≤ 180 wpm y ≥ 140 wpm tras medición; (b) el estiramiento aplicado ≤ 10 %; (c) duración de cada `AudioEscena` coincide con el tiempo del plan con tolerancia de 1 fotograma (40 ms a 25 fps); (d) cero llamadas de pago fuera del Productor (test de registro de gasto). Medición: pendiente.

**Decisión provisional:** parcial — incorporar la preparación del guion, el ritmo en wpm y el fichero por escena; descartar motores fuera de matriz, llamadas de pago desde agente y scripts con shell.

## Verificación 28/11/2026
- Archivos leídos completos: `vendor/skills/agents-video-editing-skills@981466b/skills/voiceover-tts/SKILL.md` (92 líneas). `LICENSE` y `NOTICE.md` comprobados por grep (MIT en `LICENSE:1`).
- sha256 de `SKILL.md` coincide con la cabecera: `7b8e4cb4…d82d91`.
- Citas verificadas: tabla de motores, con OpenAI TTS, Kokoro, Piper y ElevenLabs (`skills/voiceover-tts/SKILL.md:12-18`); claves en variables de entorno (`:20`); números escritos como se hablan (`:24`); un fichero por escena (`:27`); 140 a 160 wpm y reescritura por encima de 180 wpm (`:54`); no estirar más de un 10 % (`:55`); unión con 0,4 s (`:73`); clonado solo con permiso (`:90`); licencia del proveedor TTS (`:92`).
- Citas corregidas: ninguna. Citas retiradas: ninguna.
- Decisión provisional: sin cambios.
