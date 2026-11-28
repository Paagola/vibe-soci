---
id: qc-de-entrega
rol: productor
version: 1.0.0
fuentes: [video-qa@981466b, platform-export@981466b, pitch-video@5c099f1]
---
# QC de entrega

## Cuándo se usa
Después de exportar el máster aprobado y antes de entregarlo. No se vuelve a renderizar por plataforma: el perfil de entrega deriva de un único máster.

## Perfil de entrega del reel (nuestros valores)
- Vídeo: 1080 × 1920, 9:16, 25 fps constantes (media y real iguales), H.264, `yuv420p`.
- Audio: AAC a 48 kHz.
- Contenedor: `faststart` (el átomo `moov` va antes que `mdat`).
- Duración: entre 12 y 15 s, y a ±1 s de la duración del plan.
- Sonoridad: entre −14 y −16 LUFS integrados, con true peak ≤ −1 dBTP, medido con EBU R128 sobre el archivo entregado.
- Tamaño: ≤ 4 GB.
- Sin fotogramas negros en los cortes ni tramos mudos o congelados fuera de lo previsto.
- Texto dentro de las zonas seguras: 150 px arriba, 380 px abajo y 120 px a la derecha, en 1080 × 1920.

## Reglas
1. Cada criterio es FAIL o pasa. Un FAIL bloquea la entrega.
2. Un chequeo que no se pudo ejecutar es `UNVERIFIED`, nunca «pasa».
3. Si una fuente dice otra cosa (30 fps, −1,5 dBTP, −14 fijo, 90 s, tolerancia de 0,1 s, perfiles de YouTube o X), se anota como «se descarta» con la fuente. Prevalece el perfil de arriba.
4. Lo que no es automatizable queda para críticos o para una persona: ritmo subjetivo, licencia musical, ortografía de nombres y de cifras.
5. Los fotogramas negros se buscan en cada corte, porque un fotograma negro suelto no se ve en una captura.

## Procedimiento
1. Exportar con `exportarReel` a partir del timeline aprobado y del perfil de entrega.
2. Comprobar el máster exportado con `ffmpeg.qcFinal` (perfil y máster como entrada). Revisar `metadatos` y `incidencias` contra las reglas 1 a 9 de arriba.
3. Medir sonoridad y true peak sobre el archivo entregado. Anotar el valor medido.
4. Comprobar el texto contra las zonas seguras con la lista de cajas del timeline.
5. Registrar el resultado en el expediente.

## Comprobación antes de entregar
- [ ] Todos los criterios del perfil constan como pasa, FAIL o `UNVERIFIED`. Ninguno falta.
- [ ] Los valores medidos están anotados (duración, fps, sonoridad, true peak, tamaño).
- [ ] El máster entregable es el que se comprobó, con su huella.
- [ ] Ninguna fuente contraria aparece como norma.

## Rechazos
- Cualquier FAIL: `status: needs_correction` con cada criterio, su tiempo y su reparación.
- Medición que no se pudo hacer: `UNVERIFIED`, sin entrega.
- Texto fuera de zona segura: `needs_correction` con la caja y el tiempo.
