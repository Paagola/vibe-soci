# Revisión visual del estudio creativo

Las capturas usan la aplicación local y sus proyectos existentes. Las imágenes de después se tomaron en Chrome sobre el frontend compilado servido por Express. El contenido refleja el estado de cada proyecto al capturarlo.

## Diagnóstico inicial

- La navegación era el elemento más reconocible. El grano, el filo y la máscara enlazaban los extremos cálido y frío con el borde de la ventana.
- En la portada, cinco tarjetas de papel del mismo peso quedaban alejadas del compositor. Los proyectos en curso se encontraban detrás del historial o en el acceso flotante a reels.
- El papel arrugado y los halos saturados competían con mensajes, tarjetas funcionales y lienzos. En la agenda se veía el formato de cada publicación, pero sus imágenes quedaban dentro del detalle.
- En móvil la barra lateral restaba ancho al formulario. En el editor, la portada conservaba la rejilla de escritorio aunque quedaba dentro de un panel estrecho.

## Dirección adoptada

La navegación conserva su óptica. El grafito mate da protagonismo al material del estudio, el satinado delimita formularios y controles, y el reflejo perlado señala las acciones principales. Los carruseles se presentan como hojas de contacto y los reels como tiras verticales. La agenda conserva la densidad de una lista operativa. [Sistema de diseño](../../DESIGN.md) · [Referencias](../../DESIGN-REFERENCES.md)

## Comparativas

| Vista | Antes | Después |
| --- | --- | --- |
| Inicio 1920 × 1080 | [Captura](antes/inicio-1920.jpg) | [Captura](despues/inicio-1920.jpg) |
| Inicio 1440 × 900 | [Captura](antes/inicio-1440.jpg) | [Captura](despues/inicio-1440.jpg) |
| Inicio 1280 × 800 | [Captura](antes/inicio-1280.jpg) | [Captura](despues/inicio-1280.jpg) |
| Inicio en tablet 820 × 1180 | [Captura](antes/inicio-820.jpg) | [Captura](despues/inicio-820.jpg) |
| Inicio en móvil 390 × 844 | [Captura](antes/inicio-390.jpg) | [Captura](despues/inicio-390.jpg) |
| Actividad | [Captura](antes/actividad.jpg) | [Captura](despues/actividad.jpg) |
| Conversaciones | [Captura](antes/conversaciones.jpg) | [Captura](despues/conversaciones.jpg) |
| Carrusel | [Captura](antes/carrusel.jpg) | [Captura](despues/carrusel.jpg) |
| Calendario | [Captura](antes/calendario.jpg) | [Captura](despues/calendario.jpg) |
| Catálogo de herramientas | [Captura](antes/herramientas.jpg) | [Captura](despues/herramientas.jpg) |
| Editor de reel | [Captura](antes/editor-reel.jpg) | [Captura](despues/editor-reel.jpg) |

Vistas complementarias [Reels en la portada móvil](despues/inicio-390-reels.jpg) · [Carrusel móvil](despues/carrusel-movil.jpg) · [Calendario móvil](despues/calendario-movil.jpg) · [Editor de reel móvil](despues/editor-reel-movil.jpg) · [Nuevo reel](despues/nuevo-reel.jpg)

## Revisión y comprobaciones

- **Antialgorithm** contrastó el cristal perlado, la composición editorial y los controles audiovisuales. La biblioteca de trabajo sustituyó a la rejilla de accesos del mismo peso.
- **Taste Skill** guio el ritmo y la prioridad de las imágenes reales. Su comprobador no detectó desbordamiento en los tamaños probados y señaló la ausencia del envoltorio `.wrap` de su plantilla de sitios. Se usaron los contenedores propios de la app para la revisión del dashboard.
- **UI UX Pro Max** guio el orden y la densidad, el foco, las etiquetas y la adaptación móvil.
- **Impeccable** guio dos rondas sobre el render. En ellas se corrigieron la carga de previsualizaciones, los títulos de fichas, el ancho de los controles móviles y el acceso al visor. El detector estático no señaló antipatrones y dejó avisos de documentación para tamaños y tonos intermedios.
- **UI Anti-Slop Codex** fijó el contrato de un espacio operativo, con datos reales, herramientas próximas al contenido y creación en las vistas existentes. Sus comprobaciones se aplicaron sobre las capturas y las interacciones reales.

Playwright verificó la navegación por teclado del historial y del visor, el cambio de lámina, el despliegue de una publicación, la búsqueda de herramientas y la apertura, reproducción, zoom y cierre de reels. La portada se midió en los cinco tamaños de la tabla. El scroll horizontal de documento fue cero. La ejecución sobre la compilación no registró errores de consola ni respuestas HTTP fallidas. La sesión visual leyó datos existentes y comprobó los formularios sin enviar nuevas generaciones ni publicar.

`npm run typecheck`, `npm run web:typecheck`, `npm run web:build` y el linter de DESIGN.md terminaron correctamente. Vite avisó del tamaño del bloque principal.

La última pasada comprobó DynaPuff y Nunito cargadas en el navegador. Axe no detectó incidencias con las reglas WCAG 2.0 y 2.1 A/AA seleccionadas en inicio, conversaciones, campañas, herramientas y actividad. Se comprobó también el ancho de 320 px. En la medición local de la compilación, el primer contenido apareció en 464 ms y ninguna miniatura de publicaciones usaba desenfoque de fondo. Es una medición puntual en la máquina de revisión.

`npm test` completó 1134 de 1144 pruebas con éxito. Quedaron cuatro fallos de comparación de hashes del compositor, reproducidos en una copia de `HEAD`, cinco casos cancelados durante la preparación del piloto de cócteles y uno omitido. El piloto volvió a fallar en la copia de trabajo al recibir JSON vacío de FFprobe. En una ejecución aislada de la copia de `HEAD` completó sus cinco casos.

[Análisis visual de publicaciones de Instagram](../../DESIGN-REFERENCES.md#publicaciones-de-instagram)

## Integración de la mascota de Society

El panel del director incorpora el papel, el azul y el grafiti de la presentación de Society. La pose cambia de saludo a reloj de arena durante la primera respuesta. El reloj acompaña también el progreso de conversación y la pose del cable acompaña el reintento de la biblioteca.

- [Escritorio](mascota/inicio-escritorio.jpg) y [móvil](mascota/inicio-movil.jpg) con proyectos existentes.
- [Espera del director](mascota/director-espera.jpg), [estado en el chat](mascota/chat-espera.jpg) y [reintento de publicaciones](mascota/publicaciones-reintento.jpg) con respuestas simuladas en la prueba de navegador.
- [Investigación de mascotas en producto](../../DESIGN-REFERENCES.md#mascota-en-el-producto).

Chrome verificó la portada en seis anchos entre 320 y 1920 px, el estado de espera con movimiento reducido y el paso al chat con «Seguir en el chat». Las comprobaciones de Axe de portada en 320 y 1440 px, los chequeos de tipos y la compilación web pasaron. La primera ejecución de la suite global registró comparaciones tipográficas fallidas y falta de espacio en disco durante las pruebas de vídeo.

## Barra de navegación integrada

El cuerpo perlado se une al canto con dos curvas cóncavas y un reflejo gradual. Las etiquetas quedan siempre a la vista. Crear reúne los accesos para iniciar un post, carrusel, reel, encargo, campaña o conversación y para subir fotos. En móvil, Más abre Actividad y Herramientas.

- [Barra de escritorio](navegacion/escritorio.jpg) y [menú Crear](navegacion/crear-escritorio.jpg).
- [Barra móvil](navegacion/movil.jpg), [Crear](navegacion/crear-movil.jpg) y [Más](navegacion/mas-movil.jpg).
- [Editor con el formulario de reel en escritorio](navegacion/editor-escritorio.jpg) y [en móvil](navegacion/editor-movil.jpg).
- [Referencias visuales y de navegación](../../DESIGN-REFERENCES.md#navegación-lateral).

En la compilación, Playwright verificó la distribución en nueve tamaños, los menús con teclado y clic exterior, las rutas y el acceso al chat plegado del editor. El selector de fotos se abrió sin subir archivos. Las altas de prueba interceptaron las escrituras. Axe no detectó incidencias en las comprobaciones WCAG A/AA seleccionadas para la barra y los menús. El chequeo de tipos y la compilación de la web pasaron. La última comprobación global señaló un tipo incompatible en el montaje de reels (`etapasDeComandaReel.ts`). `npm test` registró 1142 pruebas correctas, cuatro fallos de comparación tipográfica y una prueba omitida.

## Movimiento del estudio

La mascota entra por el borde del papel. Crear revela el menú desde el canto de la barra y el panel mantiene sus rótulos legibles durante el recorrido. Los formularios, las pestañas de actividad, los detalles de campaña y el visor reciben transiciones ligadas a sus estados. La rueda deja de dibujar al asentarse.

- [Entrada del director](movimiento/director.jpg)
- [Apertura](movimiento/abrir-crear.jpg) y [cierre de Crear](movimiento/cerrar-crear.jpg)
- [Apertura de Crear con movimiento reducido](movimiento/crear-reducido.jpg)
- [Comparativa de skills y librerías](../../DESIGN-REFERENCES.md#movimiento-de-la-interfaz)

Se comprobó la compilación en Chrome a 1440 × 900 y 390 × 844 con movimiento normal y reducido. Se verificaron el foco y el cierre con Escape, el cambio de lámina en ambas direcciones, el teclado en la rueda, el descanso del dibujo y el acceso al chat en el lienzo. Axe pasó en la navegación móvil para las comprobaciones WCAG A/AA seleccionadas. La auditoría visual aprobó la entrada de la mascota y el recorrido de Crear en escritorio tras comprobar las capturas intermedias. Las interacciones usaron datos existentes sin escrituras. La suite global registró 1142 pruebas correctas, cuatro fallos de comparación tipográfica en `forma-letra.test.ts` y una prueba omitida.

## Grafiti de vidrio y baraja de publicaciones

El grafiti original de Society se adaptó como fondo negro con trazos de vidrio en cobalto, blanco y amarillo. Las versiones horizontal y vertical mantienen los trazos hacia el perímetro. La barra recupera el desenfoque de 22 px, la saturación del 170 % y el filo especular del vidrio. En Publicaciones recientes, las propias fotos forman la baraja con cantos y sombras individuales. El lienzo del reel sigue mostrando su superficie de edición.

- [Escritorio](grafiti/escritorio.jpg), [móvil](grafiti/movil.jpg) y [baraja móvil](grafiti/baraja-movil.jpg).
- Recursos generados con ImageGen desde [el grafiti de Society](../../web/public/society/papel-grafiti.webp), exportados a WebP [horizontal](../../web/public/society/grafiti-cristal.webp) y [vertical](../../web/public/society/grafiti-cristal-movil.webp).

<details>
<summary>Prompts usados en ImageGen</summary>

**Horizontal**

> Edit the supplied Society border graffiti image as a production background asset for its web studio. Render a landscape 16:9 canvas filled with uniform deep neutral black (#09090b). Recompose the existing abstract handwritten graffiti, ink drips, halos, and hand drawn stars as a border, preserving recognizable shapes and the irregular rhythm of the original marks, arranged around the perimeter and freely cropped across the top, right and bottom edges. Change only the material and color of the marks. Replace the flat marks with solid glossy cast glass versions with shallow softly rounded bevels, crisp narrow white specular lines and restrained dimensional refractions measured INSIDE each stroke. Hero pigments cobalt blue (#1033ef), warm butter yellow (#f5c518), pearlescent white (#f2f1ec). Art direction: high-end studio lighting, some cool blue and some warm glass, with white lettering accents and distinct original hand gestures, no external glow or sparkles. Keep the central 70% of the image nearly uniform black, particularly the upper and middle center. Largest marks at far corners, slimmer gesture toward the right edge, very open center. Maintain the treated border on all sides for responsive cropping. This is only the backdrop illustration, no UI elements, no title or new legible words, no color haze or multiple frames. Single full bleed image.

**Vertical**

> Create the portrait mobile companion of the supplied landscape Society glass-graffiti backdrop. The first portrait image is the target composition and mark placement. The second landscape image is the exact finish, lighting, and palette. Edit the same existing abstract handwriting and hand-drawn accents into reflective solid glass in cobalt blue, butter yellow and pearl white, with a black (#09090b) ground. Portrait 9:16 artwork. Use the existing border-only composition with very narrow lateral marks that hug the outermost 6% of the width, and the strongest marks along top and bottom outer 10% and corners. Keep the central 80% of width and height black, designed for legible website content that will be layered over it. Crisp miniature reflections on the strokes, no glow beyond the marks, no mockup, no text or new words, no overlays or UI. Single full-bleed asset.

</details>

## Barra de vidrio ahumado

La barra adopta el peso visual de una consola de edición. Un cuerpo oscuro de 160 px se encastra en el canto, con una tecla ámbar para Crear y un icono iluminado en cobalto para la vista actual. En escritorio el menú Crear se alinea a su tecla mediante anclaje CSS, con una posición alternativa en ventanas bajas. La versión móvil conserva los cinco accesos y el vidrio ajustado al pie.

- [Escritorio](navegacion/vidrio-ahumado/escritorio.jpg), [menú Crear](navegacion/vidrio-ahumado/crear.jpg) y [móvil](navegacion/vidrio-ahumado/movil.jpg).
- [Referencias de controles encastrados e iluminados](../../DESIGN-REFERENCES.md#controles-integrados-en-el-borde).

Se verificaron los accesos, el foco por teclado, el anclaje y los límites del menú en Chrome. Las comprobaciones de accesibilidad seleccionadas para la barra y el menú pasaron. También se comprobó el acceso a la conversación desde el editor de reels.

## Franja de navegación clara

La navegación se reparte por la parte superior del panel sobre una superficie marfil sólida. Los destinos están a la izquierda y la gestión a la derecha junto a Crear. La vista activa lleva fondo azul claro, borde y etiqueta visible. En móvil, la franja baja al pie y Más reúne Actividad y Herramientas.

- [Escritorio](navegacion/franja-clara/escritorio.jpg), [menú Crear](navegacion/franja-clara/crear.jpg) y [móvil](navegacion/franja-clara/movil.jpg).

En el editor de reels, los mandos y el chat quedan debajo de la franja en escritorio. La comprobación en Chrome cubrió las dimensiones, el movimiento reducido, el foco por teclado, el cierre con Escape y los destinos del estudio.
