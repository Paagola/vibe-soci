# claude-video-editing-skill
**Procedencia:** repo `Vossy/claude-video-editing-skill`, commit `8441305` (clon en `vendor/skills/claude-video-editing-skill@8441305/`). Archivos leídos: `shorz-mcp/SKILL.md` (líneas 1-15 y encabezados), `README.md` (líneas de instalación y descripción), `LICENSE` (cabecera). Licencia: `LICENSE` = MIT, «Copyright (c) 2026 Shorz OÜ». SPDX: `MIT`. SHA-256: `shorz-mcp/SKILL.md` `bf853bb9744444ae34910fc2b58930d4c854bc9f025c969ed6876b61cf874299`; `LICENSE` `e117e485224d1ded0769f862dec6b35b418fbcffcb193a267c3feb0d3e88d765`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** ninguno. La skill es el manual de un servidor MCP que controla la aplicación de escritorio Shorz.

## 1. Qué decisión o tarea de nuestro flujo mejora
Ninguna que no esté cubierta. Los principios generales que enuncia (leer el estado antes de escribir y comprobar el coste antes de gastar) ya forman parte del Productor (presupuesto, idempotencia, huella de revisión).

## 2. Qué contiene de valor (citas exactas)
- `shorz-mcp/SKILL.md` § «Operating Model»: «Treat Shorz as a stateful desktop runtime. Always read current state before writes.»
- `README.md` (descripción): «how to check the cost of a generation before spending anything».

## 3. Qué choca con nuestro sistema
- **MCP:** todo el uso es por `mcp__shorz__*`. Prohibido en el sistema.
- **Aplicación de escritorio de terceros:** requiere una cuenta y créditos de Shorz, y genera con sus servicios. Choca con la generación cerrada por API.
- **Publicación externa:** la skill publica en YouTube y TikTok. Fuera del flujo del reel.
- **Shell y estado de aplicación:** el agente opera sobre un runtime con estado propio.

## 4. Qué se incorpora y cómo
Nada que no esté ya en el Productor. Las dos ideas generales se mantienen como comprobaciones existentes, sin reescribir la skill.

## 5. Qué se descarta y por qué
- Todo: MCP, aplicación de terceros, generación y publicación en servicios externos.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
No aplica: no hay fase que mejorar. Medición no necesaria.

**Decisión provisional:** descartar — MCP y aplicación de terceros; sin aporte nuevo.
