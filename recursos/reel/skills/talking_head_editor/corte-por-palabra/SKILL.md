---
id: corte-por-palabra
rol: talking_head_editor
version: 1.0.0
fuentes: [reel-editing-skills-do-a-fair-cut@e45a9fc, vedit@605a3a9, video-editor-hcsum@297cda2]
---
# Corte por palabra

## Cuándo se usa
Solo con material talking-head: una persona hablando en toma real. Encargo del Productor con transcripción y `TimelineManifest` de la toma. Salida: segmentos de palabra completa, sin silencios, con su registro. El editor decide y comprueba; el código ejecuta.

## Reglas
1. Los bordes de cada segmento caen en la primera y la última palabra de la frase, con 0,05 s de margen. Nunca se corta a mitad de palabra.
2. Silencio máximo del máster: 0,15 s. Se comprueba con `ffmpeg.detectarSilencios` sobre el audio final; no se juzga a ojo.
3. Pausas internas de 0,30 s o más se eliminan dejando 0,05 s a cada lado. Las pausas menores son ritmo de habla y se conservan.
4. Mejor toma: entre tomas de la misma frase, se elige la toma completa. Nunca se fusiona un intento abortado con la toma que sigue; una frase repetida no llega al máster.
5. Un marcador de posible toma repetida (`⚠ possible flubbed take` en la transcripción de vedit) es una pista, no una decisión. La decisión la toma el editor escuchando la frase.
6. Los tiempos de palabra de la transcripción no se dan por buenos. Una palabra vale si cae dentro de un tramo de voz que el detector de silencios encontró por separado. Usar `whisperx.alinear` para medir y registrar la diferencia.
7. Anclajes por palabra: un rótulo o gráfico se ancla a un número de palabra de la transcripción (`word`), no a un segundo de salida. Si su palabra se corta, el anclaje se cae y se anota.
8. Nunca tapar la cara. El reencuadre vertical (`video.reencuadrarVertical`) mantiene la cara dentro del encuadre en todos los fotogramas del segmento. Ningún rótulo ni gráfico cubre la zona de la cara.
9. Nunca atribuir frases que la persona no dijo. Cada texto en pantalla coincide con palabras transcritas; cualquier corrección ortográfica queda anotada. No se inventan frases, no se añaden réplicas y no se clona la voz.
10. Un corte no cambia la voz ni el contenido: la duración del segmento es la del tramo de origen con sus márgenes, sin acelerar la voz para encajar.

## Procedimiento
1. Leer la transcripción de la toma y marcar frases y tomas repetidas (reglas 4 y 5).
2. Elegir la toma completa de cada frase y fijar `sourceInFrame`/`sourceOutFrame` con los márgenes de la regla 1.
3. Medir las palabras con `whisperx.alinear` y comprobar cada una contra los tramos de voz (regla 6).
4. Cortar con `ffmpeg.trim` y unir en el orden del manifiesto.
5. Detectar silencios con `ffmpeg.detectarSilencios` y verificar la regla 2 sobre el audio final.
6. Reencuadrar con `video.reencuadrarVertical` y revisar la cara en el primer, medio y último fotograma de cada segmento.
7. Anclar rótulos por palabra (regla 7) y comprobar que el texto en pantalla coincide con la transcripción (regla 9).

## Comprobación antes de entregar
- [ ] Ningún segmento corta una palabra; bordes en primera y última palabra más 0,05 s.
- [ ] Silencio máximo del máster de 0,15 s o menos, medido por la herramienta.
- [ ] Ninguna pausa interna de 0,30 s o más queda sin cortar.
- [ ] Sin intentos abortados; cada frase aparece una vez.
- [ ] La cara queda visible en todos los fotogramas, sin rótulos encima.
- [ ] Todo texto en pantalla aparece en la transcripción, salvo correcciones anotadas.

## Rechazos
- `issue` si una frase solo existe en un intento abortado y no hay toma completa.
- `issue` si la medida de palabras no cae dentro de tramos de voz.
- `issue` si el reencuadre tapa la cara o un rótulo la cubre.
- `issue` si un texto en pantalla no aparece en la transcripción.
