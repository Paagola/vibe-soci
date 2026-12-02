# Revisión solicitada para Nueve Cubiertos v2

El usuario valoró la primera pieza como «bastante mejor» y pidió eliminar la estética del inicio con el vídeo cortado arriba y abajo, y añadir los efectos tipográficos del vídeo original. Se conserva la estructura gastronómica en cuadrícula elegida de Osteria Renata; los tratamientos tipográficos se toman del estudio Snapgram, donde sí aparecen esos mecanismos.

## Encuadre

- Imagen de vídeo a sangre desde el primer fotograma, con proporción original preservada.
- Las zonas aún no ocupadas por celdas no deben convertirse en franjas vacías sobre un fondo plano.
- Paso de la toma protagonista a la retícula sin salto de posición, escala o luz que no sea una decisión de montaje visible.
- Conservar la secuencia de nueve acciones, texturas, franja de cuchillo y exterior recompuesto.

## Tipografía

- V26: construcción por glifo, entradas desfasadas con blur, convergencia a una línea legible y salida o sustitución documentada.
- V07: expansión de la palabra, desenfoque/halo y bloques que se dispersan y decaen. Un fundido o una separación RGB, por sí solos, no reproducen el mecanismo observado.
- V15: tinta bicolor espacial, entrada con desplazamiento y blur, y arcos opuestos que acompañan al título.
- Jerarquía y copy propios de restaurante, sin reutilizar las palabras comerciales del original.
- Reposos legibles y espacio para la acción de la comida. Oclusiones solo con una máscara coherente con el sujeto y su movimiento.
- Usar MotorTexto y las primitivas ya registradas; registrar adaptaciones nuevas como recetas editoriales cuando corresponda.

## Evidencia y entrega

- Conservar nueve-cubiertos.mp4 y sus verificaciones. Entregar nueve-cubiertos-v2.mp4 como versión nueva.
- Revisar muestras de la apertura y entradas/salidas del texto antes del último render.
- Guardar referencia, código, intervalos y decisiones en el seguimiento de la biblioteca.
- Medir el MP4 codificado: 1080 × 1920, 30 fps, fotogramas/duración coherentes, audio estéreo, sonoridad y ausencia de negro involuntario.
- Ejecutar npm run typecheck y npm test; describir con precisión los fallos pendientes.
