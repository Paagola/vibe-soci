# openmontage
**Procedencia:** repo `OpenMontageInc/OpenMontage`, commit `2e003e6` (clon en `vendor/skills/openmontage@2e003e6/`). Archivos leídos: `LICENSE` (cabecera), `AGENTS.md` (completo, 9 líneas), `.agents/skills/create-video/SKILL.md` (líneas 1-60 de 100), `.agents/skills/video-understand/SKILL.md` (cabecera), `README.md` (solo líneas de licencia). No leído: `AGENT_GUIDE.md` (lo ordena `AGENTS.md`) ni `pipeline_defs/`. Licencia: GNU AGPL v3. SPDX: `AGPL-3.0-only`/`AGPL-3.0-or-later` según el texto (`LICENSE` = «GNU AFFERO GENERAL PUBLIC LICENSE Version 3»; badge del README «AGPLv3»). SHA-256: `LICENSE` `0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0`; `.agents/skills/create-video/SKILL.md` `7018274f6e11127eb6eafaaf3513dc5183e986924e5c32de905170d5817ab14b`; `.agents/skills/video-understand/SKILL.md` `3ae2a42d7eaec84b8f80c9b3f4b5a35c6e583c3d462d3cabdda585c55dba97f2`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** ninguno en la ruta comercial. Como idea: Analista (extracción de fotogramas y transcripción local) y Montador (corte con ffmpeg). Excluida por licencia.

## 1. Qué decisión o tarea de nuestro flujo mejora
Casi nada que no tengamos ya: extracción de fotogramas y transcripción local (Analista, con F y Whisper) y cortes con FFmpeg (Montador).

## 2. Qué contiene de valor (citas exactas)
- `.agents/skills/video-understand/SKILL.md` (cabecera): «Understand video content locally using ffmpeg frame extraction and Whisper transcription. Fully offline, no API keys required.»
- `.agents/skills/video-edit/SKILL.md` (cabecera): «Trim, concat, resize, speed, overlay, extract audio, compress, and convert».
- `AGENTS.md`: «MANDATORY: Read `AGENT_GUIDE.md` before responding to ANY user message». El enrutado es del orquestador, no de la skill.

## 3. Qué choca con nuestro sistema
- **Licencia copyleft de red (AGPLv3):** incorporar código obligaría a publicar el código del servicio que lo use. Ningún texto ni código se copia.
- **Orquestador propio:** `AGENT_GUIDE.md` y `pipeline_defs/*.yaml` deciden el enrutado antes de cualquier encargo.
- **Motores de generación ajenos:** `create-video` usa HeyGen Video Agent y prefiere herramientas MCP (`mcp__heygen__*`). Choca con Nano Banana Pro y Magi 2 y con la regla de cero MCP.
- **Otros motores en el catálogo:** `ltx2`, `seedance-2-0`, `kling-official`, `flux`, `comfyui`, `pika`, `elevenlabs`, `heygen` y otros.
- **Shell:** las skills usan `curl` con variables de entorno desde el agente.

## 4. Qué se incorpora y cómo (solo ideas para reescritura independiente, sin copiar)
- Definición declarativa de fases por tipo de pieza (`pipeline_defs`): idea compatible con la comanda del Productor, ya prevista en código. No se incorpora nada más.

## 5. Qué se descarta y por qué
- Todo el código, los pipelines y las skills de generación: licencia AGPL, MCP y motores ajenos.
- `AGENTS.md` y `AGENT_GUIDE.md` como guía de enrutado: compite con el orquestador propio.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
No aplica mientras no haya una fase concreta sin cubrir. Si se reabre, medir contra la fase del Analista que quiera sustituir.

**Decisión provisional:** descartar — AGPLv3, generación por MCP y motores ajenos, orquestador propio.
