---
id: montaje-por-capas
rol: editor
version: 1.0.0
fuentes: [video-editing-router@981466b, ffmpeg-essentials@981466b, reel-editing-skills-do-a-rough-cut@e45a9fc, video-editor-hcsum@297cda2, vedit@605a3a9, remotion-render@a3f4098, openkatana@b9282bf]
---
# Montaje por capas

## Cuándo se usa
Fase 7 (montaje). Encargo del Productor con un `TimelineManifest` aprobado. Salida: un máster nuevo y su registro en el expediente. El editor decide y comprueba; el código ejecuta.

## Reglas
1. El `TimelineManifest` es la única fuente de verdad. Cada `segments[]` fija `sourceInFrame`/`sourceOutFrame` (origen), `timelineInFrame`/`timelineOutFrame` (destino) y `approvalRef`. Intervalos semiabiertos, en fotogramas. Nada se calcula a mano en segundos.
2. Corte limpio antes que cualquier efecto. El primer entregable no lleva transiciones, rótulos animados ni mates.
3. Capas por segmento: `layers.fondo`, `layers.texto[]` y `layers.sujeto` (`assetRef` y `mascaraRef`, o `null` si el sujeto está integrado en el fondo).
4. Cámara fija: el mate del sujeto sale por diferencia contra el fondo vacío (`ffmpeg.mateDiferencia`). Cámara móvil: la máscara llega del Productor, no se improvisa.
5. Revelado del texto tras el borde del sujeto, columna a columna, con el borde medido en el propio plano. Un rótulo nunca aparece antes que el objeto al que acompaña.
6. Tríptico de referencia: bandas apiladas, una por tramo del `TimelineManifest`, con su `bandaId`.
7. Un rótulo (`textoAnclado`) vive dentro de su segmento: `frameIn` y `frameOut` dentro de `timelineInFrame`/`timelineOutFrame`, con `layerId` de `layers.texto`.
8. Reglas de origen: nunca sobrescribir un fichero de entrada. Cada salida es una versión nueva (`-v2`, `-v3`) guardada con `timeline.guardarVersion`. Lo dudoso se marca `review`, no se borra.
9. Antes de actuar, sondear la entrada: resolución, fotogramas por segundo, códec, duración y pistas de audio. Si no coincide con el manifiesto, `issue`.
10. Dimensiones pares y fotogramas por segundo constantes en el máster. Los clips de teléfono (VFR) se normalizan antes de cortar, no después.
11. Cambios de velocidad: vídeo y audio se ajustan juntos. Un corte nunca usa copia de flujo; se recodifica.
12. Perfil por finalidad: archivo o máster con calidad alta y preset lento; producción con calidad media; vista previa con calidad menor y preset rápido. Reproducción compatible: H.264, yuv420p y `faststart`.
13. Órdenes de concatenación solo desde el orden del manifiesto (`ffmpeg.concat`), nunca desde un glob de carpeta. La duración medida de cada segmento se suma tal cual; el total puede diferir de la suma pedida en un fotograma.
14. Un plano por uso, a su velocidad propia. Nunca se estira, se repite ni se rellena metraje. Los cortes duros de la fuente se respetan.
15. Brutos antiguos o invertidos (`ffmpeg.reverse`) solo si el manifiesto los pide; cualquier otro uso es una desviación anotada con su motivo.
16. Exportación: `edl.json` (vedit) y OTIO (remotion) son formatos de intercambio, no fuente. En OTIO, cada elemento visible o audible tiene un único dueño; si no, la exportación es `incompleta`.

## Procedimiento
1. Leer el `TimelineManifest` con `timeline.leer`. Comprobar `approvalRef` y que los intervalos caben en el formato.
2. Verificar que la entrada cumple la regla 9 y que la salida es una versión nueva.
3. Montar el corte limpio: `ffmpeg.trim` por segmento y `ffmpeg.concat` en el orden del manifiesto.
4. Generar mates y capas: `ffmpeg.mateDiferencia`, `ffmpeg.alphamerge`, y rótulos con `tesseract.render` a partir de `TypographySpec`.
5. Verificar el render de rough-cut: primer segmento en el primer fotograma, duración medida dentro de un fotograma de la suma, decodificación completa de vídeo y audio sin errores, primer y último fotograma revisados, y hash registrado.
6. Revisar el texto con `ffmpeg.preview` en el peor fotograma de cada rótulo. Si el texto se lee mal, se corrige el rótulo y no se regenera el vídeo.
7. Guardar la versión con `timeline.guardarVersion` y anotar el mapa origen → destino (segmento, `sourceInFrame`, `timelineInFrame`, `speed`).
8. Versionado (hcsum): un cambio de tiempos regenera el derivado desde el manifiesto original; no se edita la salida ni se encadenan versiones.

## Comprobación antes de entregar
- [ ] Cada segmento tiene origen y destino en fotogramas, y `approvalRef` aprobado.
- [ ] El corte limpio existe antes que cualquier efecto.
- [ ] Ningún render sobrescribe una entrada ni un máster anterior.
- [ ] Mapa origen → destino completo, con `speed` y segmento.
- [ ] Desviaciones anotadas: bruto antiguo, invertido, banda o máscara.
- [ ] Verificación del render completa (paso 5).

## Rechazos
- `issue` si el manifiesto no coincide con la entrada sondeada.
- `issue` si falta una máscara de cámara móvil.
- `issue` si un rótulo cae fuera de su segmento o no tiene capa de texto.
- `issue` si la verificación de render falla.
