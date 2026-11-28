# hyperframes-registry
**Procedencia:** repo https://github.com/heygen-com/hyperframes · commit 3e77cf29e0159d313508c1a77b825de593cf8aec (`3e77cf2`, 2026-11-27) · ruta `skills/hyperframes-registry/` · carpeta local `vendor/skills/hyperframes@3e77cf2/` · archivos leídos: `SKILL.md` íntegro por el investigador; `references/` (10 ficheros: search, wiring-components, templates, placeholder-material, wiring-blocks, install-locations, discovery, demo-html-pattern, contributing, component-quality-bar) y `examples/` (add-component, add-block) leídos íntegros por subagente de solo lectura, con resumen. No se leyeron los `registry/blocks/*/SKILL.md` ni los ficheros `THIRD-PARTY-LICENSES`/`GSAP-NOTICE`/`Three-LICENSE` de los bloques, que quedan fuera de esta ficha. · licencia: `LICENSE` de la raíz (Apache License 2.0, SPDX `Apache-2.0`). Los bloques de `registry/blocks/` traen avisos de terceros (shaders, Three.js, GSAP) que no se han revisado. · sha256 SKILL.md: `dc17b1d44ad2cf992e5ab7e3edb83ce0d7ad847ebc660ec513b0c40e660abf09` · fecha de revisión 27/11/2026 · revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Motion designer (contrato `CatalogoDeEfectos`: efecto con id, parámetros, frames, licencia, fallback y preview). Apoyo al Crítico editorial para elegir efecto.

## 1. Qué decisión o tarea de nuestro flujo mejora
Antes de escribir a mano un efecto con nombre (transición, barrido, grano, rótulo cinético), buscar si existe ya un punto de partida con parámetros. Es la decisión de **qué efecto entra en el `CatalogoDeEfectos`** y con qué parámetros.

## 2. Qué contiene de valor
- `SKILL.md` § «Find and install»: «Query in English» y «Search is local and sends nothing.» Búsqueda local por palabras, sin enviar la consulta.
- `references/discovery.md` § «Shader transitions» y galerías CSS: 14 transiciones de shader («Use ≤2 per video»), entre ellas `whip-pan`, `cinematic-zoom`, `glitch`, `light-leak`, `chromatic-radial-split`, `ripple-waves`, `sdf-iris`, `flash-through-white` («rarely a neutral default», según el resumen), y 13 familias CSS (`transitions-cover`, `transitions-push`, `transitions-dissolve`, `transitions-blur`…). Catálogo de partida para elegir por nombre.
- `references/placeholder-material.md` § «The ramp»: escala monocroma de placeholders (tinta a 72/45/18/8 % y filete a 14 %; «text never goes below L1», según el resumen). Útil para mockups de referencia, no para el máster.
- `references/component-quality-bar.md`: rúbrica de auditoría de componentes (F1–F5, X1–X8, N1–N7). Útil como lista de criterios para validar un efecto antes de catalogarlo.
- `references/templates.md` § «Caption Template»: `fitTextFontSize`. Patrón de ajuste de texto a la caja, reutilizable como parámetro del compositor de rótulos. (El PRNG sembrado `mulberry32` está en § «VFX Template», no en el de rótulos.)
- `references/wiring-components.md` (intro, línea 3, antes de «General process»): «components have no standalone timeline; they participate in the host composition's timeline». Regla de integración que evita timelines huérfanos.

## 3. Qué choca con nuestro sistema
- **Descarga desde red sin pin:** `references/install-locations.md` § «Default paths» apunta el registro a `raw.githubusercontent.com/.../main` (rama móvil). `add` necesita red (`SKILL.md` § «Find and install»). Choca con la regla de CatalogoDeEfectos: versión fijada y revisión previa.
- **Cargas en render:** `templates.md` carga GSAP desde jsdelivr y Montserrat desde Google Fonts; el propio repo pide «no render-time network fetches». Hay que servir localmente cualquier recurso.
- **Envío de datos:** `SKILL.md` § «Find and install»: `feedback --search-miss --wanted "<…>"` envía la descripción del efecto buscado. `references/search.md`: `--on-device` descarga unos 33 MB la primera vez. Descartar en el sistema.
- **Instalación en rutas del proyecto:** `install-locations.md`: `compositions/<name>.html`, configurable en `hyperframes.json#paths`. Nuestro expediente decide dónde se escribe.
- **Telemetría de skill:** `SKILL.md` línea 8: `npx hyperframes events --skill=hyperframes-registry`.
- **Contribución:** `references/contributing.md` indica `git push`, `gh pr create`, `npx hyperframes auth login`, `npx hyperframes share` y un script con perfil AWS interno. No se ejecuta.
- **Horizontal y React:** `discovery.md` lista bloques 16:9 y componentes de aplicación de producto (`app-showcase`; `browser-device-stage` figura en SKILL.md § «What's in it», línea 46). Muchos son de horizontal; hay que filtrar.
- **Licencias de bloques:** `registry/blocks/*/lib/shaders.THIRD-PARTY-LICENSES.txt` existe en 36 bloques (verificado con `ls`). `GSAP-NOTICE.txt` y `Three-LICENSE.txt` no aparecen en `registry/blocks/*/lib/` (nombres retirados). Ninguna de las referencias leídas menciona su licencia por bloque. Cada efecto necesita revisión de licencia propia antes de entrar.
- **Tablas hechas a mano:** `discovery.md` dice que las tablas son «a hand-maintained sample»; la búsqueda manda. No hay listado fiable offline.

## 4. Qué se incorpora y cómo
- **Nombres de transiciones de shader y CSS** (`discovery.md`) → lista inicial de identificadores del `CatalogoDeEfectos`, marcados «pendiente de licencia» hasta revisar cada una. Uso acotado: máximo dos shader por vídeo.
- **Regla de integración de componentes** (`wiring-components.md`) → regla del Motion designer: cada efecto registra su línea de tiempo en la composición anfitriona.
- **Rúbrica de auditoría** (`component-quality-bar.md`) → criterios de aceptación de un efecto antes de catalogarlo.
- **Escala de placeholders** (`placeholder-material.md`) → plantilla de mockups de referencia, nunca de salida final.
- **Ajuste de texto** (`templates.md`, `fitTextFontSize`) → parámetro del compositor de rótulos (con `MotorTexto`, no con este código).

## 5. Qué se descarta y por qué
- `hyperframes add` y `catalog --on-device`: red sin pin, descarga y envío de consultas.
- `feedback --search-miss` y `--file-issue`: envío de datos.
- Bloques de 16:9 y de aplicación de producto: no aplican al formato vertical.
- Plantillas con GSAP o fuentes de CDN: se reescriben con fuentes propias.
- Procedimiento de contribución: no aplica.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (la transición de la referencia entre tramos 1 y 2) y Torre de Vega (rótulo vertical con barrido). Métrica: (a) el efecto elegido del catálogo se aprueba en el Crítico de fidelidad frente a la referencia, y el tiempo de búsqueda y escritura del Motion designer se reduce frente a escribirlo sin catálogo; (b) cero efectos sin licencia revisada en el `CatalogoDeEfectos`. Medición: pendiente.

**Decisión provisional:** parcial — nombres y reglas de integración del catálogo; sin `add`, red ni envío de datos.

## Verificación 28/11/2026
- Archivos leídos completos: `vendor/skills/hyperframes@3e77cf2/skills/hyperframes-registry/SKILL.md` (60 líneas); `references/discovery.md` (217), `install-locations.md` (45), `search.md` (67), `wiring-components.md` (39), `wiring-blocks.md` (61), `demo-html-pattern.md` (54), `placeholder-material.md` (149), `templates.md` (417), `component-quality-bar.md` (250), `contributing.md` (180); `examples/add-component.md` (73), `examples/add-block.md` (51). Además `CLAUDE.md` de la raíz del vendor (línea 102, para la cita de «no render-time network fetches»).
- Citas verificadas: 12; corregidas: 2 (`templates.md`: el PRNG sembrado está en «VFX Template», no en «Caption Template»; `wiring-components.md`: la cita está en la intro, línea 3, con minúscula inicial, no en «General process»); retiradas: 2 nombres de fichero (`GSAP-NOTICE.txt`, `Three-LICENSE.txt` no existen en `registry/blocks/*/lib/`; solo `shaders.THIRD-PARTY-LICENSES.txt`, en 36 bloques). Corregida también la atribución de `browser-device-stage` (está en SKILL.md, no en discovery.md).
- Decisión provisional: se mantiene parcial (las correcciones afectan a detalles de citas y licencias, no a la decisión de no usar `add`, red ni envío de datos).
