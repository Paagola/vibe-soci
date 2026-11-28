# reel-editing-skills-do-a-fair-cut
**Procedencia:** repo https://github.com/hash-anmol/reel-editing-skills; commit `e45a9fc0456bd69873c5e346454817a9d1c4bdb4`; ruta `skills/do-a-fair-cut/`. Archivos leídos: `SKILL.md`, `Workflows/FairCut.md`, `references/ProductionContract.md`, `scripts/check_dead_air.py`, `scripts/build_ordered_concat.py`, `scripts/cut_segments_tight.py` (225 líneas) y `scripts/validate_cut_manifest.py` (72 líneas), estos dos últimos por subagente de solo lectura con resumen de ruta y símbolo. Licencia: `LICENSE` (raíz), MIT (sha256 del LICENSE `393758338a35d6cb64936211b0b3b7bf07ff0dba8bbe63882e570b8ceec5c33b`). sha256 de `SKILL.md`: `9b14efd3da73db9fa182f4a49acc54452502f1eaa5642f01344319e2418b5cc6`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).
**Agente(s) destino, fase y contrato:** Editor de voz (solo talking-head) y Montador (corte sin silencios). Fase de montaje. Contrato: silencio máximo del máster ≤ 0,15 s, comprobado por código.

## 1. Qué decisión o tarea de nuestro flujo mejora
Aporta una aserción automática de silencio en el máster final, que en nuestro sistema hoy no existe. Sirve también para comprobar el audio de voz y de sonido sin depender de la vista del modelo.

## 2. Qué contiene de valor
- `SKILL.md` § Non-negotiable invariants: «After assembly, the longest silence anywhere in the render must be <= ~0.15 s — assert it with `scripts/check_dead_air.py`, do not eyeball it.»
- `SKILL.md` § Non-negotiable invariants: «Never merge an aborted lead-in with the take that follows it.»
- `references/ProductionContract.md` § Tight-cut rules: «Internal pauses >= 0.30 s are removed… Shorter gaps stay: they are speech rhythm, not dead air.»
- `scripts/check_dead_air.py` (75 líneas): ejecuta `silencedetect=noise={noise}:d={detect_d}` por lista de argumentos (valores por defecto -35dB y 0.10), mide el silencio más largo y devuelve código 1 si supera `--max-silence` (0,15 s). Comprueba que `--detect-d` sea menor que el umbral.
- `scripts/cut_segments_tight.py` (225 líneas): detecta silencios con `silencedetect`, pone bordes en la voz con 0,05 s de margen, elimina pausas internas ≥ 0,30 s y renderiza con `libplacebo` (Vulkan). Reanudable.

## 3. Qué choca con nuestro sistema
- Otros motores de generación: no aplica al corte. `FairCut.md` § 5 usa Sarvam `saaras:v3` (API de pago de otro proveedor). Excluido.
- MCP: no usa.
- Orquestador o estado propio: escribe `analysis/verification.md` y `final-qc.json`; debe ir al expediente.
- Shell: **choca**. `FairCut.md` § 2 y § 4 dan rutas `.agents/skills/...` y comandos `python3 …` para que los ejecute el agente. El modelo no escribe shell; se llama como herramienta F.
- `cut_segments_tight.py` § riesgo: usa `project / seg["source"]`. Si `source` es absoluta, `pathlib` ignora el proyecto y lee cualquier fichero. Hay que validar la ruta contra `source/` del expediente.
- `cut_segments_tight.py` § riesgo: busca `ffmpeg` en `~/.local/bin` antes que en el PATH. Hay que fijar la ruta del binario en configuración.
- Horizontal, React o Claude Code: no asume horizontal. Perfil 1080×1920 y 30 fps por defecto (compatible). Sin React ni Claude Code.
- Licencia: MIT, compatible.
- Instrucciones que permiten gastar: no.
- `check_dead_air.py` sí lee del `--final` y no tiene red.

## 4. Qué se incorpora y cómo
- **Regla:** el máster de voz no pasa si el silencio más largo supera 0,15 s. Es un criterio de audio que no existe hoy en `comprobacionSalida`.
- **Script** `check_dead_air.py` como herramienta C (`comprobarSilencios`), con parámetros validados (`max-silence`, `noise`, `detect-d`). Se usa también en el máster de Sonido.
- **Regla de corte:** nunca fusionar un intento abortado con la toma completa (C: revisión de segmentos del manifiesto).
- `cut_segments_tight.py`: no se adopta tal cual. Si se necesita, se reescribe con ruta validada y el valor de umbral de `TimelineManifest`.

## 5. Qué se descarta y por qué
- `cut_segments_tight.py` como herramienta sin cambios (ruta libre y binario fijo).
- ASR Sarvam y transcripción en dos pasadas por API: proveedor fuera de la matriz.
- Instrucciones de shell del `Workflows/FairCut.md`.
- Corte de pausas ≥ 0,30 s para piezas con ritmo visual (Magi): no aplica a planos sin voz.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles o Torre de Vega (tramo con locutor en toma real, si existe) y una pista de voz de prueba. Métrica: silencio máximo del máster ≤ 0,15 s; número de pausas internas ≥ 0,30 s que quedan sin cortar (objetivo 0); el detector no debe marcar falsos positivos en música de fondo. Medición: pendiente.

**Decisión provisional:** parcial — `check_dead_air` como herramienta C de audio; `cut_segments_tight` solo tras reescritura con ruta validada.

## Verificación 28/11/2026
- Ficha SKILL.md: sha256 `9b14efd3…b5cc6` coincide con el original. Leídos en esta verificación: `scripts/check_dead_air.py` (75) y `scripts/validate_cut_manifest.py` (72). El resto (`SKILL.md`, `Workflows/FairCut.md` de 79 líneas, `references/ProductionContract.md`, `scripts/cut_segments_tight.py` de 225) se comprobó por citas con grep, sin releer cada línea.
- Citas verificadas: `SKILL.md:28-30` (silencedetect d=0.12, pads 0.05, «longest silence … <= ~0.15 s», aborted lead-in); `ProductionContract.md` «Tight-cut rules» (pausas ≥ 0.30 s, pausas menores como ritmo); `check_dead_air.py` (`--max-silence` 0.15, `--detect-d` menor que el umbral, `shutil.which` y `~/.local/bin`); `cut_segments_tight.py:154` (`project / seg["source"]`); `cut_segments_tight.py:38-40` (`~/.local/bin` antes que el PATH); `FairCut.md:35,38,62` (`.agents/skills/...` y `python3`); `FairCut.md:72` (Sarvam `saaras:v3`).
- Corregidas: `validate_cut_manifest.py` tiene 72 líneas (no 73); el silencedetect de `check_dead_air.py` no es literal, se parametriza con `noise` y `detect-d`.
- Retiradas: ninguna.
- Decisión provisional: sin cambio.
