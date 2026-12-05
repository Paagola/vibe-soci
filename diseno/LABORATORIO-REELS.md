# Laboratorio de reels y efectos de Society

Revisión del 3 de diciembre de 2026. Evidencia del [commit de laboratorio](https://github.com/Paagola/vibe-soci/commit/67c4f1a834588a4bc436f750cddb4f34be9cd597) en `feat/reel-fase9`. El laboratorio, sus demostraciones y la biblioteca Mesa están en esa rama. La consulta general `efectos.leerCatalogo` existe en [`main`](https://github.com/Paagola/vibe-soci/tree/27066543242487dbcb92a220d721a20b2d6441ef), donde estas fichas y transiciones concretas aún no están incorporadas.

## Dónde está cada cosa

| Ruta en `feat/reel-fase9` | Contenido | Estado |
| --- | --- | --- |
| [`diseno/reel/laboratorio-snapgram/`](https://github.com/Paagola/vibe-soci/tree/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram) | 2.806 archivos. Originales de estudio, extracción, catálogo, fichas, capas, muestras y crítica. | 31 eventos visuales catalogados y seis capas reconstruidas como prototipos. |
| [`diseno/reel/sistema-efectos-propios/`](https://github.com/Paagola/vibe-soci/tree/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/sistema-efectos-propios) | Diseño del circuito fiel y de un lenguaje de movimiento propio para restaurantes. | Documentos y ejemplos JSON. Automatización completa pendiente. |
| [`diseno/reel/demo-creativa-stock/`](https://github.com/Paagola/vibe-soci/tree/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-creativa-stock) | Demostración Mesa del Olmo de 33 s y reel «Todo al centro» de 20 s. | Dos másteres codificados. |
| [`diseno/reel/demo-pinterest-restaurante/`](https://github.com/Paagola/vibe-soci/tree/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-pinterest-restaurante) | «Nueve Cubiertos», muestras de v2, revisión, créditos y procedencia. | V1 codificada. V2 con criterios y muestras en este corte. |
| [`recursos/reel/biblioteca-mesa/`](https://github.com/Paagola/vibe-soci/tree/67c4f1a834588a4bc436f750cddb4f34be9cd597/recursos/reel/biblioteca-mesa) | Catálogo de recetas, primitivas y máscaras a partir de las demos. | Consulta y ejecución parcial comprobadas en la rama. |

## Snapgram, de la referencia a las capas

1. **Extracción.** `extraer-referencia.ts` prepara los fotogramas, paneles, hojas de contacto y audio. El vídeo de referencia contiene 185 fotogramas a 30 fps y mide 720 × 1280. Hay cuatro paneles de 360 × 640. Los índices empiezan en cero y los intervalos incluyen el inicio y excluyen el final. Los bordes anotados a mano tienen una tolerancia estimada de ±2 fotogramas. [Metadatos](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/referencia/metadatos.json) · [Criterios](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/analisis/criterios.md)
2. **Catálogo.** `eventos-visuales.ts` contiene las anotaciones. `catalogar.ts` genera 31 fichas visuales: diez de transiciones, diez tipográficas, ocho de tarjetas o interfaz y tres de partículas o trazos. Las fichas registran ID, panel, intervalo, trayectoria, certeza y evidencia. `index.html` es un informe local generado por `crear-informe.ts`. [Catálogo estructurado](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/catalogo.json) · [Guía del laboratorio](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/README.md)
3. **Sonido.** `medir-sonido.ts` analiza seis recortes de una sola mezcla compartida por los paneles. El desfase medido fue −114,75 ms, con correlación de 0,99451. La mezcla original se midió en −14,16 LUFS y −1,03 dBTP. Las hipótesis de barridos, clics e impactos del análisis conservado tienen alcance perceptivo. La correspondencia con los eventos visuales es temporal y la ficha marca `aislado: false`. [Sincronía](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/referencia/audio/sincronia.json) · [Medidas espectrales](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/referencia/audio/medidas-espectrales.json)
4. **Reconstrucción.** `recreacion/renderizar.ts` compone capas RGBA, máscaras y fondos interpolados. La composición en contexto conserva escenas, personas, audio y gráficos ajenos a las zonas intervenidas. La muestra neutra centra y amplía las capas programáticas sobre fondos lisos. [Procedencia de las capas](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/recreacion/manifiesto.json) · [Muestra neutra](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/revision/estado-neutral-seleccion.mp4)

### Versiones por efecto

El error es la media de la diferencia absoluta de color RGB dentro de la máscara de señal, antes de codificar. Sirve para comparar las versiones del mismo evento. En el solape, V26 y V27 se miden como composición conjunta.

| ID | Capa | Error v1 → v2 | Selección y límite |
| --- | --- | --- | --- |
| V07 | «Scripts» y bloques de glitch | 29,036 → 30,333 | **v1**. La v2 sube un 4,5 %. Quedan diferencias de peso, resplandor y bloques. |
| V11 | Cruces lima | 37,080 → 26,528 | **v2**. Mejora el desenfoque de movimiento. El arco blanco circundante proviene del original. |
| V15 | «show», pregunta y arcos | 38,833 → 33,173 | **v2**. Mejora la distribución de color. La forma y el peso de los glifos son aproximados. |
| V20 | Flecha central | 27,022 → 16,766 | **v2**. Mejora el cambio de color y la estela. La tarjeta, el halo y el portal provienen del original. |
| V26 | Revelado de «content» | 41,717 → 38,148 | **v2**. El revelado por letra se acerca a la referencia. Persisten contornos visibles antes de tiempo. |
| V27 | «phone» y trazos | 42,940 → 41,362 | **v2**. Mejora la torsión de salida. El cambio sigue siendo más regular que en la referencia. |

La hoja de V20 permite ver diferencias en el desenfoque y el codo de la flecha. Para comprobar un fotograma exacto conviene abrir las hojas o capas de origen. El MP4 lado a lado de la rama tiene **155 fotogramas a 25 fps**, pese a que la guía lo describe como comparación sincronizada de los 185 originales. La muestra neutra seleccionada sí está a 30 fps, con **776 fotogramas**, 25,867 s y sin pista de audio. [Medidas por efecto](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/revision/metricas-resumen.md) · [Crítica visual](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/revision/critica.md) · [Hoja V20](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/recreacion/renders/v2/hojas/V20.png) · [Comparador codificado](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/revision/original-izquierda-v2-derecha.mp4)

## Demostraciones y reutilización

| Pieza | Qué enseña | Evidencia |
| --- | --- | --- |
| Mesa del Olmo, 33 s | Tres funciones narrativas: oficio, elección y encuentro. Montaje con vídeo de archivo, música y tipografía del proyecto. | [Guion, fuentes y licencias](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-creativa-stock/README.md) |
| «Todo al centro», 20 s | Apertura con oclusión tipográfica, iris hacia el macro, cartas proyectadas, máscara por densidad para el vino y cierre floral. MotorTexto aporta los contornos, Skia los dibuja y la partitura se sintetiza para la pieza. | [Montaje y comandos](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-creativa-stock/mejora-astra/README.md) · [Manifiesto y procedencia](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-creativa-stock/mejora-astra/montaje.json) · [Contacto del máster](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-creativa-stock/mejora-astra/contacto-final.jpg) |
| «Nueve Cubiertos», 15,1 s | Mosaico de nueve ventanas, barrido de texturas, franja de cuchillo y recomposición de terraza. V2 pide apertura a sangre y trasladar V07, V15 y V26 a rotulación propia. | [Máster y revisión de v1](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-pinterest-restaurante/README.md) · [Criterios de v2](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-pinterest-restaurante/revision-coordinador/v2/criterios.md) · [Créditos](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/demo-pinterest-restaurante/creditos.md) |

Las tres piezas codificadas se comprobaron a 1080 × 1920, 30 fps y con audio AAC. «Todo al centro» vincula capas y tomas con hashes y páginas de origen. Los medios de Snapgram quedan como material de estudio, con licencia comercial sin acreditar en el expediente. [Licencias y límites del laboratorio](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/pendientes.md)

La **biblioteca Mesa** tiene 17 fichas en el JSON del corte: tres transiciones, tres primitivas y once recetas editoriales. La tabla del README enumera 15. El inventario estructurado incluye además `mesa/titular-con-arcos` y `mesa/interferencia-tipografica`. En la rama, `mesa/iris-anclado`, `mesa/cresta` y `mesa/flor` se ejecutan como transiciones FFmpeg en el montador. `estadoDeGlifo`, `proyectarCarta` y `alfaPorDensidad` son primitivas que un compositor llama desde código. Las fichas como mosaico, órbita y partitura guardan indicaciones de edición y ejemplos. Antes de indicar un efecto en un montaje se consulta por ID y versión y se valida el solape y los parámetros del efecto. [Catálogo y muestras](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/recursos/reel/biblioteca-mesa/README.md) · [Pruebas del montador](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/test/reel-biblioteca-mesa.test.ts)

## Qué está diseñado para después

El diseño Hydrogen propone ingesta, inventario temporal, recetas tipadas, crítica por evento y selección de la mejor versión. El diseño creativo de Astra recibe funciones abstractas, objetivo editorial, identidad y recursos autorizados. Propone familias propias por intención y conserva la procedencia dentro del expediente de estudio. Los ejemplos JSON ilustran los contratos previstos. El laboratorio solo demuestra la ejecución de los scripts y efectos indicados arriba. [Proceso Hydrogen](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/sistema-efectos-propios/01-proceso-hydrogen.md) · [Lenguaje creativo propio](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/sistema-efectos-propios/02-sistema-creativo-astra.md)

| Pendiente | Responsable propuesto | Evidencia de cierre |
| --- | --- | --- |
| Comparación Snapgram fotograma a fotograma | Revisión | Comparador a 30 fps con correspondencia a los 185 índices de la referencia, o documentación que indique el remuestreo. |
| Nueve Cubiertos v2 | Frontend y Revisión visual | Máster de v2 en ruta propia, metadatos decodificados y revisión de apertura y legibilidad. |
| Llevar mecanismos elegidos al producto | Backend, con revisión de Dirección | Selección de cambios, contrato versionado, pruebas sobre medios distintos, procedencia autorizada y conexión confirmada con `main`. |
| Completar estudio Snapgram | Backend y Revisión | Registrar qué efectos faltan y obtener audio aislado o sintetizado para validar por escucha. |

## Cómo comprobarlo

Desde una copia de `feat/reel-fase9`, con las dependencias del repositorio, Node ≥ 24, FFmpeg y FFprobe disponibles. Estas comprobaciones usan datos locales y no llaman a Gemini:

```bash
node --import tsx --test diseno/reel/laboratorio-snapgram/contratos.test.ts diseno/reel/laboratorio-snapgram/recreacion/efectos.test.ts
node node_modules/typescript/bin/tsc --noEmit -p diseno/reel/laboratorio-snapgram/tsconfig.json
node --import tsx --test test/reel-biblioteca-mesa.test.ts
```

En esta revisión pasaron 6/6 pruebas del laboratorio, su chequeo de TypeScript y 4/4 pruebas de la biblioteca, incluido el montaje real de tres máscaras. Se midieron los seis MP4 descritos con FFprobe y se revisaron las hojas de V20 y «Todo al centro». No se regeneraron los másteres ni se realizó una escucha crítica. Los resultados históricos de pruebas generales del laboratorio se conservan en su [comparación con la base](https://github.com/Paagola/vibe-soci/blob/67c4f1a834588a4bc436f750cddb4f34be9cd597/diseno/reel/laboratorio-snapgram/revision/comparacion-tests.json).
