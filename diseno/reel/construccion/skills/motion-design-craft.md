# motion-design-craft
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills, commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (981466b, 2026-11-23), ruta `skills/motion-design-craft/`. Archivos leídos: `skills/motion-design-craft/SKILL.md` (81 líneas; sin referencias, ejemplos ni scripts propios). Contexto leído: `LICENSE`, `NOTICE.md`. Carpeta local: `vendor/skills/agents-video-editing-skills@981466b/`. Licencia: MIT (`LICENSE`, SPDX `MIT`); NOTICE.md indica origen en claude-code-video-toolkit (MIT, Digital Samba, 2024). sha256 de SKILL.md: `8cb3000ae80bd42604faf68b25d7cbaab89d6286af74f0859e8a50bec5f631de`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Motion designer (HyperFrames, GSAP, `CatalogoDeEfectos`); Crítico editorial/social (ritmo y lectura de texto). Fase: composición de motion y revisión de ritmo. Contrato: parámetros de `CatalogoDeEfectos` (duración en fotogramas, curva, desplazamiento, tiempo de lectura) validados con Zod.

## 1. Qué decisión o tarea de nuestro flujo mejora
Decide la duración de entradas, salidas y transiciones, la curva de movimiento, el tiempo de permanencia de un texto y el ritmo de cortes. Además da una lista de defectos que hacen que un vídeo parezca generado por IA, algo que el reel quiere evitar («que no se note que es IA»).

## 2. Qué contiene de valor
- Tabla `## Durations (at 30 fps)`: micro feedback 4–8 fotogramas; entrada/salida 10–18; transición de escena 12–20; movimiento grande 20–30; stagger 3–6.
- `## Easing`: «**Entering** the frame: ease-out ... **Leaving** the frame: ease-in ... **Moving between positions on screen:** ease-in-out ... **Continuous** (loops, progress bars): linear.» La skill no da valores numéricos de curva (cubic-bezier).
- `## Springs`: «Use critically damped or slightly under-damped springs ... `damping: 200` is smooth with no bounce; lower damping (10 to 20) adds overshoot ... Keep overshoot under about 10 percent.»
- `## Read time for text`: `seconds_on_screen = max(1.5, words * 0.35 + 0.5)`.
- `## Rhythm`: «Choose a beat (for example 0.5 s ...) and align cuts and entrances to multiples of it»; «Vary scene length».
- `## Hierarchy`: «Body text at least 36 px on 1080p; titles 72 px or more»; «Contrast ratio at least 4.5:1»; «keep content inside the central 90 percent (safe area), 80 percent for vertical video».
- `## Transitions with a cause`: «Do not mix more than two transition styles in one video.»
- `## What makes a video look generated`: siete defectos (fundido idéntico, texto centrado sobre degradado, morado-azul por defecto, todo con rebote, escenas de igual duración, emoji como icono, texto que aparece de golpe antes de la voz).
- `## Review checklist`: cuatro preguntas (sujeto claro en cada fotograma, nada se mueve sin motivo, texto legible en móvil, últimos 2 s quietos para leer el cierre).

## 3. Qué choca con nuestro sistema
- **Fps:** la tabla está en 30 fps. Nuestro reel va a 25 fps; hay que convertir fotogramas en segundos a 25 fps.
- **Remotion:** el ejemplo `damping: 200` es de la API de Remotion. Remotion no está en la ruta comercial (licencia sin confirmar). Se traduce a nuestro motor (HyperFrames/GSAP) como parámetro de curva, no como API.
- **Motor de render y código:** la skill no ofrece código; el criterio se vuelve parámetros del `CatalogoDeEfectos` (lista blanca + Zod).
- **Paleta y marca:** «use the brand palette and real assets» es compatible; el «purple-blue» se trata como antipatrón.
- **Licencia:** MIT, compatible.
- **Shell o gasto:** no hay.
- **Formato:** la skill da un margen genérico de «central 90 percent» y, para vídeo vertical, «80 percent for vertical video» (`SKILL.md:56`). Nuestro reel es vertical (1080×1920 a 25 fps, según `diseno/reel/construccion/skills/motionboard.md:35`), así que se usa 80 %.

## 4. Qué se incorpora y cómo
Duraciones convertidas a 25 fps (corregido en la verificación: la tabla de la skill está a 30 fps, así que segundos = fotogramas / 30 y fotogramas a 25 fps = segundos × 25, redondeado):

| Movimiento | Fotogramas a 30 fps (skill) | Segundos | Fotogramas a 25 fps |
|---|---|---|---|
| Feedback micro | 4–8 | 0,13–0,27 s | 3–7 |
| Entrada/salida de elemento | 10–18 | 0,33–0,60 s | 8–15 |
| Transición de escena | 12–20 | 0,40–0,67 s | 10–17 |
| Movimiento grande | 20–30 | 0,67–1,00 s | 17–25 |
| Stagger entre elementos | 3–6 | 0,10–0,20 s | 3–5 |

- Salida ≈ 70 % de la duración de entrada (regla de la skill).
- Curvas (la skill nombra familias, no valores): entrada ease-out; salida ease-in; movimiento en pantalla ease-in-out; continuo linear. Propuesta nuestra a validar en el piloto (no está en la skill): entrada `cubic-bezier(0.16, 1, 0.3, 1)`, salida `cubic-bezier(0.7, 0, 0.84, 0)`, movimiento `cubic-bezier(0.65, 0, 0.35, 1)`.
- Resorte: amortiguación ≥ 200 para sin rebote; 10–20 para rebote, con sobreoscilación ≤ 10 % (solo si el contenido lo pide).
- Tiempo de lectura: `max(1.5 s, palabras × 0.35 + 0.5 s)`, en parámetro C.
- Márgenes: 80 % del marco para vertical; contraste 4,5:1; mínimo 36 px de cuerpo y 72 px de título a 1080 de ancho.
- Dos estilos de transición como máximo por reel; ritmo en múltiplos del beat (0,5 s por defecto).
- Lista de defectos como test de revisión del crítico editorial.

## 5. Qué se descarta y por qué
- Ejemplos de la API de Remotion: sustituidos por parámetros de nuestro motor.
- Tabla en 30 fps tal cual: se convierte a 25 fps.
- Margen genérico del 90 %: sustituido por el 80 % que la skill fija para vídeo vertical.
- Ninguna curva numérica de la skill: no las trae; las nuestras se validan en el piloto, no se atribuyen a la skill.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles y Torre de Vega (motion de texto y transiciones). Métricas: (a) todas las duraciones de `CatalogoDeEfectos` dentro de los rangos en fotogramas de la tabla a 25 fps (test de Zod); (b) el tiempo de lectura de cada texto ≥ fórmula; (c) ningún texto de ≤ 36 px ni con contraste < 4,5:1 (test de estilo); (d) el crítico editorial cuenta «defecto de IA» en 0 o 1 de los 7 de la lista en el máster. Medición: pendiente.

**Decisión provisional:** parcial — incorporar duraciones (convertidas a 25 fps), tiempo de lectura, márgenes y lista de defectos; descartar la API de Remotion y el margen genérico del 90 %; las curvas son propuesta nuestra a validar.

## Verificación 28/11/2026
- Archivos leídos completos: `vendor/skills/agents-video-editing-skills@981466b/skills/motion-design-craft/SKILL.md` (1–81). `LICENSE` y `NOTICE.md` verificados por grep (`MIT License`; `claude-code-video-toolkit` y Digital Samba, MIT 2024). El directorio de la skill solo contiene `SKILL.md`.
- Citas verificadas: 22; corregidas: 1 (§3 «Formato horizontal»: la skill no dice que el 90 % sea solo para horizontal; da un margen genérico del 90 % y el 80 % para vertical); retiradas: 0.
- Comprobadas además: sha256 de `SKILL.md` coincide con la procedencia; **corrección de cálculo:** la versión anterior dividía los fotogramas de 30 fps entre 25 (4–8 f → 0,16–0,32 s), lo que es incorrecto. Se recalcula desde segundos (f/30) y se reconvierte a 25 fps (ver §4).
- Decisión provisional: se mantiene parcial; cambia solo la tabla de duraciones (corregida a 25 fps).
