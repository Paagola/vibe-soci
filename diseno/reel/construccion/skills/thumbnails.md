# thumbnails
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills · commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (`981466b`, 2026-11-23) · ruta `skills/thumbnails/` · carpeta local `vendor/skills/agents-video-editing-skills@981466b/` · archivos leídos: `skills/thumbnails/SKILL.md`; `LICENSE`; `NOTICE.md`; `package.json` (campo `license`) · licencia: `LICENSE` (MIT, SPDX `MIT`) · sha256 SKILL.md: `b34d2c97b76e26c725848fa1c0fa0933d1a55f1d627b5c99fc00f97da816a8ff` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Analista de referencias (hojas de contacto de la referencia), Montador (portada desde un fotograma del máster), Críticos de fidelidad y editorial (hoja comparada referencia ↔ máster). Contrato: `AnalisisDeReferencia` y `VisualReviewReport`.

## 1. Qué decisión o tarea de nuestro flujo mejora
Dar una vista general de un vídeo en una sola imagen (hoja de contacto) para analizar la referencia y revisar el máster lado a lado, y elegir el fotograma de portada.

## 2. Qué contiene de valor
- § «Extract frames»: `ffmpeg -i in.mp4 -vf "fps=1/10,scale=320:-1,tile=4x3" -frames:v 1 out/contact-sheet.jpg`; «Use the contact sheet to review a whole video at a glance (also useful for QA).»
- § «Pick a frame»: «Clear single subject, face visible and eyes open»; «Not a transition, blur, or half-faded frame.»
- § «Size»: vertical 1080×1920 JPG.
- § «Text rules»: «3 to 5 words»; «High contrast; use a scrim or outline».
- § «Keep it honest»: «The thumbnail must reflect the video content.»

## 3. Qué choca con nuestro sistema
- **Pillow (Python) y rutas de Windows:** el bloque «Add text with Pillow» usa `C:/Windows/Fonts/arialbd.ttf`. Choca con la pila Node y con el `MotorTexto`/fontkit propio, que es la fuente de tipografía.
- **Texto en portada:** la skill compone texto sobre el fotograma. En el reel, los rótulos van en el compositor y con `TypographySpec`.
- **Horizontal por defecto:** tamaños 1280×720 y 1200×630 para YouTube y web; no aplican.
- **Shell:** los comandos son de shell.
- **Licencia:** MIT.

## 4. Qué se incorpora y cómo
- Hoja de contacto (`fps=1/10`, `tile`) → herramienta C/F con argumentos validados, usada por el Analista (tira por tramo) y por el Crítico comparador (hoja referencia ↔ máster).
- Criterios de elección de fotograma (sujeto claro, sin transición ni fundido) → regla de selección de portada del Montador y del Analista.
- Tamaño 1080×1920 JPG para portada vertical → parámetro de `platform-export` (Reels).
- Regla de honestidad → criterio del Crítico de fidelidad.

## 5. Qué se descarta y por qué
- Bloque Pillow y sus fuentes: sustituido por `MotorTexto` y `TypographySpec`.
- Tamaños horizontales: no aplican.
- Comandos de shell: prohibidos para modelos.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (hoja de contacto de la referencia para el Analista) y Torre de Vega (hoja comparada del máster). Métrica: cobertura de tramos en la hoja (un fotograma por tramo y banda, sin huecos) y número de incidencias de fidelidad que el crítico detecta con la hoja frente a sin ella. Medición: pendiente.

**Decisión provisional:** parcial — hoja de contacto y reglas de elección de fotograma; se descarta el texto con Pillow.

## Verificación 28/11/2026

- **Archivos leídos completos (vendor/skills/agents-video-editing-skills@981466b/):** `skills/thumbnails/SKILL.md` (69 líneas). Licencia: `package.json` campo `"license": "MIT"` (línea 31) y `LICENSE` con texto MIT. SHA-256 de `SKILL.md` recalculado: coincide con el de la cabecera.
- **Citas verificadas con `grep -F` (9):** `SKILL.md`:12 (`ffmpeg -ss 12.5 -i in.mp4 …`), :18 (`tile=4x3`), :21 («Use the contact sheet to review a whole video at a glance»), :25 («Clear single subject, face visible and eyes open»), :26 («Not a transition, blur, or half-faded frame»), :34 (vertical 1080x1920 JPG), :56 («3 to 5 words»), :58 («High contrast; use a scrim or outline»), :63 («The thumbnail must reflect the video content»), :48 (`C:/Windows/Fonts/arialbd.ttf`).
- **Citas corregidas:** ninguna. **Citas retiradas:** ninguna.
- **Decisión provisional:** no cambia (parcial).
