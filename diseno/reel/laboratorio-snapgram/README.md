# Laboratorio de efectos · Snapgram

Fase de referencia, recreación programática y comparación. Diseño basado en código y material original aprobado el 02/12/2026. La integración con el sistema de producción se registra para una fase posterior.

**Abrir [informe visual interactivo](index.html)**: catálogo filtrable, clips, audio, controles por frame y comparación cuando esté disponible. Funciona abriendo el HTML local; no necesita servidor ni llamadas externas.

**[Ver seis efectos sobre fondos neutros · selección final](revision/estado-neutral-seleccion.mp4)**: 25,87 s, 720 × 1280, sin audio. Cada efecto se muestra dos veces a 30 fps y con pausa final. Se amplían y centran las capas para inspección, sin las escenas ni fondos del original; el manifiesto conserva el recorte/escala aplicado. Selección: Scripts de v1; los otros cinco de v2. [v1 conservada](revision/estado-neutral-v1.mp4) · [v2 completa](revision/estado-neutral-v2.mp4). Generador: `muestra-neutral.ts seleccion`.

**[Original a la izquierda / composición v2 a la derecha](revision/original-izquierda-v2-derecha.mp4)**: comparación sincronizada de los 185 frames. La composición sustituye seis capas; conserva personas, escenas, otros gráficos y audio. No es una reconstrucción integral de todos los elementos del vídeo.

## Biblioteca extraída

- **31 eventos visuales**, agrupados en [transiciones](categorias/transiciones/README.md), [tipografía](categorias/tipografia/README.md), [tarjetas/UI](categorias/tarjetas-ui/README.md) y [partículas/trazos](categorias/particulas-trazos/README.md).
- **6 tramos sonoros** en [sonido](categorias/sonido/README.md): WAV del MP4, WAV del MP3 con offset declarado, espectrograma, frame de contexto, medidas y descripción perceptiva.
- **185 frames** originales a 30 fps en `referencia/frames/`, con [índice](referencia/frames.json), [hojas temporizadas](referencia/hojas/) y [metadatos/hashes](referencia/metadatos.json).
- [Catálogo estructurado](catalogo.json): IDs estables, panel, intervalo, acción, trayectoria, velocidad, textura, acabado, tipografía, certeza y rutas de evidencia.
- Cada ficha visual contiene cinco recortes nativos, hoja de secuencia, clip del panel y mezcla sonora en su intervalo.

Los cuatro paneles miden 360 × 640 px dentro de 720 × 1280. A/B están arriba, C/D abajo. Frames desde cero e intervalos `[desdeFrame,hastaFrame)`. Las velocidades y límites manuales son estimaciones visuales, con tolerancia de límites estimada ±2 frames; se conservan todos los frames para afinar cada implementación.

## Sonido: qué contiene la evidencia

No se han separado fuentes. Los seis WAV son **recortes de mezcla**, y su asociación con un efecto visual es temporal: cuatro paneles comparten la pista. Gemini propone whooshes, clics, risers e impactos; esas etiquetas son hipótesis perceptivas, no una escucha independiente del coordinador. La salida original del modelo, incluido su error de afirmar aislamiento, se conserva en `analisis/`; las fichas corrigen ese error a `aislado: false`.

[Sincronía](referencia/audio/sincronia.json): correlación PCM mono **0,99451** y desfase **−114,75 ms**. Convención: `MP3(t − 0,11475) ≈ MP4(t)`. El primer recorte MP3 carece de los 115 ms iniciales que sí tiene el MP4 y no incluye relleno artificial.

[Duraciones decodificadas](referencia/audio/duraciones-decodificadas.json): vídeo 185/30 = 6,1667 s; PCM del MP4 6,201145833 s; PCM del MP3 6,086458333 s; duración declarada del contenedor MP4 6,29 s. La cola que no existe en PCM no se presenta como sonido.

[Medidas espectrales](referencia/audio/medidas-espectrales.json): 618 ventanas FFT, energía por bandas, centroide, planitud y correlación estéreo. La mezcla original mide **−14,16 LUFS** y **−1,03 dBTP**. Centroide no equivale a pitch y planitud no equivale a rugosidad psicoacústica. Véanse [criterios y límites](analisis/criterios.md).

## Recreación y revisión

Encargo delegado a **GPT‑6.2 Astra**: [prompt completo](encargo-astra.md) y [brief conservado](analisis/brief-astra.md). Se han reconstruido seis capas distintas: V07 Scripts/glitch, V11 cruces lima, V15 show/arcos, V20 flecha, V26 content y V27 phone/trazos. Las capas RGBA, bases interpoladas, máscaras, renders individuales y composiciones quedan en `recreacion/renders/v1` y `v2`.

[Crítica visual](revision/critica.md) · [Medidas comparadas](revision/metricas-resumen.md) · [Informe de Astra](recreacion/informe.md) · [Procedencia](recreacion/manifiesto.json).

Cinco efectos mejoran en error RGB sobre señal tras la crítica. V07 empeora ligeramente en el agregado: v1 sigue siendo preferida para ese efecto. Los resultados incluyen entrada/salida; V26/V27 se valoran como compuesto cuando coinciden. Ni la medida ni la inspección demuestran igualdad exacta. La tipografía y los transitorios aún admiten ajuste. Las zonas que conservan material original no cuentan como efectos reconstruidos.

- [Diseño aprobado](../../../docs/superpowers/specs/2026-12-02-laboratorio-snapgram-design.md).
- [Plan de ejecución](../../../docs/superpowers/plans/2026-12-02-laboratorio-snapgram.md).
- [Trabajo pendiente](pendientes.md).

## Reproducir la extracción

Desde la raíz del repo, con **Node ≥24**, FFmpeg y FFprobe en PATH. Se prepararon herramientas auxiliares fuera del proyecto en `/tmp/vibe-soci-media-tools`; no se cambió `package.json`.

```bash
npm install --prefix /tmp/vibe-soci-media-tools --no-audit --no-fund ffmpeg-static@5.3.0 ffprobe-static@3.1.0 node@24.23.0
mkdir -p /tmp/vibe-soci-media-tools/bin
ln -sf /tmp/vibe-soci-media-tools/node_modules/ffmpeg-static/ffmpeg /tmp/vibe-soci-media-tools/bin/ffmpeg
ln -sf /tmp/vibe-soci-media-tools/node_modules/ffprobe-static/bin/linux/x64/ffprobe /tmp/vibe-soci-media-tools/bin/ffprobe
ln -sf /tmp/vibe-soci-media-tools/node_modules/node/bin/node /tmp/vibe-soci-media-tools/bin/node
export PATH=/tmp/vibe-soci-media-tools/bin:$PATH
node node_modules/tsx/dist/cli.mjs diseno/reel/laboratorio-snapgram/extraer-referencia.ts
node node_modules/tsx/dist/cli.mjs diseno/reel/laboratorio-snapgram/catalogar.ts
node node_modules/tsx/dist/cli.mjs diseno/reel/laboratorio-snapgram/medir-sonido.ts
node node_modules/tsx/dist/cli.mjs diseno/reel/laboratorio-snapgram/crear-informe.ts
node node_modules/tsx/dist/cli.mjs diseno/reel/laboratorio-snapgram/recreacion/renderizar.ts v2
node node_modules/tsx/dist/cli.mjs diseno/reel/laboratorio-snapgram/muestra-neutral.ts v2
node --import tsx --test diseno/reel/laboratorio-snapgram/contratos.test.ts
node node_modules/typescript/bin/tsc --noEmit -p diseno/reel/laboratorio-snapgram/tsconfig.json
```

`analizar-audio.ts` es una operación remota opcional con el cliente Gemini existente y `.env`; **no es necesaria** para regenerar el catálogo con el análisis conservado. Registra el consumo y guarda su prompt, sin imprimir credenciales. Si se cambia la respuesta perceptiva, la catalogación exige revisar la correspondencia de los seis eventos antes de usarlos.

La extracción y catalogación se han ejecutado dos veces para comprobar que regeneran sus salidas. Solo se reemplazan archivos generados concretos. Los originales de la raíz y los cambios locales previos del usuario se conservan.

## Validación

Los logs se guardan en `revision/`. Los contratos de extracción tienen evidencia de tres pruebas fallando antes de implementar y tres pasando después. El motor de efectos añade validación, determinismo y prueba de raster real al escalar.

`npm run typecheck` y la comprobación específica del laboratorio pasan. La suite general final da 1074 tests: **1055 correctos, 18 fallos previos y uno omitido**. [Comparación con la base](revision/comparacion-tests.json): ningún fallo nuevo; instalar `unzip` fuera del proyecto resolvió uno de los 19 iniciales. Los restantes afectan al soporte de pistas diferidas de FFprobe 4.0.2, a `xfade` con FFmpeg 7.0.2 y a la suite de plan de montaje existente. No se modificaron `src/`, `test/` ni dependencias productivas para ocultarlos.
