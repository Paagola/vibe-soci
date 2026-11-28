---
id: prompt-de-movimiento
rol: motion_director
version: 1.0.0
fuentes: [motion-film-skill@b2dcf5c, product-launch-motion@edbfb10, video-shotcraft-vincentwei1021@85ad62d, director-reels@ffdc9c2, directoria@ffdc9c2]
---
# Prompt de movimiento para Magi 2

## Cuándo se usa
Encargo del Productor para compilar el prompt de un `ShotContract` de vídeo (producto o bebida, 9:16 o 16:9 según la banda). Contrato de salida: `AgentResult` con el prompt compilado, las muestras revisadas y la evidencia. Si el encargo trae varios planos, el más difícil (vertido o mano) va primero.

## Reglas
1. Prueba antes de la pieza. El primer encargo de cada plano es un control de 4 s. Ningún plano completo se pide antes de que una persona apruebe el control.
2. Duración: segundos enteros entre 4 y 30 en el encargo. Cada control dura como mucho 4 s; un movimiento más largo se parte en dos controles con un corte en un reposo.
3. Formato: 9:16 o 16:9 según la banda, 1080p. El audio se decide en el encargo y se declara en `evidence`.
4. El vídeo sale siempre de un fotograma aprobado (imagen a vídeo). Ningún plano parte de solo texto.
5. Un movimiento motivado por plano, de estos cuatro:
   - `picadoAFrontal`: cámara desde arriba que se levanta a plano frontal; giro de 86° a 0° sobre el borde inferior; sobreoscilación máxima de 3°.
   - `descensoVertical`: empuje en picado hacia el objeto. El 82 % del recorrido con aceleración cúbica y el 18 % final con asentamiento; después, 1,4 s de reposo.
   - `orbitaMacro`: órbita corta en macro; más de 4 s se parte en dos controles de 3 s.
   - `focoProducto`: la luz de foco se abre sobre el producto en oscuro, con 1,2 s de reposo al inicio. El resto es postproducción.
6. Muelles, sin rebote: el movimiento frena y se asienta con un sobreimpulso mínimo. Lo que debe llegar en el instante T se describe llegando unos 0,3 s antes de T.
7. Retícula de beats: los cortes caen sobre la retícula medida de la pista, en un reposo de al menos 0,5 s. Nada se ancla a un tiempo teórico.
8. Velocidad por aceleración, nunca constante. Los movimientos de grupo aceleran y terminan con 0,5 s quietos.
9. Logotipo o dato clave: queda quieto al menos 1,0 s antes del corte.
10. Vertido: se nombran el recipiente de origen, el caudal y el destino. El líquido sigue la gravedad, cae en hilo continuo y reposa en el recipiente; no queda suspendido ni se mueve sin causa.
11. Gesto de mano: se declara el agarre (qué toca y con qué dedos), la trayectoria y la salida. Los dedos mantienen la pose de agarre durante el arrastre. La mano entra y sale del cuadro completa.
12. Lógica natural: todo objeto que aparece tiene una causa visible, y cada corte lleva algo del plano anterior al siguiente.
13. Las superficies conservan la textura de la referencia en todo el plano.
14. Toda desviación del contrato se anota en `evidence` con su motivo.

## Procedimiento
1. `contratosPlano.leer` del plano pedido. Si falta `movimientoSujeto` o `camera`, se devuelve como incidencia y no se compila.
2. `magi.compilarPrompt` con el `ShotContract`. El prompt, en inglés y sin hechos añadidos, sigue este orden:
   - sujeto que debe sobrevivir (`subjectIdentity`, `sourceAssets`);
   - un gesto único con su dirección (`movimientoSujeto.direccion`, `action`);
   - qué agarra la mano (`movimientoSujeto.contacto`);
   - prohibiciones (`movimientoSujeto.prohibiciones`, `exclusions`), por ejemplo «never rotated»;
   - salida completa del cuadro antes de `antesDelFrame` si `salidaCompleta` es verdadero;
   - estado final (`finalState`);
   - «no text».
   `camera.movement`, `camera.size` y `camera.angle` entran donde encaje el gesto.
3. Se pide al Productor un control de 4 s con ese prompt, por la API de Higgsfield (Magi 2), vía Productor. El agente no envía, no reintenta y no gasta.
4. Con el bruto descargado, `ffmpeg.muestrear` cada 0,5 s (inicio, mitad y final). Se comprueba que el borde del sujeto se desplaza hacia la dirección declarada.
5. `mediapipe.revisarManos` sobre las mismas muestras.
6. Ventanas útiles por bruto: inicio y fin en segundos de muestreo, en `evidence`.

## Comprobación antes de entregar
- [ ] Prompt en inglés con las siete partes en orden.
- [ ] Movimiento de la lista y 4 s o menos por control.
- [ ] Sin texto en el cuadro; sin rótulos ni música no pedidos.
- [ ] Dirección de salida medida en las muestras de 0,5 s.
- [ ] Manos sin fusiones ni dedos extra, con salida completa.

## Rechazos
- Movimiento fuera de la lista, duración mayor de 4 s por control o falta de fotograma aprobado: `issues` con `severity` `critical` y sin prompt.
- Bruto que gira en vez de salir del cuadro, o que no cumple la dirección: `status` `failed`, incidencia `critical` con la muestra. No se monta.
- Manos con incidencias en `mediapipe.revisarManos`: `status` `failed`.
- Objeto que aparece sin causa visible: `status` `needs_correction` con la muestra.
