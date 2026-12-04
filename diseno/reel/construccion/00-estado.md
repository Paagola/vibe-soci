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

# Fase 8 · Crítica comparada y reparación localizada

Fecha: 29 de noviembre de 2026. Rama `feat/reel-fase8`.

## Piezas y reutilización

| Pieza | Ruta | Reutiliza |
| --- | --- | --- |
| Validador técnico | `src/dominio/reel/validadorTecnico.ts: validarMaster`, `ZONA_SEGURA_9x16`, `zonaSeguraPara` | Reglas de `critica-editorial` (zona segura, regla 6) |
| Mediciones del máster | `src/adaptadores/video/medicionesMaster.ts: medirMaster`, `rotulosDesdePaquete` | `verificadorFFmpeg` (sondeo, `loudnorm`), `ejecutarFFmpeg`, puerto `LectorDeTexto`, `coincideLectura` de `src/dominio/tipografia` |
| Hoja comparada y preview | `src/adaptadores/video/hojaComparada.ts: generarHojaComparada`, `generarPreviewMovil` | `extraerFotogramas`, `hojaDeFotogramas`, Sharp |
| Críticas, pase y bucle (dominio) | `src/dominio/reel/criticaComparada.ts: Incidencia`, `PlanAnotado`, `marcarDesviacionesNoAnotadas`, `criterioDePase`, `decidirBucle` | `VisualReviewReport`, `RolDeAgente` de los contratos de Fase 1 |
| Evidencia determinista | `src/dominio/reel/evidenciaComparada.ts: techosDeEvidencia`, `aplicarTechos`; `src/adaptadores/video/metricasComparadas.ts: medirEvidenciaComparada`; `npm run reel:evidencia-cocteles` | `paletaDominante`, `rgbAOklab` (`src/dominio/diseno/color.ts`), `MotorTexto`, `CatalogoTipografico`, `mascaraDeColor` de `medicionesMaster`, `AnalisisDeReferencia` |
| Dos críticos Hydrogen aislados | `src/aplicacion/reel/criticosComparados.ts: criticarPorSeparado`, `criticarFidelidad`, `criticarEditorial` | **`src/dominio/arte/rubrica.ts`**: `Critica` (las seis dimensiones de oficio más `referencia`), `DIMENSIONES` y `DIMENSION_REFERENCIA` (descripciones que viajan al modelo como rúbrica), `nota` (calidad de oficio) y `Puntuacion` (nivel 0–4 de los ejes temporales). `FichaReferencia` de `src/dominio/referencia.ts`. `ModelRouter` y `PERFILES_DE_GENERACION` |
| Árbitro Neon y reparación localizada | `src/aplicacion/reel/arbitroDeReparacion.ts: arbitrar`, `ejecutarBucleDeCritica`; `src/dominio/reel/reparacionLocalizada.ts: incidenciaATarea`, `validarAlcance`, `incidenciasDelValidador` | `AgentTask`, `HERRAMIENTAS_POR_ROL`, `PeticionAlProductor`, `ModelRouter` (opción aditiva `escalarDesde` para Argon con autorización) |
| Regresión del piloto | `test/regresion-cocteles.test.ts`; fixtures `test/fixtures/reel/cocteles-v2-rotulos.json`, `cocteles-v2-manifiesto.json`, `cocteles-planes.json`, `cocteles-evidencia.json` | Todo lo anterior, sobre los MP4 del piloto |

La rúbrica de posts no se duplica: el crítico de reels puntúa cada tramo/banda con la misma `Critica` y añade cuatro ejes temporales. La calidad es 0,7 · `nota(rúbrica sin referencia)`/10 + 0,3 · media de ritmo, aparición de capas y continuidad de luz. El parecido es 0,4 · referencia + 0,3 · parecido del tramo + 0,3 · `compararFichas`. No se tocaron `referencia.ts`, `luzFotografica.ts`, `inventario.ts`, `cotejo.ts`, `promptFiel.ts`, `comprobacionSalida.ts`, `src/dominio/tipografia`, `src/dominio/marca` ni `src/aplicacion/productor`. El estado de las skills en `recursos/reel/skills/indice.json` no cambia.

## Decisiones justificadas

- **Techos de evidencia.** La nota final de cada crítico es min(modelo, techo medido). Las reglas son: (1) tramo/banda sin vídeo real equivalente ⇒ parecido ≤ 3 y calidad ≤ 5; (2) movimiento < 8,5 ⇒ parecido ≤ puntuación, con topes por recorte rígido y sujeto duplicado; (3) error de ancho de tinta > 3 % ⇒ calidad ≤ 6; (4) rótulo delante del sujeto donde la referencia no lo pone ⇒ calidad y parecido ≤ 5; (5) luz/paleta fuera de umbral sin anotar ⇒ parecido ≤ 5; (6) celda sin evidencia ⇒ 0, UNVERIFIED. Motivo: en el piloto los revisores internos dieron 8,8/10 al v2 y el usuario 0–7. El modelo no puede subir una celda por encima de lo que se mide.
- **Zona segura 150/380/120.** `ZONA_SEGURA_9x16 = {x 0, y 150, w 960, h 1390}` a 1080 × 1920 (150 px arriba, 380 abajo, 120 a la derecha), escalada con `zonaSeguraPara`. El rótulo inferior del v3 (base ≈ 1691) queda fuera, y se reporta en sus tres segmentos (enmienda E3).
- **Desviación anotada (ruling de la tarea 8, revisión final).** `PlanAnotado.desviacionesAnotadas[]` exige `motivo` no vacío y `anula` explícito: al menos una de `video` (regla 1), `movimiento` (regla 2, con rigidez y duplicado) y `luz` (regla 5). Una anotación en un (tramo, banda) anula en esa celda solo las reglas que nombra y deja su motivo en `techo.motivos`. Ese motivo llega a `VisualReviewReport.parecidoConReferencia[].motivo` de los dos críticos. Tipografía (3), capas (4), UNVERIFIED (6) y el validador técnico se aplican siempre. **Coste:** el portón se supera anotando desviaciones con motivo. Por eso las anotaciones son decisiones que el humano tiene que ver: cada ronda del bucle y su resultado (aprobado o parada) devuelven `desviacionesAceptadas` (`tramo`, `banda`, `motivo`, `anula`), y el objetivo de la `PeticionAlProductor` de la parada las enumera (o dice «ninguna»). Llevarlas al expediente (`ExpedienteDeReel`) sigue pendiente.
- **v3 y tramos 2/3.** El README reconoce que el v3 mantiene los tramos 2 y 3 distintos del original (zoom sobre foto Nano y arrastre invertido). La evidencia lo confirma: detalles no equivalentes (residuo local 0,6–1,5 %, imagen fija) y cierres con otra trayectoria. El resultado honesto es que el v3 tal cual **no es conforme**, ni siquiera anotando lo que reconoce el README, porque quedan la salida de cuadro y la luz de la apertura old-fashioned, y la salida de la apertura espresso-martini.
- **Corte conforme.** Son las mediciones reales del v3 con dos cambios declarados en el test: el plan `corteConforme`, que anota con motivo las ocho celdas que se desvían y declara qué anula cada una (elaboración: `video` y `luz`; servicio: `video`, `movimiento` y `luz`; apertura old-fashioned: `movimiento` y `luz`; apertura espresso-martini: `movimiento`; el porqué de cada una está en la descripción de `test/fixtures/reel/cocteles-planes.json`), y la caja del rótulo inferior desplazada dentro de la zona segura. No es una medición. Prueba que el portón es superable, y solo con decisiones anotadas: la celda sin anotar (arrastre/clover-club) pasa por su propia medida (movimiento 9,9, luz dentro de umbral).
- **Hydrogen y Neon simulados en los tests.** Ningún test llama a Gemini ni a Higgsfield. Los críticos y el árbitro se simulan con `ProveedorModeloSimulado`. En la regresión, los críticos son generosos: niveles 4/4/3/4/4/3 + referencia 4, ejes temporales 4/3/4/3 y ficha del máster igual a la de la referencia, es decir calidad 9,19 y parecido 9,25 en todas las celdas, sin incidencias. Sin techos aprobarían el v2. Todo lo demás es real: FFprobe, FFmpeg y Sharp sobre `cocteles-v2.mp4`, `cocteles-v3.mp4` y el pin de referencia. El OCR es `LectorSimulado`, que solo afecta a `detalleRotulos.coincide`.
- **v2 sin paquete.** Sus rótulos salen de la posición documentada (x 142/481/142, base a 431 px de cada banda de 640) y sus segmentos se nombran `<banda>.<tramo>` en un `TimelineManifest` de fixture (fotogramas 0–125 / 126–163 / 164–299), para que el árbitro resuelva cada incidencia a un segmento.

## Resultados reales: v2, v3 y corte conforme

Medidos por `test/regresion-cocteles.test.ts` (críticos generosos simulados, plan indicado).

| | v2 (plan sin anotar) | v3 (plan sin anotar) | v3 (solo tramos 2/3 anotados, README) | Corte conforme |
| --- | --- | --- | --- | --- |
| Validador técnico | 3 × `rotulo-fuera-de-zona` (espresso-martini); −15,01 LUFS, −4,09 dBTP | 3 × `rotulo-fuera-de-zona` (espresso-martini); −15,0 LUFS, −4,08 dBTP; sin negros ni saltos de texto | igual que v3 | válido (rótulo inferior en zona, cambio declarado) |
| Peor eje (fidelidad / editorial) | 2 / 2 | 3 / 3 | 5 / 5 | 9,19 / 9,19 |
| Movimiento apertura (clover / old / espresso) | 6,8 / 6,1 / 2 (usuario 7 / 3 / 0) | 9,9 / 6,3 / 7 | 9,9 / 6,3 / 7 | anotado salvo clover 9,9 |
| Vídeo equivalente | solo apertura clover y old | las tres aperturas | las tres aperturas | — (tramos 2/3 anotados) |
| Error de ancho tipográfico | 21,25 / 23,68 / 22,09 % | 0,28 / 0,62 / 0,69 % | igual | igual |
| Rótulo delante (sin la referencia delante) | clover-club elaboración y servicio | ninguno | ninguno | ninguno |
| Incidencias (crítico de fidelidad) | 35: 7 no equivalencia, 1 duplicado, 9 movimiento, 9 tipografía, 2 capas, 7 desviación no anotada | 18 | mayores solo en arrastre (old-fashioned y espresso-martini: el movimiento no anotado es siempre mayor) | 0 |
| `criterioDePase` | **suspende** | **suspende** | **suspende** | **aprueba** |
| Bucle | 3 rondas, `parada_humana` `revision_creativa` con el v2, 38 incidencias distintas en la parada (219 sumando las 3 rondas), 0 desviaciones aceptadas, 64 `AgentTask` localizadas, 0 globales, 0 llamadas a Argon | — | — | `aprobado` en la ronda 1 con 8 desviaciones aceptadas, sin reparaciones ni llamadas a Neon |

Las cinco quejas del usuario sobre el v2 aparecen como incidencias medidas: (1) no equivalencia en los seis tramos/bandas de elaboración y servicio; (2) movimiento < 8,5 en las tres bandas de la apertura; (3) tipografía con > 3 % de error en los tres rótulos; (4) rótulo delante de la copa; (5) desviación no anotada mayor en los tramos 2 y 3. La separación del old-fashioned (6,1 medido frente al 3 del usuario) sigue sin medir el giro del vaso: la rigidez no separa el v2 del v3 (tarea 5).

## Verificación de cierre

- `npx tsx --test test/regresion-cocteles.test.ts`: 5/5 en unos 117 s en solitario. La medición real compartida de v2 y v3 tarda unos 116 s, con v2 y v3 en paralelo. Dentro de `npm test`, compitiendo con el resto de la suite, la misma medición tardó 516,6 s. Si faltan los MP4 del piloto, la prueba se omite de forma explícita.
- Tests de la regla de anotación (revisión final): `PlanAnotado.desviacionesAnotadas[]` exige `motivo` y `anula` (`luz` | `movimiento` | `video`, al menos uno). En `test/evidencia-comparada.test.ts`, cada anotación anula solo las reglas que nombra (5, 2 o 1) y solo en su celda, y nunca las 3/4/6.
- `npm run typecheck`: código 0, sin errores (29 de noviembre, tras la tanda de la revisión final).
- `npm test`: 993 tests, 988 pasan, 1 omitido (`director/direccion-reel/SKILL.md`, skill sin procedencia de la auditoría 3b) y fallan los 4 preexistentes de `test/forma-letra.test.ts` (`eje-ancho`, `caja`, `fijo`, `papel`: «los mismos píxeles y los mismos SVG que antes de la Fase B»). 698,7 s en total.

# Fase 9 · Extremo a extremo, Productor unificado e interfaz (estado alcanzado)

Fecha: 30 de noviembre de 2026. Rama `feat/reel-fase9`, fusionada en `main`. **La fase queda parcial**: el sistema funciona de extremo a extremo con paradas humanas y una interfaz web inmersiva, pero todavía **copia la referencia** (criterio de parecido de la Fase 8). La mejora «reinterpretar, no copiar» está preparada en [reels-originales/README.md](../reels-originales/README.md) (fases R0–R6).

## Hecho y revisado

| Pieza | Ruta | Qué hace |
| --- | --- | --- |
| Rendimiento de tests | `src/adaptadores/video/procesosVideo.ts: ejecutarConLimite` | Concurrencia limitada al extraer fotogramas. Los 698 s de Fase 8 eran contención del entorno; la suite tarda ≈ 3–4 min. |
| Pendientes de Fase 8 | `reparacionLocalizada.ts`, `arbitroDeReparacion.ts`, `metricasComparadas.ts` | Incidencias del validador con el tramo de la referencia; escalado a Argon sin autorizar ⇒ petición `gasto`; rejilla completa tramo × banda con `faltantes`. |
| Tablero de activos | `src/dominio/reel/tableroDeActivos.ts` | Reglas 1–8 de la skill: procedencia, SHA-256, estados, aprobación con persona/fecha/vía/huella, invalidación por plato, puerta del timeline. |
| Comanda | `src/dominio/reel/comanda.ts` | 4 paradas con huellas encadenadas y caducidad; cambio de plato vs cambio de mezcla; cola única de peticiones. |
| Generación | `productorGeneracion.ts`, `src/adaptadores/simulado/reel/` | Reinicio selectivo por plano (no se vuelve a cobrar lo intacto), gasto de lo descartado conservado, vía humana en aprobaciones, dobles reutilizables. |
| Productor unificado | `src/aplicacion/productor/comandaReel.ts` (+ `etapasDeComandaReel.ts`, `estadoDeComandaReel.ts`, `piezasDeComandaReel.ts`), `src/puertos/EtapasDelReel.ts` | Flujo completo con parada 1 en dos tiempos (confirmar inventario → elegir concepto), guardas de gasto, licencia del audio, Argon solo por petición nombrada. |
| Entrega | `src/aplicacion/reel/entregarReel.ts`, `src/dominio/reel/entrega.ts` | Paquete `datos/reels/<id>/entrega/vN/` con máster, portada, editable o `sin_editable`, fotogramas, brutos, capas del montaje, timeline, prompts, efectos, críticos, gasto Gemini/Higgsfield; QC completo de `qc-de-entrega`. |
| Rutas web | `src/web/rutas/reels.ts`, `src/web/contenedorReel.ts`, `src/web/mediosDeReel.ts` | `/api/reels` (crear, ver, avanzar, decisiones con `via: 'web'`, SSE `eventos`, medios, fuente, entrega). Referencia local aceptada en modo real. |
| Lienzo inmersivo | `web/src/components/reel/`, `web/src/lib/reels.ts`, `web/src/lib/lienzoReel.ts` | Lienzo de fondo con nueve nodos, efecto visual por paso, cursores de agentes, decisiones con huella, conciliación, medios de demostración en simulado. |

## R0 · Revisión de la entrega

[SOCI-2](https://pagola.atlassian.net/browse/SOCI-2) cubre la re-revisión de la tarea 7 sobre la base estabilizada por [SOCI-9](https://pagola.atlassian.net/browse/SOCI-9). Al regenerar un plano caducan sus aprobaciones dependientes y se conserva el gasto previo. La entrega exige el máster, el informe y el paquete de montaje de la versión aprobada. Copia las capas vigentes y el inserto documental aprobado con su procedencia. Un fallo de medición admite reintento con una sola entrega. El [registro de R0](https://app.notion.com/p/42b73c5e12f4816282b9fbbaae07d040) conserva el dictamen, el diff y las comprobaciones en simulado.

## Pendiente (en orden)

1. **R1 · Lectura de la referencia** ([SOCI-4](https://pagola.atlassian.net/browse/SOCI-4)). Seleccionar los rasgos que conservará el reel original.
2. **Tarea 3 de la interfaz, parcial y sin revisión**: hecho el formulario «Nuevo reel» (portada del chat) con subida del vídeo a disco (`POST /api/reels/subidas`, MP4 ≤ 256 MiB) que crea la comanda y activa el lienzo. Falta: mensajes del Productor y respuestas en el chat, edición de rótulos y cambio de plato desde el chat o el nodo, reels en el historial (hoy se reabre con `?reel=<id>`), limpieza de `subidas-reel/` y vídeos `.mov`.
3. CLI `npm run reel` y pruebas E2E §12.1/§12.2 (tareas 8 y 10 del plan) → fase R6 del prompt de reels originales.
4. Vía real sin probar con APIs de pago: aplicación real de las tareas de reparación del árbitro (hoy para en la parada 4), `prepararCriticosFFmpeg` nunca ejecutado.

## Cómo probar el sistema actual

- Simulado, sin gasto: `npm run web:build` y `npm run estudio:simulado`; abrir `http://127.0.0.1:4321`, crear un reel desde el chat y decidir en el lienzo.
- Real (gasta en Gemini y Higgsfield detrás de las paradas 1 y 3): `npm run estudio`. La referencia puede ser un archivo local bajo `diseno/` o subido; el audio necesita licencia y uso comercial `si`.

## Verificación

Última suite completa registrada (tarea 2 de la interfaz): 1138 tests, 1133 pasan, 1 omitido y fallan los 4 preexistentes de `test/forma-letra.test.ts`. `npm run typecheck`, `npm run web:typecheck` y `npm run web:build` limpios. Tras la tarea 3 de la interfaz: `npm run typecheck`, `npm run web:typecheck` y `npm run web:build` limpios y las pruebas web enfocadas 31/31; la suite completa no se volvió a ejecutar por falta de uso.
