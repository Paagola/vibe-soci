# reel-editing-skills-instagram-reel-editor
**Procedencia:** repo https://github.com/hash-anmol/reel-editing-skills; commit `e45a9fc0456bd69873c5e346454817a9d1c4bdb4`; ruta `skills/instagram-reel-editor/`. Archivos leídos: `SKILL.md`, `references/style-system.md`, `references/qa-and-delivery.md`, `references/music-and-sound.md`, `references/motion-graphics.md`, `references/full-screen-b-roll.md`, `references/a-roll-plus-caption.md`, `references/a-roll-plus-media-minimal-overlay.md`, `references/white-editorial-canvas-with-captions.md`, `examples/builder-culture-reel.md`, `examples/reintroduction-reference.md`, `agents/openai.yaml`. Licencia: `LICENSE` (raíz), MIT (sha256 del LICENSE `393758338a35d6cb64936211b0b3b7bf07ff0dba8bbe63882e570b8ceec5c33b`). sha256 de `SKILL.md`: `eab128f3fba938fafa1b8ba0d417b14dcaed5c34a32ac2ec2c33403d5c7fa744`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Montador (implementación y verificación en HyperFrames) y Motion designer (modos de gráfico y B-roll). Fase de montaje y de entrega. Contrato: QA de entrega (lectura del artefacto con ffprobe, decodificación completa, fotogramas antes y después de cada corte, hash).

## 1. Qué decisión o tarea de nuestro flujo mejora
Fija la lista de comprobaciones antes de declarar un máster entregable y reglas de audio y de B-roll que el montador necesita. Hoy esas comprobaciones están en la matriz de forma general, no como lista.

## 2. Qué contiene de valor
- `references/qa-and-delivery.md` § Before the full render: «Extract frames immediately before and after every hard cut, especially where one video replaces another.»
- `references/qa-and-delivery.md` § Final artifact: «Run a complete `ffmpeg -v error -f null -` decode and require an empty error log.»
- `references/qa-and-delivery.md` § Delivery record: «final file hash and, when copied, a hash comparison between master and download.»
- `references/qa-and-delivery.md` (final): «A technically valid file with an unresolved rights, factual, or editorial problem is not a finished delivery.»
- `references/music-and-sound.md` § Bed construction: «do not loop the same phrase for the full Reel.»
- `references/music-and-sound.md` § Dialogue and effects: «Mute external B-roll audio unless its natural sound is part of the brief.»
- `references/full-screen-b-roll.md`: «Consecutive B-roll clips must meet exactly on the timeline and use hard cuts by default.» y «Use a poster or first-frame readiness fallback so the boundary never flashes A-roll, black, or an unready video frame.»
- `references/motion-graphics.md`: «Separate sourced facts from visual claims. If a statistic lacks reliable support, flag it in the brief and do not add a fake citation.»
- `SKILL.md` § Inputs and gates: «If a material brief or asset decision is missing, stop at that gate and ask for it rather than silently guessing.»

## 3. Qué choca con nuestro sistema
- Otros motores de generación, MCP: no aplica.
- Orquestador o estado propio: lee `BRIEF.md`, `ASSET_MANIFEST.md`, `asset-decisions.json` (ficheros paralelos al expediente).
- Estilo: `references/style-system.md` § Base tokens fija `#f6f3ed`, `#171513`, `#ff5a00`, tipografía limpia y estética de «editorial canvas». **Choca con la marca de SOCIETY**; no se adopta.
- Horizontal, React o Claude Code: no. Formato 9:16 por defecto (compatible).
- Shell: los comandos de QA aparecen como texto (`ffmpeg -v error -f null -`). Deben llamarse como herramienta F con argumentos validados.
- Licencia: MIT, compatible.
- `SKILL.md` § Verification: «Report the render path, download path, and SHA-256 identity only after read-back.» Compatible con la huella del Productor.
- Los ejemplos (`builder-culture-reel.md`, `reintroduction-reference.md`) son de otro cliente. Son principios, no recursos.

## 4. Qué se incorpora y cómo
- **Checklist de entrega** (regla de QA): fotogramas antes y después de cada corte duro; decodificación completa sin error; `ffprobe` con duración, dimensiones, fps, códecs, tasa de muestreo, canales y color; hash y comparación con la copia. Implementado como herramienta C `comprobarEntrega` del Productor.
- **Regla de B-roll:** cortes duros contiguos y póster o primer fotograma listo, sin destellos del locutor (regla del montador).
- **Regla de audio:** no repetir un gancho corto durante toda la pieza; silenciar el audio de B-roll externo salvo que el brief lo pida.
- **Regla de hechos:** separar datos verificados de afirmaciones visuales; no añadir citas falsas (regla de `Motion designer`).

## 5. Qué se descarta y por qué
- `style-system.md` (tokens, paleta y tipografía): marca ajena.
- Estética «white editorial canvas» como modo por defecto: el modo visual lo fija el brief de SOCIETY.
- Ejemplos de reel: no se reutilizan.

## 6. Cómo se comprobará que aporta
Fixture: Torre de Vega (entrega final). Métrica: porcentaje de comprobaciones de entrega ejecutadas antes de declarar el máster (objetivo 100%) y número de cortes duros revisados por fotograma (objetivo: todos). Con y sin skill.
Medición: pendiente.

**Decisión provisional:** parcial — checklist de entrega y reglas de audio y B-roll; descartar tokens y estética de otra marca.

## Verificación 28/11/2026
- Leídos: `SKILL.md` (sha256 `eab128f3…fa744` coincide) y las referencias `qa-and-delivery.md`, `music-and-sound.md`, `full-screen-b-roll.md`, `motion-graphics.md`, `style-system.md` y `examples/*.md` (comprobados por grep sobre los fragmentos citados).
- Citas verificadas: `references/qa-and-delivery.md:9,15,25,27`; `music-and-sound.md:8,19`; `full-screen-b-roll.md:7,9`; `motion-graphics.md:10`; `SKILL.md:12` (gates) y `:49` (verificación y SHA-256 tras read-back); `style-system.md:8-10` (tokens `#f6f3ed`, `#171513`, `#ff5a00`).
- Corregidas: ninguna. Retiradas: ninguna.
- Decisión provisional: sin cambio.
