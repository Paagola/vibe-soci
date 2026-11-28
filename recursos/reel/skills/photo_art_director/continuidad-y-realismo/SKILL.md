---
id: continuidad-y-realismo
rol: photo_art_director
version: 1.0.0
fuentes: [directoria@ffdc9c2, director-reels@ffdc9c2, motion-design-skill@2610180]
---
# Continuidad y realismo

## Cuándo se usa
Después de `contrato-de-plano` y antes de entregar peticiones de fotograma o de vídeo. Revisa la continuidad de cada corte y escribe los bloques de continuidad, física y textura de `ShotContract.continuity`. Los prompts de vídeo van a la API de Higgsfield (Magi 2), vía Productor.

## Reglas
1. Regla cero: todo lo que aparece en pantalla tiene una causa visible, y cada corte o transición tiene sentido con la toma anterior y con la siguiente. Por tramo se comprueba que cada objeto que entra tiene causa visible, que ningún objeto cambia de forma o se duplica, que el primer fotograma enlaza con la toma anterior y que la transición lleva algo de una toma a la siguiente.
2. Un objeto que aparece sin ancla real o que se duplica saca el tramo del guion. Va a `exclusions`, y el criterio de aceptación va a `acceptanceCriteria` antes de pedir el plano.
3. Bloque de continuidad, en inglés: `CONTINUITY: each object enters with a visible cause (placed, dropped or poured); each cut passes one element from the outgoing shot into the incoming one.`
4. Bloque de física, en inglés: `PHYSICS: falling items drop fast under gravity, land flat and settle; nothing hangs or floats.` Cada verbo del gesto tiene su consecuencia: quien mueve el objeto y qué le pasa. Un ingrediente que aparece solo se escribe con quién lo coloca.
5. Bloque de textura, en inglés: `PRESERVE TEXTURE: every surface keeps the texture of its reference image in every frame; textures do not soften, smear or turn glossy.`
6. El plástico nace en el fotograma de inicio. Si ese fotograma sale plástico, no se anima: se rehace antes de pedir el vídeo.
7. Negativos al final del prompt, pocos y concretos: no text, no subtitles, no music, no logos, no watermarks, no extra hands. Las palabras vacías (8k, ultra-detailed, hyperrealistic) se sustituyen por imperfecciones reales y medibles.
8. Precedencia de datos: dato del cliente, después medición fechada, después documentación oficial, después base heredada, después comunidad. Una medida de un caso no se convierte en regla general: no hay cadencias fijas, umbrales de contraste ni diafragma obligatorio.
9. Atención causal: el plano es una cadena de causas conectadas. Un elemento llega, produce un cambio, la cámara sigue el objeto cambiado y el plano siguiente explica su valor. Un plano, una causa principal. Aparición, desenfoque y posición se describen con tiempos separados, y un rebote es breve.
10. Luz: la pauta de luz (`NATURAL` o `ESTUDIO`, balance neutro) es la misma en el fotograma y en el clip: mismo `lighting.modo`, misma fuente visible y misma temperatura. Una luz cálida solo cuando el brief pide una fuente visible que la justifique.

## Procedimiento
1. Lee `contratosPlano.leer` y `continuidad.leer`.
2. Para cada corte, aplica la regla cero y registra en `continuity` los bloques de las reglas 3 a 5.
3. Revisa cada fotograma de inicio con la regla 6. Si un objeto cambia de forma o aparece sin causa, pide al Productor su rehacer.
4. Añade los negativos de la regla 7 al final del prompt y comprueba que `exclusions` los contiene.
5. Verifica la luz: el prompt de clip repite el `lighting.modo` del contrato y el mismo bloque de textura del fotograma.
6. Entrega al Productor las peticiones y el `AgentResult`. El agente no genera ni gasta.

## Comprobación antes de entregar
- [ ] Cada objeto que aparece tiene causa visible en su tramo.
- [ ] Cada corte enlaza con la toma anterior y con la siguiente.
- [ ] `continuity` contiene los bloques CONTINUITY, PHYSICS y PRESERVE TEXTURE cuando hay acción.
- [ ] Negativos presentes, sin palabras vacías.
- [ ] Misma pauta de luz en fotograma y clip.
- [ ] Ninguna medida de otro caso aparece como regla general.

## Rechazos
- Objeto o mano sin causa visible que no se puede retirar del plano: `AgentResult` con `status: 'needs_correction'`, dirigido al Director.
- Fotograma de inicio plástico que no se corrige tras el rehacer: `blocked`.
- Cambio de pauta de luz que el brief no pide: `blocked`.

## Atribución
Skill propia de SOCIETY, reescrita desde `directoria` (contenido propio, con fuentes citadas en su ficha: smixs/visual-skills, CC BY 4.0; OSideMedia/higgsfield-ai-prompt-skill, MIT) y desde `motion-design-skill` (MIT). Solo se toman ideas. Los bloques en inglés son textos nuevos.
