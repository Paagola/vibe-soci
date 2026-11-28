# video-editor-hcsum
**Procedencia:** repo `hcsum/video-editor`, commit `297cda2` (clon en `vendor/skills/video-editor-hcsum@297cda2/`). No tiene SKILL.md: su instrucción es `AGENTS.md` (520 líneas; `CLAUDE.md` es idéntico en tamaño). Archivos leídos: `AGENTS.md` (líneas 1-60, 233-240, 345-352, 379-384, 410-416), `README.md` (líneas 1-30), `package.json` (campo `license`). Licencia: no hay archivo LICENSE en el repo. `package.json` declara `"license": "ISC"`. SPDX declarado: ISC, sin texto de licencia en el repo. Uso como base de texto no permitido sin confirmación del autor. SHA-256: `AGENTS.md` `f32377101e68f1f27d85425e01207876a45872e47278e58e28658a8ed18c1206`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Montador (reglas de seguridad del expediente, verificación por fotogramas, derivados) y Sonido (medición de loudness). Contrato: `TimelineManifest` versionado y mezcla con LUFS medido.

## 1. Qué decisión o tarea de nuestro flujo mejora
Reglas de oficio para el Montador: no sobrescribir salidas, verificar en fotogramas antes de renderizar, medir las marcas de tiempo del ASR en lugar de fiarse de ellas, y medir el loudness del máster.

## 2. Qué contiene de valor (citas exactas)
- `AGENTS.md` § «Safety rules»: «Never overwrite an existing render.»; «Use versioned filenames such as `rough-cut-v1.mp4`»; «Do not delete uncertain content. Mark it as `review`.»
- `AGENTS.md` § «Editing workflow»: «Do not begin with visual effects before the content edit is approved.»
- `AGENTS.md` § «Verification loop: stills first»: «Rendering video to look at a layout wastes minutes per iteration» (tabla de coste por pregunta).
- `AGENTS.md` § «Never trust ASR timestamps. Measure.»: «Whisper's segment boundaries are approximations, and against silence it invents content.»
- `AGENTS.md` § «Derived timelines: regenerate from source, never edit the output»: los tiempos derivados se regeneran desde la fuente, nunca se editan.
- `AGENTS.md` § «Audio: normalize the render, measure the result»: un máster en «-31.2 LUFS — 17 dB under the -14 LUFS short-form target» pasó sin normalizar.

## 3. Qué choca con nuestro sistema
- **Sin licencia declarada en el repo** (solo ISC en `package.json`): no se puede copiar texto ni código.
- **Instrucciones para un agente con shell libre:** la guía entera supone que el agente ejecuta comandos. Choca con «los modelos no escriben shell libre».
- **Remotion y mlx_whisper (Apple):** dependencias de render y transcripción que no están en la matriz.
- **Documento de proyecto, no skill:** mezcla reglas generales con decisiones de un episodio concreto.

## 4. Qué se incorpora y cómo (solo reglas, reescritas en español, sin copiar)
- Versionado sin sobrescribir: ya cubierto por el expediente versionado; se añade la comprobación de que una salida nunca se reemplaza.
- Verificar en fotogramas antes de renderizar (tabla de coste por pregunta) como regla del Montador. Se usa el render por fotogramas de HyperFrames, no el vídeo completo.
- Medir las marcas de tiempo del ASR contra silencios y eliminar palabras inventadas en silencio (Sonido, junto a la transcripción con Whisper).
- Medir el loudness de la mezcla con `loudnorm` y registrar el valor medido en el expediente (objetivo −14 a −16 LUFS según la matriz).
- Los tiempos derivados se regeneran desde `TimelineManifest`, nunca se editan.

## 5. Qué se descarta y por qué
- El texto del AGENTS.md (sin licencia verificada), las reglas específicas de Remotion y de mlx_whisper, y los ejemplos de episodio.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
Fixture: el reel de prueba de la fase de montaje. Medir: (a) LUFS de la mezcla final frente al objetivo; (b) palabras del ASR situadas en tramos de silencio (objetivo 0 tras la corrección); (c) número de renders necesarios hasta aprobar el layout, con y sin verificación en fotogramas. Medición pendiente.

**Decisión provisional:** parcial — solo reglas (versionado, verificación en fotogramas, medición de ASR y LUFS) reescritas; sin copiar texto ni código.

## Verificación 28/11/2026
- `AGENTS.md` leído completo (520 líneas). `CLAUDE.md` tiene el mismo sha256 (`f3237710…1206`). `README.md` leído completo (44 líneas). No hay fichero LICENSE; `package.json` declara `"license": "ISC"`.
- Citas verificadas: «Never overwrite an existing render.» (`AGENTS.md:14`); «Use versioned filenames such as» (`:15`); «Do not delete uncertain content. Mark it as `review`.» (`:23`); «Do not begin with visual effects before the content edit is approved.» (`:41`); «Rendering video to look at a layout wastes minutes per iteration» (`:235-236`, con salto de línea en el original); «Never trust ASR timestamps. Measure.» (`:345`); «Whisper's segment boundaries are approximations…» (`:347`); «Derived timelines: regenerate from source, never edit the output» (`:379`); «-31.2 LUFS — 17 dB under» (`:414`).
- Corregidas: la cita de versionado se acorta a «Use versioned filenames such as» (sin el listado completo, que va en `:15-19`). Lo demás, sin cambios.
- Retiradas: ninguna.
- Decisión provisional: sin cambio. Sin licencia en el repo, no se copia texto: solo se reescriben reglas.
