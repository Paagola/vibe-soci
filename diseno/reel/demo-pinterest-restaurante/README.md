# Nueve Cubiertos

**[Ver el reel](nueve-cubiertos.mp4)** · 15,10 s · 1080 × 1920 · 30 fps · AAC estéreo. Un plato de boloñesa se convierte en el centro de nueve gestos de servicio. Un barrido de albahaca transforma la carta en texturas. Un cuchillo abre un hueco horizontal y tres columnas descubren la terraza de una trattoria ficticia. [Contacto del máster](contacto-final.jpg) · [Cartel](poster.jpg)

## Referencia elegida

El usuario eligió el vídeo de **@osteriarenata** publicado en Instagram. El reproductor público sirvió el vídeo con audio. La pista de imagen tiene 302 fotogramas a 25 fps, 920 × 718 y 12,08 s. El contenedor dura 12,259 s por la cola de audio. La búsqueda en Pinterest localizó y permitió estudiar un pin de sketch London, que el usuario descartó. La procedencia verificable de la referencia elegida es Instagram directo. Consulta del 2 de diciembre de 2026. [Reel](https://www.instagram.com/p/DYtiljVlOxT/) · [Reproductor público](https://www.instagram.com/p/DYtiljVlOxT/embed/) · [Ficha técnica y hash](referencia/candidatos/rapid-cuts.json)

| Tiempo en el máster | Acción |
| --- | --- |
| 0,00–4,40 s | El plano cenital del plato se repliega hacia la celda central. Entran, por separado, acciones de servicio, masa, salsa, pasta, aperitivo, copa y pan. |
| 4,40–7,00 s | La albahaca baja por las tres filas. Dos cortes a lienzo completo enlazan las texturas de café y conchas. |
| 7,00–10,60 s | Tres aperturas sucesivas, de derecha a izquierda, descubren un único plano de corte en la franja central. |
| 10,60–11,83 s | Las columnas entran de izquierda a derecha. Comparten cámara y reloj, lo que recompone el empedrado y las mesas de la terraza. |
| 11,83–15,10 s | La cuadrícula se desvanece. El movimiento de la calle continúa detrás de la firma tipográfica de la trattoria. |

## Adaptación y revisión

El original empieza con una celda sobre negro y un plato que atraviesa varias celdas. La versión vertical abre con una franja ancha para que el plato y las manos se reconozcan al primer vistazo. La franja se contrae hacia la mitad y la retícula mide 360 × 640 px por celda. La referencia presenta bandejas verdes, nidos oscuros y pasta dorada. La versión usa dos fotografías y un vídeo de café para reproducir los cambios de textura. En el cierre, una terraza filmada de archivo y una firma nueva ocupan el lugar de la fachada y del letrero físico originales. Los cambios de escena y su posición relativa se conservan con una dilatación temporal de 1,25×. [Análisis por bandas y decisiones](revision/analisis.json)

La revisión detectó que el primer pase abría con una sola celda demasiado pequeña. La siguiente prueba amplió el plato y permitió identificar un problema de proporciones en el único original 9:16. Se corrigió la extracción a 864 × 1536, se siguió el plato durante el reencuadre y se retrasaron las divisiones hasta el retroceso. En el color final se redujo un 16 % la saturación de la albahaca. [Primer contacto](muestras/contacto-propuesta.jpg) · [Prueba con sonido anterior a la corrección del plato](muestras/prueba-con-sonido.mp4) · [Tira corregida](muestras/gancho-corregido.jpg)

La comparación cubre catorce tramos. En cada fila se leen el inicio, el centro y el final de la referencia y del máster. Las tres tiras de empalmes contienen los fotogramas anterior, de entrada y posterior de diecinueve cambios. Algunas entradas se completan gradualmente en la adaptación y aparecen de golpe en el original. La revisión visual alcanzó las manos que sostienen el plato y el contacto entre cuchillo y tenedor. La detección automática de manos figura como `UNVERIFIED` porque su herramienta solo está catalogada en este entorno. [Servicio](revision/comparativa-1.jpg) · [Texturas](revision/comparativa-2.jpg) · [Franja y columnas](revision/comparativa-3.jpg) · [Cierre](revision/comparativa-4.jpg) · [Empalmes 1](revision/empalmes-1.jpg) · [Empalmes 2](revision/empalmes-2.jpg) · [Empalmes 3](revision/empalmes-3.jpg)

FFprobe decodificó 453 imágenes H.264. La imagen y el AAC duran 15,100 s. El AAC codificado mide −15,03 LUFS, −2,56 dBTP y 0,60 LU de rango. `blackdetect` registró cero intervalos con el 98 % del fotograma por debajo de un umbral de 0,04 durante 0,03 s. [Mediciones y hash](revision/mediciones.json) · [Créditos, procedencia y licencias](creditos.md)

## Reproducción

Desde la raíz, con Node 24, FFmpeg y FFprobe en PATH. Los medios nuevos se recuperan por URL directa y se verifican por SHA-256. Los seis vídeos seleccionados del estudio anterior deben estar en `../demo-creativa-stock/fuentes`. La caché permanece dentro de `node_modules/.cache` de esta pieza. La consulta de catálogo registró la ficha editorial del mosaico, la primitiva `mesa/glifo-con-resorte@1.0.0` y el corte nativo `cut@1.0.0`. El montaje invoca `validarTransicion` y concatena tres segmentos con FFmpeg en f171 y f192. [Consulta](revision/catalogo-consultado.json) · [Biblioteca del proyecto](../../../recursos/reel/biblioteca-mesa/README.md)

```bash
export PATH=/tmp/vibe-soci-media-tools/bin:$PATH
REEL=diseno/reel/demo-pinterest-restaurante
npm ci --prefix "$REEL" --no-audit --no-fund
node node_modules/tsx/dist/cli.mjs "$REEL/medios.ts"
node node_modules/tsx/dist/cli.mjs "$REEL/partitura.ts"
node node_modules/tsx/dist/cli.mjs "$REEL/realizar.ts" --prueba
node node_modules/tsx/dist/cli.mjs "$REEL/realizar.ts" --render
node node_modules/tsx/dist/cli.mjs "$REEL/partitura.ts" --mezclar
node node_modules/tsx/dist/cli.mjs "$REEL/evidencia.ts"
node node_modules/typescript/bin/tsc --noEmit -p "$REEL/tsconfig.json"
```
