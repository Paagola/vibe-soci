---
id: mezcla-y-sonoridad
rol: sound
version: 1.0.0
fuentes: [audio-mixing@981466b, media-use@3e77cf2, pitch-video@5c099f1, product-launch-motion@edbfb10]
---
# Mezcla y sonoridad

## Cuándo se usa
Encargo del rol `sound` en la fase de mezcla final, después de la voz y la música y antes de la entrega. Sale un `AgentResult` con `artifactRefs` del máster de audio, una `evidence` por medida y las `issues` que correspondan.

## Reglas
1. Objetivo del máster: LUFS integrado entre −14 y −16 y pico real ≤ −1 dBTP, medidos con EBU R128. El valor concreto por tipo de pieza viene de la configuración, no de esta skill.
2. Las medidas salen de `ffmpeg.loudnorm` en dos pasadas: primero medir, después normalizar con los valores medidos en modo lineal. `volumedetect` mide picos de muestra, no dBTP: no sirve como criterio de salida.
3. Tras normalizar, todas las ramas de audio van a 48 kHz. `loudnorm` puede emitir 192 kHz. Una mezcla sin remuestreo perdió 9 s de audio sin avisar en el piloto de pitch-video.
4. La voz llega a unos −6 dBFS antes de la normalización final.
5. Música bajo la voz: 15 a 25 dB por debajo. Un tramo con voz donde la diferencia baje de 10 dB es `issue` mayor.
6. Ducking: la cama musical baja solo mientras suena la voz. Antes se fija el nivel base de la música con volumen y después se ajusta el compresor de sidechain (umbral, ratio, ataque y liberación) con `ffmpeg.mezclar`. Los valores de partida vienen de audio-mixing y media-use y se validan en el piloto.
7. Intro y outro sin voz: música a 0,5–0,8 de volumen. Los fundidos de entrada y salida se calculan desde la duración medida de la escena.
8. Corte a tempo: los cortes de música caen en la retícula de beats de product-launch-motion (90 a 140 BPM), anclada al pico medido del golpe y no a la rejilla teórica. Los cortes de imagen caen en la rejilla de fotogramas de `TimelineManifest.format.fps`. A 30 fps, cada fotograma son 1600 muestras a 48 kHz.
9. Procedencia y licencia: cada pista tiene en el expediente origen, autor, licencia y uso comercial. Sin registro, la pista no entra. La música sin permiso queda prohibida.
10. Servicios externos (ElevenLabs para voz, ACE-Step para música): el agente no los llama. Pide la pieza al Productor con `peticionesAlProductor` (tipo `gasto`, objetivo y estimación) y con la licencia registrada. Kokoro o Piper en local no pasan por el Productor.
11. Si hay voz, `whisper.transcribir` solo aporta tiempos. El texto sale del guion (ver la skill `voz-y-subtitulos`).

## Procedimiento
1. Leer `TimelineManifest` (`format`, `audioTracks`) y las pistas del expediente con su licencia.
2. Rechazar las pistas sin registro antes de mezclar.
3. Medir voz y música por separado, y la mezcla, con `ffmpeg.loudnorm`.
4. Si la voz tiene colas de silencio, localizarlas con `ffmpeg.detectarSilencios` antes de recortar.
5. Mezclar niveles, ducking y fundidos con `ffmpeg.mezclar`, y remuestrear a 48 kHz.
6. Normalizar en la segunda pasada con los valores medidos y volver a medir.
7. Probar primero el tramo más difícil: voz sobre música a la vez. No mover lo ya medido: solo se retocan los tramos fuera de objetivo, y cada desviación se anota con su motivo.
8. Registrar en `evidence`: LUFS integrado, dBTP, LRA y diferencia voz–música por tramo.

## Comprobación antes de entregar
- [ ] Tras la segunda pasada, LUFS integrado entre −16 y −14 y pico ≤ −1 dBTP, a ±0,5 LU del objetivo.
- [ ] Todas las ramas a 48 kHz; la duración del audio coincide con la del plan con tolerancia de un fotograma.
- [ ] Cada pista con procedencia y licencia registradas.
- [ ] Voz–música entre 15 y 25 dB en los tramos con voz; ningún tramo por debajo de 10 dB.
- [ ] Cortes de música sobre beats medidos; cortes de imagen sobre fotogramas.
- [ ] Ningún servicio de pago llamado directamente por el agente.

## Rechazos
- Pista sin licencia o sin procedencia: `issue` crítica; no se mezcla.
- Música sin permiso: se rechaza, sin excepción.
- Solo `volumedetect` o sin dBTP medido: no se entrega.
- Voz o música externas necesarias: `peticionesAlProductor`, nunca llamada directa.
