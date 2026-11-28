# reel-editing-skills-create-reel-editing-brief
**Procedencia:** repo https://github.com/hash-anmol/reel-editing-skills; commit `e45a9fc0456bd69873c5e346454817a9d1c4bdb4` (fecha de commit 2026-09-29); ruta `skills/create-reel-editing-brief/`. Archivos leídos: `SKILL.md`, `references/brief-schema.md`, `agents/openai.yaml`. Licencia: `LICENSE` (raíz), MIT (sha256 del LICENSE `393758338a35d6cb64936211b0b3b7bf07ff0dba8bbe63882e570b8ceec5c33b`). sha256 de `SKILL.md`: `85dfc8caf436a76f083b75a5395d67386b381512efd2781bb48a7730fa7d1795`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Estratega/guionista (Hydrogen; Neon elige el concepto). Fase de guion y plan, antes de recopilar activos. Contrato: escaleta por beat (`Tres conceptos de mecanismo distinto, con gancho, prueba, fuente y escaleta`) que alimenta el `TimelineManifest` y los `ShotContract[]`.

## 1. Qué decisión o tarea de nuestro flujo mejora
La matriz de la sección 4 pide al estratega una «escaleta», pero no fija campos mínimos por beat. Esta skill fija un contrato verificable: modo visual, visibilidad del locutor, fuente de la prueba, reglas de recorte, tratamiento de texto, audio, transición y estado de licencia. Eso permite validar la escaleta en código antes de gastar.

## 2. Qué contiene de valor
- `SKILL.md` § Visual modes: «Use the canonical mode names exactly so the editor can route them» y los cinco modos (`A-roll + caption`, `A-roll + media minimal overlay`, `Full-screen B-roll`, `White editorial canvas with captions`, `Motion graphics`).
- `SKILL.md` § Visual modes: «Motion graphics are deliberately separate from the white editorial caption canvas. A map, logo sequence, counter, or diagram must never be hidden inside the caption-only mode.»
- `SKILL.md` § Required brief: «The edit map must state the visual mode, A-roll visibility, media target, crop rule, caption treatment, motion, audio treatment, transition, and asset/licensing status for every beat.»
- `SKILL.md` § Inputs and inspection: «Distinguish spoken copy, authored on-screen copy, facts to verify, and licensing notes.»
- `references/brief-schema.md` § `SCRIPT_EDIT_MAP.md`: plantilla por beat (Beat / global time range, Spoken line, Intent, Visual mode, A-roll visibility, Media target and required proof, Crop / aspect / full-visibility rule, Caption or authored text, Motion, Audio/SFX, Transition, Asset status/source/licence note, Open question or approval).
- `SKILL.md` § Approval and revisions: «On every revision, update the canonical rule and append the superseded rule to `DECISIONS_LOG.md`; never leave contradictory instructions».
- `references/brief-schema.md` § Revision log: `date`, `feedback`, `changed rule`, `superseded rule`, `affected beats`, `approval status`.

## 3. Qué choca con nuestro sistema
- Otros motores de generación: no aplica (no genera nada).
- MCP: no usa.
- Orquestador o estado propio: **choca**. Escribe `BRIEF.md`, `SCRIPT_EDIT_MAP.md`, `STYLE_TOKENS.json` y `DECISIONS_LOG.md` como ficheros paralelos. Debe traducirse a campos del expediente versionado (principio 2), no copiarse como Markdown.
- Horizontal, React o Claude Code: no asume ninguno. El formato 9:16 viene por defecto en `instagram-reel-editor`.
- Licencia: MIT, compatible. Si se reescribe, conservar el aviso de copyright en la procedencia.
- Instrucciones de shell o gasto: no las da. Sí exige «Do not collect assets or mutate the edit until material decisions are approved», que encaja con la parada humana.
- Tokens de estilo (`STYLE_TOKENS.json`): ejemplos de otra marca, no de SOCIETY.

## 4. Qué se incorpora y cómo
- **Regla:** ningún beat sin uno de los cinco modos canónicos, visibilidad del locutor, fuente de la prueba y estado de licencia. Se implementa como validación Zod de la escaleta (función de código, herramienta C) dentro de `DecisionDelDirector` o del plan del `TimelineManifest`.
- **Regla:** «motion graphics» separado del lienzo editorial con texto. Enum del contrato de plano.
- **Estados de decisión:** reutilizar `confirmed | inferred | candidate | unresolved` de `do-a-rough-cut` y no inventar otros.
- **Revisiones:** el campo `revisiones` del expediente guarda la regla nueva y la anterior que sustituye (`changed rule` / `superseded rule`).

## 5. Qué se descarta y por qué
- `BRIEF.md`, `DECISIONS_LOG.md` y `STYLE_TOKENS.json` como ficheros: duplican el expediente.
- Tokens de color y tipo del ejemplo (`#f6f3ed`, `#171513`, `#ff5a00`, serif itálica): de otra marca. Los tokens de SOCIETY salen de `src/dominio/marca`.
- El bloque de aprobación en Markdown: lo sustituye la parada humana del Productor.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (un tramo) y Torre de Vega. Métrica: porcentaje de beats con los campos completos (objetivo 100%) y número de desviaciones de la referencia sin motivo anotado (objetivo 0). Con y sin skill, mismo modelo y mismas entradas.
Medición: pendiente.

**Decisión provisional:** parcial — incorporar modos canónicos y campos por beat; descartar ficheros Markdown paralelos y tokens ajenos.

## Verificación 28/11/2026
- Leídos completos (copia `vendor/skills/reel-editing-skills@e45a9fc/`): `skills/create-reel-editing-brief/SKILL.md`, `references/brief-schema.md`, `agents/openai.yaml`, `LICENSE` (MIT, Anmol Malik 2026).
- Citas: 8 verificadas con `grep -n -F` (`SKILL.md:12, :23, :27, :35, :39`; `references/brief-schema.md:20, :46, :47`). 
- Corregida: «do not collect assets…» pasa a la forma literal `Do not collect assets or mutate the edit until material decisions are approved` (`SKILL.md:39`; mayúscula inicial).
- Corregidos dos nombres de campo al literal del esquema: `Beat / global time range:` (`references/brief-schema.md:20`) y `Crop / aspect / full-visibility rule:`. Corregidos en el cuerpo de la ficha (línea 13).
- Retiradas: 0.
- Decisión: sin cambio (parcial).
