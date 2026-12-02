# Criterios de observación y límites

El MP4 es un montaje de cuatro demostraciones simultáneas. A/B son los paneles superiores y C/D los inferiores, cada uno de 360 × 640 px. La referencia de tiempo es siempre el MP4 y los frames empiezan en cero; los intervalos son semiabiertos `[desde,hasta)`. Se conserva cada uno de los 185 frames. Las hojas de panel muestrean cada cinco frames para navegar; las fichas muestran cinco momentos, y los clips conservan todos los frames del evento.

## Qué está medido

- Metadatos de FFprobe: códec, dimensiones, fps, duración y recuento de frames; hashes SHA256 de ambos originales.
- Correlación cruzada de PCM mono a 8 kHz entre MP4 y MP3. Búsqueda ±400 ms, comparación cada cuatro muestras; retardo óptimo −918 muestras = −114,75 ms y correlación normalizada 0,99450755. Es desfase relativo de contenido decodificado, no sincronización de producción.
- Convención: `MP3(t − 0,11475) ≈ MP4(t)`. Para un evento del MP4 a 1 s se recorta el MP3 desde unos 0,88525 s. Los primeros 115 ms del MP4 no tienen equivalente anterior en el MP3; no se inventa ese contenido.
- RMS/pico/factor de cresta por extracto sobre PCM mono 8 kHz. No equivalen a LUFS, pico verdadero estéreo ni análisis de agudos por encima de 4 kHz. Los espectrogramas se generan desde la pista original de 44,1 kHz.

## Qué está observado o estimado

- Las acciones, trayectorias, capas, colores y acabados son anotaciones visuales de los frames. Los límites de las familias de eventos tienen tolerancia estimada ±2 frames; una implementación debe revisar al frame la entrada y la salida concretas.
- Velocidad en px/s, amplitud, easing, radios y escala son estimaciones visuales, salvo que un informe posterior aporte tracking. «Rugosidad» visual significa irregularidad del contorno o textura; no se pretende recuperar un material físico real.
- Las familias tipográficas se describen por apariencia. No se conoce la fuente original ni se afirma haberla identificado. Las caras ya aparecen pixeladas en la referencia; ese defecto no se debe confundir con un fallo nuevo.
- Texto UI muy pequeño y palabras parciales durante transiciones pueden ser ilegibles: no se completa por imaginación.

## Sonido: interpretación y rechazo de una afirmación del modelo

El apoyo perceptivo se obtuvo con el cliente Gemini ya disponible, enviando MP3 y MP4, sin generar audio ni vídeo. Se conservan prompt, salida sin editar y consumo. La respuesta propone whooshes, clics, risers e impactos y no identifica locución inteligible o música continua. **Es una interpretación de Gemini, no una escucha independiente del coordinador.** Los intervalos son aproximados y los extractos se amplían para conservar ataques y colas.

La respuesta marcó algunos sonidos como `esSfxAislado: true`, pese a reconocer que eran una mezcla. Esa afirmación se rechaza explícitamente: ninguna operación separó fuentes. Todas las fichas finales indican `aislado: false`. Los recortes son evidencia contextual; no deben pasar a una biblioteca comercial como stems limpios. La asociación con un evento visual es únicamente temporal: cuatro paneles comparten la misma pista.

La duración del contenedor MP4 es 6,29 s, pero al decodificar se obtienen 297655 muestras a 48 kHz: **6,201145833 s** de PCM, sin relleno. El MP3 produce 6,086458333 s. El último extracto se limita al PCM disponible, cuya cola termina unos 34,48 ms después del vídeo de 185 frames. Los 88,85 ms restantes hasta 6,29 s son diferencia de contenedor/decodificación y no se catalogan como un sonido inventado. `referencia/audio/duraciones-decodificadas.json` conserva estas medidas. Tras alinear, el final de MP3 llega a 6,201208333 s en reloj del MP4: una diferencia de unos 0,063 ms respecto al PCM de MP4, dentro de la precisión del alineamiento a 8 kHz.

## Recreación y evaluación

El código puede reconstruir un efecto y reutilizar una persona como material base. Debe declarar esa procedencia. Reproducir el vídeo original sin reconstruir sus gráficos no cuenta como implementación. Las regiones no recreadas deben identificarse; se informarán métricas sobre las regiones recreadas, además de cualquier métrica global, para evitar que un fondo compartido o material conservado infle la fidelidad.

La comparación examina entrada, pico, reposo y salida; trayectoria, escala, rotación, máscara, distribución de partículas, color, blur, textura, tipografía y audio. Una métrica de imagen no demuestra por sí sola el mismo comportamiento. Conservar v1 y v2 permite revisar si la crítica produjo una mejora real.

## Fuentes técnicas consultadas

- [Gemini: audio understanding](https://aistudio.google.com/docs/audio).
- [Gemini: video understanding](https://aistudio.google.com/docs/video-understanding).
- [FFmpeg: filtros](https://ffmpeg.org/ffmpeg-filters.html).

Las fuentes documentan herramientas; las anotaciones de este catálogo proceden del material local. No se ha recibido licencia del vídeo ni de sus fotografías, por lo que su uso queda registrado como referencia de estudio y no como recurso comercial autorizado.
