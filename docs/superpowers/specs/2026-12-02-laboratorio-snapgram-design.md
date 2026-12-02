# Laboratorio de efectos Snapgram

## Objetivo y alcance

Una única fase experimental: estudiar los dos archivos `snapgram.io_1eieagioyd0k`, conservar evidencia por categoría, recrear por código al menos cinco efectos y revisar la fidelidad comparando con la referencia. El resultado servirá para ampliar más adelante las herramientas del sistema agéntico.

El MP4 contiene 185 fotogramas a 30 fps, 720 × 1280, y cuatro paneles simultáneos. Duración visual: 6,1667 s; contenedor/audio: 6,29 s. El MP3 dura aproximadamente 6,11 s. No asumir sincronía ni que cada golpe musical sea un SFX aislado.

## Enfoques

1. **Código y material base original (recomendado):** extraer personas/fondos como activos, reconstruir gráficos, transiciones y animación con parámetros deterministas. Conserva la composición y permite reutilización.
2. **Regeneración audiovisual:** rehacer también las personas con IA. Aumenta la variación, reduce la correspondencia al fotograma y no ayuda a medir efectos editables.

El usuario aprobó expresamente la opción 1 el 02/12/2026: «Sí, sigue con código y material base del original».

## Entregables

- `diseno/reel/laboratorio-snapgram/README.md`: índice, reproducción, límites y estado.
- `referencia/`: metadatos, SHA256, 185 frames, hojas temporizadas, audio PCM y medidas de sincronía.
- `catalogo.json` y directorios por categorías: intervalo y panel, acción, trayectoria, velocidad, aceleración, textura/rugosidad, color, desenfoque, tipografía, composición, sincronía sonora, calidad y grado de certeza. Evidencia con frame/PTS, clips y hojas.
- Los extractos de sonido se etiquetan como mezclas de referencia; solo se llamarán efectos aislados si se demuestra aislamiento.
- `recreacion/`: implementaciones TypeScript parametrizadas, activos base, renders individuales de ≥5 efectos y composición de duración completa. No se admite devolver el vídeo original como recreación.
- `revision/`: comparación sincronizada, métricas con máscaras/regiones explícitas, críticas por efecto y versiones corregidas.
- `pendientes.md`: restantes efectos y conexión futura al registro de herramientas, sin activar experimentos en producción.

## Restricciones

- TypeScript, Node ≥24; Zod en contratos reutilizables; pruebas con `tsx --test`.
- No MCP Higgsfield; vídeo generativo solo Magi 2; imágenes generativas base solo Nano Banana Pro vía Gemini API. La composición programática usa FFmpeg/Sharp y no es generación de escenas con un modelo.
- Invocaciones externas con ejecutable y argumentos fijos/lista blanca; no shells arbitrarios producidos por modelos.
- Reutilizar extracción, tipografía y medición existentes donde encajen; no duplicar módulos protegidos del estudio.
- No tocar cambios locales del usuario, no publicar ni hacer push.
- Las lecturas de código completo >150 líneas se delegan a agentes de solo lectura y retornan ≤15 líneas.
- El agente implementador será GPT‑6.2 Astra, como pide el usuario. La revisión del coordinador es independiente de su autoevaluación.
- Registrar evidencia real; separar medidas, estimaciones e incógnitas. No prometer igualdad exacta sin demostrarla.
- Ejecutar `npm run typecheck` y `npm test` antes del cierre; comparar fallos con el estado previo del entorno.

## Criterios de aceptación

1. Catálogo navegable por categoría y evento, con referencias a archivos existentes y tiempos dentro del vídeo.
2. Descripciones concretas de dirección, duración, acabado y relación sonido/imagen.
3. ≥5 efectos realmente reconstruidos, parametrizados y renderizados a 30 fps.
4. Vídeo compuesto con comparación original/recreación y valoración honesta de diferencias.
5. Al menos una revisión del coordinador y corrección de los defectos prioritarios detectados, o limitación documentada si falta material recuperable.
6. Registro reproducible de herramientas, versiones, comandos, prompts, pruebas y próximos trabajos.
