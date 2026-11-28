# Fase 0 · Reconocimiento del sistema de reels

Fecha: 27 de noviembre de 2026. Inventario del repositorio y de la máquina para el [documento maestro](../PROMPT-CONSTRUCCION-SISTEMA-REELS.md#fase-0--reconocimiento-sin-código).

## 1. Piezas existentes reutilizables

| Capacidad de la sección 2.1 | Ruta y símbolo existentes | Reutilización directa |
| --- | --- | --- |
| Ficha de referencia | `src/dominio/referencia.ts: FichaReferencia` (`referencia/ficha@1`), `src/puertos/AnalistaDeReferencias.ts: AnalistaDeReferencias.analizar(rutaImagen)`, `src/adaptadores/gemini/AnalistaReferenciasGemini.ts: AnalistaReferenciasGemini`, `src/aplicacion/referencias/analizarReferencia.ts: analizarReferencia` | La ficha Zod conserva familias F1–F10, mecanismos, capas, retícula, roles tipográficos, recursos y lectura móvil. El analista y sus instrucciones se reutilizan por imagen. `analizarReferencia` completa los metadatos y persiste la ficha de una referencia individual. |
| Lectura fotográfica | `src/dominio/referencia.ts: LecturaFotografica`, `direccionFotografica(ficha)` | Reutilizar cámara, foco, evidencia de luz, gesto, materiales y traslado como lectura por muestra o tramo. La ficha histórica admite lecturas ausentes. |
| Aptitud de imagen | `src/dominio/referencia.ts: TipoDeImagen`, `Aptitud`, `decidirAptitud(aptitud)` | Reutilizar clasificación de post, mockup, marca de agua, interfaz y collage, con sus decisiones de aceptación, aviso o rechazo. |
| Luz de producción | `src/dominio/luzFotografica.ts: ModoDeLuz`, `luzSolicitada(nota)`, `pautaDeLuz(modo)` | La misma pauta NATURAL/ESTUDIO con balance neutro sirve para fotograma, movimiento y continuidad. |
| Elementos y fidelidad | `src/dominio/brief.ts: Inventario`, `src/dominio/inventario.ts: huellaDelInventario`, `textoDelInventario`, `src/dominio/cotejo.ts: cotejarPropuestaFoto`, `cotejarTextos`, `listaConInventario`, `src/dominio/promptFiel.ts: revisarPropuesta` | Reutilizar el inventario confirmado, su SHA-256, el cotejo determinista y la construcción de hechos del prompt. `desdeElInventario` impone elementos y recuento confirmados. |
| Comprobación de salida | `src/dominio/comprobacionSalida.ts: ChecklistVisual`, `ComparacionToma`, `ConteoAnatomia`, `decidirSalida`, `src/puertos/RevisorVisual.ts: RevisorVisual`, `src/adaptadores/gemini/RevisorVisualGemini.ts: RevisorVisualGemini` | Revisión de elementos, cantidades, añadidos, texto, anatomía y comparación lado a lado por imagen. Aplicable a fotogramas Nano y a muestras de los brutos Magi. |
| Segmentación | `src/puertos/Foto.ts: Segmentador.mascara(ruta): Promise<Buffer>`, `src/adaptadores/imagen/SegmentadorVision.ts: SegmentadorVision` | PNG monocanal por fotograma con Apple Vision en macOS. Útil para ensayar oclusiones cuando el fondo se desplaza. |
| Sistema tipográfico | `recursos/tipografias/catalogo.json`, `src/adaptadores/compositor/tipografias.ts: CatalogoTipografico`, `src/dominio/tipografia/receta.ts: Receta` (`tipografia/receta@1`), `src/aplicacion/tipografia/buscarTipografia.ts: buscarTipografia`, `src/aplicacion/tipografia/verificarTratamiento.ts: verificarTratamiento`, `src/dominio/tipografia/verificacion.ts: coincideLectura`, `src/puertos/LectorDeTexto.ts: LectorDeTexto.leer`, `src/adaptadores/imagen/LectorAppleVision.ts: LectorAppleVision`, `src/adaptadores/compositor/MotorTexto.ts: MotorTexto` | Reusar fuentes reales, ejes, recetas de titulares cuando proceda, OCR y verificación de lectura. `MotorTexto.medir`, `alturaMayusculas`, `glifos` y `trazar` ya resuelven medida y trazado de tinta con fontkit. |
| Perfil de marca | `src/dominio/marca/perfil.ts: PerfilDeMarca` (`marca/perfil@2`), `perfilDesdeMarca(marca, referencia)` | Reutilizar paleta, tipografías, voz y procedencia cuando estén informadas. Sirven de base para el rótulo y la paleta del reel. |
| Dirección y crítica de arte | `src/dominio/arte/receta.ts: Receta`, `src/dominio/arte/compilarReceta.ts: compilarReceta`, `src/dominio/arte/referencias.ts: leerCorpus`, `elegirReferencias`, `src/dominio/arte/rubrica.ts: Critica`, `nota`, `src/puertos/EstudioDeArte.ts: DirectorDeArte`, `CriticoDeArte`, `ComparadorDeArte`, `src/adaptadores/gemini/EstudioArteGemini.ts: EstudioArteGemini`, `src/aplicacion/productor/criticaEditorial.ts: CriticoEditorial` | Receta y corpus para fotogramas, rúbrica de 0 a 4 y comparación por piezas estáticas. La crítica editorial aporta el patrón de incidencias localizadas por página. |
| Productor | `src/aplicacion/productor/orquestador.ts: crearOrquestador`, `src/aplicacion/productor/revision.ts: revisionDeEncargo`, `src/aplicacion/productor/revisarEntrega.ts: revisarEntrega`, `src/puertos/AlmacenBrief.ts: AlmacenBrief`, `src/adaptadores/ficheros/AlmacenBriefFicheros.ts: AlmacenBriefFicheros`, `src/dominio/post.ts: PasoPost`, `PARADAS` | Reusar la frontera de ejecución en código, brief, confirmación de inventario, reserva de llamadas, bitácora y patrón de revisión por huella. Las paradas actuales tienen flujo de post por web o terminal. |
| Imágenes por API de Gemini | `src/puertos/Foto.ts: GeneradorFoto`, `src/adaptadores/gemini/GeneradorFotoGemini.ts: GeneradorFotoGemini`, `src/adaptadores/gemini/imagenGemini.ts: construirPeticion`, `TARIFAS`, `GastoGemini`, `src/herramientas/generarGeminiImagen.ts` | Reutilizar Nano Banana Pro (`gemini-3-pro-image`), estimación, guardas de facturación y tope mensual, lectura de bytes y registro `datos/gasto/gemini.jsonl`. |
| Transporte HTTP de Higgsfield | `src/adaptadores/higgsfield/ClienteHiggsfield.ts: ClienteHiggsfield` | Reutilizar `subirArchivo`, `estimar`, `enviar` con `Idempotency-Key`, `consultar` y `descargar`. Son las primitivas sobre las que se monta el adaptador Magi 2. |
| Transporte multimodal y uso | `src/adaptadores/gemini/ClienteGemini.ts: ClienteGemini.generarJson<T>(instrucciones, partes, esquema)`, `src/adaptadores/gemini/registroUso.ts: registradorDeUso` | Reutilizar HTTP, partes de texto e imagen, validación Zod, reparación de JSON y `alUsar`. El registro existente conserva modelo y tokens. |
| Medida y composición estática | `src/puertos/ProcesadorImagen.ts: ProcesadorImagen`, `src/adaptadores/imagen/ProcesadorSharp.ts: ProcesadorSharp`, `src/puertos/Compositor.ts: Compositor`, `src/adaptadores/compositor/CompositorSharp.ts: CompositorSharp` | Medir y preparar fotogramas y reutilizar el compositor para recursos estáticos. |

## 2. Piezas existentes que requieren ampliación o composición

| Pieza y ruta actual | Hueco comprobado | Composición prevista |
| --- | --- | --- |
| Ficha y análisis · `src/dominio/referencia.ts`, `src/adaptadores/gemini/AnalistaReferenciasGemini.ts: instruccionesAnalista`, `src/aplicacion/referencias/` | El adaptador analiza un JPEG con instrucciones de post y pide HEX estimados a ojo. La aplicación registra enlaces y capturas, valida y guarda referencias estáticas. | Componer `FichaReferencia` en el análisis del reel con tramo, banda, instante y evidencia. Hacer obligatoria `LecturaFotografica` en el contrato del reel, preservando la compatibilidad de los posts. Conectar `src/dominio/diseno/color.ts: paletaDominante` y `src/dominio/diseno/mapaDeFoto.ts` para medir HEX con k-medias++ y conservar los roles semánticos. |
| Aptitud y adquisición · `src/dominio/referencia.ts: Aptitud`, `src/puertos/ObtenedorEnlaces.ts: ObtenedorEnlaces`, `src/adaptadores/enlaces/ObtenedorEnlacesHttp.ts: ObtenedorEnlacesHttp` | La clasificación estática carece de tarjeta final explícita. El adaptador trabaja con enlaces e imágenes, sin adquisición de vídeo completo. | Reutilizar la aptitud por fotograma, documentar tarjetas de cierre y firmas que deben excluirse, y guardar el vídeo íntegro con hash y metadatos antes de analizarlo. |
| Luz, inventario y prompt · `src/dominio/luzFotografica.ts`, `src/dominio/brief.ts: Inventario`, `src/dominio/cotejo.ts`, `src/dominio/promptFiel.ts` | Los contratos de foto carecen de trayectoria, apoyos en movimiento y continuidad entre planos. El cotejo textual detecta familias de reclamos, preparaciones y precios, con cobertura parcial de nombres. | Persistir una pauta de luz por plano, componer procedencia y citas de rótulo con los hechos confirmados, y compilar gesto, dirección, instante de salida y estado final desde `ShotContract` para Magi. |
| Comprobación · `src/dominio/comprobacionSalida.ts: decidirSalida`, `src/puertos/RevisorVisual.ts`, `src/herramientas/comprobarFoto.ts` | La decisión de foto descarta `MISMA` cuando se exige otra toma. El flujo de foto opera sobre archivos individuales. | Reutilizar checklist y comparador por muestra, asociando instante y evidencia. El criterio de toma diferente solo se aplica si el plano lo pide. Añadir detección de sentido y salida de cuadro y evaluación de continuidad. |
| Máscaras · `src/puertos/Foto.ts: Segmentador`, `src/adaptadores/imagen/SegmentadorVision.ts: SegmentadorVision` | La máscara es estática y el adaptador depende de Swift y Apple Vision. El piloto observó halos con el mate por diferencia. | Comparar mate por diferencia con fondo vacío y segmentación por fotograma. Comprobar estabilidad temporal, bordes, posición del rótulo y orden fondo/rótulo/sujeto. |
| Medida y rótulos · `src/adaptadores/compositor/MotorTexto.ts`, `src/adaptadores/compositor/tipografias.ts`, `src/aplicacion/tipografia/buscarTipografia.ts`, `src/aplicacion/tipografia/verificarTratamiento.ts` | El buscador ordena recetas de titulares. Faltan medir tinta, versal, línea de base y color sobre el vídeo y cotejar varios rótulos con una fuente candidata. El catálogo contiene licencias, pero el resolutor de fuentes carece de validación de licencia. | Componer `medirTexto` con Sharp y `emparejarFuente` con las métricas existentes de fontkit. Exportar RGBA por fotograma desde el motor existente, conservar posiciones medidas y verificar con OCR el peor fotograma del intervalo. |
| Marca y arte · `src/dominio/marca/perfil.ts`, `src/dominio/arte/`, `src/puertos/EstudioDeArte.ts`, `src/aplicacion/productor/criticaEditorial.ts` | Los valores de marca pueden faltar. La receta, los críticos y el comparador son estáticos. `src/dominio/arte/receta.ts` ya exporta un `AnalisisDeReferencia` de arte. | Registrar desviaciones de marca con motivo. Componer la rúbrica con ritmo, aparición y parecido por tramo. Mantener el análisis temporal en contratos de reel, con su importación diferenciada del esquema de arte. |
| Productor y persistencia · `src/aplicacion/productor/`, `src/dominio/post.ts`, `src/puertos/AlmacenActivos.ts`, `src/adaptadores/ficheros/AlmacenActivosFicheros.ts` | Estados, huellas y almacenamiento actuales orientados a posts, fotos, máscaras y páginas. Faltan MP4 y derivados, alcance de revisión temporal, cola y reconciliación de trabajos. | Incorporar la comanda de reel al Productor y hacer que sus huellas vinculen medios, contratos, aprobaciones y `TimelineManifest`. Controlar allí gasto, paradas, idempotencia y reanudación. |
| Dirección, modelos y gasto · `src/puertos/DirectorCreativo.ts: DirectorCreativo`, `src/adaptadores/gemini/DirectorGemini.ts: DirectorGemini`, `src/adaptadores/gemini/ClienteGemini.ts`, `src/adaptadores/gemini/registroUso.ts`, `src/aplicacion/agencia/agentes.ts: agentesGemini` | Dirección de posts, asignación fija de modelos en agencia y respaldo técnico en el cliente. El registro carece de tarea, rol y coste por reel. | Reusar el cliente bajo política explícita Neon/Hydrogen/Argon, conservar JSON validado y registrar modelo pedido y servido, `agente`, `taskId`, `reelId`, consumo y tarifa versionada. |
| Entrada Nano y registro · `src/puertos/Foto.ts: PeticionFoto`, `src/adaptadores/gemini/GeneradorFotoGemini.ts`, `src/adaptadores/gemini/imagenGemini.ts` | Contrato de foto. Faltan el papel y orden del conjunto de referencias, expediente de plano y registro de derivados. | Añadir hasta 14 referencias ordenadas por papel, 2K y relación de aspecto de banda. Conservar original y derivado normalizado con SHA-256 y asociar el gasto a `reelId` y `planoId`. |
| Salida remota · `src/adaptadores/higgsfield/ClienteHiggsfield.ts: esperar`, `src/adaptadores/higgsfield/GeneradorHiggsfield.ts: GeneradorHiggsfield`, `src/adaptadores/higgsfield/modelos.ts: MODELOS_HIGGSFIELD` | La espera lee `images[0].url` y el adaptador y catálogo existentes son de imagen. | Encapsular el contrato de vídeo sobre el mismo cliente HTTP. Persistir el ID antes de consultar, reconciliar el estado ante timeout y mantener una generación activa por cuenta. |
| Plan piloto · `src/dominio/reel/planReel.ts: PlanReel`, `diseno/reel/plan-reel.json` | Esquema Zod del piloto para salida 9:16, fuentes con SHA-256, planos contiguos, rótulos respaldados y prompts. Faltan asignación de agentes, evidencia temporal, trabajos remotos y manifiesto de montaje. | Usar el plan como antecedente y fixture, conservando sus restricciones útiles al componer los contratos de producción. |

## 3. Piezas nuevas

Las rutas de esta tabla son propuestas de ubicación. Cada puerto nuevo tendrá un doble determinista en su fase de implementación.

| Pieza | Estado y ruta propuesta | Dependencia o contrato previsto |
| --- | --- | --- |
| `ProveedorDeModelos` | Por crear · `src/puertos/ProveedorDeModelos.ts` | `ejecutar<T>(tarea, contexto, esquema): Promise<AgentResult & { salida: T }>` sobre `ClienteGemini`. Adaptar los tres perfiles y registrar tokens, modelo servido y duración. |
| `ModelRouter` | Por crear · `src/aplicacion/reel/modelRouter.ts` | Elegir según rol, tarea, criticidad, confianza, capacidades y presupuesto. Aplicar escalado autorizado con tarifa versionada y registrar el motivo. |
| `GeneradorVideo` | Creado en Fase 6 · `src/puertos/GeneradorVideo.ts` y `src/adaptadores/higgsfield/GeneradorVideoMagi.ts` | Estimar, enviar, consultar y descargar solo Magi 2 (`image-to-video`, `reference-to-video`) por HTTP, con un único POST por envío. El Productor (`src/aplicacion/reel/productorGeneracion.ts`, `envioMagi.ts`) autoriza el envío, aplica la cola por cuenta (`ColaMagiFicheros`), la clave de idempotencia y la conciliación, y registra estado y gasto. La dirección de salida la decide `src/adaptadores/video/analizarBrutoMagi.ts` con `decidirDireccionMagi`. |
| `AnalizadorTemporal` | Por crear · `src/puertos/AnalizadorTemporal.ts` y `src/adaptadores/video/AnalizadorTemporalFFmpeg.ts` | Adquirir referencia íntegra, sondearla con FFprobe y producir cortes, bandas, muestras y hoja de evidencia. Componer el analista estático existente por imagen. |
| `MontadorDeVideo` | Por crear · `src/puertos/MontadorDeVideo.ts` y `src/adaptadores/video/` | Derivar preview, editable y máster del `TimelineManifest`. Tesseract para el editable y FFmpeg para el máster cuando falte `tsrct`. Los scripts de `diseno/reel/piloto-cocteles/montaje-v3/` son antecedente. |
| `CompositorMotionGraphics` | Por crear · `src/puertos/CompositorMotionGraphics.ts` y `src/adaptadores/video/CompositorHyperFrames.ts` | Ejecutar únicamente efectos catalogados con parámetros validados, preview y alternativa. Reusar `MotorTexto` y Sharp para rótulos. |
| `CatalogoDeEfectos` | Por crear · `src/dominio/reel/catalogoDeEfectos.ts` | Lista permitida con ID, versión, esquema Zod, licencia, parámetros, coste y alternativa. El expediente registra el efecto aplicado. |
| `RegistroDeHerramientas` | Por crear · `src/aplicacion/reel/registroDeHerramientas.ts` | Despacho de funciones registradas y validadas por Zod con `allowedTools` por encargo. `src/aplicacion/chat/herramientas.ts: CATALOGO` y `src/web/herramientasChat.ts: crearHerramientasChat` ofrecen un precedente de catálogo y despacho cerrado. |

## Máquina y credenciales

- Node `v26.0.0`, npm `11.12.1`. Sharp y fontkit son dependencias del proyecto. `xcrun --find swiftc` localiza el compilador de Xcode para los adaptadores Apple Vision.
- `ffmpeg` y `ffprobe` `9.0.2` en `/opt/homebrew/bin`. FFmpeg procesó un fotograma local y FFprobe leyó el pin de cócteles como 720 × 1280, 30 fps y 12,10 s. El binario tiene `overlay`, `alphamerge`, `trim`, `concat`, `reverse`, `loudnorm`, `libx264` y AAC. La configuración carece de `--enable-libfreetype` y FFmpeg devuelve `Unknown filter 'drawtext'`. La vía de rótulos de Fase 7 ya usa fontkit y Sharp. La compilación incluye `--enable-gpl`, dato que debe constar al evaluar distribución y licencias.
- **Faltan en el entorno comprobado** `tsrct` (editor Tesseract) y `yt-dlp` en `PATH`, y una instalación ejecutable de HyperFrames. `npx --no-install --offline hyperframes --version` salió con código 1 y `npx canceled due to missing packages and no YES option`. El ejecutable `tesseract` de OCR tampoco aparece en `PATH`. El OCR del código existente usa Apple Vision.
- `.env` está ignorado por Git. Se comprobó la configuración efectiva con la misma carga local de Node que usa el proyecto y se imprimieron solo estados. `GEMINI_API_KEY` presente, `GEMINI_FACTURACION=si`, `GEMINI_MODELO_IMAGEN=gemini-3-pro-image` y `HF_KEY` presente con formato válido según `src/config.ts: leerConfig`. La inspección fue local. La autenticación remota, facturación efectiva, saldo y endpoints quedan pendientes de su fase.

## Decisiones y evidencia para las fases siguientes

- Componer los contratos temporales con los esquemas de posts y conservar sus versiones. El expediente del Productor guarda desviaciones, evidencias, aprobaciones, reintentos y gasto. Toda llamada externa se canaliza por los puertos autorizados, con Nano por Gemini API y Magi por Higgsfield HTTP. Los modelos reciben funciones registradas con parámetros Zod.
- Cócteles aporta un fixture local con [vídeo completo](../piloto-cocteles/referencia/pin-511017888998079557.mp4), [hoja de fotogramas](../piloto-cocteles/referencia/hoja-fotogramas.png) y [rótulos medidos](../piloto-cocteles/referencia/rotulos-medidos.png). Exigir inicio, mitad y final por tramo y banda, categorías escena/sujeto/texto y crítica lado a lado con el original. El tramo 2 muestra guarnición y gesto en primer plano oscuro y el tramo 3 cambia de decorado y muestra vertido. «Zoom sobre la bebida» y «vuelve la copa» reproducen el error. Medir al menos dos anchos de tinta y preservar posición, versal, base, color y aparición. El objetivo del maestro es Montserrat ≈400 a 30 px sobre ancho 720, con error de ancho ≤3 %. Probar primero el tramo más difícil y validar el orden de capas cuando el sujeto revela el rótulo. [Errores de proceso y reglas](../piloto-cocteles/README.md#errores-de-proceso-y-reglas-para-el-sistema).
- Torre de Vega aporta fixtures de transporte y reanudación. Una variante HLS truncó la referencia a 2,16 s frente al MP4 de 9,15 s. El piloto anotó errores 422 de medios y discrepancias de alias o espacio entre transportes. El control HTTP de 4 s produjo 4,24 s y el multitoma obtuvo HTTP 200 en el envío y luego estado terminal `failed`. Preparar dobles para respuesta perdida después del envío, consulta antes de reintento, discrepancia de modelo servido y conciliación de débito o reembolso. Vincular las paradas de inventario, fotogramas, control y gasto a la revisión aprobada. [Propuesta del piloto](../PROPUESTA-REEL.md) · [Registro de resultados](../REGISTRO.md).
- El catálogo histórico identifica condiciones separadas para ejecutable, efectos, fuentes, audio y medios. La ruta comercial excluye licencias NC y AGPLv3. La licencia de cada versión o activo que se incorpore queda para su fase de evaluación. Priorizar la prueba de rendimiento de Sharp/fontkit con fuentes reales y la prueba de borde de máscara al llegar al montaje. [Catálogo de herramientas y licencias](../catalogo_skills_herramientas_video_IA.md).
- La separación de dirección, ejecución y montaje procede de la propuesta y la arquitectura. El mapa de puertos del flujo de posts se cotejó con las rutas y contratos actuales. [Propuesta de sistema](../PROPUESTA-SISTEMA-AGENTICO-VIDEO-SOCIETY.md) · [Arquitectura de producción](../ARQUITECTURA-AGENTICA.md) · [Análisis del flujo de posts](../ANALISIS-FLUJO.md).

## Verificación de cierre

- Criterio documental comprobado. Tres tablas, las once capacidades de la sección 2.1, las ocho piezas nuevas, rutas y enlaces locales válidos e inventario de binarios y credenciales. `git diff --exit-code HEAD -- src test recursos package.json package-lock.json` salió con código 0.
- `npm run typecheck` ejecutó `tsc --noEmit` y salió con código 0.
- `npm test` ejecutó `tsx --test test/*.test.ts` y salió con código 1. La salida de la suite fue:

  ```text
  ℹ tests 577
  ℹ suites 178
  ℹ pass 573
  ℹ fail 4
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ```

- Los cuatro casos son `eje-ancho`, `caja`, `fijo` y `papel`. Se reprodujeron al ejecutar el archivo de prueba en una copia aislada de `HEAD` (`b1dbef8`) con las dependencias instaladas: 16 de 20 pasaron y fallaron los mismos cuatro. En macOS ARM64 con Sharp 0.35.5 difiere el hash del PNG en cada caso y coinciden los dos SVG. El test documenta que los PNG esperados se verificaron en Linux x64. [Comparación de hashes](../../../test/forma-letra.test.ts#L74).

# Fase 7 · Montaje por capas, motion graphics y sonido

Fecha: 28 de noviembre de 2026. Rama `feat/reel-fase7`.

## Piezas y reutilización

| Pieza | Ruta | Reutiliza |
| --- | --- | --- |
| Contrato del montaje | `src/dominio/reel/contratos/paqueteMontaje.ts: PaqueteDeMontaje`, `PistaDeAudio`, `MascaraDelSujeto` | `TimelineManifest`, `EffectRecipe`, `TypographySpec`, `UsoComercial` del catálogo de herramientas |
| Plan puro | `src/dominio/reel/planDeMontaje.ts: planificarMontaje` | Valida bandas sin huecos, velocidad, transiciones y rótulos dentro del segmento |
| Revelado | `src/dominio/reel/reveladoPorMascara.ts` | Generaliza `montaje-v3/capas.mjs` |
| Lista blanca de efectos | `src/dominio/reel/catalogoDeEfectos.ts: CATALOGO_DE_EFECTOS`, `resolverEfecto`, `leerCatalogo` | `DirectionalWipe` sale de `recursos/reel/efectos-candidatos.json` |
| Rótulos RGBA | `src/adaptadores/video/rotulosRGBA.ts: RenderizadorDeRotulos` | `MotorTexto.trazar`, `CatalogoTipografico`, Sharp; sin `drawtext` |
| Montador | `src/puertos/MontadorDeVideo.ts`, `src/adaptadores/video/MontadorFFmpeg.ts` | `sondearVideo`, puerto `Segmentador` |
| Sonido | `src/puertos/MezcladorDeAudio.ts`, `src/adaptadores/video/MezcladorFFmpeg.ts`, `src/dominio/reel/sonido.ts` | Medida `ffmpeg.loudnorm` existente para el máster |
| Motion graphics | `src/puertos/CompositorMotionGraphics.ts`, `src/adaptadores/video/CompositorHyperFrames.ts`, `src/adaptadores/simulado/CompositorMotionGraphicsSimulado.ts` | Solo reciben `RepresentacionDeEfecto` congelada |
| Editable | `src/puertos/EditorDeProyecto.ts`, `src/adaptadores/video/ProyectoTesseract.ts` | Formato observado en `piloto-cocteles/cocteles-v2.tsrct` |
| Aplicación | `src/aplicacion/reel/montarReel.ts: montarReel`, `anotarMontaje`; `src/dominio/reel/registroMontaje.ts` | `LectorDeTexto`, `coincideLectura`, `medirTexto`; `ExpedienteDeReel.montajes` |
| CLI | `npm run reel:montar -- <paquete.json> <salida> [--version N] [--lector apple\|simulado]` | `LectorAppleVision`, `SegmentadorVision` |

Herramientas activadas en `recursos/reel/herramientas.json` y en `crearRegistroDeHerramientasReel`: `efectos.leerCatalogo`, `ffmpeg.mezclar` y `ffmpeg.detectarSilencios`.

## Decisiones justificadas

- **Contraste WCAG por fotograma** (`src/dominio/reel/legibilidad.ts`). El estudio de posts mide la tinta sobre fondo plano (`verificacion.ts`) y no tiene una medida sobre fondo de vídeo. Por eso el peor fotograma se elige por contraste y después se aplican el OCR (`LectorDeTexto` + `coincideLectura`) y `medirTexto`, que ya existen. `verificarTratamiento` no se aplica porque los rótulos del reel son planos: el plan rechaza un `TypographySpec` con `tratamiento`.
- **Revelado antes de la entrada del sujeto.** `capas.mjs` revelaba el rótulo entero si no había sujeto en cuadro, y eso solo funciona si el sujeto está en el primer fotograma. Ahora no se revela nada hasta verlo y se revela todo cuando sale, según la regla 5 de `montaje-por-capas`. En el v3 la copa está en cuadro desde el inicio.
- **Legibilidad con el texto detrás del sujeto.** Se mide solo en el tramo más largo en que el sujeto no pisa la tinta (`tramoSinOclusion`).
- **Transición GL.** `CompositorHyperFrames.renderizarTransicion` falla de forma explícita porque el GLSL no está empaquetado y el montador aplica `xfade`. El comando `hyperframes render` y la salida con alfa quedan sin verificar hasta instalar HyperFrames y GSAP.
- **Tesseract.** El `.tsrct` se genera sin compresión (`src/adaptadores/ficheros/zipAlmacenado.ts`) con capas `Video`, `Text` y `Audio`, y el sujeto en ProRes 4444 con alfa. Solo se invoca si `tsrct` responde. Sin él, el registro dice «sin editable». La reapertura con `tsrct` queda como `reaperturaVerificada: false`.
- **Sin sobrescritura.** Cada versión escribe `corte-limpio`, `master`, `preview`, `audio`, `montaje-vN.json` y, si procede, `proyecto-vN.tsrct`. Si alguno ya existe, el montaje se rechaza.

## Verificación de cierre

- Reconstrucción del v3: `npm run reel:montar -- diseno/reel/piloto-cocteles/montaje-v3/paquete-montaje.json datos/reel/cocteles-v3`, en 49 s y con `cumple: true`.
  - Máster de 1080 × 1920, 25 fps, 300 fotogramas, 12,00 s, H.264 + AAC.
  - Audio a −15,0 LUFS y −4,08 dBTP, con normalización lineal en dos pasadas.
  - OCR de Apple Vision correcto en 9 de 10 apariciones y desvío de tinta ≤ 1 px. La apertura del espresso nunca se revela entera, porque la copa no sale de cuadro en 4,6 s. Su texto se verifica en el detalle y en el cierre.
  - Editable: «sin editable», porque `tsrct` no está en `PATH`.
- Comparación con `cocteles-v3.mp4`:
  - SSIM 0,975 y PSNR 36,7 dB.
  - En los cortes de 4,6 y 6,8 s el SSIM está entre 0,96 y 0,98. Con ±1 fotograma de desfase cae a ≈0,5, lo que confirma que los cortes coinciden al fotograma.
  - Los rótulos coinciden al píxel con los PNG del piloto: misma caja de alfa y diferencia media inferior a 0,5/255.
- `npm run typecheck`: código 0.
- `npm test`: 847 tests, 842 pasan, 1 omitido y fallan los 4 preexistentes de `test/forma-letra.test.ts` (`caja`, `eje-ancho`, `fijo`, `papel`).
