# Biblioteca de movimiento para restaurantes

La pieza «Todo al centro» aportó catorce fichas y «Nueve cubiertos» añadió el mosaico de servicio. La consulta del estudio devuelve la función, los controles, los activos necesarios, las escenas y fotogramas originales, el símbolo de código que produjo la imagen, un testigo y las limitaciones. Los fotogramas de cada demo se cuentan desde cero a 30 fps en intervalos semiabiertos. [Inventario](recetas.json) · [Máster aprobado](../../../diseno/reel/demo-creativa-stock/mejora-astra/todo-al-centro.mp4) · [Procedencia de las cuatro tomas, fuentes y música](../../../diseno/reel/demo-creativa-stock/mejora-astra/montaje.json)

## Consultar y aplicar

El motion designer consulta la herramienta registrada `efectos.leerCatalogo`. Un ID opcional y una versión opcional filtran tanto la lista de efectos de montaje como las fichas creativas. Los parámetros de los efectos se consultan en `esquemas[id@version]`. Las primitivas devuelven su contrato de entrada en la ficha. Todos los IDs de la tabla tienen prefijo `mesa/` y versión `1.0.0`.

| Escena | ID | Ejecución disponible |
| --- | --- | --- |
| Apertura, macro, elección, vino, mesa y cierre | glifo-con-resorte | `estadoDeGlifo` calcula desplazamiento, alfa y blur para que el compositor dibuje cada glifo de MotorTexto. |
| Apertura | planos-con-oclusion, recorte-de-ingrediente | Recetas de planos, contornos con alfa y orden de pintado. |
| Apertura y cierre | orbita-de-luz | Receta de anillos, gradiente y sombra responsivos al sujeto. |
| Apertura y textura del reel | grano-y-particulas | Receta de ruido y movimiento deterministas con semilla. |
| Apertura al macro | iris-anclado | Transición nativa de FFmpeg. |
| Macro | trazo-de-giro | Receta de un arco animado alrededor del utensilio. |
| Macro a elección | macro-a-carta | Receta de continuidad del encuadre y retroceso de cámara. |
| Elección | carta-en-perspectiva | `proyectarCarta` calcula los vértices. El compositor pinta cada cara, su orden y sus sombras. |
| Elección a vino y vino a mesa | cresta | Transición nativa de FFmpeg. |
| Vino | mate-de-liquido | `alfaPorDensidad` calcula la opacidad a partir de luz y croma. |
| Mesa a cierre | flor | Transición nativa de FFmpeg. |
| Cierre | firma-con-ingrediente | Receta de marca y CTA con tiempo de lectura. |
| Partitura del reel | partitura-y-acentos | Receta de síntesis, acentos por fotograma y medición del AAC final. |
| Servicio y terraza de Nueve cubiertos | mosaico-de-servicio | Receta de nueve ventanas independientes, banda de corte y recomposición de un solo plano. |

En un `TimelineManifest`, la transición se coloca en `segments[i].transitionIn`. El segmento entrante y el anterior deben solaparse exactamente los fotogramas declarados. Los montajes anteriores pueden omitir `version` y `params`.

```json
{
  "id": "mesa/iris-anclado",
  "version": "1.0.0",
  "durationFrames": 14,
  "params": { "centroX": 0.62, "centroY": 0.43, "aspecto": 0.87 }
}
```

El iris y la flor admiten un centro normalizado. La cresta recibe inclinación y amplitud. La flor recibe amplitud y número de pétalos. Los límites y valores iniciales se validan con Zod antes de generar la expresión FFmpeg. Cada máscara es una implementación nativa con alternativa de catálogo nula. Si al editar la pieza conviene un corte directo o un fundido, hay que elegir expresamente ese efecto. La versión FFmpeg generaliza la máscara de la demo. Los halos y las estelas son capas adicionales. [Parámetros de las transiciones](../../../src/dominio/reel/transicionesDeMesa.ts) · [Adaptador](../../../src/adaptadores/video/filtroTransicionDeMesa.ts)

Las primitivas son funciones puras importables desde TypeScript. `ParametrosGlifo.parse({})` y `UmbralesMate.parse({})` proporcionan los valores del original. Validar una vez por instancia antes de recorrer los glifos o los píxeles. La proyección espera ángulos en radianes y longitudes en las mismas unidades. Reserva el 1 % de la focal como margen de cámara, con magnificación máxima de 100×. El llamador selecciona resolución, muestreo y textura. [Primitivas](../../../src/dominio/reel/movimientoDeMesa.ts)

## Incorporar otra pieza

Las reglas de uso aparecen en [AGENTS.md](../../../AGENTS.md). La skill del diseñador incorpora la misma distinción entre ejecución y receta. Su versión 1.1.0 conserva el estado `pendiente_medicion` en el índice de skills. El estudio ya puede consultar la biblioteca mediante la herramienta registrada. [Skill del diseñador](../skills/motion_designer/efectos-con-funcion/SKILL.md)

1. Registrar el origen y condiciones de cada recurso. En las referencias privadas conservar un localizador y un testigo para el estudio. En producción usar activos con procedencia autorizada.
2. Marcar los momentos que enseñan entrada, impacto, reposo y salida. Anotar sujeto, ancla, jerarquía, orden de planos y relación con el sonido. Una cuadrícula que permanece fija durante toda una pieza también es una decisión de montaje.
3. Elegir únicamente fichas que sirvan al guion. Guardar por instancia el ID y la versión, los parámetros efectivos, los activos, el fps, la región y el tramo. Registrar también los mecanismos nuevos que surjan del material.
4. Capturar al menos un reposo y un empalme del renderer real. Revisar contornos, continuidad, lectura móvil, aterrizajes y relación entre golpe de sonido y acción. Conservar el testigo anterior cuando una corrección cambia el resultado.
5. Contrastar el máster codificado con el encargo y comprobar su duración, imágenes, audio, negros y picos. Añadir la revisión e identificar qué parte puede ejecutarse desde el catálogo, cuál se importa desde código y cuál requiere criterio editorial. [Seguimiento](seguimiento.json)

La verificación focalizada recorre la consulta, valida estados y parámetros y compone material sintético con el montador real. Comprueba colores por posición y fotograma en las tres transiciones y el número total de fotogramas. Ejecutar `node node_modules/tsx/dist/cli.mjs --test test/reel-biblioteca-mesa.test.ts` con Node 24, FFmpeg y FFprobe disponibles. [Pruebas](../../../test/reel-biblioteca-mesa.test.ts)

## Previews de las transiciones nativas

Las tres muestras se renderizan con el planificador y el montador del estudio, usando los propios clips con licencia. Cada vídeo de 180 × 320 contiene 50 fotogramas a 25 fps con 14 fotogramas de solape. El registro incluye parámetros efectivos, clips, SHA-256, metadatos decodificados y efecto aplicado. [Iris sobre el plato](muestras/iris-anclado.mp4) · [Cresta de vino a mesa](muestras/cresta.mp4) · [Flor entre dos platos](muestras/flor.mp4) · [Mediciones](muestras/verificacion.json)

Se regeneran desde la raíz con `node node_modules/tsx/dist/cli.mjs recursos/reel/biblioteca-mesa/generarMuestras.ts`. Para reproducir la pieza de origen están disponibles sus comandos, capas y sonido. [Instrucciones del reel](../../../diseno/reel/demo-creativa-stock/mejora-astra/README.md)

## Primera versión de Nueve cubiertos

La cuadrícula de servicio llega a nueve tomas independientes. Las texturas y la franja de corte conservan los ejes de la retícula. A partir del fotograma 318 cada columna revela una región del mismo plano de terraza. En el reposo final la marca utiliza `mesa/glifo-con-resorte@1.0.0` con 15 fotogramas de entrada, desfase de 0,85 fotogramas por glifo, desplazamiento de 13 píxeles en el espacio del rótulo y blur cero. El expediente registra la referencia confirmada con el usuario y el código de cada tramo. [Contacto del renderer](../../../diseno/reel/demo-pinterest-restaurante/muestras/contacto-propuesta.jpg) · [Firma](../../../diseno/reel/demo-pinterest-restaurante/muestras/fotograma-388.jpg) · [Instancias y parámetros](seguimiento.json)

La primera versión contiene 453 fotogramas a 30 fps en 15,1 s. El usuario valoró la mejoría y pidió dos cambios. El plato debía ocupar toda la pantalla desde el inicio y los rótulos debían recuperar los gestos tipográficos del Snapgram. [Máster de la primera versión](../../../diseno/reel/demo-pinterest-restaurante/nueve-cubiertos.mp4) · [Comparativa del cierre](../../../diseno/reel/demo-pinterest-restaurante/revision/comparativa-4.jpg) · [Mediciones del MP4](../../../diseno/reel/demo-pinterest-restaurante/revision/mediciones.json)

## Verificación del estudio al entregar la primera versión

La suite completa registró 1.078 pruebas, de las que pasaron 1.073, fallaron cuatro y se omitió una. Tres fallos estaban en la línea base. El cuarto se produjo al limpiar un directorio temporal de la prueba de concurrencia y esa prueba pasó al repetirse sola. Pasó el chequeo de TypeScript. Las comprobaciones de duración del montador, las tres máscaras y el compositor simulado también pasaron. [Resumen de pruebas](../../../diseno/reel/demo-pinterest-restaurante/revision-coordinador/resumen-tests.json) · [Revisión independiente del reel y sus límites](../../../diseno/reel/demo-pinterest-restaurante/revision-coordinador/critica.md)
