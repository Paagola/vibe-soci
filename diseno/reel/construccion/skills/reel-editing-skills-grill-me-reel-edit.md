# reel-editing-skills-grill-me-reel-edit
**Procedencia:** repo https://github.com/hash-anmol/reel-editing-skills; commit `e45a9fc0456bd69873c5e346454817a9d1c4bdb4`; ruta `skills/grill-me-reel-edit/`. Archivos leídos: `SKILL.md`, `references/question-bank.md`, `agents/openai.yaml`. Licencia: `LICENSE` (raíz), MIT (sha256 del LICENSE `393758338a35d6cb64936211b0b3b7bf07ff0dba8bbe63882e570b8ceec5c33b`). sha256 de `SKILL.md`: `067f8d74a333c137c8e6ac2b8cb6f8eb0618d7acab61618e79e194c7c3be4df5`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Estratega/guionista (Neon elige); fase de concepto y de parada humana. Contrato: lista de decisiones con estado `approved | open | rejected` que bloquea la producción mientras haya algún `open` material.

## 1. Qué decisión o tarea de nuestro flujo mejora
Ordena las decisiones editoriales de alto impacto antes de generar (modo, gancho, texto, audio) y evita empezar la producción con decisiones abiertas. Hoy la parada humana no tiene un banco de preguntas.

## 2. Qué contiene de valor
- `SKILL.md` § Interview method: «Ask one decision at a time; do not bundle unrelated choices» y «Offer “use the default” as a valid answer».
- `SKILL.md` § Interview method: «Separate editorial choices from facts and licensing; verify the latter yourself.»
- `references/question-bank.md` § Beat treatment: «What visual would prove the sentence rather than merely decorate it?»; § Audio: «Which sound effects clarify the edit, and which merely announce an edit?»
- `references/question-bank.md` § Approval: «Summarize every settled choice as a short table and mark each one approved, open, or rejected. Do not start production while a material choice is still open.»
- `SKILL.md` § Interview method: «Do not ask the creator to identify a file, transcribe a clip, or research a fact that can be checked with available tools.»

## 3. Qué choca con nuestro sistema
- Otros motores, MCP, shell: no aplica.
- Orquestador o estado propio: la entrevista es conversacional con una persona. Nuestro Neon no conversa con el usuario; las preguntas deben salir como estructura (`DecisionDelDirector.peticiones`) y responderse en la parada humana.
- Escribe `EDIT_DECISIONS.md`: fichero paralelo, mismo problema que en la ficha del brief.
- Horizontal, React o Claude Code: no aplica. Licencia MIT, compatible.
- Instrucciones que permiten gastar: no. Dice «Do not begin implementation, downloading, or delegation during the interview», compatible.
- `agents/openai.yaml` § policy: `allow_implicit_invocation: false`. Idea útil: la skill no se invoca sola; en nuestro caso, solo la invoca el orquestador en la fase de concepto.

## 4. Qué se incorpora y cómo
- **Banco de preguntas** como checklist de la parada humana: se usan solo las preguntas que cambian el corte («Use only the questions that can change the cut. Present a recommendation first.»). Cada pregunta lleva recomendación por defecto y motivo.
- **Estados** `approved | open | rejected` en la tabla de decisiones del expediente.
- **Regla de bloqueo:** no se produce mientras haya una decisión material `open` (validación en código del Productor).
- No se incorpora la entrevista interactiva.

## 5. Qué se descarta y por qué
- Entrevista uno a uno dentro del agente: el Director no habla con el usuario. Descartado.
- `EDIT_DECISIONS.md` como fichero: el expediente ya guarda las decisiones.
- Las preguntas de estilo de un proyecto concreto: el propio `SKILL.md` avisa de no convertir «one reel's quirks into universal rules».

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles, con el guion del tramo de texto como entrada. Métrica: número de decisiones materiales resueltas antes de generar (objetivo: todas con estado) y número de rehacer de imágenes o clips por una decisión que se pudo tomar antes (objetivo: 0). Con y sin skill.
Medición: pendiente.

**Decisión provisional:** parcial — banco de preguntas y estados como checklist de parada humana; sin entrevista interactiva.

## Verificación 28/11/2026
- Leídos completos (copia `vendor/skills/reel-editing-skills@e45a9fc/`): `skills/grill-me-reel-edit/SKILL.md`, `references/question-bank.md`, `agents/openai.yaml`, `LICENSE` (MIT).
- Citas: 10 verificadas con `grep -n -F` (`SKILL.md:12, :28, :29, :30, :32, :36, :38`; `references/question-bank.md:3, :15, :32, :36`; `agents/openai.yaml:6`). 0 corregidas, 0 retiradas.
- Estados `confirmed | inferred | candidate | unresolved` confirmados en `skills/do-a-rough-cut/references/ProductionContract.md:53 a :56`.
- Hallazgo: `src/` no tiene estados `approved | open | rejected`. `DecisionDelDirector.peticionesAlProductor` solo admite `tipo: 'gasto'` (`src/dominio/reel/contratos/agentes.ts:67 a :76`), así que una pregunta de parada no tiene dónde ir en el contrato actual.
- Decisión: sin cambio (parcial).
