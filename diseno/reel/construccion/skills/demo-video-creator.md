# demo-video-creator
**Procedencia:** repo `https://github.com/chacha95/demo-video-creator`, commit `7947a8b4ee9b18c056945b16911bd229d9606251` (short `7947a8b`), en `vendor/skills/demo-video-creator@7947a8b/`. Skill en `skills/demo-video-creator/`.
- Archivos leídos: `skills/demo-video-creator/SKILL.md` (completo); `references/MOTION_RULES.md` (líneas 1-25; resto por encabezados); `scripts/motion.py`, `strip.sh`, `mixcheck3.py`, `music_fit.py`, `beats.py`, `sync_audit.mjs`, `rec_output.mjs` (cabecera), `vo3_gen.py` (grep de llamada HTTP y clave); `README.md` (grep de yt-dlp); `.gitignore`; `LICENSE`.
- No leídos en detalle: `post_template.py` (117 líneas), `rec_scroll.mjs`, `rec_output.mjs` (cuerpo), `evals/evals.json`, `references/examples/*.md`, `README.ko.md`. Motivo: la decisión no depende de ellos; el `post_template.py` es FX de producto demo.
- Licencia: MIT (archivo `LICENSE`, «Copyright (c) 2026 chacha95»), SPDX `MIT`.
- sha256: `SKILL.md` `198a6b740de1ce74c96ac1fb6b54dbd72417f6b39b25cb624f2a5742af761f9b`; `LICENSE` `225172a0533e1f33d555289525fa1720c67e045d10e9037b2edbb66b098b0d9c`; `references/MOTION_RULES.md` `a1e61a3f5c55fb5560cec3313972a89c8f15f7f3e377057f088de02b4f2e4041`.
- Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Director de movimiento (métricas de QA de movimiento) y Sonido (mezcla y medición de sonoridad). Pendiente: ninguna pieza se incorpora aún.

## 1. Qué decisión o tarea de nuestro flujo mejora
- Medición de ritmo de corte y de movimiento en un vídeo ya generado: cortes sobre pulso, paradas secas, fotogramas congelados. Podría servir al QA del Montador.
- Medición de la mezcla: voz frente a música y SFX en dB.

## 2. Qué contiene de valor
- `scripts/motion.py` (líneas 1-31): calcula cortes, desviación respecto al pulso en fotogramas («frames off nearest beat»), «DEAD STOPS (fast->0 in 1 frame)» y «FROZEN HOLDS» (≥12 fotogramas con cambio < 0,08). Idea útil como métrica.
- `scripts/strip.sh`: «16 consecutive frames (0.53s @30fps) in a 4x4 sheet». Hoja de contacto de transiciones; alineada con `thumbnails` de la matriz.
- `SKILL.md` § «QA» punto 2: «Contact sheets (one frame every ~2s) look clean even when the motion is broken, which is how bad motion got shipped before.» Regla de QA: revisar transiciones en tiras de fotogramas consecutivos.
- `SKILL.md` § «Mix»: «VO about −16 LUFS, in front. Music ducks about 4–6dB only under speech.» y «Master −14 LUFS, AAC 192k.»
- `SKILL.md` § «Build»: «Each on-screen word appears 0.05–0.20s before it is spoken … Audit every line with `scripts/sync_audit.mjs` and keep a table.» Regla de adelanto de texto.
- `SKILL.md` § «Onboarding»: «Never put it in a command-line argument (use `-H @file` as above).» Buena práctica de claves, que nuestro `vo3_gen.py` equivalente también cumple.
- `SKILL.md` § «Things the user has rejected»: lista de anti-patrones (subrayados, cajas de color, bandas, strobes de 0,1 s, intros sueltas). Son preferencias de un cliente, no reglas nuestras.

## 3. Qué choca con nuestro sistema
- **Formato:** «Make a landscape 16:9 (1920×1080) ~60s product demo» y «Not for vertical 9:16 Shorts/Reels». Choca con el formato 1080×1920, 12–15 s.
- **Motores fuera de la matriz:** `HyperFrames@0.8.101` (aceptado en la ruta de motion) y **ElevenLabs** para voz y música (`vo3_gen.py`, `eleven_v4`, voz «Will» y «Choi» con ID fijo), más `playwright` para capturas. Las voces con IDs concretos y la mezcla de música generada por ElevenLabs necesitan licencia y condiciones de datos revisadas; la matriz los admite solo por API con clave en `.env`.
- **Ejecución de shell:** `SKILL.md` ordena `npx --yes hyperframes@0.8.101 render`, `sh scripts/strip.sh`, `python3 scripts/motion.py`, `node scripts/...`. Choca con «Prohibido inventar shells libres desde modelos».
- **Autonomía total:** «Work autonomously … Never ask mid-pipeline» y «Make reasonable decisions». Choca con la parada humana y el Productor como único que gasta. El coste de ElevenLabs y de la música no pasa por el Productor.
- **Yt-dlp:** solo se menciona («the `watch` skill or yt-dlp») en `SKILL.md` § «1. Reference → SPEC.md», y en `README.md` línea 82 como instalación opcional. **No hay comando ni script de descarga en el repo.** La pregunta de cómo usa yt-dlp no tiene respuesta en esta fuente.
- **Referencias de otra marca:** el flujo usa como «approved references» rutas de su propio repo (`videos/evals-hype/…`) y productos de terceros (Evals, Skillshop). No aplica.
- **Licencia MIT:** compatible, con atribución.

## 4. Qué se incorpora y cómo
- Nada se incorpora ahora. Candidato a C de QA: la lógica de `motion.py` (cortes frente a pulso, paradas secas y congelaciones) como función TypeScript que lee el máster con ffprobe y devuelve un informe; sin copiar el script.
- Candidato a regla de QA del Montador: «revisar transiciones en tiras de 16 fotogramas consecutivos, no en hojas de contacto».
- Candidato a regla de sonido: voz a −16 LUFS y máster a −14 LUFS, con medición con `loudnorm`.

## 5. Qué se descarta y por qué
- Todo el flujo de producción: formato horizontal, HyperFrames, Playwright, ElevenLabs, autonomía total y yt-dlp sin implementación.
- Las plantillas de post-producción (`post_template.py`, impactos en cada corte) y los rechazos de estilo de cliente.
- Recetas de `DESIGN.md`, `SCRIPT.md` y los ejemplos de producto.

## 6. Cómo se comprobará que aporta
- Fixture: piloto de cócteles (máster 9:16 de 12–15 s).
- Métrica: si se implementa el C de QA de movimiento, número de paradas secas, congelaciones y cortes fuera de pulso detectados en el máster, y coincidencia con lo que señala un revisor humano en el mismo máster.
- Medición: pendiente.

**Decisión provisional:** descartar — flujo horizontal con ElevenLabs y shell del modelo; solo `motion.py` queda como idea de métrica para QA, sin incorporar.
