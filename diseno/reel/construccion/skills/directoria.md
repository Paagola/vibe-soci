# directoria
**Procedencia:** origen `/Users/padre/Documents/victor/society/skills/directoria` (repo `society`, commit `ffdc9c2`, 2026-10-13; `metadata.version: "2.1.0"`). Copia fijada en `vendor/skills/directoria@ffdc9c2/`. Copia `pantallas/repos/society-idea/skills/directoria` (commit `11b22cb`, 2026-10-01): difiere en `SKILL.md`, casi todas las `references/` y `assets/`; tiene `examples/`, `templates/prompt-video-motion.md` y `templates/talking-head-lipsync.md` que la de `society` no tiene. **Más reciente: la de `society` (ffdc9c2).** No hay copia en `~/.claude/skills/synced/`.

Archivos leídos (segunda pasada completa, 27/11/2026; todos son texto, ninguno binario):
- `SKILL.md`: leído completo.
- `references/hosteleria/00-precedencia-y-correcciones.md`: leído completo.
- `references/hosteleria/01-texturas-y-materiales.md`: leído completo.
- `references/hosteleria/02-luz-y-color.md`: leído completo.
- `references/hosteleria/03-resolucion-y-reescalado.md`: leído completo.
- `references/hosteleria/04-bloques-de-prompt.md`: leído completo.
- `references/hosteleria/05-oficio-comida-y-bebida.md`: leído completo.
- `references/hosteleria/06-de-slop-y-revision.md`: leído completo.
- `references/hosteleria/07-recreacion-de-referencia.md`: leído completo.
- `references/hosteleria/08-firma-de-rodaje-real.md`: leído completo.
- `references/knowledge/00-metodologia-promptdirector.md`: leído completo.
- `references/knowledge/01-higgsfield-mcp.md`: leído completo.
- `references/knowledge/02-modelos-imagen.md`: leído completo.
- `references/knowledge/03-modelos-video.md`: leído completo.
- `references/knowledge/04-consistencia-personaje.md`: leído completo.
- `references/knowledge/05-biblia-hiperrealismo.md`: leído completo.
- `references/knowledge/06-direccion-movimiento.md`: leído completo.
- `references/knowledge/07-troubleshooting.md`: leído completo.
- `references/knowledge/08-recetas-pipeline.md`: leído completo.
- `references/knowledge/09-vocabulario-plano-y-modo-organico.md`: leído completo.
- `references/knowledge/10-bullet-time-y-secuencias-largas.md`: leído completo.
- `references/knowledge/11-fpv-camara-invisible-y-fuerza-compartida.md`: leído completo.
- `references/knowledge/12-flujo-practico-pinterest-a-video.md`: leído completo.
- `templates/prompt-imagen.md`: leído completo.
- `templates/ref-stack-personaje.md`: leído completo.
- `assets/onboarding.md`: leído completo.
- `assets/perfil-cliente.md`: leído completo.

Licencia: declarada en el front matter (`license: 'Contenido propio + adaptaciones de fuentes MIT y CC BY 4.0 (ver "Fuentes y licencias")'`). No hay archivo LICENSE ni NOTICE en el árbol. Las fuentes citadas no van incluidas. Atribuciones pendientes: `smixs/visual-skills` (CC BY 4.0; cabecera de `06`); `OSideMedia/higgsfield-ai-prompt-skill` (MIT; `06` y `00` § 3); `pixelab-ch/higgsfield-skills` (MIT; `05`). Sin licencia indicada: `higgsfield-ai/skills` (commit d071406), guías de ByteDance, repos de `09`, PDF de `10`, `smixs nano-banana`, `pixelab hook-craft`. sha256 de `SKILL.md`: `46aa1ac2ff00b9b381204fe8e948dbca0eeca4c2081532375f029695853b6f27`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Director de foto y arte (prompts Nano Banana Pro en inglés, `TypographySpec`, bloques de luz y color), Director de movimiento (prompt de vídeo Magi 2 con bloque de continuidad), Documentalista (ficha de texturas), Crítico de fidelidad (lista de de-slop y fallos), Operador de imagen (normalización y proporción), Productor (trampas operativas como checklist). Fase 3b, pasos 1-2 (investigación).

## 1. Qué decisión o tarea de nuestro flujo mejora
- Escribir y revisar prompts de imagen y de vídeo para comida y local, con la regla cero (lógica natural y continuidad) como exigencia única.
- Reducir el «plástico» y el «render» en keyframes antes de animarlos. `hosteleria/01` § 2: «El plástico nace en el keyframe» (ver `SKILL.md`, «La idea que manda»).
- Fijar qué dato manda cuando la base heredada choca con lo medido (`hosteleria/00` § 1).

## 2. Qué contiene de valor (con citas exactas)
- `SKILL.md` § «Principios que no se negocian», 5: «**Nada inventado en lo que se vende:** la comida, los muebles y la cubertería salen de sus fotos reales»; 7: «Máximo 3–4 útiles en Nano Banana Pro»; 13: «**No fabricar:** … lo que no está verificado se marca `(verificar)`».
- `SKILL.md` § «Trampas operativas que ya han costado dinero»: «`aspect_ratio` de vídeo por defecto 16:9: no sigue al keyframe.»; «Los modelos Soul ignoran las referencias»; «La trampa del preset recomendado: devuelve un `notice` sin `job_id`». Checklist para el Productor.
- `hosteleria/08` § 1: «**Lógica natural: todo lo que aparece en pantalla tiene una causa visible.**»; «**Continuidad:** cada corte o transición tiene sentido con la toma anterior y con la siguiente.»
- `hosteleria/08` § 2: cuatro preguntas por tramo y corte (causa visible, duplicación o cambio de forma, enlace del primer fotograma, transición que conecta). Coincide con `director-reels` `references/06` § 2.2.
- `hosteleria/08` § 3: tabla de reglas retiradas (umbrales de contraste, cadencia 0,4–1,2 s, f/1.8 obligatorio). Evita convertir medidas de un caso en reglas generales.
- `hosteleria/08` § 4.4 «Física con peso»: `PHYSICS: the arugula leaves fall fast under gravity, tumbling, and land flat on the pizza; … nothing hangs in the air, nothing floats…`.
- `hosteleria/08` § 4.5: tabla verbo → consecuencia («Espolvorear … Caída rápida, piezas que se posan»; «Estirar y girar la masa … La masa se comba y gira»).
- `hosteleria/08` § 5: `CONTINUITY: every object that appears enters with a visible cause … each transition carries something from the outgoing shot into the next one.`
- `hosteleria/08` § 6: `medir_realismo.py` «ya **no es una revisión obligatoria** ni lleva umbrales». Herramienta opcional; el script no está en esta copia.
- `hosteleria/00` § 2.8 bis y 2.12-2.13: correcciones fechadas a la base heredada, con la historia de cada corrección.
- `hosteleria/03` § 0: «Todo vídeo se genera con Seedance 2.5 a 480p»; «3 créditos por segundo con o sin audio» (coste medido con `get_cost`, 2026-10-13).
- `hosteleria/04` § 2 (bloques fijos de vídeo): `PRESERVE TEXTURE: every surface keeps the exact texture of the reference images in every frame.`; § 3 (negativos en 2.5): «*Pure video, no subtitles, no background music.*» Verificado en el archivo.
- `hosteleria/06` § 5 (catálogo de fallos): «Rótulos o música no pedidos | El modelo los añade por defecto». `hosteleria/06` § 4: «Un clip generado no es un rodaje: cada fotograma se genera por separado.»
- `hosteleria/02` § 2: luz de día neutra, «unos 5000 K. No es una preferencia estética»; § 5: la calidez es correcta «cuando tiene una fuente visible y la pide el brief».
- `hosteleria/05` § 2: los planos con más riesgo de física inventada; § 3.1: «Todo movimiento tiene que tener sentido» (gesto con resultado visible).
- `hosteleria/07` § 3: caso de coste («Multitoma de 12 s a 720p + Topaz: 98 créditos en total»). Útil como dato de coste, no como regla.
- `knowledge/05` (biblia de hiperrealismo, marcada «material propio» en «Fuentes y licencias»): vocabulario fotográfico, lista negra y ópticas. Candidata a vocabulario del Director de foto y arte.
- `knowledge/00` § 6: «Nunca inventes marcas, nombres ni texto legible.» Regla de rigor.
- `knowledge/04` § 5: vocabulario de identidad («Evitar "keep @image3 exactly"»). Útil para consistencia de personaje, pero solo si se usa Nano.
- `knowledge/09`: tipos de plano y ángulos; modo ORGANIC. Vocabulario, no motor.
- `templates/ref-stack-personaje.md`: `REF ROLES`, `SKIN-TONE`, `WARDROBE`. Campos reutilizables con Nano Banana Pro.
- `assets/perfil-cliente.md` y `assets/onboarding.md`: plantilla de ficha de cliente y entrevista (7 preguntas más 5 de hostelería). Encaja con `perfiles/*.yaml` de `director-reels`.

## 3. Qué choca con nuestro sistema
- **Otros motores:** la base usa `kling3_0` (`knowledge/03`, `08` Paso 4: «Close-up que habla, micro-gesto… → `kling3_0`»), `seedance_2_0` como principal en `knowledge/` (ver `knowledge/03` y `hosteleria/00` § 2.4, que lo reserva a 4K; `hosteleria/05` § 8 dice que está «desactualizado»), `wan2_7` (`knowledge/03`), ByteDance y Topaz como reescaladores (`hosteleria/03` §§ 3–4), `soul_2`, `gpt_image_2`, `marketing_studio_image`, `Seedream 4.5`, `flux_2_pro_outpaint` (`knowledge/02`, `00` §§ 2.5, 2.8 bis). **Magi 2 no aparece** en ningún archivo leído. Choque directo.
- **Nano Banana Pro:** la base lo usa por Higgsfield, no por la API de Gemini. El MCP sirve `nano_banana_2` en lugar de `nano_banana_pro` (`knowledge/08`: «Si ves `model:"nano_banana_2"` en la respuesta es u…»; `knowledge/04`: «Puede reportar internamente `model:"nano_banan…`»). Choque con la ruta Nano por Gemini.
- **MCP de Higgsfield:** `knowledge/01` es, según su cabecera, «el **manual de instrucciones exacto** del MCP de Higgsfield» (`generate_image`, `generate_video`, `media_upload`, `get_cost`). `knowledge/08` es un pipeline completo con MCP. `hosteleria/00` § 2.8 bis dice «Lipsync dentro del MCP: existe `sync_so`», y `knowledge/01` § 2.4 dice «El MCP NO expone lipsync nativo.» Contradicción interna. Choque directo con «sin MCP».
- **Gasto por el modelo:** `SKILL.md` § «Flujo por encargo», 6: «Lo ejecuta `higgsfield`: preflight de coste, parámetros explícitos…». `knowledge/08` § «Reglas transversales»: «ante cualquier batch grande, lanza primero con get_cost:true». `knowledge/11` § 7: iterar en modo rápido. La base delega el gasto a una skill con MCP. Debe pasar al Productor.
- **Shell:** `hosteleria/03` § 5 y `07` § 1 dan comandos `ffmpeg -i … -vf cropdetect…` y `select='gt(scene,0.25)'`; `knowledge/01` § «Paso 2» y `08` (paso de subida) usan `curl -X PUT`; `hosteleria/08` § 6 da `python3 skills/openmontage/scripts/medir_realismo.py`. Deben pasar a herramientas C con argumentos validados.
- **Dependencias:** `higgsfield` (MCP), `openmontage` (AGPLv3, excluido), `director` y `director-reels`, `marketing-hosteleria`. `hook-visual` no aparece.
- **Horizontal / React / Claude Code:** formato 9:16 (correcto). `knowledge/12` § 4 describe un flujo «con Claude Code + MCP»; se descarta por el MCP.
- **Licencia:** mezcla de «contenido propio» y fuentes MIT y CC BY 4.0 sin archivos. CC BY 4.0 exige atribución y MIT el aviso de copyright. Antes de copiar cualquier texto literal, hay que reescribirlo y atribuirlo.
- **Instrucciones que dejan gastar:** `SKILL.md` § «Flujo por encargo», 5–6; `knowledge/08` y `09` abren con «todo vídeo se genera con Seedance 2.5 a 480p».
- **Enlaces y referencias sin incluir:** `reglas-vigentes.md`, `informes/`, `archivo/retirado-2026-10-13/`, `skills/openmontage/scripts/medir_realismo.py`.
- **Sin choque:** la regla cero, la física, la mano con verbo, el de-slop y la tabla de luz no dependen de motor ni de MCP.

## 4. Qué se incorpora y cómo
- **Regla (regla cero):** la exigencia «causa visible y continuidad» pasa a `criterios_rechazo` del tramo y a la rúbrica del crítico de fidelidad (`director-reels` `references/06` § 2.2 y § 3).
- **Bloques de prompt de vídeo** para Magi 2: `CONTINUITY` (`hosteleria/08` § 5), `PHYSICS` (§ 4.4), `PRESERVE TEXTURE` y `Pure video, no subtitles, no background music` (`hosteleria/04` § 2–3). Reescritos en inglés en `src/dominio/`, sin copiar texto literal (licencia).
- **Receta:** tabla verbo → consecuencia (`hosteleria/08` § 4.5) como parte del prompt de movimiento: «un ingrediente aparece solo: escribe quién lo mueve y qué le pasa».
- **Validador W28 (palabras vacías):** lista de `hosteleria/06` § 2 («4K, 8K, ultra-detailed…») y de `director-reels` `references/04` § 7, unificada en una sola lista.
- **Ficha de texturas** (`hosteleria/01` § 3): forma, color, acabado y detalle → campos de `inventario.ts`, sin modelo nuevo.
- **Luz y color** (`hosteleria/02` §§ 2, 4, 5): primero comprobar si `src/dominio/luzFotografica.ts` ya cubre la pauta; si sí, no duplicar.
- **Vocabulario fotográfico** (`knowledge/05`): candidato para el Director de foto y arte, tras reescribirlo.
- **Checklist del Productor** (trampas operativas de `SKILL.md`): `aspect_ratio` explícito, comprobación de proporción con ffprobe, negativos acumulados, `job_id` guardado antes de esperar.
- **Precedencia** (`hosteleria/00` § 1): la jerarquía (dato del cliente > medido > oficial > heredado > comunidad) se adopta como política del expediente.
- **Plantillas de ficha** (`assets/perfil-cliente.md`, `assets/onboarding.md`) y `templates/ref-stack-personaje.md`: como datos y entrevista del cliente, no como código.

## 5. Qué se descarta y por qué
- `knowledge/01-higgsfield-mcp.md`, `knowledge/08-recetas-pipeline.md`, `knowledge/07-troubleshooting.md` (22 síntomas con arreglo del MCP), `knowledge/12` § 4 (flujo con Claude Code + MCP): prohibido por AGENTS.md.
- `knowledge/03-modelos-video.md` (kling3_0, seedance_2_0, wan2_7) y las recetas de `knowledge/08` con Kling: otros motores; la propia skill las sustituye.
- Reescalado (ByteDance, Topaz) y resolución 720p/2K/60 fps (`hosteleria/03` §§ 3–4): histórico según la propia skill.
- Lipsync y talking head con `sync_so`, Higgsfield Speak, Infinite Talk (`SKILL.md`, «TALKING HEAD»; `knowledge/03` § 6): depende de Higgsfield y hay contradicción en la base. Fuera de la primera ronda.
- `knowledge/10` (bullet time) y `knowledge/11` (FPV): movimiento complejo. Solo la sección MCP de cada archivo se descarta (`knowledge/10` § 5, `11` § 7). Las reglas sin motor se incorporan (ver Verificación 28/11/2026).
- `templates/prompt-imagen.md`: `resolution:"4k"` como default; contradice la ruta 2K de Torre de Vega. Se descarta como plantilla, se conserva el campo `JSON Decoded Brief` solo si Nano lo necesita.
- `examples/` (solo en la copia `pantallas/repos`): no está en la versión más reciente.

## 6. Cómo se comprobará que aporta
- **Fixture:** piloto de cócteles (tramo con líquido y manos) y Torre de Vega (plato y luz de sala).
- **Prueba:** generar el prompt de imagen (Nano) y el de vídeo (Magi 2) con y sin los bloques `CONTINUITY`/`PHYSICS`/`PRESERVE TEXTURE`, mismo modelo y mismos keyframes.
- **Métricas:** (a) cortes sin causa visible por cada 10 tramos (crítico de fidelidad); (b) plástico en keyframes (escala 0–4 de `src/dominio/arte/`); (c) generaciones necesarias por tramo aceptado.
- **Medición:** pendiente.

**Decisión provisional (confirmada tras la segunda pasada):** parcial — aporta regla cero, bloques de continuidad, física, textura y precedencia de medidas; descartar la base MCP (`knowledge/01`, `08`), las recetas Kling/Seedance/Wan y los reescaladores. Requiere resolver atribución CC BY 4.0 y MIT antes de copiar texto.

## Verificación 28/11/2026
- **Archivos leídos completos en esta pasada:** `references/knowledge/10-bullet-time-y-secuencias-largas.md` (279 líneas) y `references/knowledge/11-fpv-camara-invisible-y-fuerza-compartida.md` (219 líneas). Antes figuraban como leídos, pero sus citas no estaban comprobadas.
- **Citas:** unas 38 verificadas con `grep -n -F` sobre `vendor/skills/directoria@ffdc9c2/`, 1 corregida, 0 retiradas.
  - Corregida: `knowledge/10` § 5 (línea 263) dice que la disciplina de prompt «es válida y reutilizable ya mismo … tanto si se lanza por MCP como si se entrega para pegar en la web». No depende del MCP. Su § 5 (línea 256) sí trata el MCP. `knowledge/11` § 7 (línea 199, «Consideraciones de modelo (MCP)») sí recomienda iterar en `mode:"fast"` (línea 202).
  - Verificadas, ejemplos: `SKILL.md:48, 51, 58, 116, 118, 119, 165`; `hosteleria/00` § 2.8 bis (línea 84) y §§ 2.12-2.13 (líneas 111, 121); `hosteleria/02` §§ 2, 5 (líneas 40, 93); `hosteleria/03` § 0 (líneas 24-29); `hosteleria/04` § 2 (línea 55) y § 3 (líneas 75, 108); `hosteleria/05` § 3.1 (línea 64); `hosteleria/06` §§ 4-5 (líneas 68, 95); `hosteleria/07` § 3 (línea 58, «98 créditos»); `hosteleria/08` §§ 1, 4.4, 5, 6 (líneas 24-25, 85, 123, 131); `knowledge/00` § 6 (línea 220); `knowledge/01` § 2.4 (línea 242); `knowledge/04` § 5 (línea 133) y § 6 (línea 139, Skin-tone); `knowledge/08` (línea 134, `nano_banana_2`); `templates/ref-stack-personaje.md` (bloques REF ROLES, SKIN-TONE).
- **Atribución:** `SKILL.md:4` declara «Contenido propio + adaptaciones de fuentes MIT y CC BY 4.0». La sección «Fuentes y licencias» está en `SKILL.md:163`.
- **Decisión:** se mantiene parcial. Cambia para `knowledge/10` y `knowledge/11`, que pasan de «pendiente» a parcial: se toman las reglas sin motor (bloqueo de objetos en el espacio mundo, `knowledge/10:33`; cadena causal, `knowledge/10:163`; fuerza compartida, `knowledge/11:34`; cadena de ensamblaje, `knowledge/11:149`). La sección MCP de ambos se descarta.
