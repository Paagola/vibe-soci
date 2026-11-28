# video-shotcraft
**Procedencia (dos repos, una sola ficha):**
- **A, original y más completo:** https://github.com/Vincentwei1021/video-shotcraft · commit 85ad62d · ruta `vendor/skills/video-shotcraft-vincentwei1021@85ad62d/`. Árbol de 1227 archivos (clon superficial, un commit). Fecha de commit 2026-11-28 02:23 +0800, que equivale a 2026-11-27 18:23 UTC: desfase de zona horaria, mismo día que la revisión en UTC.
- **B, copia:** https://github.com/digitalpublisher/video-shotcraft · commit 457f3a1 (2026-10-03) · ruta `vendor/skills/video-shotcraft-digitalpublisher@457f3a1/`. Árbol de 861 archivos. Su `NOTICE` dice ser una «unmodified copy» del original, que «is no longer available there»; el original sí está accesible (A), y el árbol de B difiere de A en 666 entradas (faltan `ClipCard.tsx`, `assets/scripts/sfx-source.py` y sus tests, `showcase`, `README_RU/TR/TW`; B añade `AUDITION-2026-07-27.md` y `assets/audio/sfx/`). No se puede afirmar que sea idéntico ni verificar si son modificaciones o una versión anterior (sin historial).

**Conteo de fichas corregido:** la carpeta `references/shots/` de A contiene **124 fichas** (11 familias de cámara y transición; más `ATTRIBUTION.md`). `gallery/api/library.json` dice `cardCount: 124` y `styleCount: 150`. El README habla de «152 cards / 209 styles». Se toma 124 fichas como número real de cartas en el repo.

**Lectura realizada:**
- Completas: `SKILL.md` (A y B); `NOTICE` (B); `references/shots/camera/basic-3d-scene.md` (A); `LICENSE` solo cabecera (Apache-2.0, A y B).
- Parciales: `references/pipeline.md` (A, 60 líneas); `references/aesthetic-rules.md` (A, 30 líneas); `assets/scripts/sfx-source.py` (A, cabecera 25 líneas); `README.md` (A y B, 40 líneas).
- Cabecera de las 124 fichas de `references/shots/` (líneas 3–6: 一句话, 适用, 时长, 能量), de todas las familias. Para la familia de cámara se leyó además la cabecera de las 10 fichas; para `overhead-camera-moves.md`, `spotlight-hero-card.md` y `space-camera-moves.md` se leyeron la tabla de parámetros y «已知坑» (grep de secciones).
- No leídos: los cuerpos completos de 123 fichas; `gallery/` (≈200 fichas y HTML); `template/`; `demos/` (TSX); `workbench/`; `jianying-export/`; `publish/`; `references/sound-design.md`, `sfx-sourcing.md`, `music-beat-sync.md`, `final-review.md`, `guided-free-creation.md`, `workbench.md`, `publish-upload-post.md`; `sequences/`; `agents/`.

**Licencia:** Apache-2.0 (`LICENSE`, A y B). Remotion tiene licencia propia (gratis para individuos y equipos pequeños; las empresas pueden necesitar pago, según la skill). Las pistas de `assets/audio/bgm/` y los SFX de Freesound tienen condiciones por archivo (`ATTRIBUTION.md` no leído).
**sha256 SKILL.md:** A 9e6b2d68f50cae3d5405178d35d2bd305ee2045691fa726b63bae3ab8bb62e6b · B c1bb822f81aeec6360c7059f6b3d2299f0fe048fc53b59598f0f16611a342186
**Fecha de revisión:** 27/11/2026 · **revisado por:** subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Director de foto y arte (`ShotContract` con nombre de movimiento, duración y reposo); Director de movimiento (parámetros de cámara para el compilador de prompt Magi 2, que debe ser ≤ 4 s por control); Analista de referencias (vocabulario para describir tramos). Sonido: descartado.

## 1. Qué decisión o tarea de nuestro flujo mejora
Nombra y dimensiona movimientos de cámara para el `ShotContract` de producto y bebida en 9:16. El Director de movimiento escribe la sección CAMERA del prompt de Magi 2 con un movimiento con nombre y una duración. Los parámetros de ritmo (reposos, vuelos) fijan la cadencia del plano.

## 2. Qué contiene de valor (solo lo leído)
- `references/aesthetic-rules.md` § 节奏（R）, R1: «关键信息落定后必须呼吸，品牌字标 hold 满 1 秒». Tras asentarse la información clave, el plano respira; el logotipo queda ≥ 1 s. Precedente: el autor corrigió el hold en el sitio equivocado.
- `references/aesthetic-rules.md` § R2: «速度感来自加速度，不是匀速快；群体运动挂物理隐喻，收尾留 0.5s 停顿». La velocidad sale de la aceleración; el movimiento de grupo termina con 0,5 s quieto.
- `SKILL.md` § 核心理念 4: «品牌字标落定 hold ≥1s、批量动效收尾留 0.5s 静止、开场主体动作给足 3s».
- `SKILL.md` § 核心理念 8: «制作者对自己的产出有确认偏差，首检永远不能交给用户». Revisión por agente independiente.
- `references/shots/camera/basic-3d-scene.md` § 动效核心: «camera = stepTransform.inverse()» (la cámara es la inversa de la pose del elemento).
- `demos/camera/basic-3d-scene/Basic3DScene.tsx:19`: «hop 拉远 30%» (la frase no está en `basic-3d-scene.md`) (0 = sin sensación de espacio; > 50 % cada tramo parece vista general); «聚焦衰减 opacity 0.22 底 + blur 7px 峰»; «perspective 2600px … 与最大 |z|（850）比值约 3:1».
- `camera/overhead-camera-moves.md` § 参数表, fila A 俯角: «rotateX 86°（f0–20 极缓 creep 到 83°）→ −2.2°（f60）→ 0°（f70）… transformOrigin 50% 100%（下沿铰链）». Sirve como movimiento **top-down que se levanta a plano frontal** (tilt-reveal, 120 f = 4 s). Lo mismo: «过冲幅度 ≤3°，再大读作弹簧不是机位».
- `camera/overhead-camera-moves.md` § 参数表, fila B: «overhead-tabletop-drop … 140f（4.7s）» (descenso desde la vista cenital en mesa).
- `camera/space-camera-moves.md` § 两式选型, C 速度曲线: «主俯冲 25f Easing.in(cubic) 吃 82% 行程 → 气垫 20f Easing.out(poly(5)) 走 18% → 落定 hold 36f»; «切换帧速度骤降 = 气垫顶住的体感；82/18 比例比帧数更关键». Descenso vertical (dolly/push-in en picado), 105 f = 3,5 s.
- `camera/tension-camera-moves.md` (cabecera): A «bullet-time 冻结环绕» (5–6 s) y B «pull-back 拉远孤立» (情绪). Órbita alrededor de un objeto detenido y alejamiento.
- `opening/spotlight-hero-card.md` § 动效核心: «开灯是"推闸"» (comillas ASCII en `spotlight-hero-card.md:15`) y «hold 段暗场 ±1.2% 极缓呼吸»; cabecera: «时长: 172f（约 5.7s；锁定 f34 → 触地 f142 → 30f 真静止 hold）». Foco de luz sobre un objeto único, con reposo de 30 f.
- `camera/crash-zoom-punch.md` (cabecera): «全景一拍急推到目标特写（6f）». Empuje de 6 f: demasiado corto para un control de Magi de 4 s; solo sirve como transformación en post.
- `SKILL.md:103`: «复刻既有页面必须用真实截图» (en `references/pipeline.md:194` aparece «复刻默认走真实截图»). Coincide con «píxeles de marca reales».
- `assets/scripts/sfx-source.py` (cabecera): patrón de procedencia por archivo (licencia, hash, medición). Solo el patrón.

**Mapa de familias para producto o bebida en 9:16 con Magi 2** (lectura de cabecera de las 124 fichas):

| Familia (fichas) | Ficha | Sirve para producto/bebida 9:16 | Nota |
|---|---|---|---|
| camera (10) | overhead-camera-moves A | **Top-down** (picado que se levanta a frontal) | 4 s, ok con control de Magi |
| camera | overhead-camera-moves B | Top-down, descenso a mesa | 4,7 s: partir en dos controles |
| camera | space-camera-moves C | **Push-in / dolly descendente** (picado a plano) | 3,5 s |
| camera | tension-camera-moves A | **Órbita / macro alrededor de objeto** | 5–6 s: partir |
| camera | tension-camera-moves B | Pull-back de aislamiento | 5–6 s |
| camera | crash-zoom-punch | Push-in brusco | 6 f: solo post (transformación de F/C), no Magi |
| camera | crane-rise-reveal (opening) | Grúa vertical de detalle a plano general | Sí, con tiempos ajustados |
| camera | depth-layer-moves | Paralaje por capas planas | Solo con plate en capas |
| camera | steep-tilt-glide, graze-face-tour, cursor-flyover, terminal-3d | UI de pantalla | No |
| opening | spotlight-hero-card | **Macro/hero de un objeto con luz de foco** (30 f de reposo real) | 5,7 s: partir |
| effects | spotlight-sweep-moves (A, C), light-play-moves (B) | Luz de hero sobre producto oscuro, barrido de brillo | Post (luz 2D), no generación |
| transition | shot-transitions, mask-wipe, whip-pan | Empalme entre planos Magi | Post |
| — | ninguna | **Vertido (líquido)** | **Hueco**: no hay ficha; el prompt de Magi se escribe sin fuente |
| — | ninguna | **Gesto de mano** | **Hueco**: no hay ficha |
| typography, rhythm, data, outro, interaction, ui-entrance | — | Textos, paneles, UI | No para Magi |

## 3. Qué choca con nuestro sistema
- **Otros motores:** Remotion (React/TSX) como renderizador; Three.js con `@react-three/fiber` (`assets/lib/FlatPanel`). Choca con HyperFrames (R) y con no añadir motores.
- **Generación:** la skill dice que no es generador de vídeo. No choca en ese punto.
- **MCP:** no detectado en los archivos leídos.
- **Orquestador o estado propio:** `SKILL.md` define tres modos de creación y un pipeline de ocho fases con agentes que avanzan sin esperar («Agent 自主推进，不逐阶段等待确认»). Choca con «el Productor (código) es el único que gasta, avanza la comanda y aprueba». Incluye `workbench/` con servidor en el puerto 5198.
- **Shell:** `node workbench/scripts/open.mjs`, `npx remotion still`, `npx remotion render src/index.ts AiflPromo out/promo.mp4`, `python3 assets/scripts/sfx-source.py`, `python3 -m http.server 4178`, `gallery/fetch-media.sh`, `npm test`.
- **Horizontal:** `SKILL.md` declara «当前 focus 是 web/桌面产品宣传片». No se ha verificado el formato del template.
- **React, Claude Code, Codex:** la descripción dice «Claude Code or Codex»; la librería es TSX y `three`.
- **Licencia y atribución:** Remotion, BGM y SFX de Freesound con condiciones propias. La skill pide citar a la autora al publicar (`SKILL.md` § 交付收尾, punto 1); no corresponde a nuestro producto.
- **Publicación y terceros:** `publish/upload_post.py` envía el vídeo a TikTok, Instagram, YouTube, LinkedIn y X con `UPLOAD_POST_API_KEY`. `SKILL.md` § 交付收尾, punto 2, invita a enviar la pieza a una galería pública. Ambos chocan con no distribuir fuera del expediente.
- **Instrucciones que dejan al modelo decidir material o ejecutar shell:** «Agent 自主决定视觉方向、镜头映射、分镜、素材和音频»; comandos de shell listados arriba.

## 4. Qué se incorpora y cómo
- **Regla (Director de movimiento, R1):** «Un logotipo o dato clave queda quieto ≥ 1,0 s antes del corte.» Parámetro `marca.holdMinimo` = 1,0 s (rango 1,0–1,5 s).
- **Regla (Director de movimiento, R2):** «Los movimientos de grupo aceleran y terminan con 0,5 s quietos.» Parámetros: `grupo.quietudFinal` 0,4–0,6 s; `grupo.aceleracion` no lineal.
- **Movimientos con nombre para `ShotContract` de Magi 2** (cada uno con su duración ≤ 4 s por control; las fichas que pasan de 4 s se parten en dos controles):
  - `picadoAFrontal` (overhead-camera-moves A): rotateX 86° → 0°, eje inferior, 120 f = 4 s a 30 fps → 100 f a 25 fps (≈ 4 s), sobreoscilación ≤ 3°.
  - `descensoVertical` (space-camera-moves C): 82 % del recorrido con ease-in cúbico y 18 % con poly(5); reposo 36 f → 1,4 s a 25 fps.
  - `orbitaMacro` (tension-camera-moves A): 5–6 s; dividir en 2 controles de 3 s con un corte en un reposo.
  - `hero` (spotlight-hero-card): reposo 30 f → 1,2 s; movimiento del foco de 2 s; el resto, post.
- **Parámetros de cámara para `CatalogoDeEfectos`** (a 25 fps):
  - `camara.hop`: 0,15–0,40 (fuente 0,30). Más de 0,5 cambia el plano a vista general.
  - `camara.paradaS`: ≥ 1,0 s (fuente ≥ 30 f a 30 fps).
  - `camara.opacidadFueraFoco`: mínimo 0,20–0,40 (fuente 0,22).
  - `camara.desenfoqueMax`: 4–8 px (fuente 7 px).
  - `camara.perspectivaRatio`: perspectiva ≈ 3 veces la mayor |z| (fuente 2600 px / 850 px).
  - `camara.sobreoscilacionMax`: ≤ 3° en giros (fuente de overhead-camera-moves).
- **Regla de cámara (R):** la cámara se calcula como inverso de la pose del elemento; función pura del tiempo.
- **Regla de procedencia:** cada pista o SFX con archivo, licencia, hash y medición, como `sfx-source.py` (solo el patrón).

## 5. Qué se descarta y por qué (con la corrección tras leer las fichas)
- **Se corrige la decisión:** la versión anterior descartaba la skill sin leer sus fichas de cámara. Tras leerlas, cuatro movimientos (picado a frontal, descenso vertical, órbita macro y foco de hero) son útiles para producto en 9:16 con Magi 2. La skill sigue descartada como paquete; de sus fichas solo se toman esos movimientos y las reglas R1 y R2.
- **Huecos:** no hay ficha de **vertido** ni de **gesto de mano**; el prompt de esos planos no tiene fuente en esta skill.
- **Descartado:** Remotion, Three.js, workbench, publicación (`upload_post.py`), galería, `sfx-source.py` (Freesound: descarga y raspado de páginas de terceros), Ink Press (`template/`, formato horizontal no verificado), `crash-zoom-punch` como movimiento de Magi (solo post), UI-only (`graze-face-tour`, `steep-tilt-glide`, `cursor-flyover`, `terminal-3d`).

## 6. Cómo se comprobará que aporta
- **Fixture:** piloto de cócteles (plano de vertido/bebida, si existe en su guion) y Torre de Vega (plano de producto a cenital). Con y sin los movimientos con nombre, mismo modelo de Magi 2 y las mismas entradas.
- **Métricas:** cumplimiento de `marca.holdMinimo` y `camara.paradaS` en el máster (objetivo 100 %); acierto del movimiento pedido según la revisión del crítico de fidelidad; número de brutos rechazados; coste y tiempo sin aumentar.
- Medición: pendiente.

**Decisión provisional:** parcial (corregida desde «descartar») — de las 124 fichas, solo cuatro movimientos de cámara (picado a frontal, descenso vertical, órbita macro, foco de hero) y las reglas R1 y R2 se reescriben para `ShotContract`; la skill completa, su pipeline y sus herramientas se descartan.

## Verificación 28/11/2026
- **Lectura completa de los archivos marcados como parciales:** `references/pipeline.md` y `references/aesthetic-rules.md` (leídos enteros en esta pasada); `README.md` (344 líneas) y `assets/scripts/sfx-source.py` (415 líneas), por lectura en solo lectura. Ninguno de los cuatro tiene instrucciones de gasto o de generación automática. Sí tienen comandos de shell, red y publicación, que se descartan.
- **Cámara:** `overhead-camera-moves.md`, `space-camera-moves.md`, `tension-camera-moves.md`, `opening/spotlight-hero-card.md` y `camera/crash-zoom-punch.md`, leídos completos. Sin menciones a MCP. Hay menciones a Remotion (`Easing.poly`, `Easing.out`) que no se toman.
- **Citas:** 18 verificadas con ruta:línea, por ejemplo `references/shots/camera/basic-3d-scene.md:13, 18, 30`; `overhead-camera-moves.md:5, 22, 30`; `space-camera-moves.md:31`; `tension-camera-moves.md:3`; `spotlight-hero-card.md:5, 21`; `crash-zoom-punch.md:3`; `references/aesthetic-rules.md:23, 28`; `SKILL.md:131, 165`. 4 corregidas y 0 retiradas.
  - `pipeline.md` no contiene «复刻既有页面必须用真实截图» (`SKILL.md:103`).
  - «开灯是『推闸』» con comillas CJK no aparece: el texto usa comillas ASCII (`spotlight-hero-card.md:15`).
  - R2 dice «收尾留 0.5s 停顿», no «静止».
  - «hop 拉远 30%» está en `demos/camera/basic-3d-scene/Basic3DScene.tsx:19`, no en `basic-3d-scene.md`.
- **Decisión:** sin cambio. Sigue parcial.
