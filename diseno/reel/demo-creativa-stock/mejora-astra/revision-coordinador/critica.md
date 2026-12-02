# Crítica de los pases de Astra

## Recortes iniciales

Se revisaron las tres máscaras de ingredientes sobre un fondo oscuro antes de ver la composición. [Prueba](mascaras-primer-pase.png).

- **Rodaja de tomate:** borde limpio a la escala de prueba; comprobar ampliación y blur durante el movimiento.
- **Hoja:** vértices demasiado rectos en punta y lado derecho. Suavizar el path y conservar una silueta orgánica, sin halo blanco.
- **Tomate entero:** base incompleta con una concavidad causada por la oclusión del plano fuente. No mostrarlo como una esfera completa flotante; corregir el contorno o mantener la base tapada por otra capa.

Estas observaciones se enviaron al implementador antes del primer render. No son una valoración del vídeo final.

## Primeras composiciones reales

Se revisó [la hoja de estilo inicial](estilo-primer-pase.jpg) y los nativos 123, 369 y 565. El coordinador produjo también una [portada en frame45](portada-primer-pase.png) llamando al mismo renderer de Astra, sin cambiar su código.

- La portada introduce texto dominante, recortes en primer plano, oclusión y sombras; resuelve parte de la ausencia de capas del reel anterior.
- El plato y el cubierto vectoriales parecen ilustraciones metálicas junto a fotografías de comida. Se pide sustituir el cubierto por material fotográfico y simplificar el soporte hacia una luz abstracta, en lugar de simular un prop fotorrealista que no alcanza ese acabado.
- Separar las dos líneas del titular en su estado legible. La mezcla de serif y palo pesado funciona como jerarquía, pero no debe unir accidentalmente sus contornos.
- Las cartas fotográficas tienen escala y contraste adecuados en esta prueba estática; falta comprobar el aterrizaje, la perspectiva y el blur en movimiento.
- En el [vino del primer pase](vino-primer-pase.jpg), el matte del chorro tapa parcialmente la firma superior. Mantener la oclusión del titular grande, pero proteger la firma.
- El cierre 565 tiene una firma y CTA legibles; no necesita añadir adornos para aumentar artificialmente la densidad.

Se pidió la siguiente prueba de movimiento antes de aceptar el render completo. La nueva composición mantiene material de stock y gráficos propios; no reutiliza píxeles de los ejemplos Snapgram.

## Movimiento y correcciones aplicadas

La muestra de movimiento cubre la salida de la portada, el plano macro y la entrada de las cartas. Se examinó a cuatro muestras por segundo y después se produjeron fotogramas consecutivos del empalme problemático. En el primer pase, al pasar de 163 a 164 desaparecían el texto y el sombreado de golpe, y variaba el tamaño aparente del tomate. [Antes](empalme-antes.png).

Astra retiró gradualmente el rótulo y el sombreado y calculó la proyección inicial de la carta para conservar el encuadre del plano anterior. En los fotogramas 163 y 164 corregidos el tomate mantiene posición y escala; después aparece el borde y retrocede el conjunto. [Corrección](empalme-corregido.png).

Se revisaron además los estados intermedios del paso de cartas a vino, de vino a mesa y de mesa al cierre. El chorro conserva la oclusión del titular grande y la firma se desplaza a una zona visible. La salida en forma de seis pétalos tiene relación con la firma del anuncio. [Secuencias de transición](ultimos-empalmes.jpg).

## Revisión del MP4 final

Artefacto examinado: [todo-al-centro.mp4](../todo-al-centro.mp4). Se revisaron el cartel nativo de 1080 × 1920, el contacto generado por Astra y [22 fotogramas extraídos de la codificación final](contacto-render-final.jpg), incluidos estados de transición, inicio y último fotograma. La revisión visual se basa en estas muestras y en la secuencia temporal de la prueba; las mediciones de audio son instrumentales.

La diferencia frente al montaje rechazado se puede identificar por mecanismos concretos:

- Composición de tres planos en la portada: tenedor detrás de los glifos y tomate delante, con sombra, partículas y órbita de luz.
- Entrada de letras con desfase, desenfoque y asentamiento, manteniendo separación en el estado legible.
- Abertura centrada en el ingrediente que enlaza el collage con la acción filmada.
- Plano macro que se convierte en una carta sin sustituir de golpe la imagen. Las cartas contienen vídeo y cambian sus esquinas por proyección en profundidad, con sombras y brillo.
- Vino real separado mediante densidad y saturación para cruzar por delante del texto.
- Cierre mediante una forma animada coherente con la firma, seguido de una invitación legible.

El último pase coloca el tenedor detrás de «centro.» para evitar que desaparezcan las letras de la derecha; mantiene la oclusión del tomate. El ritmo se concentra en 20 segundos y las entradas sonoras tienen marcas de fotograma en la partitura ejecutable. El material procede de los cuatro clips gratuitos documentados en el manifiesto; los gráficos y el audio se generan por código.

La [verificación independiente](verificacion-render.json) confirma 600 fotogramas, 30 fps, 1080 × 1920, 20 s y AAC estéreo a 48 kHz. No aparecen intervalos negros con el criterio documentado. EBU R128 mide −14,9 LUFS integrados y −1,8 dBFS de pico verdadero en el AAC final. El chequeo de tipos del proyecto y el de los scripts pasan. La suite general mantiene los 18 fallos de la línea base; [registro completo](resumen-tests.json).

## Límites de esta entrega

La mejora recupera profundidad, escala tipográfica y transformaciones entre planos que faltaban en el anuncio anterior. No demuestra equivalencia visual con todos los ejemplos Snapgram: los ingredientes son recortes fotográficos rígidos, no objetos con volumen reconstruido; la máscara del vino aproxima la transparencia y los reflejos, y las transiciones curvas no simulan físicamente líquido. Las tomas provienen de rodajes distintos. No se ha hecho una evaluación perceptiva externa ni una escucha crítica documentada. Estos límites permanecen visibles aunque los controles técnicos pasen.
