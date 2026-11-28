# style-sampling
**Procedencia:** repo https://github.com/heygen-com/hyperframes · commit 3e77cf29e0159d313508c1a77b825de593cf8aec (`3e77cf2`, 2026-11-27) · ruta `skills/style-sampling/` · carpeta local `vendor/skills/hyperframes@3e77cf2/` · archivos leídos (íntegros, por el investigador): `skills/style-sampling/SKILL.md`, `skills/style-sampling/references/remix.md` (2 ficheros, sin scripts) · licencia: `LICENSE` de la raíz del repo (Apache License 2.0, SPDX `Apache-2.0`) · sha256 SKILL.md: `e53526e3561c6ca0e1cd6e2c6b912585b40be4858a58c2025b1f27f734a178b1` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** ninguno de la matriz. Como mucho, Estratega/guionista (fase de guion) con el contrato «Tres conceptos de mecanismo distinto», pero la skill no aporta reglas de guion aplicables a un reel de hostelería.

## 1. Qué decisión o tarea de nuestro flujo mejora
Ninguna de las decisiones de nuestro flujo. Su tarea es producir un episodio nuevo de una serie de canal ya existente (plantillas de pago descargadas de HeyGen) sobre un tema del usuario.

## 2. Qué contiene de valor
- `SKILL.md` § «Make the episode» / `remix.md` § «7. Checks, stop 2, render»: la idea de informar las cifras de cada comprobación junto a las del propio estilo («Report each of our numbers beside the series' own»). Es una buena práctica de métrica, pero ya la cubre nuestro Crítico con la rúbrica de `src/dominio/arte/`.
- `remix.md` § «1. The template»: la separación entre plantilla (reglas) y proceso (tabla de pasos). Es un patrón de organización, no de contenido.
- Sin recetas de planos, efectos, rúbricas de calidad ni listas de QA aplicables a vídeo vertical de hostelería.

## 3. Qué choca con nuestro sistema
- **Generación con otros motores:** `SKILL.md` § «Credits» menciona «`npx hyperframes media-use generate`»; `remix.md` § «5. Voice and face» usa voz clonada de HeyGen y avatar «Avatar IV from their photo» con «HeyGen Video 1 fallback». Choque directo con Nano Banana Pro y Magi 2.
- **Plantillas de pago de un tercero:** `SKILL.md` § «Pull» ejecuta `npx hyperframes templates pull <slug>` y ejecuta «kit tools» descargados (`remix.md` § «7»: «kit tools run only from a template this session pulled»). Código ajeno ejecutado desde una plantilla remota. Incompatible con nuestra lista blanca de herramientas.
- **Cuenta y facturación:** `SKILL.md` § «Start» exige `npx hyperframes auth status` y `billing subscribe --feature templates`. Choque con un sistema de presupuesto propio.
- **Telemetría:** `SKILL.md` línea 8: `npx hyperframes events --skill=style-sampling`.
- **Footage de terceros:** `remix.md` § «6. Footage» busca en Wikimedia, Openverse, NARA, Pexels, Mixkit, Prelinger, y «Download with curl». Choca con nuestra regla de material propio o aprobado y con la trazabilidad por activo.
- **Series de creadores reales:** `SKILL.md` § intro agradece a canales concretos (Vox, Kurzgesagt, Fern, 小Lin说) y su estilo visual. Imitar la gramática de un canal identificable choca con nuestra política de procedencia y de no imitar marcas ajenas.
- **Formato:** plantillas de 16:9 explicativas (`remix.md` § «3. What to ask»: «Make 1 minute», «Presented series»). No es 9:16.
- **Shell:** `SKILL.md` § «Pull» y `remix.md` § «7» dan comandos de shell (`bash -c 'set -m; HYPERFRAMES_RENDER_DETACHED=1 npx ...'`) a un modelo. Prohibido.
- **Licencia:** Apache-2.0 para el repo, pero la plantilla y las series de creadores tienen derechos propios que la propia skill declara («Their names, faces, voices and work stay theirs»).

## 4. Qué se incorpora y cómo
Nada. Si se quiere la idea de cifras de comprobación junto a una referencia, se incorpora ya en el Crítico de fidelidad (no hace falta esta skill).

## 5. Qué se descarta y por qué
- Plantillas remotas, `templates pull` y kit tools descargados: ejecución de código ajeno.
- Generación con HeyGen (voz, avatar, vídeo) y footage de Pexels, Mixkit, Openverse: otros motores y fuentes sin trazabilidad propia.
- Imitación de series de canales concretos: problema de derechos y de identidad.
- Facturación, cuenta y telemetría.

## 6. Cómo se comprobará que aporta
No aplica: no se incorpora. Si en el futuro se quisiera una skill de guion de estilo, se evaluaría con el fixture de Torre de Vega (métrica: número de conceptos de mecanismo distinto aprobados por el Estratega). Medición: pendiente (no aplica).

**Decisión provisional:** descartar — plantillas remotas, motores de generación ajenos y footage de terceros; no mejora ninguna decisión del flujo.
