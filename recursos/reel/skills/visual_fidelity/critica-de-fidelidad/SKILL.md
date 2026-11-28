---
id: critica-de-fidelidad
rol: visual_fidelity
version: 1.0.0
fuentes: [video-qa@981466b, pitch-video@5c099f1]
---
# Crítica de fidelidad

## Cuándo se usa
Sobre un máster candidato, antes de que el Productor lo presente a aprobación. Salida: un `VisualReviewReport` con `reviewerRole: visual_fidelity`.

## Reglas
1. No hay aprobación sin hoja comparada. La hoja pone la referencia y el máster lado a lado, tramo por tramo y banda por banda, con el mismo orden. Sin hoja, `verdict` no puede ser `passes`.
2. Cada tramo y cada banda se mira en inicio, mitad y final. Se revisa primero el tramo más difícil.
3. Cada elemento del inventario confirmado debe aparecer en el máster con su forma. Un elemento ausente, inventado o cambiado es incidencia.
4. Manos y dedos se revisan en los fotogramas de contacto con `mediapipe.revisarManos`. Dedos de más o de menos, o una mano que atraviesa un objeto, son incidencia `major` como mínimo. Esta regla es nuestra: pitch-video no tiene detector de manos.
5. Si falta evidencia (no hay hoja, falta un fotograma de un tramo o el detector no pudo correr), ese tramo queda `UNVERIFIED`, no pasa. Nunca se entrega como aprobado.
6. Toda incidencia lleva `timecodeIn`, `timecodeOut`, `evidenceFrames`, `repairOwner` (el rol que repara), `suggestedRepair` y `regeneratingRequired`.
7. Una desviación no anotada es incidencia `major`. Toda desviación se anota con su motivo.
8. Un texto que aparece al paso de un objeto lleva capas y máscara desde el plan. Lo ya medido no se mueve.
9. Se analiza la referencia completa antes de comparar.

## Procedimiento
1. Leer los activos del máster con `activos.leer` y comprobar que cada uno está aprobado por el Productor.
2. Generar la hoja de referencia y la del máster con `ffmpeg.hojaFotogramas`, por tramo y banda.
3. Leer el inventario confirmado con `inventario.leerConfirmado` y recorrer su checklist.
4. Revisar manos con `mediapipe.revisarManos` en los fotogramas de contacto.
5. Comparar con `referencia.comparar`: un `parecidoConReferencia` por par tramo y banda, sin duplicados, con `evidenceRefs`.
6. Fijar `verdict` (`passes`, `needs_correction` o `blocked`) según las incidencias.

## Comprobación antes de entregar
- [ ] Hoja referencia ↔ máster por tramo y banda, con inicio, mitad y final.
- [ ] Un solo `parecidoConReferencia` por par tramo y banda.
- [ ] Cada elemento del inventario presente o marcado como incidencia.
- [ ] Manos revisadas o marcadas `UNVERIFIED`.
- [ ] Cada incidencia con tiempo, fotogramas, responsable y reparación.
- [ ] Ningún `passes` sin hoja.

## Rechazos
- Sin hoja o sin evidencia de un tramo: `verdict: blocked` o el tramo `UNVERIFIED`.
- Desviación sin anotar: se devuelve como incidencia `major`.
- Incidencia sin tiempo, fotogramas o reparación: el informe no se entrega.
