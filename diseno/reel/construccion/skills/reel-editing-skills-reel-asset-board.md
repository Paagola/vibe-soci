# reel-editing-skills-reel-asset-board
**Procedencia:** repo https://github.com/hash-anmol/reel-editing-skills; commit `e45a9fc0456bd69873c5e346454817a9d1c4bdb4`; ruta `skills/reel-asset-board/`. Archivos leídos: `SKILL.md`, `references/asset-manifest-schema.md`, `references/review-board-spec.md`, `agents/openai.yaml`, `scripts/build_asset_board.py`. Licencia: `LICENSE` (raíz), MIT (sha256 del LICENSE `393758338a35d6cb64936211b0b3b7bf07ff0dba8bbe63882e570b8ceec5c33b`). sha256 de `SKILL.md`: `d01ccc5afce1723b8818790d6a54722050e63197ee050e202b7e18675bf97030`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Productor (código) para el gate de activos aprobados; el Documentalista aporta la procedencia de lo que entra. Fase: recopilación de activos antes de montar. Contrato: fila de manifiesto por activo con procedencia, licencia, SHA-256 y decisión (`recomendado | alterno | aprobado | rechazado | bloqueado`).

## 1. Qué decisión o tarea de nuestro flujo mejora
Cierra el hueco de procedencia y licencia de los activos externos (B-roll, música, SFX, capturas del local) y hace que ninguna recomendación pase a «aprobada» sin decisión humana.

## 2. Qué contiene de valor
- `SKILL.md` § Collection order: «1. User-supplied files… 4. Generic fallback media only when labelled as a fallback and approved.» (verificada: `vendor/skills/reel-editing-skills@e45a9fc/skills/reel-asset-board/SKILL.md:12` y `:15`)
- `SKILL.md` § Collection order: «For every external item, verify the target identity and record the source URL, owner/creator, retrieval date, licence or usage caveat, attribution, dimensions, duration, codec, selected in/out range, and SHA-256.» (verificada: `SKILL.md:17`)
- `SKILL.md` § Review board: «the board is a gate, not decoration.» (verificada: `SKILL.md:21`)
- `SKILL.md` § Music and rights: «Record licence evidence for royalty-free tracks and flag anything that is merely technically downloadable but not cleared for publication.» (verificada: `SKILL.md:27`)
- `SKILL.md` § Music and rights, última línea (la ficha decía «§ final»; corregido): «Stop and report blocked, watermarked, ambiguous, misleading, or low-quality sources. Do not replace them quietly.» (verificada: `SKILL.md:29`)
- `references/asset-manifest-schema.md` (última línea): «Do not write “royalty-free” without evidence. A successful download is not a licence grant.» (verificada: `references/asset-manifest-schema.md:19`)
- `references/review-board-spec.md` § Decision file: «The editor must refuse to treat an unreviewed recommendation as an approval.» (verificada: `references/review-board-spec.md:29`)
- `scripts/build_asset_board.py`: stdlib pura (solo `argparse`, `html`, `json`, `pathlib`), sin red ni shell; escapa el HTML con `html.escape` (`scripts/build_asset_board.py:18`); `decision` por defecto `unreviewed` (`scripts/build_asset_board.py:38`).

## 3. Qué choca con nuestro sistema
- Otros motores de generación, MCP: no aplica.
- Orquestador o estado propio: **choca** en lo accesorio. Guarda decisiones en `localStorage` y las exporta a `asset-decisions.json` (`SKILL.md:21`; `references/review-board-spec.md:13`). Debe ir al expediente y a la comanda del Productor (`src/aplicacion/productor`), que ya tiene bitácora y huella de revisión.
- Horizontal, React o Claude Code: no. Es HTML estático.
- Licencia: MIT, compatible.
- Shell o gasto: el script no ejecuta shell. Lo pensado para «descargar» (`download originals`, `SKILL.md:17`) lo haría un modelo; en nuestro sistema la descarga va en código con URL validada.
- Lógica de mezcla de duplicados: la skill pide «Download originals without overwriting user files». Compatible.

## 4. Qué se incorpora y cómo
- **Regla de procedencia** por activo (campos del manifiesto) como validación Zod en el almacén de activos del expediente.
- **Regla de gate:** una recomendación sin decisión humana no es aprobación. El Productor rechaza el paso a generación o montaje si hay activos externos `unreviewed`.
- **Orden de fuentes** (usuario, primera parte, stock con licencia, relleno etiquetado) como prioridad de `Documentalista`.
- **Script** `build_asset_board.py`: solo si el Productor no tiene ya una vista de revisión. Si se adopta, se reescribe como herramienta C con argumentos validados. No se copia el HTML tal cual.

## 5. Qué se descarta y por qué
- `localStorage` y `asset-decisions.json` como fuente de verdad: el expediente es la única fuente.
- El HTML estático como gate aparte: duplica la parada del Productor. Solo se conserva si hace falta revisar en el navegador.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (activos de la referencia y música). Métrica: número de activos externos sin procedencia completa (objetivo 0) y número de activos usados sin decisión `aprobado` (objetivo 0). Medición: pendiente.

**Decisión provisional:** incorporar — campos de procedencia y regla de gate; el script solo si hace falta vista propia.

## Verificación 28/11/2026
- Archivos leídos completos (no por resumen): `SKILL.md` (29 líneas), `references/asset-manifest-schema.md` (19), `references/review-board-spec.md` (29), `scripts/build_asset_board.py` (124, leído entero), `agents/openai.yaml` (cabecera; sin citas).
- Citas: 7 verificadas con `grep -n -F`, 0 corregidas en texto, 0 retiradas. Una referencia de ubicación corregida: «§ final» pasa a «§ Music and rights, última línea».
- Afirmaciones sobre el script: verificadas (stdlib, `html.escape`, `unreviewed` por defecto, sin shell).
- SHA-256 de `SKILL.md` y `LICENSE` recalculados: coinciden.
- Decisión provisional: **no cambia** (incorporar).
