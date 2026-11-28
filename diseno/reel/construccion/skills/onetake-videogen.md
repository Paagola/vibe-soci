# onetake-videogen
**Procedencia:** repo `Nael-Nathanael/onetake-videogen`, commit `f2e28d8` (cabecera completa en `vendor/skills/onetake-videogen@f2e28d8/`), raíz del repo. Archivos leídos: `SKILL.md` (líneas 1-140 de 251), `scripts/check.py` (cabecera y líneas 1-40 de 170), `references/motion.md` (solo encabezados), `README.md` (sección «Licensing notes»), `LICENSE` (cabecera, MIT). SPDX: `MIT`. Confirmado en `LICENSE` («MIT License, Copyright (c) 2026 Nael Nathanael») y en `README.md` («This repo: MIT»). Aviso: el README indica que se apoya en OneTake (leejersey, licencia declarada MIT en su README) y en `video-gen-skill` (vincentfranstyo, MIT); esas licencias no se han verificado en sus repos. Dependencia relevante: Remotion, con condiciones de empresa (más de 3 personas requiere licencia de empresa). SHA-256: `SKILL.md` `e8907819f6ee430180f19b737eef41e9fe652203ab2850be6dab4b08dbbc6d48`; `scripts/check.py` `72994d6c2c45843d5d6e662a6f649dcfa507edfc8666bab08a9eeb1e61b5f253`. Fecha de revisión: 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Crítico editorial/social (ritmo y hechos), Crítico de fidelidad (texto medido en el fotograma asentado) y Documentalista (reglas sobre cifras y procedencia). Contrato: `VisualReviewReport` y campos de fuentes del expediente. Excluida de la ruta comercial por decisión del proyecto, aunque la licencia es MIT.

## 1. Qué decisión o tarea de nuestro flujo mejora
Control de calidad antes de renderizar: que ninguna escena quede quieta demasiado tiempo, que el texto no se corte ni caiga en la banda de subtítulos, y que cada cifra o afirmación del reel tenga fuente.

## 2. Qué contiene de valor (citas exactas)
- `SKILL.md` § «Keep it exciting, keep it short (all modes)»: «Something changes every 2–4 s»; «No static stretch over 4 s»; «Hook in the first 3 s».
- `SKILL.md` § «Facts, sources and likenesses (all modes)»: «Never invent a fact, number, price, date, quote, feature or testimonial»; «a number on screen matches its source to the digit»; «Say what is generated» (lista de lo generado con modelo en el expediente).
- `scripts/check.py`, cabecera: «no scene holds the same picture for over 6 s»; después se mide «one settled frame per scene»: «nothing cropped or inside the side margins, nothing in the caption band, every font loaded».
- `scripts/check.py`, constantes: `MAX_HOLD = 6.0`, `MIN_READ = 0.8` (tiempo mínimo de lectura de un punto).
- `references/motion.md` § «Verify motion»: fotogramas en tiras alrededor de cada entrada, salida y evento, no fotogramas sueltos.

## 3. Qué choca con nuestro sistema
- **Motor local propio:** GPU NVIDIA, `install.sh`, `~/OneTake`, modelos locales de voz (VoxCPM2) y clonación de voz; no encaja en Nano Banana Pro ni en Magi 2.
- **Orquestador propio:** `make-video`, `brief.md`, confirmación con `AskUserQuestion`. Choca con el Productor.
- **Formato:** 720p60; nuestro formato es 1080×1920 a 25 fps.
- **Shell libre:** `scripts/run.sh` y llamadas a scripts desde el agente.
- **Remotion:** condiciones de licencia por tamaño de empresa.
- **Generación de imagen local:** ilustraciones por modelos locales, contrario a la política de imagen.

## 4. Qué se incorpora y cómo (solo ideas para reescritura independiente, sin copiar)
- Regla de cambio por tramo: umbral de quietud de 4 s y tope de 6 s por escena, como comprobaciones deterministas sobre el `TimelineManifest`, dentro del Crítico editorial.
- Texto medido en el fotograma asentado (márgenes, banda de subtítulos, fuentes cargadas). Reutilizar el OCR y `verificarTratamiento` existentes, sin módulo nuevo.
- Reglas de hechos: cada cifra del reel lleva fuente en el expediente; cada elemento generado por modelo se lista en la comanda.
- Lectura en tiras de fotogramas alrededor de cada entrada y salida para revisar movimiento.

## 5. Qué se descarta y por qué
- El pipeline completo, el motor local, la clonación de voz, la composición Remotion y el formato 720p: fuera de la matriz y de la política de modelos.
- `make-video` y la capa de confirmación: nuestro Productor ya gestiona aprobaciones.

## 6. Cómo se comprobará que aporta. Medición: pendiente.
Fixture: un reel de prueba de la fase de montaje y el piloto de cócteles. Medir: (a) falsos positivos y negativos de la regla de quietud frente a una inspección manual de tiras; (b) número de cifras sin fuente en el texto del reel (objetivo 0); (c) fotogramas con texto en la banda de subtítulos. Medición pendiente.

**Decisión provisional:** descartar — motor local y orquestador propio; solo reglas de quietud, texto y fuentes para reescritura propia (la licencia MIT no es el motivo de exclusión).
