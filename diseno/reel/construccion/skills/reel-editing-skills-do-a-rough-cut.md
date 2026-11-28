# reel-editing-skills-do-a-rough-cut
**Procedencia:** repo https://github.com/hash-anmol/reel-editing-skills; commit `e45a9fc0456bd69873c5e346454817a9d1c4bdb4`; ruta `skills/do-a-rough-cut/`. Archivos leídos: `SKILL.md`, `Workflows/RoughCut.md`, `references/ProductionContract.md`, `agents/openai.yaml`, `scripts/build_ordered_concat.py`, `scripts/validate_cut_manifest.py`. Licencia: `LICENSE` (raíz), MIT (sha256 del LICENSE `393758338a35d6cb64936211b0b3b7bf07ff0dba8bbe63882e570b8ceec5c33b`). sha256 de `SKILL.md`: `ed974343354e9547146abe3976bd49f6411e78e7aed77b16eac3694ec15a377f`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Montador (primer corte) y Editor de voz (solo si hay personas hablando en tomas reales). Fase de montaje. Contrato: `TimelineManifest` con orden de segmentos como única fuente de orden; render verificado del MP4.

## 1. Qué decisión o tarea de nuestro flujo mejora
Fija reglas de manifiesto y de verificación del máster, aplicables a cualquier montaje con varios clips. Nuestro montador ya monta brutos Magi, así que las reglas de orden y verificación sirven aunque la fuente no sea grabada.

## 2. Qué contiene de valor
- `SKILL.md` § Non-negotiable invariants: «Treat the ordered edit manifest as the only source of timeline order. Never build an FFmpeg concat list from a filesystem glob.»
- `SKILL.md` § Non-negotiable invariants: «Keep selected audio and video ranges identical, cut immediately between segments…»
- `SKILL.md` § Non-negotiable invariants: «Verify the rendered MP4 itself, not only the HTML/composition preview: probe metadata, decode all video and audio, check first/last frames, and report the real output path and duration.»
- `references/ProductionContract.md` § Timeline contract: «The final timeline is contiguous: the next segment starts exactly where the prior segment ends.» y «Encoded segment duration may differ by a frame; assemble using measured encoded durations».
- `references/ProductionContract.md` § Render contract: un render solo está completo si el primer segmento se ve al principio, la duración coincide, el vídeo y el audio decodifican hasta EOF y se registra el hash.
- `scripts/build_ordered_concat.py` (54 líneas): lee `segments` en orden, falla si hay IDs duplicados o falta un segmento, escribe la lista concat con comillas escapadas. Sin shell.
- `scripts/validate_cut_manifest.py` (72 líneas): valida IDs únicos, rangos positivos, primer y último esperados, y mide cada segmento con `ffprobe` por lista de argumentos (sin shell).

## 3. Qué choca con nuestro sistema
- Otros motores de generación: **choca**. `SKILL.md` § Non-negotiable invariants y `Workflows/RoughCut.md` § 2: transcripción con Sarvam `saaras:v3` (API de pago de otro proveedor). No entra en la matriz de proveedores. Si se quisiera ASR, sería Whisper local.
- MCP: no usa.
- Orquestador o estado propio: escribe `analysis/edit-manifest.json` y `analysis/edit-decisions.md`; debe ser el `TimelineManifest` del expediente.
- Shell: **choca**. `Workflows/RoughCut.md` § 1 indica SSH a un alias del host («verify the named SSH alias»), `nice`, y comandos ffmpeg completos con `-init_hw_device vulkan=vk`. Un modelo no puede escribir esos comandos; van como herramienta F con argumentos validados.
- Horizontal, React o Claude Code: no asume horizontal; el perfil por defecto es 1080×1920 30 fps H.264 (compatible).
- Licencia: MIT, compatible.
- Instrucciones que permiten gastar: el flujo de ASR por API sí. Se excluye.
- Lógica de color: HLG/BT.2020 → BT.709 con libplacebo por Vulkan software; compatible como receta de F, no como texto libre.
- Ojo: `validate_cut_manifest.py` acepta `start`/`end` antes que `sourceStart`/`sourceEnd`, y el cortador de `do-a-fair-cut` hace lo contrario. Si un manifiesto trae ambos, puede validarse un rango y cortarse otro.

## 4. Qué se incorpora y cómo
- **Regla:** el orden del `TimelineManifest` es la única fuente de orden; prohibido construir listas desde globs (C: validación en `TimelineManifest`).
- **Script** `build_ordered_concat.py` reescrito como herramienta C `generarListaOrdenada`, con IDs validados por Zod.
- **Script** `validate_cut_manifest.py` como comprobación C previa al render, con un único par de campos de rango (no ambos).
- **Checklist de render** (encadenamiento, duración medida, primer y último segmento, decodificación completa, hash) como parte de la verificación del Productor.

## 5. Qué se descarta y por qué
- Sarvam y cualquier ASR de pago: fuera de la matriz de proveedores.
- SSH y render remoto: fuera del contrato.
- Comandos ffmpeg escritos en prosa: sustituidos por herramientas F.
- `Workflows/RoughCut.md` como procedimiento seguido por el modelo: el orquestador es código.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles o Torre de Vega, con 3 brutos Magi cortados y reordenados por manifiesto. Métrica: 0 listas generadas desde glob, el validador pasa, duración medida dentro de ±1 fotograma de la suma de segmentos, y decodificación completa sin error. Medición: pendiente.

**Decisión provisional:** parcial — invariantes de manifiesto y dos scripts como herramientas C; descartar ASR de pago, SSH y comandos libres.

## Verificación 28/11/2026
- Leídos completos: `SKILL.md` (sha256 `ed974343…a377f` coincide), `Workflows/RoughCut.md` (160 líneas, en esta verificación), `scripts/build_ordered_concat.py` (54) y `scripts/validate_cut_manifest.py` (72). `references/ProductionContract.md` se comprobó por grep sobre sus secciones «Timeline contract» y «Render contract».
- Citas verificadas: `SKILL.md:23-27` (orden del manifiesto, rangos contiguos, verificación del MP4); `ProductionContract.md:30-31` (contigüidad y duración medida); `RoughCut.md:29` (alias SSH, §1), `:42` (Sarvam, §2), `:115` (no usar glob), `:117` (perfil 1080×1920, 30 fps), `:119` (`nice` y reanudación), `:121` (variante de corte ajustado con d=0.12).
- Corregidas: ninguna cita. Confirmado el aviso de la ficha: `validate_cut_manifest.py` acepta `start`/`end` antes que `sourceStart`/`sourceEnd` (líneas 40-41), y `do-a-fair-cut` corta con el orden contrario; la skill interna exige un solo par de campos de rango.
- Retiradas: ninguna.
- Decisión provisional: sin cambio.
