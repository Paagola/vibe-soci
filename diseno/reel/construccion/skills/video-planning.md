# video-planning
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills · commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (`981466b`, 2026-11-23) · ruta `skills/video-planning/` · carpeta local `vendor/skills/agents-video-editing-skills@981466b/` · archivos leídos: `skills/video-planning/SKILL.md`; `LICENSE`; `NOTICE.md`; `package.json` (campo `license`) · licencia: `LICENSE` (MIT, SPDX `MIT`) · sha256 SKILL.md: `6c33dcc14c278968c01a040007346e6f44edc4b61fd12f56872aac48f0b4ca0a` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Estratega/guionista (fase de guion y escaleta). Contrato: escaleta de tres conceptos con gancho, prueba, fuente y duración por plano; `ShotContract[]` del Director de foto y arte.

## 1. Qué decisión o tarea de nuestro flujo mejora
Calcular duración de planos y número de palabras o tiempo de locución antes de generar, y evitar planos estáticos largos. Mejora la escaleta y la fase de plan, no la generación.

## 2. Qué contiene de valor
- `SKILL.md` § «2. Script»: «Speaking pace: about **150 words per minute**, roughly **2.5 words per second**. Use 130 wpm for technical content.» y «Length check: `seconds = words / 2.5`.»
- `SKILL.md` § «3. Scene list», reglas: «Duration of a scene = narration seconds + 0.5 s lead-in + 0.5 s tail.»; «Change something visible every 3 to 6 seconds (cut, zoom, new element). Static frames over 8 seconds read as stalled.»; «Leave 1 to 2 seconds of breathing room at the end.»
- `SKILL.md` § «Frame math»: `frames = round(seconds * fps)`; `seconds = frames / fps`.
- `SKILL.md` § «1. Brief (5 lines)»: Goal, Audience, Platform, Length, Tone (útil como cabecera de la escaleta).

## 3. Qué choca con nuestro sistema
- **Fps:** § «Frame math»: «Decide fps once (30 is the safe default; 24 for cinematic; 60 only for screen motion).» Choca con 25 fps del reel.
- **Artefacto propio:** § «Hand-off»: «Save the plan as `PLAN.md` next to the project». Choca con el expediente versionado como única fuente de verdad (principio 2).
- **Ruta de construcción:** § «Hand-off» remite a `video-editing-router`. Choca con el orquestador propio.
- **Sin choque de licencia** (MIT). Sin MCP, sin shell, sin React.
- **Locución:** la tasa de palabras por segundo solo aplica si hay voz; en reels sin locución no se usa.

## 4. Qué se incorpora y cómo
- Regla «duración = locución + 0,5 s + 0,5 s» → parámetro de planificación en el Estratega (función C de cálculo de duración de plano, Zod).
- Regla «cambio visible cada 3-6 s; estático > 8 s = alerta» → criterio de revisión del Crítico editorial (aviso, no bloqueo).
- Fórmula `frames = round(segundos × fps)` → función de código, con fps tomado de la especificación (25), no de la skill.
- Velocidad de habla 2,5 palabras/s → parámetro del Estratega, solo si el reel tiene locución (`voiceover-tts` no está en la ruta de este reel).

## 5. Qué se descarta y por qué
- `PLAN.md` como artefacto: sustituido por el expediente.
- Fps 30 por defecto: contradice 25 fps.
- Hand-off al router: el encaminamiento es del Productor.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (duración de planos de la referencia frente al plan) y Torre de Vega. Métrica: error entre duración planificada y duración del bruto o máster, en segundos, por plano; objetivo ≤ 1 s por reel. Medición: pendiente.

**Decisión provisional:** parcial — reglas de duración, cadencia de cambios y fórmula de frames; se descarta `PLAN.md` y el fps 30.

## Verificación 28/11/2026
- Leídos completos (copia `vendor/skills/agents-video-editing-skills@981466b/`): `skills/video-planning/SKILL.md`, `LICENSE`, `NOTICE.md`, `package.json`.
- Licencia: MIT confirmada en `LICENSE` y en `package.json:31`.
- Citas: 13 verificadas con `grep -n -F` (`skills/video-planning/SKILL.md:10, :22, :27, :39, :40, :41, :47, :50, :54, :58`). 0 corregidas, 0 retiradas.
- Decisión: sin cambio (parcial).
