---
version: alpha
name: Estudio creativo
colors:
  primary: "#e1d9c4"
  ink: "#141414"
  graphite: "#151518"
  matte: "#111114"
  satin: "#232329"
  raised: "#202026"
  paper: "#ece8dc"
  society-paper: "#f2f1ec"
  society-blue: "#1033ef"
  secondary-text: "#b7b3bd"
  focus: "#b5c3ff"
  mustard: "#f5c518"
  cobalt: "#2440e0"
  success: "#a2c6af"
  error: "#ff917e"
typography:
  body-md:
    fontFamily: Nunito
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  heading-lg:
    fontFamily: DynaPuff
    fontSize: 42px
    fontWeight: 620
    lineHeight: 1.05
  editorial:
    fontFamily: DynaPuff
    fontSize: 24px
    fontWeight: 550
    lineHeight: 1.18
rounded:
  detail: 6px
  control: 12px
  surface: 16px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
components:
  primary-button:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
  workspace:
    backgroundColor: "{colors.graphite}"
    textColor: "{colors.paper}"
  functional-card:
    backgroundColor: "{colors.satin}"
    textColor: "{colors.paper}"
    rounded: "{rounded.surface}"
  director-panel:
    backgroundColor: "{colors.society-paper}"
    textColor: "{colors.ink}"
  mascot-panel:
    backgroundColor: "{colors.society-blue}"
    textColor: "{colors.paper}"
  media-well:
    backgroundColor: "{colors.matte}"
    textColor: "{colors.secondary-text}"
  floating-controls:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.paper}"
  selected-step:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.paper}"
  decision-due:
    backgroundColor: "{colors.mustard}"
    textColor: "{colors.ink}"
  success-state:
    backgroundColor: "{colors.satin}"
    textColor: "{colors.success}"
  focus-indicator:
    backgroundColor: "{colors.graphite}"
    textColor: "{colors.focus}"
---

# Estudio creativo

## Overview

El estudio acompaña el trabajo de publicar el menú de un restaurante o las piezas de una campaña. La portada abre por el calendario editorial. El director y las acciones de creación quedan a su lado, con las piezas recientes debajo. En edición, la fotografía, la lámina y el fotograma ocupan la zona de trabajo.

Se evaluaron las tres direcciones del brief. Organic Pearl Glass aportó el filo y la variación cálida y fría de la barra. Editorial Creative Studio aportó las láminas superpuestas, el ritmo de la biblioteca y un título editorial breve. Tactile Digital Workspace aportó la separación entre canvas, controles y estado. La portada se apoya en una mesa clara y reserva el cobalto para el día seleccionado y el retrato del director. La navegación amarilla enmarca el área de trabajo. [Referencias visuales](DESIGN-REFERENCES.md)

## Colors

Las variables de `web/src/index.css` alimentan los tokens de Tailwind mediante `@theme inline`. Papel `#ece8dc`, mostaza `#f5c518` y cobalto `#2440e0` vienen de Society. La portada usa papel frío `#f5f4f8` y tinta grafito. La barra usa amarillo `#ffe66c` e iconos oscuros. Crear conserva el cobalto y el destino activo se destaca con grafito y texto claro. La interfaz utiliza derivados desaturados del azul para el foco y la selección. Los errores y el éxito llevan texto junto a su tratamiento cromático.

| Nivel | Token y valor | Uso |
| --- | --- | --- |
| Mate | `--background` `#151518`, `--estudio-mate` `#111114` | Mesa, calendario, marcos de medios y lienzo |
| Satinado | `--card` `#232329`, `--estudio-satin` de `#303037` a `#262833` | Formularios y tarjetas donde hace falta delimitar una tarea |
| Expresivo | `--estudio-perla` de `#f3ead0` a `#c7cbdc` por `#e1d9c4` | Acción principal y confirmaciones |
| Cristal flotante | `--popover` `#202026` como base de contraste | Acceso a reels y barra de controles del editor |

## Typography

DynaPuff en los títulos y Nunito en controles, metadatos y texto de trabajo. Ambas se sirven como WOFF2 variables con licencia OFL. Usar números tabulares para fechas, duración y consumo. La escala principal es de 12, 14, 16, 18, 24, 34 y 42 px. DynaPuff usa pesos 550–620 para distinguir encabezados, y los controles usan Nunito 550–650. Los títulos completos de los proyectos se conservan en su ficha y conversación. Si el plan contiene un título entre comillas, se usa en la portada.

## Layout

La portada tiene un ancho máximo de 1440 px. En escritorio, el calendario ocupa la columna principal. El director y los atajos comparten la columna auxiliar. En pantallas estrechas, la planificación precede a la creación y a la biblioteca. Los contenedores responden al ancho disponible bajo 900, 660 y 440 px, incluido el chat lateral del editor. El visor de láminas pasa a una columna cuando su espacio baja de 560 px. El calendario permite navegar por semanas, elegir un día y abrir una pieza en su conversación o campaña. Cada fila conserva formato, título, local, campaña y estado.

La cabecera y la mesa comparten un marco con una barra lateral a la derecha. Inicio, Conversaciones, Campañas y Crear ocupan la parte superior de la barra. Actividad y Herramientas quedan al pie. Los iconos muestran su etiqueta al apuntar o recibir foco. Por debajo de 640 px, Inicio, Chat, Campañas, Crear y Más ocupan cinco espacios en el pie. Más reúne Actividad y Herramientas. La franja respeta el área segura.

Crear abre un menú con accesos a post o carrusel, reel, subida de fotos, encargo, campaña y conversación. El historial y el catálogo mantienen sus diálogos. Las altas y los formularios existentes se abren en el chat o en la vista dedicada. El lienzo del reel mantiene sus controles de zoom, seguimiento, aprobación y cierre.

## Elevation & Depth

Filetes grafito y papel al 14–20 %. Las listas densas comparten divisores. El grafiti de Society identifica el retrato del director y acompaña las vistas de trabajo oscuras. El calendario usa papel sólido y la barra lateral, amarillo opaco. Los menús usan el fondo elevado del estudio con una sombra corta. Los controles flotantes usan 12 px de desenfoque, filo especular superior y una sombra corta. Las fichas y miniaturas usan relleno sólido, sombra solo al apilar láminas. El lienzo marca la fase activa por contorno y texto.

## Shapes

Detalles de medios de 5–6 px, controles de 12 px y tarjetas de 16 px. El compositor interpreta la transición orgánica con una esquina más corta, mientras que la barra lateral usa un contorno de 20 px y controles de 11 px. Los botones circulares del acceso y las barras flotantes conservan su forma funcional.

## Components

- **Post y carrusel.** Portada real o foto de partida identificada. Las láminas de Publicaciones recientes se superponen como una baraja. Cada foto lleva su propio canto y sombra sobre un fondo libre. El número de láminas, tipo, fecha y estado son legibles sin abrir la pieza.
- **Reel.** Marco 9:16 con portada, fotograma o referencia identificada. El botón de reproducción da paso a los controles nativos. Los metadatos aportan la duración y el estado acompaña al nombre.
- **Agenda.** Fecha tabular y miniatura del director cuando existe. El resumen mantiene formato y estado, y el detalle abre como un elemento nativo.
- **Chat y edición.** La conversación mantiene las tarjetas operativas satinadas. El visor usa un marco mate, una tira seleccionable y ampliación con diálogo nativo. Los nodos del reel conservan papel gris para sus anotaciones y medios.
- **Controles.** Iconos Lucide de 15–20 px, con texto visible o nombre accesible. Las acciones principales usan perla y las secundarias usan borde, fondo mate o un enlace. Foco visible de 2 px con separación de 3 px en botones y enlaces del estudio. Los controles deshabilitados conservan su etiqueta y reducen énfasis.


### Mascota de Society

La presentación del prototipo sitúa al personaje donde se orienta a la persona o se explica qué está pasando. En la web, el panel «Habla con el director» toma el papel `#f2f1ec`, el azul `#1033ef` y el grafiti de esa presentación. El retrato ocupa un extremo del panel y el campo de texto recupera todo el ancho en móvil.

- **Saludo.** La pose asomada identifica el acceso al director y sirve como avatar de sus mensajes.
- **Espera.** El reloj de arena aparece mientras se prepara la primera respuesta y acompaña el estado que el chat recibe de la conversación. El texto comunica el progreso.
- **Recuperación.** La pose con el cable acompaña el fallo de carga de publicaciones junto al botón «Volver a cargar».

Las poses son recortes de Society en WebP. Van integradas en el flujo, tienen texto alternativo vacío y acompañan etiquetas y acciones legibles. Las poses cambian con el estado del flujo. El saludo entra desde el borde del papel y la pose de espera entra al comenzar la respuesta. [Referencias de la mascota](DESIGN-REFERENCES.md#mascota-en-el-producto)

## Motion

El director se asoma por el borde del recorte de papel. Un reflejo breve cruza el azul al entrar y se apaga al terminar. El menú Crear se abre al lado de la barra en escritorio y sube desde el pie en móvil.

- **110 ms** para pulsación y foco. Los iconos dan la respuesta y los controles conservan el área pulsable.
- **180 ms** para cambios de estado y salidas breves. Los mensajes de progreso mantienen su texto.
- **300 ms** para las entradas del menú y diálogos, y el cambio de lámina. La lámina entra en la dirección elegida y el foco queda en el control.
- **380 ms** al entrar en chat, formularios y actividad. Las pestañas y el gráfico del panel responden al cambio de vista o de medida.

La rueda pinta durante el gesto y se detiene al quedar quieta. En reposo, el borde del compositor queda estático. `prefers-reduced-motion` muestra los mismos medios y estados en su sitio, con menús y zonas de trabajo accesibles al instante. [Referencias](DESIGN-REFERENCES.md#movimiento-de-la-interfaz)

## Do's and Don'ts

- Limitar el cristal con blur a la navegación y los controles flotantes. Las listas, fichas y fondos tienen relleno mate o satinado.
- Mostrar recursos reales y distinguir origen de resultado. Expresar carga, vacío, error y estado con texto. Mantener el contraste y el acceso por teclado.
- Evitar métricas inventadas, rejillas uniformes de tarjetas, halos saturados, bordes luminosos generalizados, iconos en cajas repetidas y rótulos ornamentales.
