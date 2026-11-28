# hyperframes-cli
**Procedencia:** repo https://github.com/heygen-com/hyperframes · commit 3e77cf29e0159d313508c1a77b825de593cf8aec (`3e77cf2`, 2026-11-27) · ruta `skills/hyperframes-cli/` · carpeta local `vendor/skills/hyperframes@3e77cf2/` · archivos leídos: `SKILL.md` íntegro por el investigador; `references/` (13 ficheros: compare-and-batch, beats, conventions, cloudrun, preview-render, doctor-browser, cloud, unattended, init-and-scaffold, upgrade-info-misc, lint-validate-inspect, lambda, feedback) leídos íntegros por subagente de solo lectura, con resumen. · licencia: `LICENSE` de la raíz (Apache License 2.0, SPDX `Apache-2.0`) · sha256 SKILL.md: `f9666e4c9e23908cb0d3c52c4f712bf5b74b46769a486aecbd072a79781b784a` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión). Las citas de `references/` provienen de resúmenes de subagente y deben verificarse.

**Agente(s) destino, fase y contrato:** Motion designer (runtime R; comprobación con `check`, `snapshot`); Crítico de fidelidad (snapshots y comparación con el original); Productor (paso de render local y validación de salida con ffprobe). Contrato: `CatalogoDeEfectos` (validación) y la entrega del máster.

## 1. Qué decisión o tarea de nuestro flujo mejora
Qué comprobaciones y qué capturas se hacen antes de aprobar un plano gráfico, y cómo se valida el fichero final. No decide creatividad.

## 2. Qué contiene de valor
- `SKILL.md` § «The loop», punto 2: «While a lint error remains the layout and contrast audits don't run; "0 samples" means nothing was checked.» Regla de validación: no dar por válida una comprobación que no midió nada.
- `SKILL.md` § «The loop», punto 2: «a 3 s+ video with no visible change fails `sweep_static`». Criterio objetivo de fotogramas sin cambio.
- `SKILL.md` § «The loop», punto 5: «Confirm the file is non-empty and `ffprobe` reports the root `data-duration` and the project's `data-width`/`data-height`, then look at decoded frames.» Es el patrón de validación de salida del Productor (F).
- `references/conventions.md` § (reglas para agentes): «Never render merely because checks pass. Pause at the final preview and wait for approval.» Coincide con nuestra parada humana en el Productor.
- `references/lint-validate-inspect.md`: `check` como puerta (lint, runtime, layout, contraste) y sidecar `*.motion.json` para verificar movimiento sin ojo.
- `references/beats.md`: `beats/<audio>.json` a partir de la pista, para cortar a tempo. Se alinea con `product-launch-motion` ya previsto.
- `references/compare-and-batch.md`: `render --batch` con `--strict-variables`. Útil para variantes de gancho sobre el mismo bruto (con nuestro propio lote).
- `references/upgrade-info-misc.md` (comando `timeline`): `timeline --json` con `absStart`/`absEnd`, lectura de la línea de tiempo sin abrir el HTML. Útil para el `TimelineManifest`.

## 3. Qué choca con nuestro sistema
- **CLI de terceros como capa de ejecución:** toda la skill es `npx hyperframes <comando>`. Nuestro sistema no admite que un modelo ejecute comandos; cada comprobación tiene que ser una función C con argumentos validados.
- **Render remoto de pago:** `references/cloud.md` (render en la nube de HeyGen: login OAuth, subida del zip, consumo de créditos), `references/lambda.md` (AWS Lambda, con infraestructura de pago y `Retain` en S3) y `references/cloudrun.md` (Cloud Run y Terraform en GCP). Choque con el Productor y con la cuenta propia.
- **Telemetría y feedback público:** `references/preview-render.md` § «feedback»: «one feedback line per task» a un canal público; `references/feedback.md` (`--file-issue` publica el proyecto en una URL pública). `upgrade-info-misc.md`: telemetría activa por defecto (`HYPERFRAMES_NO_TELEMETRY=1` la desactiva). Hay que desactivarla y retirar los comandos `feedback` y `events`.
- **Descarga de navegador y modelos:** `references/doctor-browser.md` (`browser ensure` descarga Chrome); `upgrade-info-misc.md` (`tts`, `transcribe`, `remove-background` descargan modelos; `benchmark` renderiza cinco configuraciones).
- **Publicación:** `references/preview-render.md` § «Share a video for review»: requiere login y `--public` expone el vídeo.
- **Sin TTY y versión flotante:** `references/unattended.md`: `npx` sin pin descarga la última release en cada arranque en frío.
- **Limpieza destructiva:** `lint-validate-inspect.md:141`: `clean --snapshots` descarta la evidencia de los snapshots; `conventions.md:12`: `clean` retira renders muertos y cachés, nunca salidas. Ambos admiten `--dry-run`.
- **Horizontal y 1920×1080 por defecto:** `init-and-scaffold.md` (`--resolution`: `landscape` = 1920×1080, `portrait` = 1080×1920; no hay preset de 25 fps). Hay que pasar `--resolution portrait` y fijar 25 fps en el proyecto.
- **Licencia:** Apache-2.0. Sin conflicto.

## 4. Qué se incorpora y cómo
- `check` (lint, runtime, layout, contraste) → validador de `CatalogoDeEfectos` y gate antes de la comanda de render. Herramienta C que llama a Chrome local (R) con argumentos validados.
- Regla «0 samples significa nada se midió» → criterio de error en el validador (no pasar comprobaciones vacías).
- Regla `sweep_static` (3 s+ sin cambio) → comprobación determinista en el Productor.
- Validación de salida con ffprobe (duración, dimensiones) y mirada a fotogramas decodificados → paso F del Productor, reescrito como herramienta C.
- `timeline --json` (`absStart`, `absEnd`) → lectura del `TimelineManifest` por el Montador.
- `beats` → entrada de corte a tempo del Motion designer.

## 5. Qué se descarta y por qué
- Todo `cloud`, `lambda`, `cloudrun`: render de pago fuera del Productor, o sin control de créditos propio.
- `share`, `publish`, `feedback`, `events`, `usage`, `upgrade`: cuenta, telemetría o publicación.
- `browser ensure` y las descargas de modelos: sin red en la ruta de render; Chrome y FFmpeg se instalan fijados por el equipo.
- `clean --snapshots`: descarta la evidencia de las comprobaciones.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (rótulos y transiciones) y Torre de Vega (plano de título vertical). Métrica: (a) número de defectos de rótulo o de contraste detectados por `check` frente a la inspección visual sola, en los mismos fotogramas; (b) tiempo total de validación; (c) ninguna comprobación vacía aprobada. Medición: pendiente.

**Decisión provisional:** parcial — puerta de `check`, validación de salida con ffprobe y `timeline --json`; sin cloud, lambda ni telemetría.

## Verificación 28/11/2026
- Archivos leídos completos: `SKILL.md` (103 líneas; sha256 coincide); `references/` 13 de 13 (beats 17, conventions 17, feedback 14, unattended 22, init-and-scaffold 75, lint-validate-inspect 164, compare-and-batch 105, doctor-browser 80, cloud 165, cloudrun 64, lambda 193, preview-render 226, upgrade-info-misc 134).
- Citas verificadas: 5 (`SKILL.md` § «The loop» puntos 2 y 5; `conventions.md:17`; `preview-render.md:159`; la sección «0 samples»); corregidas: 3 (sección «share» → «Share a video for review» en `preview-render.md:203`; «Run the CLI» no existe en el SKILL: la cifra 1920×1080 está en `init-and-scaffold.md:25`; `clean` no borra salidas ni evidencia por defecto, solo `clean --snapshots` descarta evidencia, `lint-validate-inspect.md:141` y `conventions.md:12`); retiradas: 0.
- Decisión provisional: se mantiene parcial. Motivo: `check` como puerta, la regla «0 samples» y la validación de salida con ffprobe están confirmados; el rechazo de cloud, lambda, cloudrun, `share`/`publish` y telemetría también se sostiene (`cloud.md`, `lambda.md:163`, `preview-render.md:203-226`, `upgrade-info-misc.md:108`).
