# Laboratorio Snapgram Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax for tracking.

**Goal:** Catalogar la referencia, reconstruir ≥5 efectos con GPT‑6.2 Astra y mejorar sus renders mediante comparación independiente.
**Architecture:** Laboratorio autocontenido bajo `diseno/reel/laboratorio-snapgram`, sin activar herramientas experimentales en producción. Reutiliza FFmpeg, Sharp y utilidades del repo. Los activos originales se usan para sujetos; los efectos seleccionados deben ser nuevos renders programáticos.
**Tech Stack:** TypeScript, Node ≥24, Sharp/fontkit, FFmpeg/FFprobe, Zod, `tsx --test`.
**Spec:** `docs/superpowers/specs/2026-12-02-laboratorio-snapgram-design.md` (opción código aprobada).

## Global Constraints

- Una sola fase experimental en esta sesión; registrar ampliaciones futuras.
- No MCP Higgsfield; vídeo generativo exclusivamente Magi 2 API.
- No shells libres generados por modelos; usar `execFile` y argumentos controlados.
- No duplicar módulos protegidos del estudio de posts.
- Node ≥24; no cambiar dependencias productivas para preparar herramientas locales.
- No modificar ni incluir cambios previos del usuario; no publicar/push.
- Lecturas completas de código >150 líneas mediante agentes de solo lectura y resumen ≤15 líneas.
- No llamar aislamiento a una mezcla sonora ni exactitud a una aproximación.
- Ejecutar `npm run typecheck` y `npm test` antes del cierre.

## Review Focus

- Los 185 frames deben corresponder al vídeo, sin muestrear solo segundos enteros.
- MP3 y MP4 pueden estar desfasados: medir correlación y expresar convención/signo.
- Una recreación no puede ser el original con una capa mínima; auditar procedencia y máscaras.
- SSIM sobre fondos comunes puede ocultar un efecto incorrecto: evaluar también ROI y momentos de entrada/salida.
- La tipografía y los bordes de sujetos deben inspeccionarse a resolución nativa; registrar limitaciones recuperables.

### Task 1: Referencia y catálogo

**Files:** `diseno/reel/laboratorio-snapgram/extraer-referencia.ts`, `referencia/**`, `catalogo.json`, `categorias/**`, `analisis/**`.
**Interfaces:** frames `f-0000.png`…`f-0184.png`, índice con frame/PTS; paneles A/B/C/D a 360×640; catálogo con IDs y límites `[desdeFrame,hastaFrame)`.

- [ ] Extraer todos los frames y hojas usando herramientas existentes; confirmar 185 imágenes y dimensiones 720×1280.
- [ ] Extraer PCM de ambas fuentes, medir sincronía y generar onda/espectro; no afirmar SFX aislados.
- [ ] Inspeccionar paneles y transitorios; escribir fichas con movimiento, velocidad, textura, tipografía y confianza.
- [ ] Crear clips, frames, hojas y extractos sonoros por evento; verificar enlaces/intervalos y hashes.

### Task 2: Recreación programática — GPT‑6.2 Astra

**Files:** `recreacion/*.ts`, `recreacion/activos/**`, `recreacion/renders/**`, `recreacion/informe.md`, `recreacion/encargo-astra.md`.
**Interfaces:** consume catálogo y frames; genera cinco o más IDs explícitos con parámetros, previews MP4 y una composición completa 720×1280 a 30 fps/185 frames. Expone ejecución reproducible y manifiesto de procedencia.

- [ ] Guardar prompt exacto y entregar a GPT‑6.2 Astra después del catálogo.
- [ ] Escribir pruebas útiles antes de implementar contratos, límites de tiempo/parámetros y determinismo; verificar fallo real si se añade código reutilizable.
- [ ] Reconstruir ≥5 efectos observados con código, preservando composición y timing. Separar sujetos originales y máscaras de gráficos recreados. No reutilizar regiones originales que contengan el efecto que se pretende medir.
- [ ] Renderizar cada efecto y composición. Guardar procedencia, versiones, parámetros y comandos. Comprobar 185 frames, fps, tamaño y ≥5 efectos.
- [ ] Emitir informe con evidencia de pruebas y limitaciones. No integrar en producción ni hacer commits de archivos del usuario.

### Task 3: Comparación y correcciones

**Files:** `revision/**`, `README.md`, `pendientes.md` y correcciones en Task 2.
**Interfaces:** comparación sincronizada frame-a-frame, métricas por panel/ROI, críticas por ID, versiones v1/v2 conservadas.

- [ ] Revisar código/procedencia con agente independiente de solo lectura; coordinador inspecciona imágenes comparadas y movimiento muestreado densamente.
- [ ] Medir diferencias en timing, geometría, color, bordes, tipografía, blur y sonido sin inflar resultados con fondos compartidos.
- [ ] Enviar crítica concreta a Astra, conservar v1, aplicar correcciones y volver a comparar v2.
- [ ] Crear índice navegable local, backlog de efectos y futuros registros de herramientas.
- [ ] Ejecutar typecheck y suite completa con Node ≥24 y FFmpeg disponibles; guardar logs y distinguir fallos previos de regresiones.

## Ejecución y decisiones

El usuario ya eligió implementación delegada con GPT‑6.2 Astra y aprobó código/material base. El coordinador realiza extracción y revisión; no se solicita de nuevo esa autorización. Cambios del laboratorio se hacen en directorio nuevo en el checkout actual, sin checkout/stash de los archivos locales. No se crean commits ni worktrees para evitar trasladar medios no versionados o mezclar trabajo previo. Esta adaptación conserva el alcance experimental reversible.
