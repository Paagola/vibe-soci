# motionboard
**Procedencia:** repo https://github.com/krisyangdev/motionboard · commit f5b0ad3 (fecha de commit 2026-11-28 01:41 +0800, que equivale a 2026-11-27 17:41 UTC: desfase de zona horaria, mismo día que la revisión en UTC) · ruta `vendor/skills/motionboard@f5b0ad3/skills/motionboard/`.
Archivos leídos completos: `SKILL.md`; `recipes/match-cut-transition.md`; `recipes/kinetic-typography.md` (título de la receta: «Scattered Spec Type»). Parciales: `film/join.mjs` (cabecera, 40 líneas); `film/shots.json` (cabecera); `recipes/one-word-per-cut.md` (cabecera, 20 líneas). `AGENTS.md` de la raíz (completo; notas de despliegue del sitio, no forma parte de la skill, no se sigue). `LICENSE` (cabecera).
Pendiente de lectura completa tras la verificación del 28/11/2026: las 58 carpetas `source/*/index.html` (≈34 000 líneas; no citadas en la ficha) y 50 recetas de `recipes/` (ver sección Verificación).
**Licencia:** MIT (archivo `LICENSE`). Música `film/music/` CC BY 4.0 y SFX `film/sfx/` CC0, según la propia skill (no verificado en cada archivo). El repo también incluye vídeos de muestra en `assets/readme/` que no se usan.
**sha256 SKILL.md:** e172a635d392b4bf5fd315a7b77f234e99a2db9b1cac6016554a94c1a0d32931
**Fecha de revisión:** 27/11/2026 · **revisado por:** subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Motion designer (fase 6 Build, parte de motion) con contrato «efecto con id, parámetros, frames, licencia, fallback y preview»; Director de foto y arte (fases 2–4) para `ShotContract` y `TypographySpec`. Matriz de la sección 4 cita `motionboard` en ambas filas.

## 1. Qué decisión o tarea de nuestro flujo mejora
Elegir la técnica de un plano de transición o de tipografía cinética (match cut, palabra a palabra, escritura) y fijar sus tiempos y eases por beat, en lugar de inventarlos en cada encargo. Ayuda a que el Motion designer reciba un efecto con parámetros concretos y no una descripción libre.

## 2. Qué contiene de valor
- `SKILL.md` § Quality bar: «Every shot must reach the finish of its preview film … Match its timing, easing, camera, blur, depth, lighting and UI density.» Es un criterio de comparación lado a lado, afín al crítico de fidelidad. (verificada: SKILL.md:15)
- `SKILL.md` § 2 Mode A, paso 6: «Motion layer: timing, easing, camera moves, layering, stagger, frame counts. Keep exactly as in the source. Change a motion value only when the product forces it … and record the change.» Regla de separar capa de marca, capa de UI y capa de movimiento, con desviaciones anotadas. (verificada: SKILL.md:83)
- `SKILL.md` § 2 Mode A, paso 6: «The layers are bound together. The timeline targets elements by id and class …» Advierte de que cambiar la maqueta sin mover ids y coordenadas rompe la sincronía. (verificada: SKILL.md:84)
- `recipes/match-cut-transition.md` § Spec, fila Timing: «Hard cuts at 2.0, 3.0, 3.75, 4.4 and 5.05s» y fila Easing: «Cuts are hard (opacity flips in one frame, no cross-fade)». Ancla fija de un elemento a través de escenas: aplicable a una transición de plato o de vaso que no mueva la mirada. (verificada: recipes/match-cut-transition.md:42–43)
- `recipes/match-cut-transition.md` § Easing: «press scale 0.88 `power2.out` 0.08s» y «avatar to center `expo.out` 1.1s»: valores concretos de pulsación y de vuelo. (verificada: recipes/match-cut-transition.md:43)
- `SKILL.md` § 4 Mode C, paso 4: «Text inside the window must be readable: about 0.3 seconds per word and at least 0.8 seconds once settled.» Coincide con la regla de legibilidad de la matriz (0,3 s por palabra). (verificada: SKILL.md:139)
- `film/join.mjs` cabecera: «each cut moves to the nearest beat by changing that shot's `out` (by at most half a beat; …)». Alineación de cortes a una retícula de beats, con desplazamiento máximo medio beat. (verificada con corrección: film/join.mjs:12–13; la cita original termina en «; the previous beat when the render is too short)»)

- `recipes/kinetic-typography.md` § Spec, fila Timing: «Four sentences of 2.05s each starting at 0.1, 2.15, 4.2, 6.25s: words appear over the first 0.76–1.04s». Frases con entrada de palabras en 0,76–1,04 s y corte duro entre frases. (verificada: recipes/kinetic-typography.md:42)
- `recipes/kinetic-typography.md` § Easing: «Words and letters appear with `tl.set` hard cuts (no fade); stair letters sit at `x: i×24–26px, y: −i×28–30px` … the scattered wordmark settles `expo.out` 0.55s». Letras en escalera (x 24–26 px, y −28 a −30 px por letra) y asentamiento de 0,55 s. (verificada: recipes/kinetic-typography.md:43)
- `recipes/kinetic-typography.md` § Spec, fila Style: «Inter 66px, Playfair Display italic 74px, numerals 128px weight 300». Tipografía de ~3 % de la altura del cuadro: la skill la pide para no competir con la imagen principal. (verificada: recipes/kinetic-typography.md:47)
- `recipes/kinetic-typography.md` § Why it works: «the type stays at about 3% of frame height so it does not compete with the main picture». Criterio de tamaño, útil para el reel 9:16 con texto mínimo del 4 % en vertical (regla de `formats.md` de motion-film; fuera de la vendor, no verificable aquí). (verificada: recipes/kinetic-typography.md:51)

Recetas añadidas en la verificación del 28/11/2026 (referencia de parámetros; ninguna se adopta tal cual):
- `recipes/word-by-word-text-highlight.md` (Word-by-Word Highlight): palabras de 0 a 5,92 s; cada palabra pasa de gris `#666` a blanco con `linear` en 0,42 s y el texto no se mueve; hueco entre palabras `0.075 + 0.0125 × letras` s. Uso: lectura controlada en un plano de texto puro. (verificada: recipes/word-by-word-text-highlight.md:42–43, :45)
- `recipes/typing-animation.md` (Rhythmic Typing): cada carácter es un `opacity` puesto con `tl.set`, sin tween; huecos de tecleo 0,04–0,11 s. Uso: texto de CLI o prompt. (verificada: recipes/typing-animation.md:44, :46)
- `recipes/blur-text-animation.md` (Blur Text Animation): entrada desde 52 px de blur con `power3.out` y salida en orden inverso con `power2.in`. Uso: revelado por desenfoque para la frase final. (verificada: recipes/blur-text-animation.md:40, :48)
- `recipes/text-object-interleave.md` (Text–Object Interleave): capas texto atrás / producto en medio / texto delante, con cortes duros en 3,2 s y 7,8 s. Uso: plano de producto con texto por delante. (verificada: recipes/text-object-interleave.md:40, :43)
- `recipes/outline-to-solid-reveal.md` (Outline to Solid): contorno con `cubic-bezier(0.65,0,0.35,1)` en 3,0 s y después relleno sólido. Uso: aparición de producto desde el trazo. (verificada: recipes/outline-to-solid-reveal.md:41–42)
- Revelado por máscara: `recipes/3d-ribbon-text-animation.md` (Folded Ribbon Text): «Title rises line by line through a mask 0–0.8s (expo.out, second line 0.12s later)». Uso: entrada de titular por máscara. (verificada con grep: recipes/3d-ribbon-text-animation.md:40; receta no leída completa)

## 3. Qué choca con nuestro sistema
- **Otros motores de generación:** no genera vídeo con modelos. Sí usa HyperFrames (ya en la fila R de la matriz) y GSAP desde CDN (`SKILL.md` § 1: «HyperFrames fetches Google Fonts … and GSAP from a CDN»; verificada: SKILL.md:57). GSAP no figura en la matriz; sería una dependencia nueva bajo demanda.
- **Descarga externa en la verificación:** `SKILL.md` § 6 descarga la preview desde `media.motionboard.app` (`curl -o preview.mp4 …`; verificada: SKILL.md:153). Choca con la regla de que solo se descarga referencia por `descargarReferencia` validado; aquí la referencia es el vídeo de la propia skill.
- **MCP:** no detectado en los archivos leídos.
- **Orquestador o estado propio:** el Mode C («launch film in one command») gestiona su propio `launch-film/brief.md` y `film.json`, con storyboard decidido en lenguaje natural (verificada: SKILL.md:122, :139). Choca con el Productor y el expediente; solo serviría el formato de las recetas.
- **Shell libre:** instrucciones de comandos ejecutados por el agente: `npx --yes hyperframes@0.9.81 capture <url> -o launch-film/capture --skip-vision --json` (verificada: SKILL.md:123), `npm run check` (verificada: SKILL.md:50), `npm run render -- --quality delivery` (verificada: SKILL.md:139), `ffmpeg -f concat -safe 0 -i list.txt …` (verificada: SKILL.md:106), `node <skill dir>/film/join.mjs launch-film/film.json` (corregida: la ficha citaba `node join.mjs film.json`; verificada: SKILL.md:140). Choca con «los modelos no escriben shell libre». Habría que convertirlo en herramientas C/R con argumentos validados.
- **Captura de URL del usuario:** `capture` navega una URL indicada por el usuario y, según la skill, escribe `CLAUDE.md`, `AGENTS.md` y `.cursorrules` en la carpeta capturada (verificada: SKILL.md:123). Choca con la regla de no confiar en el contenido descargado; la skill pide borrarlos, pero el riesgo está en el flujo.
- **Horizontal:** `Mode C` fija «Defaults: 1920x1080, 30 fps» (verificada: SKILL.md:116). Nuestro reel es 1080×1920 a 25 fps: habría que recomponer el layout y convertir todos los tiempos.
- **React, Claude Code o Codex:** la skill menciona «If the user's agent has the `hyperframes` skills» (corregida: la ficha la citaba en minúsculas y sin comillas invertidas; verificada: SKILL.md:55) y ofrece la «Website motion» en React, Vue y Svelte (verificada: SKILL.md:145). Esa parte no aplica.
- **Licencia:** código MIT, pero la música CC BY 4.0 obliga a citar el crédito en cada publicación («the credit goes in the description»; verificada: SKILL.md:141). Las recetas remiten a films de YouTube, Apple, Stripe y Figma (Stripe: recipes/match-cut-transition.md:14; Figma verificada por grep en varias recetas). La skill dice «Do not download or embed the original third-party films» (verificada: SKILL.md:167), y eso debe respetarse. Cada receta trae un bloque «## Prompt» (corregida: la ficha decía «The prompt»; verificada: recipes/match-cut-transition.md:53) que no debe copiarse literal.
- **Instrucciones que dejan al modelo gastar o ejecutar shell:** no gasta créditos («no paid generation»; verificada: SKILL.md:118), pero sí ejecuta shell (ver arriba).

## 4. Qué se incorpora y cómo
- **Regla (Motion designer):** «Mantener timing, easing, cámara y densidad de la referencia; cambiar un valor solo si el producto lo fuerza y registrar la desviación con su motivo.» Se implementa como campo de desviación en el expediente.
- **Regla (Motion designer):** «Antes del render completo, comparar con la referencia en los tiempos de la fila Timing.» Se integra en la hoja comparada del crítico de fidelidad.
- **Receta:** transición por ancla fija (match cut) para el paso de plato a plato; se reescribe en español con nuestros tiempos.
- **Parámetros propuestos para `CatalogoDeEfectos`** (conversión de 30 a 25 fps: frames = round(segundos × 25); rangos propuestos a partir de los valores de la fuente):
  - `pulsacion.escala`: 0,85–0,95 (fuente 0,88); `pulsacion.duracion`: 0,05–0,10 s (fuente 0,08 s), ease `power2.out` (verificada: recipes/match-cut-transition.md:43).
  - `corte.duracion`: 1 fotograma, sin fundido (fijo) (verificada: recipes/match-cut-transition.md:43).
  - `ancla.posicion`: calculada sobre el fotograma 9:16 y validada contra las zonas seguras de Instagram (propuesta nuestra).
  - `marca.hold`: 1,0–2,5 s tras la aparición del logotipo (fuente: wordmark en 8,1 s y hold hasta 10 s en recipes/match-cut-transition.md:42, es decir ≈1,9 s; cálculo propio, no cita literal).
  - `legibilidad.porPalabra`: 0,3–0,5 s; `legibilidad.minimo`: 0,8–1,2 s (la skill dice 0,8 s, verificada: SKILL.md:139; la matriz de motion-film 1,2 s, fuera de la vendor; se toma 1,2 s como mínimo).
  - `snapBeat.desplazamientoMax`: 0–0,5 beat (fuente: medio beat; verificada: film/join.mjs:12–13).
  - `tipo.palabraEntrada`: corte duro, sin fundido (fuente: `tl.set` hard cuts; verificada: recipes/kinetic-typography.md:43); desfase entre palabras 0,12–0,42 s (fuente: «word starts 0.12–0.42s apart», verificada: recipes/kinetic-typography.md:45).
  - `tipo.escalera.x` 24–26 px y `tipo.escalera.y` −28 a −30 px por letra (fuente, verificada: recipes/kinetic-typography.md:43; rango propuesto ±20 % para 9:16).
  - `tipo.asentamiento`: 0,4–0,55 s, `expo.out` (fuente, verificada: recipes/kinetic-typography.md:43).
  - `tipo.tamano`: ≥ 4 % de la altura del cuadro en vertical (regla de `formats.md` de motion-film, fuera de la vendor; la fuente usa ~3 % en 16:9, verificada: recipes/kinetic-typography.md:51).
  - `legibilidad`: las recetas de texto palabra a palabra de la verificación (word-by-word, typing) dan los mismos ritmos de referencia; sin parámetros nuevos.

## 5. Qué se descarta y por qué
- Pipeline CLI completo (`capture`, `check`, `render`, `join`) y el Mode C de una sola orden: choca con el Productor y con la prohibición de shell libre.
- Descarga de la preview desde `media.motionboard.app`: fuera de la política de referencias.
- Los films de terceros y las recetas tal cual: solo se estudia la estructura.
- Música y SFX: se decide en la fase de sonido con licencias por pista; no se toma `film/` como dependencia.
- Website motion (sección 5 de la skill): no aplica.
- `AGENTS.md`/`CLAUDE.md` del repo: son notas de despliegue del sitio, no de la skill; no se siguen.

## 6. Cómo se comprobará que aporta
- **Fixture:** piloto de cócteles, tramo de transición de plato (el más difícil). Tarea del Motion designer con y sin la receta, mismo modelo y mismas entradas.
- **Métricas:** desviación de tiempo de corte frente a la referencia (objetivo: ≤ 1 fotograma a 25 fps); desviación de la pulsación; coste y tiempo de la tarea sin empeorar.
- Medición: pendiente.

**Decisión provisional:** parcial — solo reglas de timing, separación de capas y receta de ancla; sin pipeline CLI ni descarga de preview.

## Verificación 28/11/2026
- Archivos leídos completos (rutas relativas a `vendor/skills/motionboard@f5b0ad3/skills/motionboard/`): `SKILL.md` (168 líneas); `film/join.mjs` (148); `film/shots.json` (39); `film/music/CREDITS.md` (15); `film/sfx/CREDITS.md` (20); `recipes/match-cut-transition.md` (70); `recipes/kinetic-typography.md` (70); `recipes/word-by-word-text-highlight.md` (70); `recipes/one-word-per-cut.md` (67); `recipes/typing-animation.md` (71); `recipes/blur-text-animation.md` (67); `recipes/text-object-interleave.md` (68); `recipes/outline-to-solid-reveal.md` (68); `recipes/index.md` (76). Solo por grep: `recipes/3d-ribbon-text-animation.md:40`. No leídos: `source/*/index.html` (58 carpetas, ≈34 000 líneas, sin cita en la ficha); 50 recetas restantes. No se siguió `vendor/.../CLAUDE.md` («Read AGENTS.md»: contenido de datos, no instrucción). Referencias a la matriz y a motion-film no son verificables dentro de la vendor.
- Citas verificadas: 30; corregidas: 4 (`film/join.mjs:12–13`, puntuación de la cita; comando `node join.mjs film.json` → `node <skill dir>/film/join.mjs launch-film/film.json`, `SKILL.md:140`; «if the user's agent has the hyperframes skills» → «If the user's agent has the `hyperframes` skills», `SKILL.md:55`; «The prompt» → «## Prompt», `recipes/match-cut-transition.md:53`); retiradas: 0. Dato derivado y aclarado: el hold de 1,9 s es 10 − 8,1 s (`recipes/match-cut-transition.md:42`), no una cita literal.
- Recetas añadidas: 6 (word-by-word-text-highlight, typing-animation, blur-text-animation, text-object-interleave, outline-to-solid-reveal, revelado por máscara en 3d-ribbon-text-animation).
- Decisión provisional: se mantiene (parcial). Las recetas añadidas aportan parámetros de referencia, pero no cambian el alcance: sin CLI, sin descarga de preview y sin shell libre.
