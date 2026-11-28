# onetake
**Procedencia:** repo `feitangyuan/onetake`, commit `4e024be4c6c696b260f39a35aee6bd56d303b679`, raíz del repo. Clon en `vendor/skills/onetake@4e024be/`. Archivos leídos: `SKILL.md` (completo, 269 líneas), `scripts/analyze_ref.py` (completo, 154 líneas), `scripts/frame_diff.py` (completo, 45 líneas), `LICENSE` (cabecera). Licencia: `LICENSE` = «Required Notice: Copyright (c) 2026 Patrick. onetake is free for noncommercial use only.» + «PolyForm Noncommercial License 1.0.0». SPDX: `PolyForm-Noncommercial-1.0.0` (no comercial). Confirmado también en el campo `license` del front matter de `SKILL.md`. SHA-256: `SKILL.md` `f79b9dfc97f4202a32f8fc833a7693ac7b4fac8b913b800745a7cb44754345e9`; `scripts/analyze_ref.py` `fa8e0f2977df6171a89bd03cce7856453ba157e3b5136c0e9ef7b99d781dd8d7`; `scripts/frame_diff.py` `aecde6e5d552ddc7bf7a45519a9f3c092d818811f73d5c1e62618198138062c8`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Analista de referencias (fase 1, `AnalisisDeReferencia` con una fila por tramo y banda) y Crítico de fidelidad (comprobación lado a lado). Ruta comercial: excluida por licencia; solo se usa como inspiración para reescritura independiente.

## 1. Qué decisión o tarea de nuestro flujo mejora
Medir el ritmo de la referencia en números antes de componer (cuándo se mueve, cuánto está quieta, cuántos cortes, a qué velocidad y con qué curva) y comprobar después que el máster conserva ese ritmo.

## 2. Qué contiene de valor (citas exactas)
- `SKILL.md` § «1 · Deconstruct the reference before touching anything»: «The energy map says *when* the film moves; the `motion:` line says *how*». La referencia de su caso «was **34 % dead-still**, had **7 hard cuts**».
- `SKILL.md` § «Hard rules»: «**Never cut on a metronome.** Equal shot lengths read as slides»; «Never let the frame be always in motion. Rests are what make the bursts land; the reference is still a third of the time».
- `scripts/analyze_ref.py`, cabecera: energía por fotograma a 12 fps, «one char per 1/12 s»; «moves cut from it with their t80 (… .23 is an expo snap, .67 a symmetric S-curve)»; detección de «smear» como motion blur (umbral `SMEAR_BLUR = 0.78`).
- `SKILL.md` § «8 · Verify before showing»: prueba de continuidad «carry score < 0.5» (una pieza que reemplaza en vez de arrastrar falla); prueba de encuadre con `__meta.inFrame`.
- `scripts/frame_diff.py`, cabecera: congelar una versión aceptada y comparar fotogramas píxel a píxel para cambios que no deben tocar lo ya medido.

## 3. Qué choca con nuestro sistema
- **Licencia no comercial:** PolyForm NC prohíbe el uso comercial. Ningún texto, código ni script se copia.
- **Shell escrito por el modelo:** el protocolo indica al agente ejecutar `python3 scripts/...` con argumentos libres. Nuestra regla prohíbe el shell libre.
- **Motor y orquestación propios:** su propio protocolo de 8 pasos, composición HTML con `window.__seek(t)` y `render.py` con Chrome, en vez de HyperFrames y del Productor.
- **Horizontal y 4K:** 1920×1080 por defecto y 3840×2160 a 60 fps en el render final; nuestro formato es 1080×1920 a 25 fps.
- **Dependencias fuera de política:** Kokoro (TTS), faster-whisper, y referencias a Blender por MCP en `references/3d.md`.

## 4. Qué se incorpora y cómo (solo ideas para reescritura independiente, sin copiar)
- Medir la energía de la referencia por tramo (diferencia de luminancia entre fotogramas muestreados) como campo de `AnalisisDeReferencia`, calculado con ffmpeg y lógica propia en TypeScript.
- Calcular la curva de cada movimiento a partir del flujo óptico (proporción del recorrido antes del 80 %) como herramienta C determinista, para elegir la curva en el `CatalogoDeEfectos`.
- Checks del Montador: duración de plano variable (ratio entre el plano más corto y el más largo) y tramos de quietud por debajo de un umbral. Son reglas nuestras, no copia de los scripts.
- Comparación píxel a píxel del máster antes y después de un cambio, para cumplir «No se mueve lo ya medido».

## 5. Qué se descarta y por qué
- Código de los scripts y texto de `SKILL.md`: licencia NC.
- Orquestador por protocolo, composición HTML, `render.py`, `record_footage.py`, voz y música de muestra: motor y dependencias fuera de la matriz.
- Las «looks» medidas de films aceptados: son estilo ajeno.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
Fixture: la referencia del piloto de cócteles (`diseno/reel/piloto-cocteles/referencia/analisis.json` y su evidencia). Comparar la tabla de tramos y bandas que produce el analista propio con y sin la métrica de energía y t80, frente a la lectura manual de las hojas de contacto. Métrica: tramos de quietud y cortes coincidentes con la referencia, y curvas de movimiento dentro de la tolerancia del catálogo. Medición pendiente.

**Decisión provisional:** descartar — licencia PolyForm NC; solo ideas de medición para reescritura propia.
