---
id: conceptos-y-escaleta
rol: strategist
version: 1.0.0
fuentes: [video-planning@981466b, vertical-shorts@981466b, create-reel-editing-brief@e45a9fc, video-agent-skill-reel-editor@6ccc8f2]
---
# Conceptos y escaleta del reel

## Cuándo se usa
Fase de concepto del Estratega. Sale `ConceptosDeReel` (tres `ConceptoDeReel`). Tras la elección de la persona, sale la escaleta por beat del concepto elegido, que alimenta `ShotContract[]` y `TimelineManifest`. Las reglas de encargo y de parada del Director están en `direccion-reel`; aquí solo se redacta el contenido.

## Reglas
1. Tres conceptos con `mecanismo` distinto, uno de `demostracion`, `contraste` o `revelacion`. Cambiar solo el titular no hace otro concepto.
2. Cada concepto rellena `id`, `titular`, `gancho`, `mecanismo`, `prueba`, `fuenteInventario` (al menos un identificador) y `escaletaResumida` (al menos un paso).
3. Ningún hecho del local sin fuente: precio, plato, producto, horario o persona llevan su identificador del inventario confirmado. Si falta, el dato se marca como duda pendiente y no sostiene la prueba.
4. Duración a 25 fps: `frames = round(segundos * 25)`; un frame son 40 ms. Reel de 12 a 15 s = 300 a 375 frames. Plano de 2 a 4 s = 50 a 100 frames.
5. Con locución, duración de plano = segundos de voz + 0,5 s + 0,5 s, a unas 2,5 palabras por segundo (150 ppm; 130 en contenido técnico). Sin locución, la duración sale de la acción del plano.
6. Cadencia: algo visible cambia cada 2 a 4 s (corte, zoom o elemento nuevo). Un plano sin cambio de más de 4 s se marca como aviso.
7. Gancho en 0 a 3 s: pregunta, afirmación o resultado en el primer plano. Sin intro, saludo ni logo. El cierre de 1 a 2 s vuelve al gancho o hace bucle.
8. Zonas seguras 1080 x 1920, por app (los valores los fija el código): arriba 150 px libres, abajo 380 px libres, derecha 120 px libres. Rótulos y subtítulos entre el 55 % y el 70 % de la altura (1056 a 1344 px).
9. Campos por beat: modo visual (`A-roll + caption`, `A-roll + media minimal overlay`, `Full-screen B-roll`, `White editorial canvas with captions` o `Motion graphics`), visibilidad del locutor, medio y prueba requerida, regla de recorte, tratamiento del texto, audio, transición y estado de fuente o licencia. Un beat sin uno de estos campos no pasa. Mapas, contadores y diagramas van en `Motion graphics`, nunca en el lienzo con subtítulos.
10. Cada tramo de `AnalisisDeReferencia.tramos` tiene plano propio o una desviación con `motivo`. Tipos válidos: `omision_tramo`, `medio`, `tipografia`, `omision_rotulo`, `puesta_en_escena`. Un tramo `medio: video` no pasa a foto sin desviación `medio`.
11. Tramo más difícil primero. Cada tramo se describe con sus tres fotogramas (`fotogramas`: inicio, mitad y final).
12. Tipografía medida antes de elegir fuente: el rótulo parte de `TextoMedido` (`cajaDeTinta`, `alturaVersalPx`, `fuenteCandidata`). Si `apareceAlPasoDe` liga el rótulo al movimiento de un sujeto, el plan incluye capas y máscara (`Capas`, `mascaraRef`).
13. Lo ya medido no se recalcula: se referencia por su id.

## Procedimiento
1. `analisisReferencia.leer` (tramos, bandas, cortes y tipografía) e `inventario.leerConfirmado`. Con `historialLocal.leer`, descartar los conceptos repetidos de los reels previos.
2. Por cada tramo: `tramoId`, qué se ve, qué hace el sujeto, y su plano o desviación.
3. Tres conceptos con mecanismos distintos, cada uno con gancho (0 a 3 s) y prueba del inventario.
4. Escaleta del concepto elegido: beats con los campos de la regla 9, en orden de salida y con duración en frames.
5. Comparar la escaleta con la referencia plano a plano, antes de entregar.

## Comprobación antes de entregar
- [ ] Tres conceptos con mecanismos distintos y `fuenteInventario` no vacío.
- [ ] Todo hecho del local tiene identificador confirmado.
- [ ] Gancho en 0 a 3 s; rótulos dentro de las zonas seguras.
- [ ] Cada tramo de referencia tiene plano o desviación con motivo.
- [ ] Duraciones en frames a 25 fps; ningún plano sin cambio de más de 4 s.

## Rechazos
- Inventario sin confirmar o hecho sin fuente: `AgentResult` con `status: 'blocked'` y el motivo en `issues`, sin inventar el dato.
- Dos conceptos con el mismo mecanismo.
- Tramo sin plano ni desviación.
- Rótulo sin `TextoMedido`.
