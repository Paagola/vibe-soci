# remotion-render
**Procedencia:** repo `https://github.com/remotion-dev/skills`, commit `a3f4098a2afd0e13f6a6f8c8760e275f75457ea9` (short `a3f4098`), en `vendor/skills/remotion-render@a3f4098/`. Skill en `skills/remotion-render/`.
- Archivos leídos: `skills/remotion-render/SKILL.md` (completo); `skills/remotion-render/opentimeline.md` (completo, ~307 líneas); `skills/remotion-render/transparent-videos.md` (líneas 1-40); `package.json` (raíz, para metadatos); `README.md` (grep de licencia). Listado de `skills/remotion-license/SKILL.md` (remite a la web).
- Licencia del repo: **sin fichero LICENSE** en `remotion-dev/skills` (verificado: no hay archivo `LICENSE*` en el árbol ni `"license"` en `package.json`, que es `"private": true`). El `SKILL.md` remite a `remotion-license`, que remite a `https://www.remotion.dev/docs/license.md`.
- Licencia de Remotion (documentación descargada el 27/11/2026, `https://www.remotion.dev/docs/license/pricing.md`): «Remotion is completely free to use for any individual or small company - no catch. For bigger companies, we charge a license fee.» Licencia gratuita: «For individuals and companies of up to 3 people … unlimited commercial use.» Licencia de empresa: «Remotion for Automators: $0.01 per render … minimum of $100 per month» y «Remotion for Creators: $25 per month per seat». Enterprise desde 500 USD/mes. La página cita `LICENSE.md` del repo `remotion-dev/remotion` (no descargado). Telemetría: `docs/telemetry.md` (no leído). Es licencia source-available propietaria, **no SPDX OSI**.
- sha256: `SKILL.md` `304a35da98a3498ea72b74b500cbff36f3fa449d767a11fa2796b4fe0e24f0b1`; `opentimeline.md` `7789018b51381f0f0ad188937b681fa8b414d71ae9ae6f2fd4f6a4ab51e0f9a6`.
- Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Montador (fase 1 y 7, exportación de `TimelineManifest` a editor externo). Solo como referencia de formato. Contrato: fichero `.otio` con medios localizados junto al fichero, o exportación marcada como incompleta.

## 1. Qué decisión o tarea de nuestro flujo mejora
- Diseño del `TimelineManifest` exportable a DaVinci Resolve o Premiere (OpenTimelineIO). Responde a la matriz §4.1: «Remotion sujeto a su licencia, así que solo se toma como referencia de formato».
- Regla de exportación: cada elemento visible o audible debe tener un único dueño (clip nativo, derivado o render de respaldo), y la exportación se declara incompleta si no se puede.

## 2. Qué contiene de valor
- `opentimeline.md` § «Step 2»: «Every time value is a `RationalTime` with `rate` set to the composition `fps` and `value` set to a frame count.» Tiempo en fotogramas, no en segundos.
- `opentimeline.md` § «Step 2»: «The position on the timeline is **not** stored on the clip. Children of a track are laid end to end, so insert a `Gap.1` before a clip that does not start where the previous one ended.»
- `opentimeline.md` § «Step 4»: «Every media file referenced by an included OTIO clip must be a regular local file in the same directory as the `.otio` file.» y «Set every `ExternalReference.target_url` to `pathToFileURL(finalAbsolutePath).href` … Do not build a `file://` URL by concatenating strings».
- `opentimeline.md` § «Step 3»: «Remotion numeric `volume` values are linear amplitude scalars, not decibels. If a processor requires decibels, convert with `20 * log10(volume)` and treat `0` as silence.»
- `opentimeline.md` § «Step 3»: «Probe every derivative or stem and set its `available_range` from the processed file … Keep the clip's `source_range` duration equal to the intended active interval and fail if the processed file does not cover it.»
- `opentimeline.md` § «Do not»: «Do not silently omit visible or audible output because OTIO cannot represent it natively … or stop with an incomplete export.»
- `opentimeline.md` § «Step 3»: «Remotion's `--codec=wav` renderer currently emits 16-bit PCM. Do not convert that output to 32-bit float … and claim recovered precision.» Regla de honestidad sobre bits.
- `transparent-videos.md`: ProRes 4444 con `yuva444p10le` para capas con alfa; útil como formato de superposición si se usa FFmpeg.

## 3. Qué choca con nuestro sistema
- **Licencia:** Remotion no es libre ni OSI. Gratis solo para hasta 3 personas. Para SOCIETY, empresa con más de 3 personas, exigiría licencia de pago (Creators 25 USD/mes por puesto, o Automators 0,01 USD por render). Además el `SKILL.md` § «License key» pide pasar la clave `--license-key` en cada render y `--is-production=false` para pruebas. **Remotion queda fuera de la ruta comercial hasta confirmar licencia.**
- **Motor de render:** `npx remotion render` y `bunx remotion render`, con Chromium propio. Choca con HyperFrames y el compositor propio; y con «Prohibido inventar shells libres desde modelos».
- **Telemetría:** el render reporta uso a Remotion (`docs/telemetry.md`). Choca con nuestro registro de gasto propio.
- **React:** los componentes son JSX/React. Choca con el stack TypeScript de render sin React salvo HyperFrames (que es HTML+GSAP).
- **Horizontal:** los ejemplos usan `Composition` con `width`/`height` genéricos; no es un problema en sí.
- **Descargas en el paso de exportación:** «Download remote HTTP or HTTPS sources into the output directory» y `bunx remotion ffprobe`. Descargas y shell fuera de nuestro Productor.
- **Mezcla con Gemini / Magi:** no hay conflicto; la skill no genera vídeo ni imágenes.

## 4. Qué se incorpora y cómo
- **Solo formato, sin Remotion:** reglas de tiempo en fotogramas con `rate` y `value`; `Gap` antes de cada clip que no empiece donde terminó el anterior; capas superpuestas en pistas separadas.
- **Regla de localización:** todos los medios del `.otio` en la misma carpeta, nombrados de forma determinista, con `file:` URL construida con `pathToFileURL` (en TypeScript, `url.pathToFileURL`). Verificación de que cada `source_range` cabe en `available_range` medido con ffprobe.
- **Regla de volumen:** ganancia lineal, convertir a dB solo si hace falta; silencio = 0.
- **Regla de auditoría:** cada contribución visible o audible tiene exactamente un dueño; si no, la exportación es incompleta (estado `incompleta`, no `ok`).
- **Función C** `exportarOtio(manifest)` que escribe JSON `Timeline.1` a partir del `TimelineManifest`, sin depender de Remotion ni de su CLI.

## 5. Qué se descarta y por qué
- Todo el código de Remotion (React, CLI, Chromium, `@remotion/*`) y sus comandos: licencia no confirmada y choca con la matriz.
- Las recetas de mapas (`remotion-maps`, Mapbox, MapLibre, Cesium), subtítulos (`remotion-captions`), `remotion-interactivity`, `remotion-markup`: fuera de alcance.
- El flujo de `bunx` para WAV de 16 bits: el sistema no usará Remotion para audio.

## 6. Cómo se comprobará que aporta
- Fixture: piloto de cócteles, exportado a `.otio` desde su `TimelineManifest`.
- Métrica: el `.otio` se lee de vuelta con OpenTimelineIO (si está disponible) y cada `target_url` apunta a un fichero existente, no vacío y en la misma carpeta; la duración total coincide con el máster ±1 fotograma; ningún elemento visible queda sin dueño.
- Medición: pendiente. Antes de usar cualquier código de Remotion, confirmar la licencia en la fuente oficial y por escrito.

**Decisión provisional:** parcial — solo formato OTIO y reglas de exportación como referencia; sin Remotion, sin su CLI y sin su código (licencia de pago por confirmar).

## Verificación 28/11/2026
- Leído completo en esta verificación: `transparent-videos.md` (106; antes se leían solo 1-40). `skills/remotion-render/SKILL.md` (84 líneas; sha256 `304a35da…24f0b1` coincide) y `opentimeline.md` (307) se comprobaron por citas con grep, sin releer cada línea.
- Citas verificadas: `opentimeline.md` «Step 2» (`:52`, RationalTime; `:62`, `Gap.1`); «Step 3» (`:70` volumen lineal; `:83` WAV de 16 bits; `:85` `available_range`); «Step 4» (`:109` medios junto al `.otio`; `:120` `pathToFileURL`); «Step 5» y «Do not» (`:302`, exportación incompleta); `transparent-videos.md:19,29` (`yuva444p10le`, ProRes 4444).
- Licencia: `SKILL.md:39-50` (licencia de Remotion, `--license-key`, `--is-production=false`); `SKILL.md:50` (telemetría). El repo no tiene LICENSE.
- Corregidas: la nota «transparent-videos.md (líneas 1-40)» queda sustituida por lectura completa.
- Retiradas: ninguna.
- Decisión provisional: sin cambio. Esta ficha solo se verifica; no se reescribe.
