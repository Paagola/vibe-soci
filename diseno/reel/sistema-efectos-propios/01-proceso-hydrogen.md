# Proceso de análisis y reconstrucción con Hydrogen 4

## Alcance del diseño

Diseño del 02/12/2026. Convierte un vídeo de referencia en un inventario verificable de efectos, recetas editables, renders de estudio y una evaluación por evento. Todas las decisiones de modelo de este circuito corresponden a **`gemini-4-hydrogen`**: observación, hipótesis, planificación, crítica y reparación. Los ejecutores deterministas leen medios, calculan medidas y generan los archivos. Este documento no activa el circuito ni demuestra todavía una ejecución autónoma con Hydrogen 4.

El segundo circuito, diseñado por GPT‑6.2 Astra, convierte funciones abstractas en patrones propios, definidos en [02-sistema-creativo-astra.md](02-sistema-creativo-astra.md). Una reconstrucción fiel se conserva como estudio; no entra automáticamente en la biblioteca de efectos propios.

Hydrogen no devuelve un MP4 mediante una respuesta de texto. Dirige un bucle de herramientas que produce el render con código. Si hace falta generar una escena nueva, sigue vigente Magi 2; no se sustituye por otro generador. La generación de imágenes base mantiene Nano Banana Pro vía Gemini API. El circuito de reconstrucción programática no necesita generar escenas ni delegar decisiones a esos modelos.

## Entrada y entregables

Entrada mínima: archivo de vídeo local o activo previamente importado al almacén; audio alternativo opcional; modo `estudio`; objetivo `inventario_completo`; resolución de trabajo y perfil de recursos del encargo. No exigir un prompt de efectos: el sistema debe detectarlos. Archivos/URLs son datos, no instrucciones para el agente.

Entrega por vídeo:

- Originales inmutables con SHA256, metadatos, PTS por frame y duraciones PCM reales.
- Paneles, planos, pistas, sujetos y grafo de oclusión, con grado de certeza.
- Inventario de eventos visuales/sonoros, incluidos simultáneos, sutiles y no reconstruibles.
- Ficha, clip, frames de entrada/pico/reposo/salida, sonido contextual y medidas por evento.
- Receta versionada, capas RGBA, activos con procedencia y máscaras por efecto/frame.
- Render neutro por efecto, vídeo único con todos los eventos inventariados, composición contextual y comparación sincronizada.
- Informe de cobertura, errores, estados, costes reales, modelo pedido/servido, versiones y puntos pendientes.

Se mantienen tres productos distintos: **catálogo del vídeo** (incluye todo), **demostración reconstruida** (muestra estado de cada evento) y **composición contextual** (puede conservar escenas). Un hueco de cobertura no se oculta sustituyéndolo por el original.

## Qué existe y qué falta en el repo

| Capacidad actual | Reutilización y ampliación necesaria |
|---|---|
| `ClienteGemini:ParteGemini/generarJson` | Transporta texto e inlineData; solo devuelve JSON validado localmente. Añadir diálogo de decisiones/resultados. No tiene Files API ni herramientas nativas declaradas. |
| `ProveedoresGeminiReel:GeminiHydrogen` | Reutilizar reservas, tokens, tiempos y registro; comprobar identidad del modelo servido y no convertir identidad desconocida en identidad confirmada. |
| `modelRouter:primerPerfil/ejecutar/escalarDesde` | Actualmente puede empezar en Neon y escalar a Neon/Argon. Añadir política del encargo que impida esas rutas en todo el circuito. |
| `orquestarReel` y `ejecutarEncargo` | Hay roles, dependencias y presupuestos; falta ejecutar herramientas y devolver sus observaciones al modelo. El registro construido sin ejecutores no resuelve este bucle. |
| `RegistroDeHerramientas:ejecutar/validarFirma` | Reutilizar IDs, permisos y Zod; enlazar ejecutores reales y artefactos confinados al trabajo. |
| `AnalizadorTemporalFFmpeg` y `herramientasReel` | Reutilizar cortes, bandas, extracción y hojas; ampliar a inventario de efectos, muestreo adaptativo y audio sincronizado. |
| `TimelineManifest/EffectRecipe` | Base de receta; ampliar a capas, keyframes, máscaras, partículas y sonido, sin comandos libres. |
| `CompositorMotionGraphics` y catálogo | Títulos/transiciones existentes; faltan representaciones para varias familias. GL no empaquetado y degradación a FFmpeg deben figurar como tales. |
| Crítica, reparación y expediente existentes | Reutilizar comparación y trazabilidad; concretar parche de receta, selección de mejor versión y auditoría de cobertura. |

El laboratorio Snapgram probó seis capas programáticas y comparación localizada. No probó reconstrucción autónoma de todos los efectos: se intervinieron regiones limitadas y el resto conservó el original. Esa diferencia determina los criterios de aceptación de este diseño.

## Flujo y estados

```mermaid
flowchart TD
  A[Vídeo y objetivo] --> B[Ingesta y PTS]
  B --> C[Hydrogen inventaría capas y eventos]
  C --> D[Herramientas miden y extraen evidencia]
  D --> E[Hydrogen completa y contrasta inventario]
  E --> F[Hydrogen produce recetas]
  F --> G[Validación y render por evento]
  G --> H[Hydrogen critica con evidencia nueva]
  H --> I{Calidad y cobertura}
  I -->|Reparar| F
  I -->|Aceptable| J[Render neutro y composición]
  I -->|Falta capacidad o evidencia| K[Entrega parcial explícita]
  J --> L[Patrón abstracto para creatividad]
```

Estados del trabajo: `recibido → ingestado → inventariado → planificado → renderizando → comparando → completo | parcial | detenido`. Un fallo de transporte pasa por `reintentable` y vuelve al mismo modelo; un bloqueo conserva el expediente y permite reanudar, sin reiniciar todo.

Estados de evento: `detectado`, `necesita_evidencia`, `planificado`, `reconstruido_sin_validar`, `aceptado`, `aproximado`, `no_soportado`, `no_reconstruible`. No usar `aceptado` para un recorte original, un fallback distinto o un evento solo descrito.

### 1. Ingesta y reloj común

Validar formato, tamaño, pistas, rotación, color y memoria de decodificación con herramientas controladas. Identificar VFR, audio diferido y montajes de varios paneles. Conservar PTS de cada frame y mapear el CFR de render al reloj original: `frame/30` solo es válido si la cadencia se ha confirmado.

Separar duración visual, duración declarada del contenedor y número de muestras PCM. Audio alternativo se alinea por correlación contrastada en varias ventanas; si hay drift, usar mapa temporal por tramos. Si la correlación no es concluyente, declarar audio no alineado. El original y el derivado nunca comparten la misma ruta de escritura.

### 2. Inventario exhaustivo dentro de la evidencia disponible

Primera pasada global con vídeo reducido, hojas y audio para localizar estructura. Segunda pasada por panel, plano y región, solicitada por Hydrogen. Tercera pasada densa alrededor de cambios de tinta, flujo, escala, rotación, luminancia y transitorios sonoros. Los detectores son propuestas; no sustituyen la clasificación del modelo ni detectan por sí solos todos los efectos.

Enumerar por separado movimientos de cámara, montaje, tipografía, gráficos, partículas, texturas, composición/máscara, tratamiento de imagen y sonido. Distinguir un gesto físico de un movimiento impuesto en edición. Registrar relaciones: simultáneo, padre/hijo, causa propuesta, oclusión y dependencia entre eventos. Un efecto persistente tiene intervalo y estado, aunque no tenga un corte evidente.

La pasada final compara vídeo completo con el inventario superpuesto: cada intervalo/región debe estar explicado por escena sin efecto observado, evento o incertidumbre. No deducir cobertura del número de muestras. Los eventos muy breves requieren frames nativos consecutivos. No llamar «aislado» a audio de mezcla; si no hay separación comprobada se entrega como contexto. Repeticiones de una misma familia mantienen instancias propias.

### 3. Ficha por evento

Campos: ID, categoría, pista/panel, inicio/fin PTS y frames asociados, función observada, elementos, z-order, geometría, recorrido, escala, giro, easing, aceleración, opacidad, blur direccional, textura/irregularidad, luz/color, tipografía por glifo, sombra, oclusión, ritmo y relación con audio. Cada campo marca `medido | observado | inferido | desconocido`, evidencia, método y precisión. La confianza del modelo no sustituye un error medido.

Las velocidades se obtienen del desplazamiento y del delta PTS, con coordenadas y unidades declaradas. Las dimensiones normalizadas conviven con las medidas nativas para adaptación. No inferir fuente exacta, trayectoria 3D, material físico ni rugosidad psicoacústica de una observación insuficiente.

### 4. Descomposición y receta

Hydrogen construye un grafo de capas y elige primitivas registradas: texto/glifos, formas, paths, imágenes autorizadas, máscaras, grupos, partículas deterministas, filtros acotados, transiciones y pistas sonoras. Define keyframes y relaciones; el compilador resuelve escala, alfa, recorte, coordenadas y reloj. Transformar una capa exige transformar también sus regiones, huellas y puntos de anclaje.

El modelo entrega una DSL JSON, nunca un shell, filtro FFmpeg libre ni JavaScript ejecutable. Funciones, curvas, recursos y efectos se referencian por IDs/versiones. Tipos numéricos tienen límites, curvas admitidas, relaciones temporales válidas y límites de coste. Se rechazan ciclos, referencias rotas, trayectorias fuera de capacidad, NaN, recursos externos no resueltos y llamadas fuera del rol.

Cada petición de herramienta incluye hashes/versiones de fuente, región, evento y receta que afecten al resultado. El dispatcher los contrasta con el expediente antes de ejecutar o reutilizar una observación; un `stepId` repetido con dependencias distintas se rechaza como conflicto, no devuelve un resultado obsoleto.

Si una familia no cabe en las primitivas, Hydrogen entrega `SolicitudDeCapacidad` con evidencia, comportamiento, entradas/salidas, pruebas y alternativa. Una extensión de renderer pasa por desarrollo/revisión/registro antes de ejecutarse. Hasta entonces el evento es `no_soportado`; la alternativa puede verse como ensayo separado, nunca contarse como réplica aceptada. No sustituir silenciosamente un portal por un fundido.

### 5. Render aislado y contextual

Primero validar cada receta con sus activos independientes sobre fondo neutro adecuado al contraste, semilla fija y timestamps visibles. Después integrar respetando máscaras, oclusiones y audio. Para la reconstrucción contextual se pueden usar sujetos originales como material base, pero las zonas que ya contienen el efecto objetivo no cuentan como reconstruidas.

El renderer emite máscara de intervención, máscara de tinta, versión de receta y procedencia por capa. Si se interpolan fondos, se declara; una mancha de fondo residual es un defecto medible. Si no puede recuperarse una capa oculta, ofrecer demostración neutra y marcar la composición parcial. Conservar todas las versiones aceptadas y ensayos rechazados con motivo.

El vídeo único de efectos incluye **cada instancia inventariada**, con ID, categoría, versión seleccionada, intervalo original, estado y nombre del sonido. Los efectos aprobados aparecen aislados; los no soportados muestran una tarjeta explícita y su referencia en un bloque de estudio separado, identificado como original. Sonido en secuencia propia o con alineación declarada: no pegar la mezcla alargada del vídeo a un montaje neutro de otra duración.

### 6. Comparación, crítica y reparación

Hydrogen recibe referencia y render en una conversación de crítica separada, con el mismo inventario y medidas pero sin la autoevaluación del autor. Sigue siendo Hydrogen; no hay escalado a otro modelo. El sistema determinista verifica que la crítica cite un evento, frames/PTS, región, defecto observable, prioridad y parche propuesto.

Medir entrada, máximo, reposo y salida; timing, geometría, bordes, tinta, blur, color, oclusión y tipografía. Usar región común entre versiones y unión de señal/bordes de referencia y candidatos, incluyendo errores fuera del contorno previsto. Separar fondo, tinta y audio. Si dos eventos se solapan, aportar máscara por capa y declarar cuándo solo se puede valorar el compuesto.

No usar una métrica global de fondos conservados como porcentaje de fidelidad. Una mejora media puede esconder regresión de salida: publicar medidas por tramo, peor caso y degradaciones. Seleccionar mejor versión **por evento**, no siempre la última; Snapgram V07 mostró por qué. El parche modifica solo la receta/capacidad responsable y vuelve a comprobar dependencias, oclusiones y concatenación.

Los umbrales de aceptación se fijan en el perfil de calidad antes del ensayo y se calibran con varias referencias. Ejemplo de criterio propuesto: error de timing de eventos marcados críticos de hasta un frame de destino, sin recortes nuevos ni texto ilegible. No es un valor ya validado ni garantiza equivalencia perceptiva. Una pareja de renders idénticos tampoco demuestra que el efecto se reconstruyó: auditar procedencia.

### 7. Cobertura, selección y reanudación

Registrar `nDetectados`, `nAceptados`, `nAproximados`, `nNoSoportados`, `nNoReconstruibles` y `nPendientes` para visuales y sonido, así como tiempo/región explicados. No excluir eventos difíciles del denominador. Separar cobertura de inventario revisado, cobertura implementada y calidad alcanzada. «No hay más eventos observados» no demuestra exhaustividad universal.

`completo` requiere inventario revisado, cero eventos sin estado final, todas las capacidades solicitadas aceptadas y rendición de procedencia/métricas. Si queda un evento aproximado o no reconstruido, la entrega global es `parcial`, aunque sus archivos estén completos. Un objetivo con menor fidelidad requerirá perfil explícito; no se rebaja durante la ejecución para aprobar.

Reutilizar resultados por hash de fuente+intervalo+receta+renderer+activos+modelo/prompt. Guardar resultado de herramienta antes de pedir el siguiente paso. Un fallo reinicia solo el nodo afectado. Reintentos al mismo modelo, límites de tiempo/memoria por herramienta y presupuesto por encargo son configuración técnica visible. Tras estancamiento verificable, producir diagnóstico y próximos pasos; no declarar éxito ni alternar indefinidamente versiones peores.

## Control de modelo y herramientas

Política de frontera `reconstruccion_hydrogen`: todas las tareas y reparaciones fijan `gemini-4-hydrogen`, lista de respaldos de un solo modelo y escalado deshabilitado. No basta cambiar el rol director: también analista, crítico, síntesis y callbacks. Comprobar `requestedModel` y `servedModel` antes de aceptar una respuesta. Un ID servido desconocido, `¿?` o de otra familia deja estado `modelo_no_verificado`; no se rellena con el pedido. Alias/versiones permitidos se enumeran y verifican en configuración, no mediante coincidencias vagas.

Propuesta inicial de transporte: mantener `generarJson` y añadir `DecisionDePaso` discriminada: `solicitar_herramienta | entregar_artefacto | pedir_evidencia | declarar_limite`. El orquestador valida ID, argumentos, rol, cuota y estado; ejecuta; guarda observación tipada; la devuelve al modelo. Tool calls nativos serían otra implementación del mismo puerto, no un requisito ni una capacidad ya existente.

Herramientas nuevas propuestas, aún sin activar: `referencia.ingestar`, `referencia.inventariarEvidencia`, `referencia.medirEvento`, `audio.alinear`, `efectos.validarReceta`, `efectos.renderizarCapas`, `efectos.compararEvento`, `efectos.montarMuestra`, `expediente.guardarPaso`. Reutilizar por debajo extracción/medición/mezcla existentes. Director y críticos solo reciben las capacidades necesarias. Cada herramienta debe declarar disponibilidad real antes de ser ofrecida al modelo.

Para vídeo largo, combinar activos persistidos, partición solapada por tiempo/panel e inventario global de IDs; fusionar duplicados sin perder variantes. El cliente actual no tiene Files API: añadir transporte de referencias de archivo o usar extracción local en lotes. Registrar muestreo realmente enviado; la visión del modelo sobre vídeo no reemplaza la extracción nativa de transitorios.

## Contratos y módulos previstos

| Contrato propuesto | Obligaciones |
|---|---|
| `FuenteDeEstudio` | Hash, pistas, PTS, fps de render, dimensiones, color, ruta por asset ID, privacidad y procedencia. |
| `EventoDeReferencia` | Evidencias, intervalo válido, campo de observación con origen/precisión, dependencias y estado. |
| `RecetaDeReconstruccion` | IDs/versiones, grafo acíclico, activos resueltos, keyframes tipados, semillas y máscaras. |
| `DecisionDePaso` | Acción discriminada, ID idempotente, referencias previas; sin código/comandos ejecutables. |
| `RevisionDeEvento` | Defectos localizados, medidas comunes, regresiones, decisión y parche estructurado. |
| `CoberturaDeReferencia` | Totales sin omitir estados, denominadores, revisión de inventario y motivo de parcialidad. |
| `PatronAbstracto` | Función y relaciones causales generales con evidencia e incertidumbre; no píxeles, texto, marcas ni medidas de reproducción del original. |

La evidencia del patrón es un resumen abstracto autorizado; el mapa hacia el estudio original vive en un registro de procedencia con permisos de revisión. El agente generador creativo no puede resolver esos IDs a medios o recetas de reconstrucción: trabaja en un contexto/almacén separado con herramientas de lectura limitadas al brief, resúmenes y activos propios. No basta prohibirlo en el prompt o esconder una ruta dentro de otro ID. Un revisor de parecido puede acceder al estudio mediante un rol distinto y devolver defectos abstractos, sin devolverle sus capas al generador.

Proponer estos contratos en `src/dominio/reel` y la política/bucle en `src/aplicacion/reel`, reutilizando `ProveedorDeModelos`, expediente y `RegistroDeHerramientas`. Nuevos adaptadores de render amplían el puerto/catálogo existentes por familia. No copiar los módulos protegidos de fotografía, arte, marca y tipografía. Ninguna ruta de este apartado existe por el mero hecho de estar nombrada aquí.

## Aceptación de la futura implementación

1. Prueba de exclusividad que fuerce errores, síntesis y reparación y demuestre cero solicitudes a Neon/Argon y rechazo de identidad servida desconocida.
2. Prueba de herramienta real: Hydrogen solicita medición/render, observa resultados y repara receta; un JSON que solo describe el trabajo no cuenta como ejecución.
3. Tres vídeos de prueba de estructuras distintas: tipografía, montaje/partículas y varias pistas/paneles, con una referencia anotada de evaluación. Incluir VFR, audio con desfase/drift y transitorios de un frame.
4. Inventario completo respecto a esas anotaciones, con desacuerdos revisados; ningún evento desconocido se elimina ni se llama reconstruido sin capa nueva.
5. Snapgram como regresión: 31 eventos visuales/6 tramos sonoros son la anotación inicial revisable, no 37 efectos aislados demostrados ni un límite de detección. La meta pasa de seis capas a todas las instancias aceptadas o explícitamente pendientes.
6. Un efecto no soportado, un activo ausente y una oclusión irrecuperable producen `parcial` y un render con estado visible.
7. El render neutro usa solo capas programáticas/recursos autorizados; no contiene fotos originales ocultas dentro de una textura.
8. Reanudación determinista, snapshots de receta/código/tablas, audio real en su reloj, modelos y costes registrados, máscaras sin modificaciones fuera de ellas antes de compresión.
9. Tipografía y audio comparados por legibilidad/mezcla y medidas locales; pruebas que detecten escala clipeada y regresiones de salida.

## Fuentes técnicas y verificación pendiente

La documentación oficial enumera `gemini-4-hydrogen` como modelo multimodal y describe análisis de vídeo y herramientas: [modelos](https://aistudio.google.com/docs/models), [vídeo](https://aistudio.google.com/docs/video-understanding), [function calling](https://aistudio.google.com/docs/function-calling). La disponibilidad y cuota de esta cuenta se comprobarán al implementar, junto al ID realmente servido. No se ha hecho una llamada al modelo para este diseño.

Las API y huecos del repo se revisaron localmente. La implementación futura debe comprobar capacidades/versiones efectivas y tarifas vigentes; las tarifas históricas de `tarifasGemini.ts` no se presentan aquí como cotización actual.
