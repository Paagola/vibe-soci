# Todo al centro · Mesa del Olmo

**[Ver el reel terminado](todo-al-centro.mp4)** · 20 segundos · 1080 × 1920 · 30 fps · AAC estéreo. La marca es ficticia. La comida y el servicio proceden de cuatro vídeos de archivo de Mixkit. La partitura y los efectos sonoros se compusieron para esta pieza. [Cartel](poster.jpg) · [24 fotogramas del máster](contacto-final.jpg)

## Montaje

En el anuncio anterior, de 33 segundos, el papel tapaba la comida y los dos platos permanecían en ventanas rectangulares durante gran parte de la secuencia. Aquí la posición del tomate y el movimiento del tenedor conectan la apertura, el macro y la elección. La invitación a compartir vuelve a la mesa filmada. [Diagnóstico inicial](diagnostico.md)

| Tiempo aproximado | Acción en pantalla |
| --- | --- |
| 0–3,3 s | Dos mitades de tomate y albahaca flotan sobre un anillo de luz. El tenedor cruza por detrás de «centro.» y el tomate principal tapa la parte inferior de las letras. Cada glifo entra con desfase, desenfoque y un pequeño rebote. |
| 2,6–5,5 s | Una abertura crece desde el tomate y descubre al tenedor girando en la pasta. Una línea sigue el sentido del giro. Antes del cambio se retiran el rótulo y el sombreado para dejar la imagen limpia. |
| 5,5–11,0 s | El mismo encuadre se aleja hasta descubrir que ocupa una carta. La segunda entra desde el lateral. Ambas llevan vídeo, giro en profundidad, sombra y brillo. Las cuatro esquinas se proyectan desde una cámara y la textura se dibuja en columnas. |
| 10,3–14,4 s | Una cresta curva descubre el vino. La densidad y el color de cada píxel conservan el chorro y los reflejos delante del titular. |
| 13,7–17,5 s | El borde asciende hasta descubrir a una persona poniendo la mesa. La pregunta permanece en pantalla mientras se mueve el brazo. |
| 16,8–20,0 s | La forma de seis pétalos de la firma abre paso al tomate y la albahaca. «Pásale el plan» permanece legible al final. |

La partitura dura diez compases a 120 BPM. El bajo, el teclado de modulación de frecuencia y la percusión se sintetizan en estéreo. Hay entradas de tintineo y ruido filtrado programadas contra el giro, el retroceso de la carta, el vertido y el cierre. La reverberación y la última cola se mezclan antes de codificar. [Partitura ejecutable](sonido.ts)

## Fuentes y capas

El manifiesto contiene las cuatro páginas de origen, los hashes de los MP4, la evidencia local de licencia y la lista de capas por intervalo de fotogramas. Los recortes de tomate, albahaca y tenedor se trazaron sobre fotogramas del clip de fettuccine. Su movimiento es una animación de fotos rígidas. Las tomas provienen de rodajes distintos y el empalme entre ellas es editorial. [Manifiesto](montaje.json) · [Licencia de vídeo archivada](../licencias/video-free.html)

Los trazos de Archivo, Instrument Serif Italic y Work Sans provienen de MotorTexto y del catálogo local. Skia dibuja esos trazos y proyecta las cartas. El paquete del render está acotado a esta carpeta y tiene su propio archivo de bloqueo. Los originales y el montaje anterior se conservan en su ruta.

## Reproducir

Desde la raíz del proyecto con Node 24, FFmpeg y FFprobe disponibles. En este entorno las tres herramientas se encuentran en la ruta indicada.

```bash
export PATH=/tmp/vibe-soci-media-tools/bin:$PATH
REEL=diseno/reel/demo-creativa-stock/mejora-astra
npm ci --prefix "$REEL" --no-audit --no-fund
node node_modules/tsx/dist/cli.mjs "$REEL/medios.ts"
node node_modules/tsx/dist/cli.mjs "$REEL/sonido.ts"
node node_modules/tsx/dist/cli.mjs "$REEL/realizar.ts" --muestras
node node_modules/tsx/dist/cli.mjs "$REEL/realizar.ts" --pelicula
node node_modules/tsx/dist/cli.mjs "$REEL/verificar.ts"
node node_modules/typescript/bin/tsc --noEmit -p "$REEL/tsconfig.json"
```

La extracción de clips utiliza el directorio temporal del sistema y la carpeta de capas conserva los PNG con alfa. La opción `--prueba-movimiento` genera una muestra a media resolución del paso de la portada al macro y las cartas. `--pelicula --v1` reproduce la primera versión completa. [Primera versión](reel-v1.mp4)

## Revisión

Se corrigieron el perímetro de la albahaca, el espacio entre las dos líneas de texto y la posición de la firma sobre el vino. Se reemplazaron los primeros utensilios dibujados por un tenedor fotográfico y un soporte abstracto de luz. En el empalme de los fotogramas 163 y 164 se ajustaron escala y traslación de la cara de la carta para mantener la posición del tomate. En la última revisión se desplazó el tenedor detrás de los glifos del titular. [Revisión independiente](revision-coordinador/critica.md)

FFprobe decodificó 600 fotogramas H.264. Vídeo y audio duran 20,000 s. La medición del AAC final dio −15,01 LUFS integrados, −1,78 dBTP y 2,1 LU de rango de sonoridad. El detector encontró cero intervalos negros con el 98 % del fotograma por debajo de un umbral de 0,04 durante 0,03 s. La comprobación de TypeScript de estos scripts pasó. [Medidas del máster](verificacion/medidas.json)

La verificación general registró 1.074 pruebas, con 1.055 aprobadas, 18 fallos y una omitida. Los nombres de los fallos coinciden con la línea base de la entrega anterior. [Resumen de la suite](revision-coordinador/resumen-tests.json)
