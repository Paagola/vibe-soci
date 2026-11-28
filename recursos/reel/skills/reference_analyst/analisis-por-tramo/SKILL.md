---
id: analisis-por-tramo
rol: reference_analyst
version: 1.0.0
fuentes: [reverse-any-video@3e77cf2, thumbnails@981466b, openkatana@b9282bf, video-shotcraft@85ad62d]
---
# Análisis de referencia por tramo y banda

## Cuándo se usa
Encargo de analizar una referencia de vídeo. Contrato de salida: `AnalisisDeReferencia`, con `cortes`, `bandas`, `tramos` (cada uno con tres `fotogramas` y una fila de `porBanda` por banda) y `tipografia`.

## Reglas
1. No se describe un tramo ni una banda sin su fotograma. Cada tramo lleva tres muestras (inicio, mitad y final, en ese orden) y cada una se mira.
2. En cada corte se miran fotogramas consecutivos, unos a cada lado, y también en cada entrada, salida y transición. Un corte de toma (salto de cámara o acercamiento dentro del mismo plano) puede no superar el umbral de escena de `ffmpeg.detectarCortes`. Si el decorado, el encuadre o el sujeto cambian a la vista, se añade como corte aunque el detector no lo marque.
3. Cuando cambian el decorado o el fondo, el tramo es nuevo. Lección del piloto de cócteles: el tramo 2 es una guarnición o un gesto en primer plano oscuro, y el tramo 3 es un decorado nuevo con vertido. «Zoom sobre la bebida» o «vuelve la copa» son el error documentado y se rechazan.
4. Cada `queSeVe` tiene al menos 40 caracteres y dice qué hay y qué cambia respecto al fotograma anterior. «Detalle» o «macro» no bastan como descripción.
5. `queHaceElSujeto`: `verbo` es la acción observada (verter, clavar, girar, colocar). `direccion` sale de la lista cerrada (`izquierda`, `derecha`, `arriba`, `abajo`, `hacia_camara`, `se_aleja`, `sin_desplazamiento`, `otra`). `saleDeCuadro` se decide por el último fotograma del tramo. Un movimiento de cámara se nombra con vocabulario fijo: picado que se levanta a plano frontal, descenso vertical o empuje en picado, órbita alrededor de un objeto detenido, pull-back de aislamiento, foco de luz sobre un objeto. Si no encaja, `otra` y se explica en `queSeVe`.
6. `queHaceElTexto`: `estado` (`aparece`, `se_mantiene`, `sale` o `ausente`) y `como`, con la forma de entrada y salida. Un texto grande se mira en tira de fotogramas consecutivos sobre su caja, desde que aparece hasta que sale.
7. La paleta y la escala tipográfica no se estiman a ojo. Las da `medirTexto` (altura y ancho de tinta de al menos dos rótulos). La fuente se elige después con `emparejarFuente`.
8. Cada desviación de la referencia va en `decisiones` con su motivo.
9. Un inserto fotográfico lleva `medio: 'foto'`.

## Procedimiento
1. `descargarReferencia` y `ffprobe` fijan `fuente` (tamaño, fps y duración) antes de medir. Los tiempos se escriben como fotograma dividido por fps, redondeado hacia abajo.
2. `ffmpeg.detectarCortes` y `ffmpeg.muestrear` dan los cortes de escena y las muestras.
3. `ffmpeg.tiraPorCorte` da los fotogramas consecutivos de cada corte. `ffmpeg.hojaFotogramas` da la hoja de contacto del tramo, para revisarlo junto a la referencia.
4. Se rellena un tramo cada vez, empezando por el más difícil según la regla 3.
5. `ffmpeg.loudnorm` solo si el encargo incluye audio.

## Comprobación antes de entregar
- [ ] Cada tramo tiene tres `fotogramas` en orden y una fila de `porBanda` por cada banda.
- [ ] Cada `queSeVe` se apoya en un fotograma existente.
- [ ] Cada cambio de fondo o decorado abre un tramo nuevo.
- [ ] `direccion` y `estado` usan solo valores de su lista.
- [ ] Cada desviación tiene motivo en `decisiones`.

## Rechazos
- Un tramo sin fotograma, o descrito igual que el anterior sin cambio visible, se devuelve como `issue`.
- Un tramo que describe como zoom un cambio de decorado se devuelve como `issue`.
