# claude-code-video-toolkit
**Procedencia:** repo `digitalsamba/claude-code-video-toolkit`, commit `463f7be` (clon en `vendor/skills/claude-code-video-toolkit@463f7be/`). Archivos leídos: `skills/video-toolkit/SKILL.md` (líneas 1-70 de 493, con la tabla de rutas), `.claude/skills/video-design/SKILL.md` (encabezados y secciones «Three layers», «Rules for video», «Marks and idents», «Workflow»), `LICENSE` (cabecera). Licencia: `LICENSE` = MIT, «Copyright (c) 2024 Digital Samba». SPDX: `MIT`. SHA-256: `skills/video-toolkit/SKILL.md` `d3ffd4041a87f74227dafd740f858a4a88eb67e23451de34d36ee8dca91a4407`; `.claude/skills/video-design/SKILL.md` `162503c80495481d014e785652fce1422f844792b40c436b3f290f1e7c6f5514`; `LICENSE` `873922e47d1d974a6417ee28e69a55e1d186910b1141f85d265b637b70f62c67`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Director de foto y arte (paleta y tipografía por acto, `TypographySpec`) y Crítico de arte (revisión por hoja de contacto con la rúbrica existente). Excluida de la ruta comercial por decisión del proyecto.

## 1. Qué decisión o tarea de nuestro flujo mejora
Decidir el color y la escala tipográfica por acto del reel, y revisar la pieza con una hoja de contacto antes de aceptarla.

## 2. Qué contiene de valor (citas exactas)
- `video-design/SKILL.md` § «Rules for video», «Colour follows the story»: «Two or three fields at most, and a field changes only when the narrative does (a new act, not a new scene)».
- `video-design/SKILL.md` § «Workflow», paso 1 «Acts»: «Write the video's acts (two to four) and which scenes each holds. This is the most important design decision and it is made in words.»
- `video-design/SKILL.md` § «Three layers»: la cadena «design source → design.md (handoff) → video-design → qc.py + critique».
- `video-design/SKILL.md` § «Marks and idents»: marca «judged small: at 16 px, in a circle, on every ground, and as the still an ident ends on».
- `skills/video-toolkit/SKILL.md` (tabla de rutas y «A route moves from `session` to `job` once …, QC can judge the result, and there's a cost cap»): la revisión del trabajo va antes de gastar.

## 3. Qué choca con nuestro sistema
- **Motores ajenos:** Remotion, Blender, Manim, MoviePy, LTX2 (GPU con RunPod) y ElevenLabs. Choca con Nano y Magi.
- **Orquestador propio:** `video_job.py` y servidor MCP `video_mcp.py`. Choca con el Productor y con la regla de cero MCP.
- **Horizontal como base:** las plantillas son 16:9 y el 9:16 aparece como variante.
- **Shell:** `uv run tools/...` llamado por el agente.

## 4. Qué se incorpora y cómo (solo ideas para reescritura independiente, sin copiar)
- Color por acto: dos o tres campos como máximo, y solo cambia en un cambio de acto. Es una comprobación sobre la `TypographySpec` y la paleta por acto, en el perfil de marca existente.
- Orden de decisión: los actos se escriben antes que las escenas. Lo añade el Estratega como paso previo al concepto.
- Prueba de marca en tamaño pequeño (16 px, sobre fondos claros y oscuros) para el cierre de marca del reel.
- Revisión por hoja de contacto: entrada para `CriticoDeArte` con la rúbrica 0-4 ya existente.

## 5. Qué se descarta y por qué
- Toolkit, job runner, MCP, Remotion, Blender, Manim, MoviePy, LTX2, RunPod y ElevenLabs: motores y orquestación ajenos.
- Catálogo de plantillas y ejemplos horizontales.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
Fixture: piloto de cócteles y Torre de Vega. Con y sin la regla de color por acto, el Crítico de arte puntúa color y tipografía en los tramos del máster. Métrica: ≥1 punto de mejora en la rúbrica de color y tipografía de los tramos donde cambia el acto, sin peores tiempos de render. Medición pendiente.

**Decisión provisional:** descartar — motores y orquestación ajenos; solo reglas de color por acto y prueba de marca para reescritura propia.
