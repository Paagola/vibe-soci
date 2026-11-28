# reverse-any-video
**Procedencia:** repo https://github.com/heygen-com/hyperframes · commit 3e77cf29e0159d313508c1a77b825de593cf8aec (`3e77cf2`, 2026-11-27) · ruta `skills/reverse-any-video/` · carpeta local `vendor/skills/hyperframes@3e77cf2/` · archivos leídos (íntegros, por el investigador): `skills/reverse-any-video/SKILL.md`, `references/start.md`, `references/people.md`, `references/animated.md`, `references/match.md` (la skill tiene 5 ficheros, sin scripts) · licencia: `LICENSE` de la raíz del repo (Apache License 2.0, SPDX `Apache-2.0`; no hay NOTICE en la raíz) · sha256 SKILL.md: `9038cadd1a7b4090f990588498106ca9eb3ca9424df93eb3f9e414d2dae5c0d7` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Analista de referencias (fase de análisis de la referencia, antes del guion). Contrato: `AnalisisDeReferencia` con una fila por tramo y banda, tres fotogramas por fila, y campos «qué se ve», «qué hace el sujeto», «qué hace el texto». Secundariamente, Crítico de fidelidad (comparación por tramo, fase de revisión del máster).

## 1. Qué decisión o tarea de nuestro flujo mejora
Mejora la decisión de **cómo se mira la referencia**: en qué fotogramas se apoya cada tramo, cómo se detectan cortes que el umbral de escena no ve, y cómo se lee un texto desde su aparición hasta su salida. Es exactamente el fallo del piloto de cócteles (tramos 2 y 3 deducidos sin fotogramas).

## 2. Qué contiene de valor
- `SKILL.md` § «The original decides the frame», punto 2: «`npx hyperframes measure cuts <video>`: every cut with its frame, including jump cuts and punch-ins inside one take, which ffmpeg's scene score misses.» Relevante: nuestro detector usa umbral 0,28 y no ve cortes de plano dentro de una toma.
- `SKILL.md` § «The original decides the frame», punto 4: «Read consecutive frames wherever something changes: each cut, entrance, exit and transition, a few frames either side» y «Sheets a second or a quarter apart miss 1–3-frame timing, which way things enter and leave, blurs and dissolves at cuts, and one-frame flashes.» Es la regla que habría obligado a mirar los tramos 2 y 3.
- `SKILL.md` § «Check once, at the end», punto 1: «check a few moments without rendering» (comparación puntual con el original).
- `references/match.md` § «Every large word, through its life»: «Look at a strip of consecutive frames over its box from the frame it appears to the frame it leaves (`measure frames --range a,b --roi <its box> --max 16`).» Pide tira de fotogramas por caja, no una hoja de un segundo.
- `references/match.md` § «Timing»: «Graphics change on exact frames.» y, para subtítulos, tomar primer y último fotograma «from the caption band's pixels, every frame».
- `references/match.md` § «Recipes a seeked timeline reproduces»: recetas concretas (texto con relleno que barre con `clip-path: inset`, texto de vidrio con `feTurbulence` baseFrequency ~0,02 y semilla fija, `feGaussianBlur` direccional «0 0» a «24 0», estela con 2–4 clones de opacidad 0,5/0,3/0,15, flash de fotogramas medidos). Son candidatas a entradas de `CatalogoDeEfectos` con parámetros.
- `SKILL.md` § «Every layer»: «Never play the original's whole frame»; los sub-activos se recortan del original en su caja.

**Qué obliga a mirar cada tramo (lo que pidió la tarea):**
- Tramo 2 (cambio de plano o de fondo): § «The original decides the frame», punto 4 (fotogramas a ambos lados de cada corte) y punto 2 (cortes de toma), más match.md § «Timing» (caja y transición del corte).
- Tramo 3 (texto que entra, cambia y sale): match.md § «Every large word, through its life» (tira de fotogramas de la caja desde la aparición a la salida, con `--max 16`) y § «Size, type and position» (medir la tinta, no a ojo).
- Ambos: `SKILL.md` § «Check once», punto 2 (comparar el máster con la referencia y listar cortes que faltan o sobran), que es la base de nuestro Crítico de fidelidad por tramo.

## 3. Qué choca con nuestro sistema
- **Motor de generación ajeno:** `people.md` (entero) re-rueda a cada persona con HeyGen («re-shot with HeyGen»; «`npx hyperframes media-use generate --type video`»). Nuestra regla es Magi 2 para vídeo. Choque directo.
- **Generación en animados:** `animated.md` § «The recipe for a generated shot» usa `media-use generate --type video` y una imagen de placa editada con otro motor. Choque.
- **Pago y cuenta:** `SKILL.md` línea 14: «Reverse is a HyperFrames Pro feature»; `references/start.md` § «Signed in on Free» y § «Out of credits mid-run» (facturación por `npx hyperframes billing`); § «Not signed in yet» («Never sign in with an API key to get past Pro»).
- **CLI y orquestador propio:** toda la receta es `npx hyperframes reverse start`, `measure cuts`, `measure frames`, `diff`, `init`, `cloud render`. Nuestro sistema no admite una CLI externa que ejecute comandos; hay que reescribir cada medida como herramienta C/F con argumentos validados.
- **Nube de pago:** `SKILL.md` § «Check once» punto 2 usa `npx hyperframes cloud render`, que consume créditos. Solo se puede usar local.
- **Telemetría:** `SKILL.md` línea 8: «run `npx hyperframes events --skill=reverse-any-video` once»; `start.md` línea 9 y § «Handing it over» (`skill_completed`). Hay que descartarla.
- **Un agente solo:** `SKILL.md` § «Check once», final: «Work alone: one agent holding the whole film beats subagents that each re-watch it.» Choca con nuestro diseño de análisis por tramo con subagentes. Hay que decidir si se mantiene el tramo como unidad de trabajo (lo exige el piloto) o si se sigue esta recomendación.
- **Formato:** la skill no fija formato por defecto. La composición raíz toma el tamaño exacto del original (`SKILL.md`:18) y admite 16:9, 9:16 o 1:1 para render en la nube (`SKILL.md`:36). No es un choque con 1080×1920, pero tampoco hay que dar por hecho el formato horizontal. (Corregido el 28/11/2026: la versión anterior decía «16:9 por defecto», que el texto no sostiene.)
- **Licencia:** Apache-2.0, comercial. No es bloqueante. Hay que conservar atribución si se copia texto; aquí solo se reescriben reglas.
- **Shell:** la skill pide ejecutar comandos `npx` de forma directa. Excluido para modelos.

## 4. Qué se incorpora y cómo
- **Regla R1 (cortes):** detector de cortes de toma además del de escena, con umbral por cambio de histograma o diferencia de fotogramas consecutivos, en una herramienta C con argumentos validados (ffprobe + ffmpeg). Se incorpora la idea, no el comando.
- **Regla R2 (fotogramas por tramo):** cada tramo y banda necesita fotogramas a ambos lados de cada corte, de entrada y de salida de cada elemento. Se incorpora como requisito del `AnalisisDeReferencia` (tira de fotogramas por caja, hasta 16, cuando hay texto grande). Herramienta C de hojas de fotogramas (`F`).
- **Regla R3 (tiempos en fotogramas):** los tiempos se escriben como fotograma ÷ fps redondeado hacia abajo (`start.md` no lo dice; está en `SKILL.md` punto 2: «frame 83 at 30 fps is `2.766666`»). Se incorpora en el validador de tiempos del `TimelineManifest`.
- **Regla R4 (texto por su tinta):** medir la caja de tinta y ajustar tamaño, luego interletrado (`match.md` § «Size, type and position»). Se alinea con `medirTexto` ya previsto en el analista.
- **Recetas de efectos** (`match.md` § «Recipes…»): glass, relleno barrido, degradado en texto, desenfoque direccional, estela, flash por fotogramas medidos. Se incorporan como parámetros del `CatalogoDeEfectos` (lista blanca + Zod), no como código de la skill.

## 5. Qué se descarta y por qué
- `people.md` completo (HeyGen): choca con Magi 2 y con la regla de generación solo por API. Sustituido por el tratamiento de máscara del Productor, si hace falta.
- `animated.md` completo: sus pasos de generación usan otro motor. Se descarta el procedimiento; queda la advertencia de que una escena pintada necesita capas y no un único fotograma.
- Comandos `npx hyperframes` (`reverse start`, `measure`, `diff`, `init`, `cloud render`) y sus dependencias de cuenta, facturación y telemetría.
- La regla «un solo agente» como norma general: no se incorpora por contradecir el diseño de tramos; se decide en el contrato.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (tramos 2 y 3 del pin; el analista falló sin mirar sus fotogramas). Métrica: (a) cada fila de `AnalisisDeReferencia` de tramo 2 y 3 tiene tres fotogramas válidos y sus campos «qué hace el texto» y «qué hace el sujeto» están respaldados por un fotograma; (b) número de cortes de toma detectados frente a los del `measure cuts` de referencia (manual, una vez); (c) coste en tokens y tiempo del análisis con y sin la regla R1+R2. Activación solo si (a) mejora sin empeorar el coste de forma injustificada. Medición: pendiente.

**Decisión provisional:** parcial — reglas de fotogramas por tramo y detección de cortes de toma; sin HeyGen, CLI ni cuenta.

## Verificación 28/11/2026

- **Archivos leídos completos (vendor/skills/hyperframes@3e77cf2/skills/reverse-any-video/):** `SKILL.md` (39 líneas), `references/start.md` (91), `references/people.md` (25), `references/animated.md` (33), `references/match.md` (39). Sin scripts ni otros ficheros en la skill. SHA-256 de `SKILL.md` recalculado: coincide con el de la cabecera.
- **Citas verificadas con `grep -F` (30):** `SKILL.md`:8, :14, :18, :19, :21, :29, :35, :36, :39; `references/match.md`:7, :8, :24, :26, :28–39 (recetas: `clip-path: inset(0 100% 0 0)`, `feTurbulence`, `stdDeviation="0 0"`, `"24 0"`, clones 0,5/0,3/0,15); `references/people.md`:3 («re-shot with HeyGen»), :12 (`media-use generate --type video`); `references/animated.md`:15 (sección «The recipe for a generated shot»); `references/start.md`:9, :44, secciones «Signed in on Free», «Out of credits mid-run», «Handing it over».
- **Citas corregidas:** ninguna cita textual fue alterada. Se corrigió una afirmación de la ficha que el texto no sostiene: «16:9 por defecto» (ver sección 3, «Formato»).
- **Citas retiradas:** ninguna.
- **Decisión provisional:** no cambia (parcial). El cambio de formato no altera la reescritura de reglas de fotogramas y cortes.
