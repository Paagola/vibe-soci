# Mesa de tomas de reels · Reconocimiento de la interfaz

Fase 1, sobre `b396e29`. El estudio actual reúne en una SPA el chat de producción de posts y carruseles, el encargo paso a paso de El Pase y el panel de actividad.

## Stack y puntos de entrada

| Área | Archivos y comportamiento |
| --- | --- |
| Aplicación | [`web/index.html`](../../../web/index.html) carga [`main.tsx`](../../../web/src/main.tsx), que monta React 19.3 en `StrictMode`. [`App.tsx`](../../../web/src/App.tsx) maneja el historial del navegador para `/`, `/c/:id`, `/panel` y `/campanas/nueva`. |
| Compilación | TypeScript 7, Vite 8.3 y Tailwind CSS 4.3, con Radix Tabs, iconos Lucide, React Markdown y `tw-animate-css`. [`vite.config.ts`](../../../web/vite.config.ts) compila a `web/dist` y en desarrollo redirige `/api` y `/archivos` al estudio local. |
| Chat React | [`components/chat/`](../../../web/src/components/chat/) contiene historial, bandeja, tarjetas de herramientas, hechos, referencias, conceptos, plan, progreso y visor. `mesa.tsx` muestra producción y retoque. `composicion.tsx` anima PNG de capas. `components/ui/` contiene el compositor, el orbe y la rueda de muestras. `lib/api.ts` es el cliente del chat. |
| Formularios de El Pase | `TarjetaEncargo` monta [`legacy/encargo.js`](../../../web/src/legacy/encargo.js) mediante una referencia DOM. `legacy/orden.js`, `ui.js`, `api.js`, `vistas/paneles.js` y `pase/{fichas,taller,muestras}.js` contienen y renderizan el flujo. Se aplica `legacy/legado.css` dentro de la tarjeta. El banco 3D de `pase.html` pertenece a la versión anterior. |
| Servidor | Node ≥24, Express 5.3 y Zod 4.6. [`src/web/arrancar.ts`](../../../src/web/arrancar.ts) inicia el servidor local. [`servidor.ts`](../../../src/web/servidor.ts) monta los routers bajo `/api`, entrega medios por `/archivos`, sirve `web/dist` y devuelve `index.html` en rutas de página. `rutas/estudio.ts` expone la configuración, locales, subidas y trabajos. |

## Lenguaje visual y distribución

Los tokens vigentes son los de Society en [`web/src/index.css`](../../../web/src/index.css). El cuerpo usa Schibsted Grotesk, los titulares Anton y los acentos editoriales Playfair Display cursiva. Las tres fuentes son WOFF2 locales. La base oscura usa tinta `#141414`, texto papel `#ece8dc`, lateral y superficies elevadas `#1f1e1b`. Las hojas de los agentes y las mesas usan `#f4f1e8` con tinta. Cobalto `#2440e0` indica actividad, mostaza `#f5c518` destaca la acción principal y `#9ba8ff` marca el foco en oscuro. El radio base es `0.625rem`.

La cabecera flotante usa `.cristal` con blur de 22 px. Las tarjetas `.hoja` tienen textura y controles claros. La cabecera mide al menos 56 px y el historial se abre en un diálogo. El chat vive en una sola columna desplazable de hasta 48 rem con 24 px entre mensajes y 16 px de margen interior lateral. El pie reúne el agente activo, el compositor de hasta 720 px y la bandeja. El recorrido de la conversación se desplaza al cuerpo en pantallas estrechas.

`MesaEnVivo` usa láminas 3:4 en rejilla de 2, 3 o 5 columnas para carruseles y hasta 280 px para un post. `MesaDeEdicion` reúne la petición, la lámina con retícula y una fila desplazable para varias láminas. Ambas muestran la presencia y las cinco entradas recientes de bitácora. La edición se solicita por chat. Los elementos `<canvas>` dibujan el orbe de portada y su variante de actividad en el chat. Las mesas y los cursores se construyen con DOM, SVG y CSS sobre las previsualizaciones.

## Chat híbrido y formularios inline

1. `src/dominio/chat.ts` define `TurnoDelDirector` con `mensaje` y `accion` opcional. Las preguntas abiertas aparecen en Markdown y la persona responde con el compositor. Una acción estructurada propone hechos o una pieza, ajusta una pieza, abre una herramienta o abre un encargo.
2. `App.tsx` despacha los bloques discriminados con `BloqueDelMensaje`. El recorrido de post/carrusel confirma la ficha, ofrece referencias y conceptos cuando están disponibles, presenta el plan con coste y espera la aprobación antes de producir. Después muestra el progreso, la mesa de agentes y el visor descargable. Hechos y plan usan `PENDIENTE`, `HECHO` y `DESCARTADO`. Una pieza pasa por estados `PROPUESTA`, `PRODUCIENDO`, `LISTA`, `ERROR` o `DESCARTADA`.
3. El Director o la bandeja pueden abrir `TarjetaHerramienta`. Cada campo se renderiza con la definición del catálogo. La tarjeta pasa por `FORMULARIO`, `EN_CURSO`, `HECHO`, `ERROR` o `DESCARTADO`.
4. `TarjetaEncargo` encapsula el flujo de El Pase dentro de un mensaje. `montarEncargo` presenta referencia, inventario, toma, candidatas, taller editorial, composición y entrega según la parada vigente. Tras vincular el identificador `proyecto`, la tarjeta permite retomar el expediente.

## Cursores de agentes

[`mesa.tsx`](../../../web/src/components/chat/mesa.tsx) define Director `#2440e0`, Fotógrafo `#f5c518`, Maquetador `#ff5a36` y Revisor `#12a36b`. El bocadillo identifica el rol, añade un sufijo a puestos paralelos a partir del segundo y muestra la acción en curso. [`servicioChat.ts`](../../../src/aplicacion/chat/servicioChat.ts) registra esas acciones en `Pieza.agentes`. Cada `AgenteEnLaMesa` lleva `{id, rol, n?, zona?, accion, desde}`, con `n` como número de lámina y `zona` como rectángulo normalizado `{x, y, w, h}`. Una actualización del snapshot mueve el cursor al cambiar la lámina, el rol, la acción o la zona. Al terminar la acción desaparece. Para piezas antiguas se deduce la actividad del progreso.

| Rol | Actividad que se ve sobre la lámina |
| --- | --- |
| Director | Compara, aprueba y pide repetir. En retoque lee la petición y decide qué cambiar. |
| Fotógrafo | Dispara, repite y revela. En retoque genera imágenes secundarias. |
| Maquetador | Traza, compone, prueba a sangre, recoloca texto y exporta. En retoque recorre hasta seis cajas reales con 650 ms entre pasos. |
| Revisor | Mide luz y color, lee el texto a tamaño móvil y comprueba márgenes, solapes y legibilidad. |

`Cursor` posiciona un SVG absoluto de 20 × 22 px. Convierte coordenadas normalizadas con `getBoundingClientRect`, recalcula al redimensionar, limita el bocadillo al borde y prioriza el evento más reciente. La entrada parte de abajo a la derecha y la traslación de 1,1 s acompaña una deriva leve cada 1,3–2,7 s. Las zonas explícitas muestran tiradores. Las tareas nuevas dibujan una onda y el disparo puede mostrar un destello. El movimiento reducido centra el cursor y suprime deriva, transiciones, ondas y destellos. Los eventos de retoque proceden de [`editarDiseno.ts`](../../../src/aplicacion/chat/editarDiseno.ts).

## API actual y paradas humanas

| Superficie | Ruta y payload |
| --- | --- |
| Conversación | `GET /api/chat` lista, `POST /api/chat` crea y `GET /api/chat/:id` lee. `POST /api/chat/:id/mensajes` acepta `{texto, imagenes, formato?, esfuerzo?}` y responde `202 {ok:true}`. Las imágenes son `{nombre, datos}`, el formato puede ser `auto`, `post` o `carrusel` y el esfuerzo `rapido`, `normal` o `maximo`. |
| Tarjetas | `POST /api/chat/:id/tarjetas/:bloque/hechos` recibe `{confirmar, hechos?, formato?, esfuerzo?}`. `/referencias` recibe `{eleccion}` con el ID o `auto`/`ninguna`. `/conceptos` recibe `{eleccion}` con `0`, `1`, `2` o `auto`. `/plan` recibe `{aprobar}`. |
| Herramientas | `GET /api/chat/herramientas` entrega el catálogo. `POST /api/chat/:id/herramientas/:h` recibe `{valores?}`. La tarjeta se confirma o descarta por `POST /api/chat/:id/tarjetas/:bloque/herramienta` con `{valores?, descartar?}`. |
| Estado del chat | `GET /api/chat/:id/eventos` usa SSE con la conversación completa al conectar y tras cada guardado, y latido cada 25 s. `EventSource` reconecta y recibe un snapshot nuevo. El orbe inicial consulta `GET /api/chat/:id` cada segundo, hasta 120 consultas. |
| Apertura de El Pase | `POST /api/chat/:id/encargos` abre la tarjeta con `{modo?}`. `POST /api/subidas` recibe la foto binaria con `x-nombre-archivo`. `POST /api/encargos` crea el proyecto con `subidaId`, `local`, `plato`, `usoFotoReal` y `formato`, entre otros campos. `POST /api/chat/:id/tarjetas/:bloque/encargo` vincula `{proyecto}`. |
| Productor del encargo | El modo `capas` o `carrusel-capas` con `productorEditorial:true` usa el mismo recurso de encargos. `GET /api/encargos/:proyecto` entrega `{encargo, revision, brief, editorial, revisionEditorial, espera, trabajo, …}`. El router contempla también referencia, propuesta, presupuesto, vista previa y taller. |
| Decisión humana | `POST /api/encargos/:proyecto/avanzar` acepta `revision`, `confirmo` (`CONFIRMAR_ELEMENTOS` o `CONFIRMAR_FOTO`), `rechazo`, `foto` (`original` o índice), `reintentar`, `volverAlInventario` e `importar` según el paso. El Productor exige la revisión vigente para decidir, congela inventario, toma y presupuesto al confirmar elementos, y registra la decisión de foto. Un desfase devuelve `409 REVISION_OBSOLETA` o `409 FUERA_DE_PASO`. |
| Trabajo del encargo | `GET /api/trabajos/:id` se consulta cada 2 s hasta `TERMINADO` o `ERROR`. La tarjeta vuelve a leer el detalle al finalizar. Al recargar recupera el ID de un trabajo `EN_CURSO` desde el detalle mientras el servidor lo mantiene en memoria. |
| Acceso REST y actividad | `/api/piezas` expone conceptos, plan, presupuesto, generación, corrección, valoración, importación y exportación. `/api/procesos` entrega estado, recorrido y galería. `/panel` consulta actividad y consumo. |

`espera.tipo` se proyecta desde el paso y sus bloqueos, incluido el caso de revisión editorial en `COMPONER`. El flujo base es `REFERENCIA → FOTO_REAL → PROPUESTA → CONFIRMAR_ELEMENTOS → GENERAR → COMPROBAR → CONFIRMAR_FOTO → MASCARA → INTENCION → COMPONER → HECHO`. Los transportes activos son REST, SSE para el chat y polling para los trabajos. Fuentes principales en [`rutas/chat.ts`](../../../src/web/rutas/chat.ts), [`rutas/encargos.ts`](../../../src/web/rutas/encargos.ts), [`consultasPost.ts`](../../../src/aplicacion/post/consultasPost.ts) y [`orquestador.ts`](../../../src/aplicacion/productor/orquestador.ts).

## Contratos y materiales de partida para reels

| Vista futura | Contrato y procedencia |
| --- | --- |
| Referencia | `AnalisisDeReferencia` valida el [`analisis.json` del piloto de cócteles](../piloto-cocteles/referencia/analisis.json). Dura 12,1 s a 30 fps y contiene tres tramos, tres bandas por tramo, nueve evidencias JPG y `TextoMedido` con dimensiones y fuente candidata. `rutaLocal` requiere resolver las evidencias a medios servidos. |
| Tomas | `PlanDeDireccionReel.planos[].contrato` lleva `ShotContract` con duración en fotogramas, medio, activos, acción, cámara, luz y capas. El [`plan-reel.json` de Torre de Vega](../plan-reel.json) usa el esquema `PlanReel` v1, tiempos en ms y una estructura anterior. Sirve de fuente editorial para adaptar datos a los contratos. |
| Montaje | El [`paquete-montaje.json` del piloto](../piloto-cocteles/montaje-v3/paquete-montaje.json) aporta un `TimelineManifest` válido de 1080 × 1920, 25 fps y 300 fotogramas, con nueve segmentos en tres bandas. `PaqueteDeMontaje` resuelve los ID de audio, máscaras, efectos y cuatro `TypographySpec` completos, con línea de base, revelado y fundido. El objetivo de audio vive en `sonoridad.integradoLufs` y `sonoridad.picoMaxDbtp`. |
| Conceptos y decisiones | `ConceptosDeReel` exige tres mecanismos distintos con evidencia e inventario. `EleccionHumanaDeReel` vincula la decisión con el ID de concepto, revisión, huella del lote, vía y respuestas. [`PROPUESTA-REEL.md`](../PROPUESTA-REEL.md) contiene los textos históricos de Torre de Vega. `GeneracionDeReel` registra paradas de fotogramas, control, tanda y conciliación, además del gasto. |
| Comparación | `VisualReviewReport` representa crítica de fidelidad y editorial con incidencias temporales y evidencia por banda. Los pilotos aportan hojas y revisión narrativa como evidencia. `RevisionAutomatica` de generación y `RegistroDeMontaje` son contratos de revisión distintos. |

La frontera de aplicación actual de reels es `ExpedienteDeReel`. La bitácora del expediente registra eventos y gasto. El cliente web podrá apoyarse en la proyección de estados y decisiones por revisión del Productor, en el patrón de formularios discriminados del chat y en la presencia por destino de las mesas. Los endpoints específicos de reels corresponden a la integración con el Productor de Fase 9.
