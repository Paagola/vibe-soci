# Referencias visuales del estudio

La navegación actual usa una franja marfil colocada a lo ancho de la parte superior del panel. Agrupa los destinos a la izquierda y la gestión a la derecha junto a Crear. En móvil, los accesos se reparten por el pie. [Componente de navegación](web/src/components/chat/navegacion.tsx) · [Material y distribución](web/src/navegacion.css)

## Controles integrados en el borde

Referencias de la exploración de vidrio ahumado.

| Referencia | Decisión explorada |
| --- | --- |
| [TP‑7, Teenage Engineering](https://teenage.engineering/products/tp-7) | El control lateral de desplazamiento y el botón de grabación dan dos formas de reconocer una acción al tacto. En Society, el botón de Crear tiene cuerpo ámbar propio y el resto de destinos se asienta en el mismo canto. |
| [Paneles de DaVinci Resolve](https://www.blackmagicdesign.com/products/davinciresolve/panels) | Los controles seleccionados se iluminan en una consola oscura. Society lleva la luz cobalto al icono de la vista actual y deja que el grafiti aporte los reflejos de fondo. |
| [Move, Ableton](https://www.ableton.com/move/tech-specs/) | Los controles iluminados se agrupan por función. La navegación del estudio separa Actividad y Herramientas detrás de un pequeño divisor. |
| [Ornaments, Apple](https://developer.apple.com/design/human-interface-guidelines/ornaments) | Los controles se mantienen accesibles junto al borde de la ventana. El menú Crear se alinea con su tecla en navegadores compatibles con el anclaje CSS y en móvil se despliega desde abajo. |

## Navegación lateral

Referencias de la exploración de vidrio perlado.

- **Liquid Glass Sidebar, Imran Hossen.** La luz de la escena pasa a través de la barra y el canto deja ver el espesor. La versión de Society mantiene la tinta oscura sobre el vidrio y concentra el reflejo en el encuentro con el borde. [Dribbble](https://dribbble.com/shots/27739956-Liquid-Glass-Effect-Sidebar-UI-Design)
- **Glassmorphic Sidebar.** El ejemplo despliega la versión con texto y la compacta en paralelo. En Society las dos densidades llevan etiquetas en un lugar fijo y la compacta las coloca debajo del icono. [Behance](https://www.behance.net/gallery/152401643/Glassmorphic-Sidebar)
- **SnowUI.** El disparador queda a mano y el desplegable contiguo reúne opciones con una superficie de contraste más estable. Esa relación guía el menú Crear y la barra perlada. [Dribbble](https://dribbble.com/shots/26299425-SnowUI-now-supports-liquid-glass)
- **Carbon y Atlassian.** Carbon dedica el panel izquierdo a la navegación persistente. Atlassian combina destinos con accesos que abren menús o paneles. En Society, Conversaciones y Campañas permanecen a la vista y las acciones para empezar una pieza se agrupan bajo Crear. [Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/ui-shell-left-panel/guidelines) · [Atlassian](https://atlassian.design/components/navigation-system/layout/usage)

## Movimiento de la interfaz

| Referencia | Qué aporta a Society |
| --- | --- |
| [Emil Kowalski, Animate](https://github.com/emilkowalski/skills/blob/main/skills/animate/SKILL.md) y [Improve Animations](https://github.com/emilkowalski/skills/blob/main/skills/improve-animations/SKILL.md) | Curvas de llegada decididas, feedback inmediato, entradas y salidas con ritmos distintos, y revisión del movimiento reducido durante la implementación. |
| [GSAP Skills](https://github.com/greensock/gsap-skills) y [GSAP para React](https://github.com/greensock/react) | Buenas referencias para secuencias imperativas con limpieza y control de medios. El gesto del director se expresa con fotogramas CSS y la aplicación ya tiene un motor de gestos para la rueda y el lienzo. |
| [Motion para React](https://github.com/motiondivision/motion) y [Motion Primitives](https://github.com/ibelick/motion-primitives) | Referencias para animaciones de presencia, continuidad y cambios de lámina. La interfaz mantiene montados los controles y anima el medio que cambia. |
| [WICG View Transitions](https://github.com/WICG/view-transitions) y [Chrome, top layer](https://github.com/GoogleChrome/modern-web-guidance-src/blob/main/guides/ui-behaviors/animate-to-from-top-layer/guide.md) | Los cambios entre vistas animan su contenido. Los menús y diálogos usan `@starting-style` y transiciones discretas para conservar su cierre, orden y foco nativos. |

La auditoría se apoyó en Impeccable Animate, UI UX Pro Max y las reglas de movimiento de Taste y UI Anti-Slop. El gesto protagonista es el recorte del director entrando por el papel. El resto del movimiento sigue una acción o un cambio de estado. Se eligió CSS nativo para las curvas y los estados visuales y se reutilizó el motor de gestos existente. [Implementación](web/src/movimiento.css) · [Sistema de diseño](DESIGN.md#motion)

## Materialidad, geometría, fondo y botones

1. **Figma Card Textures, Voicu Apostol.** El brillo superior y la caída hacia el canto dan volumen con pocas señales. Se trasladan al compositor y al botón principal con un reflejo más tenue. [Portafolio](https://www.cerpow.com/26468255-Figma-Card-Textures)
2. **Glassmorphism, Figma.** El ejemplo de menú conserva etiquetas cortas y de peso suficiente cuando cambia el fondo. El ejemplo de dashboard deja la tabla en sólido. Aplicación directa a los menús flotantes, las tarjetas satinadas y el panel de consumo. [Figma](https://www.figma.com/resource-library/glassmorphism/)
3. **Versa, Kushal Jain.** El borde y la diferencia tonal permiten leer las capas con claridad. Se conserva esa separación en el acceso flotante a reels, con el fondo de trabajo más oscuro y estable. [Dribbble](https://dribbble.com/shots/26121306-Projects-Page-Versa-UI-Glassmorphism-Theme)
4. **Rebranding Frame.io, Adobe Design.** Los grafitos y el violeta en el borde de una pieza hacen que la luz parezca localizada. La composición tipográfica conserva una voz sobria junto al contenido audiovisual. [Adobe Design](https://adobe.design/ideas/rebranding-frameio)

## Tarjetas, tipografía y composición

5. **Sequence Filmstrip, Framer.** La repetición de fotogramas une piezas de formato vertical sin ocultar su proporción. La tira de reels mantiene la imagen 9:16 y coloca el título fuera del encuadre. [Framer](https://www.framer.com/marketplace/components/sequence-filmstrip/)
6. **Frame.io V4, Vapor.** El contacto entre miniatura y metadatos funciona con muy poco cromatismo. Las fichas del estudio sitúan formato, fecha y estado junto al medio. [Frame.io](https://blog.frame.io/2024/05/21/frame-io-v4-web-app-beta-feature-focus-new-design-smooth-navigation/)
7. **WEB3 Video Editor Library, Taras Oliinyk.** Las miniaturas hacen reconocible un trabajo antes de leer el título. En la biblioteca se emplean láminas del propio proyecto y se reserva el símbolo de formato para el texto o la falta de material. [Dribbble](https://dribbble.com/shots/23699602-WEB3-Video-Editor-Library)
8. **Clipo, Robbi Darwis.** La franja de proyectos debajo de las acciones acorta el paso entre empezar y retomar. Se adopta esa vecindad en la portada compacta. [Dribbble](https://dribbble.com/shots/26467308-Clipo-AI-for-Video-Editor-Webapp-Fab-Help-Center)
9. **Explorador de Mobbin.** Las capturas móviles de PocketGuard y Substack mantienen el encabezado breve y alinean las acciones de cada unidad con el contenido. Se aprovecha ese ritmo para el cambio de la biblioteca a dos columnas y una ficha compacta. [Mobbin](https://mobbin.com/explore/apps)

## Calendario, editores y microinteracciones

10. **Meta Business Planner, Sogaso.** La fecha y la imagen se reconocen antes que los datos secundarios. La agenda conserva la fecha en una columna estable y muestra portada real cuando existe. [Dribbble](https://dribbble.com/shots/26589998-Dashboard-Meta-for-Business)
11. **Notion Calendar.** Sus capturas de escritorio y móvil mantienen una estructura temporal legible con distintas densidades. En la agenda se mantienen la fecha tabular, el formato y el estado visibles con el detalle plegado. [Notion](https://www.notion.com/product/calendar)
12. **Premiere Elements, Adobe Design.** Canvas, selección y línea de tiempo mantienen zonas de trabajo propias en los modos Quick y Advanced. El editor del estudio deja que el material ocupe el lienzo y concentra el zoom y el estado en su barra. [Adobe Design](https://adobe.design/ideas/behind-the-design-redesigning-adobe-premiere-elements)
13. **Cutora, Latera Studio.** El escritorio oscuro deja destacar el fotograma y muestra la IA junto a las herramientas de edición. La conversación y el editor comparten los mismos niveles de superficie. [Dribbble](https://dribbble.com/shots/26957318-Cutora-AI-Media-Editor-Platform-Dashboard-SaaS-Design)
14. **AI Video Generate, Behance.** La tira de escenas identifica momentos por imagen y los controles quedan cerca del medio. Aplicado al visor de láminas y al acceso de vídeo, con reproducción a petición. [Behance](https://www.behance.net/gallery/189381289/AI-Video-Generate-Dashboard-UI-Design)

Las nueve búsquedas de Pinterest devolvieron páginas inaccesibles. El proyecto de Behance sobre Video Creators Platform devolvió 403 y se consultó la lámina indexada del proyecto citado arriba. Las fichas de POSTIZ, AI Admin Dashboard, Content Performing Planner y AI Video Editor de Oron se pudieron abrir, pero sus piezas principales no estuvieron disponibles para inspección en el entorno. La selección emplea imágenes y capturas que sí cargaron. Las referencias externas sirven para estudiar decisiones visuales. Todas las previsualizaciones del producto proceden de su propia biblioteca.

## Publicaciones de Instagram

La revisión de contenido se hizo después de compilar la interfaz con DynaPuff y Nunito. Instagram limitó el acceso a la página original y al reproductor público desde este entorno. Se inspeccionaron las copias visuales ya catalogadas en el proyecto, cotejadas con sus enlaces de procedencia, y dos documentos que reproducen capturas de publicaciones y portadas de reels. La muestra sirve para estudiar encuadre, secuencia y señales de formato.

### Publicaciones y carruseles observados

| Referencia | Qué se ve y qué aporta al estudio |
| --- | --- |
| sketch · El trabajo detrás del plato | La primera imagen presenta a dos cocineros, la segunda se acerca a la cuchara y la tercera vuelve a abrir el encuadre sobre el pase. El cambio de escala cuenta quién hace el plato, qué hace y dónde acaba. Una portada acompañada de dos láminas visibles transmite esa progresión antes de abrir el visor. [Instagram](https://www.instagram.com/p/DfC-haKiAN_/) · [Secuencia conservada](referencias-pinterest/seleccion-profesional/07-sketch-cocina-carrusel/) |
| sketch · Carta de otoño | El dibujo de la vajilla cambia de rombos amarillos a zigzag violeta. La toma de la salsa al caer cierra la secuencia con una acción. El color viene de la escena y la ficha puede enseñar una lámina complementaria que aporte información distinta de la portada. [Instagram](https://www.instagram.com/p/De17992CJrw/) · [Secuencia conservada](referencias-pinterest/seleccion-profesional/08-sketch-menu-de-otono-carrusel/) |
| Pophams · San Patricio | El corte del hojaldre deja ver el relleno en el centro y la mano explica la escala. Para portadas pequeñas, un gesto y una textura se reconocen con más rapidez que un título superpuesto. La fecha de la ocasión tiene sentido en el calendario editorial. [Instagram](https://www.instagram.com/p/C4iyY_FopFx/) · [Imagen conservada](referencias-pinterest/seleccion-profesional/16-pophams-san-patricio/01.jpg) |
| Altro Paradiso · Uva Passa | Un cóctel en primer plano y el rótulo invertido en el cristal hacen que el local forme parte del encuadre. En el estudio se conserva una porción suficiente de la escena para que una portada pueda comunicar lugar y producto. [Instagram](https://www.instagram.com/p/BCrAPJ3FNbN/) · [Imagen conservada](referencias-pinterest/seleccion-profesional/17-altro-paradiso-uva-passa/01.jpg) |
| Dante NYC · Martini Hour | Las botellas forman una colección y sus etiquetas pintadas diferencian cada receta. El propósito documentado es operativo y caduca con la recogida. En una agenda, la miniatura identifica el tema y el texto de la ficha mantiene visibles fecha y estado. [Instagram](https://www.instagram.com/p/CAibcWqlnNC/) · [Imagen conservada](referencias-pinterest/seleccion-profesional/18-dante-martini-hour/01.jpg) |
| Onyx Coffee Lab · Kenya Gathaithi | Un paquete verde queda aislado en un campo crema, enmarcado por fruta y hojas. El objeto mantiene silueta y lectura al reducirlo. Las miniaturas pueden dejar hablar a esa composición, y reservar título y estado para su rótulo exterior. [Instagram](https://www.instagram.com/p/CLe3Ni4HvM9/) · [Imagen conservada](referencias-pinterest/seleccion-profesional/19-onyx-kenya-gathaithi/01.jpg) |
| Blue Bottle × Smitten | Bolsa, grano y helado comparten una toma cenital cálida. Los tres objetos explican una colaboración que perdería contexto si el recorte mostrase solo el logotipo. Importa comprobar tanto la portada completa como su vista de biblioteca. [Instagram](https://instagram.com/p/1TiBqsoDN_/) · [Imagen conservada](referencias-pinterest/seleccion-profesional/20-blue-bottle-con-smitten/01.jpg) |
| Jackrabbit Filly | Las tres capturas de feed muestran cazuela cenital, cóctel al servir y bocadillo a la altura de la mesa. La serie se reconoce por el tratamiento fotográfico aunque cambie el plano y la pieza funcione sin rótulos incrustados. [Capturas, página 12](https://d2c9w5yn32a2ju.cloudfront.net/assets/2021-Restaurant-Social-Media-Guide.pdf#page=12) |
| Indo–Japan Food Campaign | La captura de la pestaña Reels contiene portadas verticales con persona y plato, manos trabajando y encuadres de producto. Las portadas alternan fotogramas limpios y texto de pocas palabras. Aquí se evaluó la lectura de la portada, sin inferir ritmo de montaje ni audio. [Captura, página 41](https://www.maff.go.jp/j/kokusai/kokkyo/food_value_chain/document/area/attach/pdf/south_asia-33.pdf#page=41) |

### Criterio para el producto

- **Post.** Usar una foto identificable a tamaño de miniatura y mostrar el título al lado. Para un plato, elegir un gesto o detalle que identifique la pieza. Para una campaña, conservar el dato que la hace útil al volver a abrirla.
- **Carrusel.** Revisar tres cosas en la hoja de contacto, la legibilidad de la portada, la relación con la segunda lámina y el cambio de plano o función en la siguiente. La cantidad de láminas debe corresponder al plan real.
- **Reel.** La portada tiene que funcionar sin reproducción. El formato vertical, el control de reproducción y la duración distinguen el medio. Identificar cuándo se está viendo el vídeo de referencia, especialmente mientras el máster todavía está en producción.
- **Gestión editorial.** La misma publicación debe reconocerse por fecha, formato y material visual en el inicio, el visor y la agenda. Los estados de trabajo explican si toca revisar, abrir o entregar. Mantener la interfaz de Society alrededor del contenido, con DynaPuff en encabezados y Nunito en controles y metadatos.

En el rediseño esto se traduce en `Publicaciones recientes`, láminas superpuestas, reels reproducibles y fechas de agenda junto a la miniatura cuando existe. Las imágenes de las referencias quedan en la documentación de investigación. La aplicación muestra el material de los proyectos del estudio.

## Mascota en el producto

La presentación de Society aporta la dirección de este cambio. Las páginas 5, 6, 8 y 16 combinan papel, grafiti y azul con poses distintas para bienvenida, espera y recuperación. Para la web se reutilizan el saludo asomado, el reloj de arena, el cable y el grafiti de los recursos de Society. Los WebP de producción pesan unos 72 kB en conjunto.

- **Duo.** El pin reúne expresiones que conservan la misma silueta. Duolingo explica cómo sus ilustraciones orientan la atención. En Society, el personaje conserva sus rasgos y cambia de gesto cuando cambia el estado. [Pin inspeccionado](https://www.pinterest.com/pin/from-green-owl-to-global-icon-the-evolution-of-the-duolingo-logo-brand-in-2025--11259067813689679/) · [Duolingo Design](https://blog.duolingo.com/shape-language-duolingos-art-style/)
- **Freddie.** Mailchimp asignó al personaje un momento del flujo y distinguió el envío inmediato de la espera de un anuncio. Society lleva ese principio al reloj de arena durante el trabajo y mantiene visible el estado del chat. [Caso de Mailchimp](https://mailchimp.com/resources/designing-the-freddie-high-five-animation-for-facebook-ads/)
- **Atlassian.** Sus ilustraciones puntuales refuerzan una sola intención, como orientar o ayudar a recuperarse. Society muestra la pose con el cable junto a la explicación del fallo de lectura y al reintento existente. [Guía de ilustración](https://atlassian.design/foundations/illustrations)

Las búsquedas generales de Pinterest no cargaron en el navegador de investigación. El pin enlazado y las fuentes de los equipos de diseño sí estuvieron disponibles.
