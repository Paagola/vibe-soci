# Encargo a GPT‑6.2 Astra — recreación de efectos Snapgram

## Objetivo autorizado

Lee primero `.superpowers/sdd/2026-12-02-laboratorio-snapgram/task-2-brief.md`: es tu encargo y sus valores son vinculantes. Lee también `docs/superpowers/specs/2026-12-02-laboratorio-snapgram-design.md` y AGENTS.md. El usuario ha aprobado expresamente seguir con código y material base original; ha pedido este modelo concreto, recrear al menos cinco efectos, apuntar a replicar el vídeo y recibir iteraciones tras crítica del coordinador. Esta es una sola fase de laboratorio; la integración productiva será posterior.

## Referencias ya listas

- Directorio `diseno/reel/laboratorio-snapgram` (LAB).
- `catalogo.json`: 31 eventos visuales V01–V31 y 6 hipótesis sonoras S01–S06.
- `categorias/{transiciones,tipografia,tarjetas-ui,particulas-trazos,sonido}`: fichas, 5 frames nativos por evento, clips, hojas y WAV.
- `referencia/frames/f-0000.png`…`f-0184.png`: todos los frames originales 720×1280 a 30 fps.
- `referencia/hojas/panel-{A,B,C,D}.png`: hojas de los cuatro paneles. INSPECCIÓN VISUAL OBLIGATORIA, usa view_image. El original es una cuadrícula 2×2 de paneles 360×640.
- `referencia/audio/mp4.wav`, `mp3.wav`, `sincronia.json`. MP3(t − 0,11475) ≈ MP4(t), correlación 0,9945. Usa reloj MP4; no pretendas que los recortes sean stems.

## Lo que debes construir

1. Recrea de verdad ≥5 efectos observados con código parametrizado, no cinco variantes de un fundido. Buenos candidatos: V03 sell con oclusión, V07 Scripts con glitch de bloques, V11 cruces orbitales, V13 value con anillo, V15 show con arcos, V20 flecha que rota/cambia color, V21 portal, V26/V27 letras con blur. Puedes elegir otros si los comparas contra evidencia.
2. Objetivo de fidelidad: misma cuadrícula, timing, geometría, paleta, textura, trayectorias, blur, tipografía y jerarquía del original. Crea una composición completa 720×1280, 30 fps, 185 frames. Conserva audio de referencia en un render de estudio; si sintetizas sonidos, da versiones separadas y describe su calidad.
3. Usa sujetos, fondos limpios y fotografías del original como activos base. Reconstruye las capas gráficas de los efectos seleccionados. No devuelvas el MP4 original reencodeado ni cuentes efectos aún horneados en un recorte como reconstruidos. Si conservas zonas no reconstruidas, decláralas y entrega máscara espacial/temporal de regiones recreadas; las métricas válidas serán en esas regiones. No escondas límites con una métrica global.
4. Guarda `recreacion/activos`, implementaciones TypeScript preferiblemente en módulos <150 líneas, `recreacion/renders/v1`, previews individuales ≥5, `recreacion/manifiesto.json` con procedencia por activo/efecto/intervalo y `recreacion/informe.md` con límites y comandos reproducibles. También una salida de capas transparentes/PNG si resulta útil a herramientas futuras.
5. Se espera tu primera versión v1 para crítica visual del coordinador; no la llames perfecta. Conserva v1 cuando hagas v2. Produce hojas comparadas o frames nativos que faciliten examinar entrada, pico y salida.

## Reutilización y herramientas

- PATH preparado fuera del repo: `/tmp/vibe-soci-media-tools/bin`; Node 24.23.0, FFmpeg estático, FFprobe. Ejecuta `PATH=/tmp/vibe-soci-media-tools/bin:$PATH node node_modules/tsx/dist/cli.mjs …`.
- Dependencias instaladas: Sharp, fontkit, Zod. Fuentes OFL en `recursos/tipografias`; usa el motor de texto existente si encaja, no dupliques módulos protegidos.
- `src/adaptadores/video/herramientasReel.ts`: ffprobeAnalizar, extraerFotogramas, hojaDeFotogramas (sus filas aceptan solo rutaImagen/tiempoSegundos).
- `src/adaptadores/video/seleccionFotogramas.ts:muestrearFotogramas`; `hojaComparada.ts:generarHojaComparada`; métricas existentes en `metricasComparadas.ts`.
- Puedes investigar herramientas/documentación primaria en internet e instalar herramientas auxiliares fuera de dependencias productivas si mejoran el resultado. Registra fuentes/versiones. No uses MCP Higgsfield. No generación de vídeo con modelos salvo Magi 2; no se necesita vídeo generativo para esta tarea. No hacer shells libres: ejecutables y argumentos controlados, nunca shell:true con entradas de modelo.
- No tocar producción ni dependencias/archivos locales del usuario sin necesidad. Trabaja únicamente en el LAB y pruebas de laboratorio. No commits/push, no worktree: el material base es no versionado y la entrega debe quedar en este checkout.
- No leas .env en salidas ni imprimas secretos. No hace falta ninguna API de pago para efectos programáticos.
- No lances subagentes ni tu propio revisor. El coordinador se encarga de la revisión. Para investigar código largo puedes leerlo tú: la restricción del hilo principal ahorra su contexto.

## Validación

Sigue `superpowers:test-driven-development` para los contratos/lógica reutilizable: prueba útil de rechazo de IDs/parámetros/frames fuera de rango y determinismo antes de implementar. No añadas pruebas triviales que copien la implementación. Ejecuta las pruebas enfocadas, `npm run typecheck` y `npm test` con el PATH de herramientas. Guarda log resumido/evidencia TDD. El coordinador ya está ejecutando baseline: `revision/tests-base.log`; no cambies tests previos para ocultar fallos.

Antes de informar: comprueba mediante FFprobe tamaño/fps/185 frames y que los cinco efectos realmente tienen implementación, render y referencia. Escribe el informe completo en `recreacion/informe.md` y devuelve únicamente estado DONE/DONE_WITH_CONCERNS/BLOCKED/NEEDS_CONTEXT, rutas principales, resumen de pruebas y limitaciones, ≤15 líneas.
