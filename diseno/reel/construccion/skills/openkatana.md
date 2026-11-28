# openkatana
**Procedencia:** repo `https://github.com/rk0neki/OpenKatana`, commit `b9282bf` (completo `b9282bf0740a7df5b5a8862b5e289ef4cd642641`, 2026-11-04, versión 0.1.3 según `pyproject.toml`), clon superficial en `vendor/skills/openkatana@b9282bf/` (se eliminó su `.git` tras la lectura; no se ejecutó instalación ni script). Skill única del repo: `skills/openkatana-video/SKILL.md`. Archivos leídos: `skills/openkatana-video/SKILL.md` (completo); `README.md` (completo); `docs/AGENT_INTERFACE.md` (completo); `docs/LICENSING.md` (completo); `NOTICE` (completo); `THIRD_PARTY_NOTICES.md` (cabecera); `LICENSE` (cabecera; texto Apache-2.0 estándar); `pyproject.toml` (campos clave, dependencias y extras); `docs/EFFECTS-PLAYBOOK.md` (completo, 644 líneas); `openkatana/fx_blur.py`, `fx_distort.py`, `fx_light.py`, `fx_time.py`, `fx_stylize.py`, `fx_generate.py` (completos, validación de los seis packs); `openkatana/local_fx.py` (completo, SPECS, RANGES, CHOICES y validación de efectos locales); `docs/COMFY_MODELS.md` (modo de ejecución y uso por agente, por búsqueda y fragmentos); `openkatana/vision.py` (solo la función `retime`, por búsqueda); `openkatana/effects.py` (solo búsqueda de símbolos: despacho de efectos, sin lectura completa); `AGENTS.md` del repo (guía de desarrollo upstream, no aplicable; contenía texto de tipo instrucción que se trató como dato). Búsqueda de `subprocess`/`shell` en `cli.py` y `mcp_server.py` sin coincidencias. No leídos: resto de `openkatana/*.py` (~100 módulos, incl. `studio.py`, `render.py`), `web/*.js` (solo búsqueda de `fetch` y `comfy`, sin coincidencias en `fx_*.js` y `localfx.js`), tests.
**Licencia:** `LICENSE` es **Apache-2.0** (SPDX `Apache-2.0`); `licenses/OpenKatana-MIT.txt` conserva el aviso MIT de código anterior; dependencias empaquetadas con sus licencias (Three.js MIT, cannon-es MIT, YuNet, fuentes OFL 1.1). Modelos de Comfy con términos propios.
**SHA-256 del archivo principal** (`skills/openkatana-video/SKILL.md`): `14290a09789275eec98ca7ae142f2838287d87c6b78be7ff930a00755ec0c2be`
**Fecha de revisión:** 27/11/2026
**Revisado por:** subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Motion designer (`CatalogoDeEfectos`, fase de motion), Montador (ritmo de cortes, `TimelineManifest`), Analista de referencias (medición a 60 fps, `AnalisisDeReferencia`), Estratega/guionista (orden de escaleta y sonido primero). No aporta nada al Productor ni a los modelos de generación.

## 1. Qué decisión o tarea de nuestro flujo mejora
Qué efectos usar, con qué fuerza y dónde (motion designer); cuántos cortes por segundo y de qué duración según el tramo (montador y estratega); y cómo medir una referencia sin perder movimiento (analista). No mejora la generación de vídeo: OpenKatana edita material existente y no genera con Magi 2 ni con Nano Banana Pro.

## 2. Qué contiene de valor
- `EFFECTS-PLAYBOOK.md`, § Suggested workflow, 1: «Always extract and study each reference video at 60 frames per second, never lower. At 60 fps you capture the full motion: whips, flashes, one-frame cuts, shakes, blur trails, speed ramps and the shape of every ease.»
- `EFFECTS-PLAYBOOK.md`, § Suggested workflow, 4 (Sound first): «Settle the soundtrack before the picture.» y «One shot per beat while tension builds.»
- `EFFECTS-PLAYBOOK.md`, § Footage: «Never stretch or repeat footage to fill time. Use each take once, at its own speed.» y «Respect hard cuts inside source clips.»
- `EFFECTS-PLAYBOOK.md`, § Motion and camera, 1: «The cut rate rises through the edit» con cadencias medidas por sección (0,9; 1,4; 3,9; 4,7; 5,4 cortes/s en un caso concreto) y «One-frame shots are common.»; «Shots play at their own speeds ... with ramps and holds inside shots.»
- `EFFECTS-PLAYBOOK.md`, § How to work, 3: «Too much is as wrong as too little. Apply an effect where the reference has it, at its strength, and nowhere else.» y 4: «Copy the craft, not the content.»
- `EFFECTS-PLAYBOOK.md`, § Suggested workflow, 3: la lista de ocho efectos núcleo (desplazamiento/turbulencia, glow, desenfoque de cámara y objeto, opacidad, invertir color, texturas, grano y gradación, parpadeo) y el «optical-flow slow motion» como retiming dentro de un plano.
- `EFFECTS-PLAYBOOK.md`, § Texture, 12: «Lens textures (dust, dirt, leaks) do not shake with the picture.»
- `EFFECTS-PLAYBOOK.md`, § Motion and camera, 3 (bloque «OpenKatana Time pack»): receta de eco y posterizado de tiempo, p. ej. `{"local_posterize_time": {"fps": 8}, "local_echo": {"echo_time": -0.125, "number_of_echoes": 3, "decay": 0.5}}`, y la regla «Echo adds nothing before the edit or before the shot's source starts, so give a shot source handles».
- `EFFECTS-PLAYBOOK.md`, § Real over generated: «Real footage ... beat drawn graphics and synthesised sounds.»
- `SKILL.md`, § Know your toolbox: «Analyse every reference video at 60 fps, never lower»; «For textures, use real texture footage as timeline overlays, not drawn imitations»; «Ask for missing assets only when they matter to the requested result.»
- `SKILL.md`, § Preserve these demonstrated production invariants: «One absolute master-frame clock; native rendering at the requested fps»; «Cut boundaries use protected camera steps»; «Flow/jolt flags are candidates, not aesthetic verdicts»; «Verify chunk order, source ranges, dimensions and fps.»; «Distinguish generated reference images from pixels included in the final film.»
- Catálogo de efectos con parámetros keyframeables (`local_*`): seis packs con Distort (8), Light (4), Time (4), Blur & Sharpen (7), Stylize (6) y Generate (7), es decir 36 en los packs, más 12 efectos en `local_fx.py` (incluidos Turbulent Displace, Displacement Map y local_curve), 48 en total. El `SKILL.md` dice «36 effects» en los packs y el README «37 effects» en total; las cifras no coinciden entre ellos.

## 3. Qué choca con nuestro sistema
1. **Otros motores de generación:** `COMFY_MODELS.md` integra MiniMax H3 (FL2V), FLUX 3 Max, LTX-2.5, SAM2, RIFE y Real-ESRGAN; `SKILL.md` solo menciona el ejemplo LTX (línea 71). Nuestro sistema solo genera con Nano Banana Pro (imagen) y Magi 2 (vídeo). **Rechazado.**
2. **Gasto fuera del Productor:** `COMFY_MODELS.md`, «Cloud (explicit)» (línea 13) con `COMFY_API_KEY`, créditos y `submit_workflow` con `execution=cloud`, `endpoint=https://cloud.comfy.org`, `allow_paid=true` (líneas 63-64). `docs/AGENT_INTERFACE.md` (líneas 144-145) dice que «the flag records authorization, it does not obtain it» y que «this integration does not enforce» un tope de gasto; `COMFY_MODELS.md` (línea 67) dice «no price estimator or hard spending cap is implemented». Choca con el principio 1 (solo el Productor gasta). **Rechazado.**
3. **MCP:** `docs/AGENT_INTERFACE.md`, «Optional MCP setup» (`openkatana mcp`, stdio). Nuestro sistema no usa MCP. **Rechazado.**
4. **Orquestador y estado propio:** 75 operaciones con proyecto, revisiones y `save_timeline` propios; `plan_edit`/`build_recipe` como puntos de partida. Choca con el principio 2 (única fuente de verdad en el expediente y `TimelineManifest`) y con el reparto Neon/Hydrogen. **Rechazado como runtime.**
5. **Shell y ejecución de código:** `SKILL.md` ordena ejecutar `python scripts/setup.py` y llamar `openkatana call TOOL --workspace ...`; `trusted_script=true` ejecuta Python y Blender locales; la guía de Blender usa `render_blender`. Choca con «los modelos no escriben shell libre» y con «herramientas por lista blanca». **Rechazado.**
6. **Stack y entorno:** Python 3.11+, Playwright, Chrome headless con Canvas/WebGL, Three.js, Blender opcional, Studio en navegador. Nuestro stack es TypeScript y el montaje va por HyperFrames y FFmpeg. No se ha comprobado si asume horizontal; el código de `web/` no se ha leído, así que no se afirma nada sobre el formato por defecto.
7. **Licencia:** Apache-2.0 permite uso comercial, pero los modelos de Comfy y los nodos de terceros tienen términos propios. No bloquea el uso de ideas; sí obliga a reescribir cualquier código copiado con su aviso.
8. **Instrucciones permisivas:** «Use the user's current agent session» está en `AGENTS.md` (línea 26) del repo upstream, no en el `SKILL.md`; «Ask before downloading models, spending credits» y «Do not generate a video during setup» están en `README.md` (líneas 95-96). Son prudentes, pero el setup presupone que el agente instala software. No aplicable tal cual.

## 4. Qué se incorpora y cómo
- **Motion designer, `CatalogoDeEfectos`:** tomar la lista de nombres de efectos y sus parámetros keyframeables como referencia para el catálogo de lista blanca, reescribiendo cada entrada con Zod y con su función narrativa escrita. Candidatos iniciales: wave warp, ripple, shockwave, echo, posterize time, frame blend, flicker, glow, grain. Regla: «Apply an effect where the reference has it, at its strength, and nowhere else.»
- **Motion designer, regla de textura:** las capas de polvo, rayado y fugas no se mueven con la imagen (`EFFECTS-PLAYBOOK.md` § Texture 12).
- **Analista de referencias:** exigir muestreo a 60 fps para medir cortes y transiciones, y analizar los fotogramas a tamaño legible, no en miniaturas. Esto es una regla de proceso que se añade a `AnalisisDeReferencia`; no se incorpora ningún script.
- **Montador:** reglas de un plano por uso y velocidad propia, sin estirar ni repetir metraje, y cortes duros de la fuente respetados (`EFFECTS-PLAYBOOK.md` § Footage). La cadencia de cortes por tramo sale de la medición de la referencia, no de números fijos de este repo.
- **Estratega y sonido:** orden de escaleta «sonido primero, imagen después» y un plano por pulso durante la tensión, como checklist de `grill-me-reel-edit`.
- **Crítico editorial:** «Check every cut, not only the shot list» como punto extra de la comprobación del máster.

## 5. Qué se descarta y por qué
- Runtime completo (AgentAPI de 75 operaciones, Studio, Comfy Apps, servidor MCP, CLI `openkatana call`): choca con los puntos 1 a 5 de la sección 3.
- Modelos Comfy (LTX, FLUX, H3, SAM2, RIFE, Real-ESRGAN) y ruta de nube de pago: fuera de Nano Banana Pro y Magi 2.
- `scripts/setup.py`, `render_blender`, WebGL/Three.js y Blender: no hay necesidad en el flujo de reels de hostelería.
- Efectos de interfaz (`EFFECTS-PLAYBOOK.md` § Interface scenes) y tipografía con 3D seguida de cámara: no aplican al piloto actual.
- Código de `openkatana/` y `web/fx_*.js`: no se copia nada (ver licencia y el requisito de reescritura).

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (`diseno/reel/piloto-cocteles/referencia/`) y, cuando exista, Torre de Vega. Métricas propuestas, a comparar con y sin las reglas de esta ficha: (a) error absoluto en cortes por segundo por tramo frente a la referencia medida a 60 fps; (b) número de planos de un fotograma detectados frente a la referencia; (c) número de efectos fuera de la lista blanca o sin función narrativa escrita (debe ser 0); (d) coste de render por tramo. Medición: pendiente.

## 7. Tabla de efectos candidatos para el CatalogoDeEfectos
Parámetros y rangos según la validación del código (`fx_*.py`, `local_fx.py`). «K» = acepta keyframes `[[seg, valor, ease?]]`, hasta 64 claves. Todos renderizan en Chrome headless (`web/fx_*.js`, `web/localfx.js`) y se exportan con FFmpeg. Ninguno usa Comfy ni Blender (búsqueda en `web/` y en `fx_*.py`/`local_fx.py`).

| id | Función narrativa | Parámetros clave (rango) | Dependencias extra | Lista blanca sin Comfy |
|---|---|---|---|---|
| local_wave_warp | agua o calor, ondulación de superficie | wave_type (9), wave_height ±1000 K, wave_width 1–10000 K, direction ±3600, wave_speed ±100, pinning (9) | ninguna | Sí |
| local_ripple | onda desde un punto (toque, gota) | center [x,y] 0–1, amplitude ±1000 K, wavelength 1–10000, radius .001–4, conversion | ninguna | Sí |
| local_shockwave | impacto en el golpe o drop | center, d .001–60 s, amount ±1000 K, width 1–4000, split 0–200, max_radius | ninguna | Sí |
| local_twirl | giro o transición tipo portal | angle ±36000 K, radius .001–4, center | ninguna | Sí |
| local_bulge | ojo de pez o pinzado en un acento | height −4–4 K, horizontal/vertical_radius 1–20000, taper 0–1, pin | ninguna | Sí |
| local_polar | efecto raro (planeta pequeño) | interpolation 0–1 K, conversion | ninguna | Sí, uso excepcional |
| local_kaleidoscope | simetría en bucle | segments 2–32 (entero), rotation K, size 1–20000, mirroring | ninguna | Sí |
| local_mirror | simetría izquierda sobre derecha | reflection_center, reflection_angle K | ninguna | Sí |
| local_deep_glow | neón, sol o brillo de elemento | threshold 0–1 K, radius .5–2000, exposure 0–20, layers 2–8, saturation 0–4, blend add/screen | ninguna | Sí |
| local_lens_flare | destello sobre una luz | position (−1–2), brightness 0–3 K, lens (3), streak 0–1, flicker, seed | ninguna | Sí |
| local_light_rays | rayos de ventana o sol | center, intensity 0–10 K, length 0–1, threshold 0–1 | ninguna | Sí |
| local_light_sweep | brillo que recorre un logo | angle ±360, width 1–8000, softness, intensity 0–10, position K, d, reception add/luma | ninguna | Sí |
| local_echo | estela o rastro de movimiento | echo_time ±10 s, number_of_echoes 1–16, decay 0–1, operator (7) | ninguna | Sí |
| local_time_displacement | rebanado temporal, ondas en el tiempo | map (5), max_displacement 0–60 K, levels 2–16, center, invert, clip | mapa (clip) si map=clip | Sí, con reserva |
| local_posterize_time | stop-motion o animación a tirones | fps 1–60 | ninguna | Sí |
| local_frame_blend | barrido o larga exposición | samples 2–16, shutter 0–1 | ninguna | Sí |
| local_gaussian_blur | desenfoque de entrada de título | blurriness 0–1000 K, dimensions, region | ninguna | Sí |
| local_directional_blur | latigazo o barrido | direction ±36000 K, blur_length 0–1000 K | ninguna | Sí |
| local_radial_blur | zoom o giro de impacto | type spin/zoom, amount 0–100 K, center, quality | ninguna | Sí |
| local_camera_lens_blur | profundidad de campo y bokeh | blur_radius 0–500 K, iris_shape (8), highlight_gain 0–100, highlight_threshold 0–255, map (4), focal_distance 0–255 | clip mapa si map=clip | Sí, con reserva |
| local_unsharp_mask | nitidez | amount 0–500 K, radius 0–250 K, threshold 0–255 | ninguna | Sí |
| local_channel_blur | franja cromática suave | red/green/blue_blurriness 0–1000 K | ninguna | Sí |
| local_tilt_shift | efecto maqueta | center, angle K, band 0–1 K, feather, blur_radius 0–500 K, saturation 0–4 K | ninguna | Sí |
| local_rgb_split | aberración cromática en impacto | mode linear/radial, amount ±1000 K, angle, center, edges, quality | ninguna | Sí |
| local_motion_tile | mosaico que se desplaza | tile_center K (±10), tile_width/height .5–1000 K, mirror_edges, phase | ninguna | Sí |
| local_find_edges | boceto o contorno neón | invert, blend_with_original 0–1 | ninguna | Sí |
| local_emboss | relieve de metal | direction, relief 0–200, contrast 0–1000 | ninguna | Sí |
| local_mosaic | pixelado revelador o censura de rostro | horizontal/vertical_blocks 1–8192 K, sharp_colors | ninguna | Sí |
| local_scatter | disolución de arena o cristal | scatter_amount 0–1000 K, grain, randomize_every_frame, seed | ninguna | Sí |
| local_fractal_noise | humo, neblina, fuga de luz | fractal_type (3), noise_type (4), scale 1–20000, complexity 1–20 K, speed ±100, cycle, blend (17), opacity 0–1 K | ninguna | Sí |
| local_cell_pattern | textura orgánica sobre plano | cell_pattern (4), size 2–4000 K, disperse, speed, opacity K | ninguna | Sí |
| local_gradient_ramp | tinte de cielo o viñeta | shape linear/radial, start/end (puntos), colores, ramp_scatter 0–1 | ninguna | Sí |
| local_four_color_gradient | fondo de color | point_1–4, color_1–4, blend_amount 1–1000 K, jitter 0–1 | ninguna | Sí |
| local_grid | retícula HUD o plano | anchor, width 2–8000 K, height, border 0–2000, feather, invert, color | ninguna | Sí |
| local_radio_waves | pulso de señal desde un punto | producer, frequency .01–60, expansion, lifespan, shape (3), sides 3–64, stroke_color, start/end_width | ninguna | Sí |
| local_lightning | rayo | origin, direction, lightning_type (5), conductivity K, glow_radius 0–1000 K, glow_opacity, forking, turbulence 0–10, flicker 0–600 | ninguna | Sí |
| local_whip | latigazo entre planos | amount 0–1, d .001–60, dir (4) | ninguna | Sí |
| local_zoom_blur | zoom-through | amount 0–1, d, center | ninguna | Sí |
| local_halftone | trama de puntos | spacing 3–200, mix 0–1, ink, paper | ninguna | Sí |
| local_speed_lines | líneas de velocidad (anime) | count 1–512, opacity, color, inner, width .1–50, seed, every 1–60 | ninguna | Sí |
| local_frame_slices | cortes glitch de fotograma | amount, continuous, n 2–64, seed, d | ninguna | Sí |
| local_selective_color | color selectivo por tono | hue 0–360, tolerance 0–180, soft 0–90, min_sat | ninguna | Sí |
| local_posterize | posterizado de color | levels 2–64 | ninguna | Sí |
| local_paper_frame | marco de papel o película | mode paper/filmstrip, color, margin 0–0.3, seed | ninguna | Sí |
| local_scramble_text | texto que se descompone | text, family (fuente declarada), size, pos, fill, d, at, seed | fuente declarada | No: solapa con MotorTexto |
| local_curve | movimiento frame a frame (escala, desplazamiento, blur, glow, exposición) | arrays de hasta 600: scale .05–20, dx/dy ±5, blur 0–.5, glow 0–4, exposure 0–8 | ninguna | Sí (forma de medir del playbook) |
| local_turbulent_displace | ondulación de tipo, líquido o bordes | displacement (9), amount 0–1000 K px@1080, size 1–4000 K, complexity 1–10 K, speed ±60, cycle, pin, edges, quality, region | ninguna | Sí |
| local_displacement_map | distorsión por plano real (calor, cristal, agua) | clip (obligatorio), amount 0–1000 K, amount_x/y, x/y (canales), neutral, fit, smooth 0–200 | clip mapa del proyecto | Sí, con reserva (requiere material real) |

Notas: (1) `local_retime` no es un efecto; es `analyze_clip` `retime` (flujo óptico DIS con OpenCV, extra `vision`, local; no Comfy). (2) El playbook cita efectos de estudio (grain, film_overlay, flicker, tape, glow, bloom, invert, grade, vignette, shake, letterbox) que no están en los packs ni en `local_fx.py`; su implementación está en `studio.py`/`studio.js`, no leídos, por lo que no entran en la tabla. (3) `effects.py` se leyó solo por búsqueda de símbolos.

**Decisión provisional:** parcial. Incorporar solo las reglas de ritmo, textura y efectos del playbook, reescritas en nuestro vocabulario y limitadas a la tabla anterior; descartar el runtime, MCP, Comfy con nube de pago y la ejecución de setup por shell.

## Verificación 28/11/2026
- Archivos leídos completos: `vendor/skills/openkatana@b9282bf/skills/openkatana-video/SKILL.md` (1–137); `docs/EFFECTS-PLAYBOOK.md` (1–644); `docs/COMFY_MODELS.md` (1–229); `openkatana/fx_distort.py`, `fx_generate.py`, `fx_blur.py`, `fx_stylize.py`, `fx_time.py`, `fx_light.py` (completos, ≤96 líneas). Parciales: `openkatana/local_fx.py` (5–40 leídos; 145–148 por grep; resto por grep); `docs/AGENT_INTERFACE.md` (12–16, 46–50, 140–146, más grep); `README.md`, `AGENTS.md`, `pyproject.toml`, `openkatana/vision.py` y `openkatana/agent_api.py` solo por grep. Hash de `SKILL.md` verificado (coincide con la procedencia).
- Citas verificadas: 30; corregidas: 7 (sección del playbook «§ Time» y «§ Workflow 3»; «Preserved invariants»; conteo de packs Time 3→4 y total 35→36; atribución de LTX a `SKILL.md`; atribución de «the flag records…» y «does not enforce» a `docs/AGENT_INTERFACE.md`; atribución de «Use the user's current agent session» a `AGENTS.md` y de «Ask before…»/«Do not generate…» a `README.md`); retiradas: 0.
- Tabla de efectos: 48 filas (no 44). Los 48 ids figuran en `fx_*.py`/`local_fx.py`; los parámetros y rangos citados (incluidos conteos: wave_type 9, pinning 9, displacement 9, blend 17, iris 8, map 4/5, operator 7, dir 4, mode 2, lightning_type 5, cell_pattern 4, fractal_type 3, noise_type 4, shape 3) constan en el código. No constan: «No: solapa con MotorTexto» (MotorTexto no está en el vendor); la exportación con FFmpeg de la nota de la sección 7 no se ha comprobado.
- Decisión provisional: se mantiene parcial (sin cambio).
