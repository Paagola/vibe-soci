# director-reels
**Procedencia:** origen `/Users/padre/Documents/victor/society/skills/director-reels` (repo `society`, commit `ffdc9c2`, 2026-10-13). Copia fijada en `vendor/skills/director-reels@ffdc9c2/`. Copias comparadas: `pantallas/repos/society-idea/skills/director-reels` (commit `11b22cb`, 2026-10-01; anterior: sin `08-reparacion-de-tramos.md`, sin `perfiles/da-tonino.yaml`, con Kling 3.0 como ruta vigente) y `~/.claude/skills/synced/…/director-reels` (mtime 2026-10-10; la más antigua). **Más reciente: la de `society` (ffdc9c2).**

Archivos leídos (segunda pasada completa, 27/11/2026):
- `SKILL.md`: leído completo.
- `references/01-escalera-de-realidad.md`: leído completo.
- `references/02-motor-creativo.md`: leído completo.
- `references/03-contrato-de-plano.md`: leído completo.
- `references/04-compilador-de-prompts.md`: leído completo.
- `references/05-vocabulario-camara.md`: leído completo.
- `references/06-revision-realismo.md`: leído completo.
- `references/07-registro-y-aprendizaje.md`: leído completo.
- `references/08-reparacion-de-tramos.md`: leído completo.
- `scripts/lint_reel.py`: leído completo (510 líneas).
- `scripts/revisar_clip.py`: leído completo (256 líneas).
- `perfiles/torre-de-vega.yaml`: leído completo.
- `perfiles/da-tonino.yaml`: leído completo.
- `assets/plantilla-reel.yaml`: leído completo.
- `assets/ejemplo-reel09.yaml`: leído completo (histórico).
- `assets/contrato-plano.schema.json`: leído completo.

Licencia: **sin licencia** (sin archivo LICENSE ni campo en el front matter). Es skill propia de la cuenta de Víctor, pero no hay base escrita para redistribuirla. sha256 de `SKILL.md`: `afad393af21d76f79f94623381a771358f97ea1872356cff0b42b18e1c10c47f`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Director (Neon, solo decisiones; contrato `DecisionDelDirector`), Estratega/guionista (tres conceptos de mecanismo distinto), Director de foto y arte (`ShotContract[]`, prompts de imagen), Director de movimiento (prompt de vídeo y reparación de tramos), Crítico de fidelidad (`VisualReviewReport` por tramo), Productor (puertas, límite de reparaciones, registro). Fase 3b, pasos 1-2 (investigación).

## 1. Qué decisión o tarea de nuestro flujo mejora
- Escribir el guion como contratos verificables por tramo (`t`, `escalon`, `anclas`, `criterios_rechazo`, `beats` con estado final) antes de gastar nada. Mejora la matriz de la sección 4 del prompt, que hoy solo nombra el `ShotContract`.
- Separar guion (`tramos:`) de llamadas pagadas (`generaciones:`) con trazabilidad `Escena ↔ Intento`.
- Repartir la revisión en puertas: cliente antes de gastar, revisión interna de keyframes antes de animar, revisión por tramos después de generar.
- Reparar solo el tramo que falla, con la toma anterior y la siguiente como contexto.

## 2. Qué contiene de valor (con citas exactas)
- `SKILL.md` § «Las diez leyes del realismo», 2: «**Sin ancla real no hay comida, mueble ni cubertería.**» Encaja con el inventario confirmado (`inventario.ts`).
- `SKILL.md` § «Flujo»: «**Puerta 1 · Guion** … Después de la etapa 5, **antes de gastar créditos** … El cliente, con «ok» explícito»; y «El silencio nunca aprueba.»
- `references/03-contrato-de-plano.md` § 1: `criterios_rechazo` «Lo que invalida el tramo, escrito **antes** de generarlo».
- `references/03-contrato-de-plano.md` § 4: E36 «Tramo que enseña comida, muebles o cubertería sin ancla real»; E37 «Generaciones de pago sin el guion aprobado por el cliente (puerta 1)»; E38 «Vídeo generado sin la revisión interna de keyframes»; E34 «Duración fuera de 4–30 s en la multitoma». Reglas comprobables, portables a Zod.
- `scripts/lint_reel.py` § `comprobar_generaciones`: «texto a vídeo prohibido: todo plano generado parte de imagen». Regla útil como validador.
- `references/06-revision-realismo.md` § 2.2: «**Algo que aparece sin causa visible** (un ingrediente, un objeto, una mano)».
- `references/06-revision-realismo.md` § 3, punto 8: «¿Fallan varios tramos o el fallo es del concepto? → Volver al guion antes de regenerar el reel entero.»
- `references/08-reparacion-de-tramos.md` § 4: «Máximo dos reparaciones pagadas por tramo sin consultar.» § 7: prueba A/B (variante A con `start_image`+`end_image`; variante B con tramos vecinos como `video_references`), coste estimado 24 cr, «No se ha ejecutado nada de pago».
- `references/08-reparacion-de-tramos.md` § 5: «Genjutsu no sirve para regenerar una toma usando la anterior y la siguiente.»
- `references/02-motor-creativo.md` § 2: catálogo M1–M12 con columna «Tienta a inventar»; § 4: tabla de puntuación con columnas 0 a 3 (`02-motor-creativo.md`:99) y «Máximo 15» (:108); § 3: «solo **una por Reel**» para transiciones generadas.
- `references/07-registro-y-aprendizaje.md` § 1: «Ningún intento se borra». § 4–5: nada se escribe en reglas del cliente ni en una skill sin aprobación («Nunca se escribe directamente como regla en una skill»). Encaja con el registro del expediente.
- `references/01-escalera-de-realidad.md` § 2: escalón L4 «Keyframe generado anclado en fotos reales + imagen a vídeo». Escalera útil para el Estratega.
- `references/05-vocabulario-camara.md` § 2: «Atraviesa espacios que no están en ninguna foto: inventa el local» (riesgo de movimiento a documentar). § 2: movimientos con riesgo, contrastados con el caso Da Tonino.
- `references/04-compilador-de-prompts.md` § 6 y § 7: léxico de realismo y frases que no hacen nada con su sustituto (útil para el validador de palabras vacías, W28).
- `perfiles/torre-de-vega.yaml` § `formato`: «video_resolucion: 480p», «imagen_resolucion: 2k», «max_referencias_imagen: 4». Datos del cliente, no código.
- `perfiles/torre-de-vega.yaml` § `fuego_solo_real`, `variedad_angulos`: banderas de cliente que el linter convierte en errores. Modelo de perfil reutilizable.
- `perfiles/da-tonino.yaml` § `estilo.video`: «Seedance 2.5 a 480p sin reescalado, todo el reel en una multitoma; nunca Kling 3.0». Prueba de la regla de ruta única.
- `assets/contrato-plano.schema.json` § `tramo.anclas`: «Obligatorias si el tramo enseña comida, muebles o cubertería». § `revision.reparaciones`: «Reparaciones pagadas sin consultar: como mucho 2».
- `scripts/revisar_clip.py` § cabecera: la revisión por tramos (formato, movimiento, deriva del primer fotograma frente al keyframe, hoja de corte).

## 3. Qué choca con nuestro sistema
- **Otros motores:** la ruta vigente es Seedance 2.5 a 480p (`SKILL.md` § «Vídeo: una sola multitoma»: «**Ruta única (Víctor, 2026-10-13): Seedance 2.5 a 480p, sin reescalado; Kling 3.0 no se usa**»). Nuestro único generador de vídeo es Magi 2, que **no aparece en ninguno de los archivos leídos**. `references/04` § 3 conserva Kling 3.0 como «OBSOLETO (2026-09-25)». `assets/ejemplo-reel09.yaml` usa `kling3_0` en V-P3, V-P4 y V-P8 (histórico).
- **MCP:** `references/01` § 2 y `04` § 5 usan `models_explore` y `get_cost`; `references/08` § 5 usa `hf_mult_motion_control` y `hf_mult_replace_object`; los perfiles, la plantilla y el ejemplo usan `declined_preset_id` y `job_id`. Choque directo con «sin MCP».
- **Gasto y ejecución por el modelo:** `SKILL.md` § «Flujo», 6: «Genera **todos** los keyframes…»; 7: «Preflight obligatorio antes de generar»; `references/08` § 4: «reparaciones pagadas». La plantilla y el schema prevén `coste_est_creditos` y `coste_real_creditos`. El linter (E37/E38) bloquea generaciones sin aprobación, pero no impide que el agente gaste. El gasto debe pasar al Productor (código).
- **Plan YAML como verdad:** `SKILL.md` § «Antes de la primera etapa», 4: «**El plan YAML es la fuente de verdad de toda la producción**». Choca con «una sola fuente de verdad: el expediente versionado». Debe ser representación, no verdad.
- **Shell y scripts Python:** el flujo llama `python scripts/lint_reel.py …` y `python scripts/revisar_clip.py …`. `lint_reel.py`: sin `subprocess`, sin `shell=True`, sin `os.system`; solo lee y escribe a stdout; PyYAML para `.yaml`. `revisar_clip.py`: `subprocess.run` con lista de argumentos (`sh`, § `sh`: «r = subprocess.run(cmd, capture_output=True)»), sin `shell=True`; exige numpy, Pillow y ffmpeg; escribe `<stem>_corte_<a>_<b>.jpg` y `<stem>_revision.json` en la carpeta de salida y crea temporales `_c{i}.png`. Nuestro stack es TypeScript; los modelos no escriben shell.
- **Dependencias fuera de la ruta comercial:** `openmontage` (AGPLv3, excluido en el prompt, sección 4.2) y Remotion (licencia pendiente). La skill también cita `higgsfield`, `directoria` y `marketing-hosteleria`, que no están en esta copia.
- **Horizontal / React / Claude Code:** no aplica. El formato es 9:16 y 1080×1920.
- **Licencia:** sin licencia declarada. Hay que reescribir antes de incorporar, en `recursos/reel/skills/`.
- **Enlaces relativos:** `../../../informes/` y `../../reglas-vigentes.md` salen de `vendor/`; no se han comprobado y no están en esta copia.

## 4. Qué se incorpora y cómo
- **Regla (puertas):** cliente antes de gastar; revisión interna de keyframes antes de vídeo → estados del expediente y guardas del Productor (código).
- **Validadores Zod:** E36, E37, E38, E34, E24, E21, E23 y W28 de `lint_reel` → en `src/dominio/reel/`, antes de cada `ShotContract` y antes de cualquier llamada de pago. El linter Python no se porta tal cual.
- **Receta (contrato de tramo):** `contrato-plano.schema.json` como base del esquema Zod de `tramos[]` y `generaciones[]`, sustituyendo `modelo` (texto libre) por IDs cerrados de Magi 2 y Nano Banana Pro.
- **Regla:** máximo dos reparaciones por tramo sin consulta → parámetro del Productor, no del modelo.
- **Reparación:** `rol: reparacion` con tramo anterior y siguiente como contexto (`references/08` § 4 y § 6). La variante A/B se prueba en fixture antes de adoptarse, y solo con Magi 2 si su API lo permite (verificar).
- **Mecanismos M1–M12 y escalera L0–L4** → catálogo de estrategia del Estratega (no es `CatalogoDeEfectos`, que es de motion).
- **Rúbrica:** no crear una nueva. Reutilizar la de `src/dominio/arte/` (0–4) y añadir ejes temporales (ritmo, aparición, parecido por tramo), como exige la sección 2.1 del prompt.
- **Revisión de keyframes:** `references/06` § 1 se integra en `comprobacionSalida.ts`, sin módulo nuevo.
- **Léxico de realismo** (`references/04` § 6–7) → validador de palabras vacías (W28), compartido con `directoria`.
- **Perfil de cliente:** `perfiles/torre-de-vega.yaml` y `da-tonino.yaml` como datos del cliente (`fuego_solo_real`, `variedad_angulos`, `max_referencias_imagen`), no como código.

## 5. Qué se descarta y por qué
- Kling 3.0 y `kling3_0`: otro motor.
- Seedance 2.5 como motor: el contrato es Magi 2 (mismo `ShotContract`, otro generador). Sus parámetros (`omni_reference`, `resolution: "480p"`) no se portan.
- Toda llamada al MCP (`models_explore`, `get_cost`, `hf_mult_*`, `declined_preset_id`): prohibido por AGENTS.md.
- Genjutsu (`hf_mult_*`) como reparación: la propia skill concluye que no sirve (`references/08` § 5).
- Plan YAML como fuente de verdad: se sustituye por el expediente.
- Scripts Python tal cual: se portan a TypeScript o se descartan.
- Dependencia de `openmontage` y Remotion: fuera de la ruta comercial.
- `assets/ejemplo-reel09.yaml`: histórico (1080p, Kling), lo declara la propia skill.
- Variantes genjutsu de `contrato-plano.schema.json` (`genjutsu_objeto`, `genjutsu_movimiento`): se quitan del enum.

## 6. Cómo se comprobará que aporta
- **Fixture:** Torre de Vega (`caso-practico-01-torre-de-vega.md` y su perfil). Piloto de cócteles para el tramo más difícil (manos, líquido).
- **Prueba:** ejecutar el analista y el guionista sobre el fixture con y sin la skill, mismo modelo y mismas entradas.
- **Métricas:** (a) porcentaje de tramos que pasan los validadores antes de gastar; (b) reparaciones por tramo; (c) tramos con «algo sin causa visible» detectados por el crítico de fidelidad; (d) coste por tramo aceptado.
- **Medición:** pendiente.

**Decisión provisional (confirmada tras la segunda pasada):** parcial — aporta contratos de tramo, puertas, límite de reparaciones y validadores; descartar MCP, Kling/Seedance como motor, plan YAML como verdad y scripts Python tal cual.

## Verificación 28/11/2026
- **Archivos leídos completos:** los 17 de la lista de procedencia, en la segunda pasada (27/11). No hay archivos marcados como parciales. En esta pasada se contrastó cada cita con `grep -n -F` sobre `vendor/skills/director-reels@ffdc9c2/`.
- **Citas:** 27 verificadas (con ruta:línea), 1 corregida y 1 retirada.
  - Corregida: «rúbrica de 0 a 3» no aparece como texto; la escala está en la tabla de `references/02-motor-creativo.md:99` y «Máximo 15» en `:108`.
  - Retirada: «Si el modelo inventa dos veces un objeto fiel, el tramo sale del guion.» No aparece en ningún archivo de la copia.
  - Matiz: «El plan YAML es la fuente de verdad de toda la producción» está partida en dos líneas (`SKILL.md:77-78`). «Máximo dos reparaciones pagadas por tramo sin consultar» aparece en minúscula inicial (`references/08-reparacion-de-tramos.md:51`).
- **Verificadas, ejemplos:** `SKILL.md:46` (ancla), `:87` (Puerta 1), `:93` (silencio no aprueba), `:161` y `:181` (keyframes, preflight), `:170` (ruta única); `references/03-contrato-de-plano.md:61, 174, 176-178` (criterios y E34/E36/E37/E38); `references/08-reparacion-de-tramos.md:67, 104, 111-114`; `references/06-revision-realismo.md:84, 111`; `references/07-registro-y-aprendizaje.md:24, 140`; `assets/contrato-plano.schema.json:300, 456`; `scripts/revisar_clip.py:52-53` (`subprocess.run`); `scripts/lint_reel.py:311` (texto a vídeo).
- **Decisión:** sin cambio. Sigue parcial.
