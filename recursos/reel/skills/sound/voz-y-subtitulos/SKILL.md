---
id: voz-y-subtitulos
rol: sound
version: 1.0.0
fuentes: [voiceover-tts@981466b, captions-subtitles@981466b, vertical-shorts@981466b]
---
# Voz y subtítulos

## Cuándo se usa
Encargo del rol `sound` en la fase de locución, antes del montaje, y después en la de subtítulos. Sale un `AgentResult` con un fichero de audio por escena (con su duración medida y su procedencia) y la lista de cues del expediente, con tiempos por palabra.

## Reglas
1. El texto de los subtítulos sale del guion de voz. La transcripción solo aporta tiempos (alineación forzada), así que nombres y cifras quedan como en el guion.
2. Preparación del guion para hablarlo: cifras, unidades y siglas escritas como se dicen; comas para respirar, punto para parar y sin paréntesis. Los nombres difíciles van en una lista de pronunciación y se prueban en una muestra corta antes de la escena.
3. Un fichero de audio por escena. Así se regraba una línea sin tocar el resto del reel.
4. Ritmo: 140 a 160 palabras por minuto (palabras / segundos × 60). Por encima de 180 wpm, la escena se reescribe o se regenera. No se estira el habla más de un 10 %: suena sintética.
5. Motores permitidos: Kokoro o Piper en local, o ElevenLabs por el Productor. OpenAI TTS queda descartado porque no está en nuestra matriz.
6. El agente no llama a ElevenLabs. Pide la voz al Productor con `peticionesAlProductor` (tipo `gasto`) y con la licencia de la voz registrada en el expediente.
7. No se clona ninguna voz en el piloto. Si algún día se hace, exige consentimiento expreso del hablante registrado en el expediente.
8. Voz grabada (no TTS): limpieza suave, con filtro de paso alto hacia 80 Hz y compresión moderada. Los silencios de cabecera y cola se localizan con `ffmpeg.detectarSilencios`.
9. Si hay voz con derechos confirmados, `whisper.transcribir` solo calcula tiempos por palabra. Su texto no sustituye al guion.
10. Legibilidad de los subtítulos: máximo 2 líneas; unos 42 caracteres por línea en horizontal y unos 20 en vertical; no más de 17 caracteres por segundo; duración mínima de 1 s; sin solapes, con hueco de 0 o 2 fotogramas; se parte por frases, nunca dentro de un nombre propio.
11. Zonas seguras 9:16 (1080 × 1920 px): margen superior de 150 px, inferior de 380 px y derecho de 120 px. Ningún subtítulo entra en esas franjas. Tamaño, tipografía y color vienen del `TypographySpec` de la marca.
12. Resaltado por palabra: grupos de 2 a 4 palabras, con la palabra activa en color de acento. Lo pinta el compositor; no se escribe un fichero de subtítulos a mano.
13. Entrega: SRT o VTT aparte. Los subtítulos quemados solo van en el máster vertical.

## Procedimiento
1. Leer el guion por escenas y comprobar que cifras, unidades y siglas están escritas como se hablan.
2. Calcular las palabras por minuto de cada escena y reescribirla si supera 180 wpm.
3. Pedir al Productor la locución por escena y registrar la voz y su licencia.
4. Medir la duración de cada fichero y compararla con el plan del `TimelineManifest`.
5. Alinear el texto del guion con la voz para obtener tiempos por palabra.
6. Construir los cues desde el guion y validarlos con las reglas de legibilidad.
7. Comprobar que cada cue cae dentro de las zonas seguras.

## Comprobación antes de entregar
- [ ] Cada escena entre 140 y 160 wpm, sin escenas por encima de 180 wpm y con estiramiento ≤ 10 %.
- [ ] Un fichero por escena, con duración igual al plan con tolerancia de un fotograma.
- [ ] Motor de voz en Kokoro, Piper o ElevenLabs, y ninguno fuera de la matriz.
- [ ] Procedencia y licencia de la voz registradas; aviso de voz sintética si la plataforma lo exige.
- [ ] Cues: ≤ 2 líneas, ≤ 42 caracteres por línea (≤ 20 en vertical), ≤ 17 caracteres por segundo, ≥ 1 s, sin solapes ni nombres partidos.
- [ ] El texto de cada cue coincide con el guion, incluidos nombres de platos y del local.
- [ ] Ningún cue fuera de las zonas seguras de 150, 380 y 120 px.

## Rechazos
- Escena por encima de 180 wpm tras la reescritura: `issue`, y se devuelve el guion.
- Motor de voz fuera de Kokoro, Piper o ElevenLabs: no se usa.
- Clonado sin consentimiento registrado: rechazo.
- Texto de cue distinto al guion: `issue` mayor.
