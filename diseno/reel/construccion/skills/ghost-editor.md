# ghost-editor
**Procedencia:** repo `kurbaitaev/ghost-editor`, commit `d71bdb6` (clon en `vendor/skills/ghost-editor@d71bdb6/`). Archivos leídos: `SKILL.md` (líneas 1-90 de 513), `references/UPSTREAM-LICENSE` (cabecera), `LICENSE` (cabecera), `README.md` (solo líneas de licencia). Licencia: `LICENSE` = MIT, «Copyright (c) 2026 kurbaitaev». SPDX: `MIT`. Aviso: el catálogo de `PROMPT-CONSTRUCCION-SISTEMA-REELS.md` § 4.1 lo describe como «sin licencia»; el repo sí declara MIT. Además, `references/UPSTREAM-LICENSE` atribuye MIT a otra autora (mariagorskikh), lo que indica código derivado. Los assets (`library/`, música, SFX, memes, fuentes) no están en git y tienen licencias propias según `docs/THIRD_PARTY/` (no leído). SHA-256: `SKILL.md` `8809002ae3935cb9db0ac9514fdc7bf55254da6b5b12dd79074518ae2467a55b`; `LICENSE` `e9c8e07f19177f65e4e35cc16ee2debbfea31833b0a256aa64d765a03869807d`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Montador (subtítulos con tiempos por palabra, colocación de SFX), Sonido (mezcla de SFX contra voz) y Editor de voz (solo si hay persona hablando). Contrato: `TimelineManifest` con capas y `QA SFX vs voz`. Excluida de la ruta comercial por decisión del proyecto.

## 1. Qué decisión o tarea de nuestro flujo mejora
Montaje de talking-head: elegir la mejor toma de cada frase, quitar pausas, poner subtítulos que no tapen la cara y alinear los efectos de sonido con la voz.

## 2. Qué contiene de valor (citas exactas)
- `SKILL.md` (introducción): «Nothing on screen says anything the speaker did not say. A meme is a reaction, so it lands ON or just AFTER the punchline, never before it.»
- `SKILL.md` § «Pipeline»: «face_track.py -> build/face.json (captions and cards never cover the face)».
- `SKILL.md` § «Pipeline»: «approval_sheet.py … WAIT for the user's yes» (aprobación antes de generar la versión final).
- `SKILL.md` § «Pipeline»: «qa.py -> SFX-vs-voice on a stem, A/V lengths, contact sheet».
- `SKILL.md` § «Pipeline»: «finals.py render … (refuses a reel with no current preview)» (no renderizar sin vista previa vigente).

## 3. Qué choca con nuestro sistema
- **Orquestación por Claude:** reparto de modelos (Opus para planear, Sonnet para recetas), subagentes por reel y coste de contexto de Claude. Choca con el Productor y con «los modelos no escriben shell libre».
- **Modelos y fuentes fuera de política:** Gemini Flash para `broll_vision` y `broll_qa` (no es Gemini 4 Hydrogen); Pexels, Mixkit, Wikimedia y Google Images vía Apify (scraping de terceros, términos a revisar).
- **Shell:** `bash $S/scripts/prep.sh`, `doctor.sh`, `library_restore.py` y compañía, llamados por el agente.
- **Activos sin licencia en git:** `library/` no se distribuye; cada pack tiene licencia propia.
- **Vertical y orientado a una persona:** solo aplica al editor de voz opcional.

## 4. Qué se incorpora y cómo (solo ideas para reescritura independiente, sin copiar)
- Regla de cara: ningún subtítulo ni tarjeta cubre la zona de la cara detectada (mapa de cara por fotograma, como comprobación determinista del Montador).
- Regla de timing de reacciones: un elemento de reacción va sobre el remate o después, nunca antes (criterio del Crítico editorial).
- Hoja de aprobación con un fotograma por corte y por tiempo marcado, antes de renderizar. Ya lo cubre el Productor; solo se añade la hoja.
- QA de mezcla SFX contra voz sobre una pista separada (Sonido).

## 5. Qué se descarta y por qué
- Scripts, biblioteca de SFX y memes, búsqueda de imágenes vía Apify, descarga de stock y el orquestador por Claude: fuera de política o sin licencia verificada.
- Estilos con nombre (Clean OS, Seoul list, etc.): son estética ajena.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
Sin fixture todavía: no hay talking-head en el piloto. Cuando exista, medir: (a) subtítulos o tarjetas sobre la cara (objetivo 0 fotogramas); (b) SFX con offset respecto al verbo (dentro de un fotograma); (c) tiempo de montaje con y sin las reglas. Medición pendiente.

**Decisión provisional:** descartar como skill — orquestación por Claude, fuentes fuera de política y licencias de assets sin verificar; solo las reglas de cara y timing para reescritura propia.
