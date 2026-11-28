# website-to-hyperframes
**Procedencia:** repo `openai/plugins` (ruta del plugin `plugins/hyperframes/`; el repo original del plugin es `heygen-com/hyperframes`, según `.codex-plugin/plugin.json` campo `repository`), commit `981b02c0c44058b595f3b4180002c3ae3c806d40` (18/11/2026), ruta `plugins/hyperframes/skills/website-to-hyperframes/`. Clon sparse en `vendor/skills/website-to-hyperframes@981b02c/`. Archivos leídos: `SKILL.md` (completo, 124 líneas), `references/step-1-capture.md` (completo), `references/step-2-design.md` (completo), `.codex-plugin/plugin.json` (solo campos de licencia, versión y repositorio). Sin leer: `step-3` a `step-7`, `techniques.md` y `agents/openai.yaml` (fuera de la fase de análisis). Licencia: el `plugin.json` declara `"license": "Apache-2.0"`; no hay archivo LICENSE ni en la raíz del repo ni en el plugin. SPDX declarado: Apache-2.0, sin texto de licencia en el repo. SHA-256 de `SKILL.md`: `482afa42349ff391de892565334b17f68f7d52f4f32e5266c05065b574c860ee`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Documentalista (Hydrogen), fase de análisis de la web del local. Contrato: `DESIGN.md` (6 secciones, ≤100 líneas) más inventario con fuente por dato (paleta HEX, tipografías con pesos, assets con región). Solo se usa la fase de captura y lectura; la generación de vídeo queda fuera.

## 1. Qué decisión o tarea de nuestro flujo mejora
Da al Documentalista un procedimiento repetible para leer la web de un local nuevo (paleta exacta, tipografías, assets, componentes) y dejarlo en un documento de marca corto. Alimenta el perfil de marca de un local nuevo, sin sustituir `src/dominio/marca/perfil.ts`.

## 2. Qué contiene de valor (citas exactas)
- `SKILL.md` § «Step 1: Capture & Understand» y «Gate»: resumen obligatorio (nombre, colores, fuentes, secciones, assets clave, una frase de «vibe») antes de seguir.
- `references/step-1-capture.md` § «Run the capture»: captura con `npx hyperframes capture <URL> -o <dir>/capture`; «No API keys required. The capture extracts design tokens, screenshots, fonts, and assets».
- `references/step-1-capture.md` § «Must read (do not skip)», puntos 2 a 4: `extracted/tokens.json` (top colores HEX, familias y pesos), `extracted/visible-text.txt` (prefijo `[h1]`, `[p]`, `[a]` para jerarquía), `extracted/asset-descriptions.md` (índice de assets).
- `references/step-2-design.md` § «The 6 Sections»: Overview, Colors, Typography, Elevation, Components, Do's and Don'ts.
- `references/step-2-design.md` § «Rules»: «Use **exact HEX values** from `capture/extracted/tokens.json`. Do not approximate»; «Keep it under 100 lines»; «Name components by what you see in the screenshot».
- `references/step-2-design.md` § «Rules»: sin secciones de estilo, de assets ni de movimiento (cada una ya tiene dueño en nuestro flujo).

## 3. Qué choca con nuestro sistema
- **Shell y paquete externo sin fijar:** `npx hyperframes capture` descarga y ejecuta un paquete npm. Debe ejecutarse solo desde código del Productor o de una herramienta C con versión fijada y argumentos validados, nunca como shell escrito por el modelo.
- **Modelo de visión no alineado:** el paso 1 dice «Gemini 3.1 Flash Lite vision (~$0.001/image)». Nuestra política usa Gemini 4 Hydrogen para ejecución; hay que sustituirlo por el analista ya existente, con tarifa en la tabla versionada.
- **Motor de vídeo ajeno:** pasos 3 a 7 (guion, storyboard, TTS, build HyperFrames, Studio localhost). No se usan: generación fuera de Nano/Magi y horizontal por defecto (1920×1080).
- **Delegación a subagente por modelo:** «Launch a sub-agent to view all images and SVGs» (`references/step-1-capture.md`:59, bajo «For rich captures (30+ images)»). Hay que sustituirlo por lotes de análisis de código.

## 4. Qué se incorpora y cómo
Se reescribe en español como skill interna `recursos/reel/skills/documentalista/analisis-web/SKILL.md`, con estas piezas:
- La captura pasa a herramienta C determinista (Playwright ya requerido por el sistema), con versión fijada y salida a `capture/`.
- La lectura sigue el orden de `step-1-capture.md` (screenshots de inicio, tokens, texto con etiquetas, assets) y produce el resumen de «Gate» como campos Zod.
- `DESIGN.md` sigue las 6 secciones y el límite de 100 líneas; cada HEX y cada familia lleva su fuente (`tokens.json`, fecha de captura).

## 5. Qué se descarta y por qué
- Pasos 3 a 7 (guion, storyboard, TTS, build, validación Studio): motor HyperFrames y generación fuera de la matriz.
- `npx` sin fijar y la clave Gemini 3.1 como vía por defecto.
- Ejemplos de paleta de otras marcas (Soulscape, Stripe): no son datos del local.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
Fixture: web real del local de Torre de Vega (o la web de un local de prueba acordada). Comparar: (a) HEX de `DESIGN.md` frente a `tokens.json` (objetivo 100 % exactos); (b) familias y pesos frente a la ficha manual del local; (c) número de afirmaciones sin fuente (objetivo 0); (d) longitud ≤100 líneas. Medir con y sin la skill, mismo modelo y mismas entradas. Medición pendiente.

**Decisión provisional:** parcial — solo fase de análisis (captura, lectura y `DESIGN.md`); generación de vídeo y `npx` sin fijar fuera.

## Verificación 28/11/2026

- **Archivos leídos completos (vendor/skills/website-to-hyperframes@981b02c/plugins/hyperframes/skills/website-to-hyperframes/):** `SKILL.md` (124 líneas), `references/step-1-capture.md` (líneas 23–64 en esta pasada; las citas de 1–22 y 65–74 se comprobaron con `grep -n`), `references/step-2-design.md` (líneas 1–80, incluida la sección Rules). SHA-256 de `SKILL.md` recalculado: coincide con el de la cabecera. `.codex-plugin/plugin.json`: `"license": "Apache-2.0"`, `"repository": "https://github.com/heygen-com/hyperframes"`. Confirmado que no hay `LICENSE` ni en la raíz del commit ni en el plugin.
- **Sin leer, fuera de la fase de análisis que declara la ficha:** `step-3` a `step-7`, `techniques.md`, `agents/openai.yaml`. Ninguna cita de la ficha depende de ellos.
- **Citas verificadas con `grep -F` (13):** `SKILL.md`:21 («Step 1: Capture & Understand»), :27 («Gate» del paso 1), :109 («Landscape: 1920x1080 (default)», base de la sección 3); `step-1-capture.md`:3 («Run the capture»), :8 (`npx hyperframes capture <URL> -o …`), :17 («No API keys required. The capture extracts design tokens…»), :19 (Gemini 3.1 Flash Lite, ~$0.001/image), :27 («Must read (do not skip)»), :35 (`tokens.json`), :37 (`[h1]`, `[p]`, `[a]`), :39 (`asset-descriptions.md`), :59 (sub-agente), :65 («Gate»), :74 (`Vibe`); `step-2-design.md`:7 («The 6 Sections»), :66 («Rules»), :68 («Use **exact HEX values** from `capture/extracted/tokens.json`. Do not approximate.»), :69, :70 («Keep it under 100 lines»), :71–72 (sin «Style Prompt» ni «Assets»).
- **Citas corregidas:** una. La cita «For rich captures (30+ images) launch a sub-agent» no existe literal. Sustituida por «Launch a sub-agent to view all images and SVGs» (`step-1-capture.md`:59), bajo el encabezado «For rich captures (30+ images)». Se corrigió en la sección 3.
- **Citas retiradas:** ninguna.
- **Decisión provisional:** no cambia (parcial). Nota: `SKILL.md` pide «~90 lines» para DESIGN.md y `step-2-design.md` pide «under 100 lines»; la skill interna usará ≤100, que es la regla más específica.
