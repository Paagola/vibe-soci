---
id: contrato-de-plano
rol: photo_art_director
version: 1.0.0
fuentes: [director-reels@ffdc9c2, video-shotcraft-vincentwei1021@85ad62d]
---
# Contrato de plano

## Cuándo se usa
Encargo del Director de foto y arte, después de que el Director elija concepto y reciba la escaleta. Entrega `ShotContract[]` (uno por plano) y `TypographySpec` (uno por rótulo). No genera imágenes ni vídeo.

## Reglas
1. Cada plano es un `ShotContract` completo: `shotId`, `storyFunction`, `duration` (`targetFrames`, `fps`), `sourceAssets` (al menos uno), `subjectIdentity`, `initialState`, `action`, `finalState`, `camera` (`size`, `angle`, `movement`), `lighting`, `continuity`, `textSafeArea`, `exclusions`, `acceptanceCriteria` (al menos uno), `medio`, `movimientoSujeto` y `capas`.
2. `medio: 'video'` si el tramo de referencia es vídeo en ese tramo; `'foto'` si es imagen. Un zoom sobre una foto no acredita un gesto: ese gesto exige `medio: 'video'` o una desviación de tipo `medio`.
3. Encuadre en vocabulario de plano: plano general, medio, americano, primer plano, detalle (`camera.size`); picado, contrapicado, cenital, a nivel (`camera.angle`). `camera.movement` nombra el movimiento (picado a frontal, descenso vertical, órbita macro, foco sobre objeto). Un clip de Magi 2 dura segundos enteros entre 4 y 30; el plano de mayor riesgo se prueba antes con un control de 4 s que pide el Productor.
4. Reposos: un logotipo o dato clave queda quieto al menos 1 s (25 fotogramas a 25 fps) antes del corte. Un grupo que se mueve acelera y termina con 0,5 s quieto.
5. Luz: `lighting.modo` es `NATURAL` o `ESTUDIO`, con balance neutro. Se fija una vez por reel.
6. Todo texto con `apareceAlPasoDe` declara su aparición: `capas.texto` incluye su id en orden de composición, `capas.sujeto` lleva `assetRef` y `mascaraRef` (nunca `null`), y `TypographySpec.aparicion` es `al_paso_de` con `sujeto`.
7. La tipografía se mide antes de elegir fuente. `TypographySpec` deriva de `TextoMedido`: `fuenteCandidata` (familia, archivo, peso o ejes, `cuerpoPx`), `color` y `posicionPorBanda` (de `xInicio` y `lineaDeBase`). Solo se aparta de la medida con una desviación `tipo: 'tipografia'`, con `rotuloId` y `motivo`.
8. Nada de guarniciones, manos ni rótulos fuera del inventario confirmado. Lo que no está en el inventario va a `exclusions`. Si falta una pieza necesaria, se devuelve `issue`.
9. Los prompts de imagen para Nano Banana Pro (Gemini API) se escriben en inglés y se construyen desde el inventario y los campos del contrato, nunca de memoria. Cada imagen de referencia lleva su papel: qué preserva y qué no copia. Máximo tres o cuatro referencias útiles.
10. Antes de escribir contratos, la referencia se analiza completa. Cada tramo se describe con fotogramas de inicio, mitad y final. Se prueba primero el tramo más difícil. Lo ya medido no se mueve.

## Procedimiento
1. Lee `contratosPlano.leer` (planos existentes del reel), `continuidad.leer` (continuidad aprobada), `safeZones.leer` (zonas de texto) y `tipografia.leer` (`TextoMedido` del análisis).
2. Por cada tramo, rellena el contrato con los campos de la regla 1 y comprueba cada identificador contra el inventario confirmado.
3. Por cada rótulo, deriva `TypographySpec` de su medida (regla 7) y registra las desviaciones.
4. Redacta en inglés el prompt de fotograma desde el contrato: sujeto (`subjectIdentity`), estado inicial y final, luz, `continuity`, `exclusions` y el papel de cada referencia.
5. Entrega al Productor un `AgentResult` con los `ShotContract[]`, los `TypographySpec` y las peticiones de fotograma. El agente no genera ni gasta: lo hace el Productor.

## Comprobación antes de entregar
- [ ] Cada plano cumple los campos obligatorios de `ShotContract`, con `acceptanceCriteria` no vacío.
- [ ] `medio` coincide con el tipo de referencia de cada tramo.
- [ ] Cada plano de vídeo dura segundos enteros entre 4 y 30; el de mayor riesgo está marcado para el control de 4 s; los reposos de rótulo duran al menos 1 s.
- [ ] `lighting.modo` es el mismo en todos los planos del reel.
- [ ] Todo texto con `apareceAlPasoDe` tiene `capas.sujeto` con `mascaraRef`.
- [ ] Cada `TypographySpec` deriva de su `TextoMedido` o lleva desviación `tipografia`.
- [ ] Los objetos y rótulos del prompt existen en el inventario confirmado.

## Rechazos
- Falta un identificador del inventario, o una referencia no tiene fotogramas de inicio, mitad y final: `AgentResult` con `status: 'blocked'`.
- Tramo de vídeo sin metraje de referencia, o plano `foto` que exige un gesto: `blocked`.
- `apareceAlPasoDe` sin máscara: `blocked`.
- Pieza necesaria fuera del inventario: `blocked` al Director. No se inventa.

## Atribución
Skill propia de SOCIETY. Reescrita a partir de `director-reels` (SOCIETY) y de los movimientos de cámara de `video-shotcraft` (Apache-2.0): solo se toman ideas, sin texto copiado.
