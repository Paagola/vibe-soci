# Ficha de skill: gl-transitions

## Procedencia

- Repositorio: https://github.com/gl-transitions/gl-transitions (organización `gl-transitions`; el otro repo que aparece, `gl-transitions-swift`, es un port para Apple y no se usa).
- Commit revisado: `e7afea9dee304d8a5ae5e5d7c16dc1d42749cbf2` (HEAD de `main` comprobado con `git ls-remote`).
- Copia local: `vendor/skills/gl-transitions@e7afea9/` (clonada con `--depth 1`, sin `.git`, sin ejecutar nada).
- Archivos leídos: `LICENSE` (completo), `README.md` (completo, 198 líneas), `.github/instructions/transitions.instructions.md` (completo), y cabeceras y `uniform` de 13 transiciones (`Fade`, `CrossWarp`, `DirectionalWipe`, `CrossZoom`, `SimpleZoom`, `ZoomInCircles`, `Doorway`, `LightWipe`, `CircleOpen`, `Morph`, `Cube`, `Shockwave`, `BlockSlide`). Las licencias de `InvertedPageCurl.glsl` y `StereoViewer.glsl` se leyeron por `grep`. No se leyeron `skills/`, `llms.txt`, `validate-transition.mjs` ni los paquetes de `packages/`.
- Licencia: MIT (`LICENSE`, Copyright 2017-present gl-transitions contributors). Por fichero: cada `.glsl` lleva `// License:` y `// Author:`. Hay 433 transiciones: 430 MIT, 1 con `Shockwave` (MIT, con espacio delante del comentario), y 2 BSD (`InvertedPageCurl.glsl`, BSD 3 Clause; `StereoViewer.glsl`, BSD 2 Clause). El README indica que «Tools reading a transition without `License` treat it as MIT».
- sha256 de `README.md`: `61d257b951058aa7a73bdd772b7e6efb3f0a40f7552dbf7f13ccbf2c9c2dc0f9`.
- Fecha de revisión: 27/11/2026.
- Revisado por: subagente Haiku (claude-haiku-5-5).

## Agente, fase y contrato

- Agente: Motion designer (matriz de la sección 4 del prompt: «C: `CatalogoDeEfectos` (lista blanca + Zod de parámetros). R: HyperFrames (+GSAP, GL Transitions)»).
- Fase: no identificada en las líneas 18-190 leídas; queda por asignar.
- Contrato de entrada: una entrada de `CatalogoDeEfectos` con `id` (nombre de fichero sin `.glsl`), parámetros validados con Zod según los `uniform` y sus `@range`/`@color`, frames, licencia, fallback y preview. Nunca hay shell ni MCP; el modelo elige solo ids de la lista blanca.

## 1. Qué mejora

Da al motion designer un conjunto de transiciones entre dos imágenes ya escritas y probadas por la comunidad, con parámetros tipados y un `progress` de 0 a 1. Evita escribir GLSL propio para cada cruce de escena y permite que el `CatalogoDeEfectos` tenga metadatos (`Description`, `Tags`, `Preview`, rangos) que sirven para elegir por función narrativa.

## 2. Valor (con citas exactas)

- «An open collection of 100+ transitions between two images, written by the community as small GLSL functions that follow one [specification](#gl-transition-specification-v1).» (README:10)
- «When progress is 0.0, only the `from` texture must be rendered. When progress is 1.0, only the `to` texture must be rendered.» (README, Specification v1)
- «`uv` goes from `vec2(0.0)` to `vec2(1.0)` over the output, with the origin at the bottom left. Don't use `gl_FragCoord` or a `resolution` uniform: the transition must render the same at any size.» (README)
- «A parameter is a `uniform` of type `bool`, `int`, `float`, `vec2`, `vec3`, `vec4`, `ivec2`, `ivec3` or `ivec4`, with a default value. A uniform without a default value isn't a parameter.» (README)
- «Parameter hints go on comment lines **directly above** the uniform they describe» (README:154) con `@range(min, max)`, `@color` y `@param` (README). Permite validar con Zod sin inventar rangos.
- «`Preview`: the `progress`, one number strictly between 0 and 1, of the frame that best represents the transition as a still image (a thumbnail, an Open Graph card)» (README:152). Sirve para la miniatura de la comprobación visual.
- Cobertura de «Transparency»: las transiciones devuelven `vec4(0.0)` donde no dibujan imagen y conservan el alfa de la imagen (README). Útil si un plano lleva capas.
- Política del repo: «Renaming an existing transition breaks users: accept it only in a major version, with a major changeset that lists the rename.» (`.github/instructions/transitions.instructions.md:19`). Un id de catálogo es estable salvo cambio de versión mayor.

## 3. Choques

- **Otros motores:** no genera nada; solo transforma dos texturas. No choca con Nano Banana Pro ni con Magi 2. El resultado es un efecto de montaje, no un vídeo nuevo.
- **MCP:** ninguno en el repo. El README menciona `llms.txt` y una «Agent Skill» (`skills/gl-transitions/SKILL.md`) para agentes de código: leído en esta verificación (`skills/gl-transitions/SKILL.md`, 55 líneas); no se incorpora. Su texto aconseja descargar `references/` de CDN y acreditar autor y licencia al publicar; no añade reglas de contenido.
- **Estado propio:** no tiene orquestador. El `gl-transitions.json` es solo datos; la conexión con el `TimelineManifest` la hace el código de SOCIETY.
- **Licencias por fichero:** 430 MIT, 431 MIT en total, incluido `Shockwave` (su línea ` // License: MIT` lleva espacio delante), 2 BSD (`InvertedPageCurl`, `StereoViewer`). Ninguna de las 10 candidatas es BSD. Hay que conservar la cabecera `Author`/`License` de cada `.glsl` al copiarlo al catálogo, o citarla en el expediente.
- **Dependencias de textura:** las transiciones con `sampler2D` extra (por ejemplo, las basadas en `luma` o `displacement`) requieren que el implementador entregue la textura; se excluyen en la primera versión.
- **Shell:** el repo tiene `package.json`, `pnpm`, `mise`, `scripts/` y `scripts/checks/validate-transition.mjs`. No se ejecutan. El modelo no escribe comandos.
- **Entorno de ejecución:** el contrato es GLSL ES 1.00 (WebGL 1) con `getFromColor`/`getToColor`/`progress`/`ratio`. Hay que comprobar si HyperFrames expone WebGL o si haría falta un puente. **Pendiente de verificar en la fase de integración.**

## 4. Qué se incorpora

Diez candidatas para reels de hostelería (9:16, 12-15 s). Los valores por defecto son los del `uniform` (`// = valor`) de cada fichero leído.

| id | Función narrativa | uniforms (tipo = valor por defecto) | Licencia del fichero |
|---|---|---|---|
| `Fade` | Cruce neutro entre planos de ambiente; corte limpio para respirar | ninguno | MIT (gre) |
| `CrossWarp` | Salida del plato con zoom y entrada del siguiente en sentido horizontal; ritmo de «siguiente» | ninguno | MIT (Eke Péter) |
| `DirectionalWipe` | Barrido que revela el plato o la marca en una dirección | `direction`: `vec2` = `vec2(1.0, -1.0)`; `smoothness`: `float` = `0.5` | MIT (gre) |
| `CrossZoom` | Cruce con zoom-blur para enlazar dos planos del mismo servicio | `strength`: `float` = `0.4` (`@range(0, 1)`) | MIT (rectalogic) |
| `SimpleZoom` | Zoom hacia el plato y luego fundido: transición de «detalle a conjunto» | `zoom_quickness`: `float` = `0.8` (`@range(0.2, 1)`) | MIT (0gust1) |
| `ZoomInCircles` | Anillos concéntricos que revelan el siguiente plano; cierre de escena | ninguno | MIT (dycm8009) |
| `Doorway` | Apertura tipo puertas con reflejo de suelo; entrada al local o a la sala | `reflection`: `float` = `0.4`; `perspective`: `float` = `0.4`; `depth`: `float` = `3` (`@range(1, 10)`) | MIT (gre) |
| `LightWipe` | Destello que recorre la imagen (vasos, hielo, copa) | `direction`: `vec2` = `vec2(1.0, -0.35)`; `width`: `float` = `0.04`; `intensity`: `float` = `1.2`; `color`: `vec3` = `vec3(1.0, 0.86, 0.66)` (`@color`) | MIT (gre) |
| `CircleOpen` | Iris que se abre desde el centro: foco en el producto | `smoothness`: `float` = `0.3`; `opening`: `bool` = `true` | MIT (gre) |
| `BlockSlide` | Cascada de bloques que deja pasar el siguiente plano; ritmo de cocina o barra | `grid`: `ivec2` = `ivec2(5, 4)`; `direction`: `vec2` = `vec2(1.0, 0.0)`; `stagger`: `float` = `0.6`; `zoom`: `float` = `0.35`; `background`: `vec4` = `vec4(0.0, 0.0, 0.0, 1.0)` (`@color`) | MIT (gre) |

Límites de cada parámetro según `@range`: `CrossZoom.strength` [0,1]; `SimpleZoom.zoom_quickness` [0.2,1]; `Doorway.reflection` [0,1]; `Doorway.perspective` [0,1]; `Doorway.depth` [1,10]; `LightWipe.width` [0.005,0.2]; `LightWipe.intensity` [0,3]; `BlockSlide.stagger` [0,0.95]; `BlockSlide.zoom` [0,0.9]. El resto (`DirectionalWipe`, `CircleOpen`, `LightWipe.direction` y `color`, `BlockSlide.grid`, `direction` y `background`) no tiene `@range`, así que Zod debe fijar sus límites en código.

No se verificó en esta revisión la preview GIF de cada una ni la ausencia de coste GPU excesivo más allá de lo que dicen las cabeceras.

## 5. Qué se descarta

- `Cube`: 3D con reflejo de suelo y sombras (`Description`, `Cube.glsl:3`); el README no la marca como cara en coste GPU (sin medir). Se descarta por estética y coste no medido; se reconsidera solo para un momento de marca.
- `Morph`: desplaza una imagen con los colores de la otra; resultado deformado en productos y platos.
- `Shockwave`: cinco parámetros de estilo (`tileSize`, `scatter`, `diagonal`, `prism` y `glow`, `Shockwave.glsl:7-15`) y tags cromático, neón y cristal (`:4`) que chocan con la sobriedad de marca.
- `FlashFade`: válida, pero se puede sustituir por `LightWipe`, que tiene más control.
- Las transiciones con `sampler2D` extra (`luma`, `displacement`): requieren textura adicional que el pipeline no genera.
- Las de licencia BSD (`InvertedPageCurl`, `StereoViewer`): no hay necesidad y complican la atribución.
- Todo lo demás del repo (paquetes `react-native-skia`, `remotion`, `swift`, `android`, `rust`, `skills/`, `llms.txt`, scripts de validación): fuera de la ruta.

## 6. Cómo se comprobará (medición pendiente)

Nada de esto está medido aún. Propuesta:

1. Fixture: dos planos de un local (plato y barra), 1080×1920, 25 fps, transición de 0,6 s y de 1,0 s en cada una de las 10 candidatas.
2. Comprobación de continuidad: en `progress` 0 se ve el plano A, en 1 el plano B (en fotogramas exactos). Comparar con el validador de transparencia del propio repo, pero sin ejecutarlo: hacerlo con un script de SOCIETY sobre el GLSL leído.
3. Métrica de Zod: 100 % de parámetros de la entrada del catálogo validan contra `@range`; cualquier id fuera de la lista blanca se rechaza.
4. Métrica de coste: tiempo de render por transición en el equipo de desarrollo; umbral a fijar. Anotar `Doorway` y `CrossZoom` como las dos más pesadas (sin medir).
5. Métrica narrativa: el crítico editorial (`Preview` y lectura móvil) marca si la transición se entiende en la referencia de cócteles; comparar contra un corte seco.
6. Licencias: test que comprueba que cada id del catálogo tiene `Author` y `License` no vacíos.

## Decisión provisional

Incorporar **solo las 10 candidatas de la tabla**, MIT, como entradas de `CatalogoDeEfectos` con Zod, sin instalar paquetes del repo y sin ejecutar nada de su código de herramientas. La integración queda bloqueada hasta comprobar que HyperFrames puede ejecutar GLSL ES 1.00 con `getFromColor`/`getToColor`; si no puede, la alternativa es reescribir las 10 transiciones de forma independiente (no se copia su texto, pues la licencia MIT lo permitiría, pero la atribución debe conservarse). Revisar al cerrar la medición.

## Verificación 28/11/2026

- Archivos leídos completos (copia `vendor/skills/gl-transitions@e7afea9/`): `transitions/` Fade (12 líneas), CrossWarp (9), DirectionalWipe (21), CrossZoom (67), SimpleZoom (18), ZoomInCircles (35), Doorway (82), LightWipe (76), CircleOpen (17), BlockSlide (76), Cube (115), Morph (19), Shockwave (89), FlashFade (13); `skills/gl-transitions/SKILL.md` (55).
- Solo por grep (no leídos completos): `README.md` (198, ya marcado completo en la ficha), `LICENSE`, `.github/instructions/transitions.instructions.md`, `transitions/InvertedPageCurl.glsl` (225) y `transitions/StereoViewer.glsl` (194), por exceder 150 líneas; `scripts/checks/validate-transition.mjs` (361). `packages/` no leído.
- Citas verificadas: 10 en total. Sin cambios: 6. Corregidas: 3 (README:10 con el enlace de «specification»; README:154 con la negrita «directly above»; README:152 con la frase completa de «Preview»). Retiradas: 1 («never changes once it is published», que no existe en el original; sustituida por `.github/instructions/transitions.instructions.md:19`).
- Otras correcciones: límites `@range` de `Doorway.reflection` y `Doorway.perspective` (ambas [0,1], líneas 7 y 9 de `Doorway.glsl`); Shockwave sí tiene línea `License:` (`Shockwave.glsl:2`); `Cube` no se describe como caro en el README; `Shockwave` lista sus 5 `uniform` (`Shockwave.glsl:7-15`); `SKILL.md` leído; ruta de `validate-transition.mjs` en `scripts/checks/`.
- Transiciones verificadas con nombre exacto y parámetros (líneas de `uniform`): Fade (sin parámetros); CrossWarp (sin parámetros); DirectionalWipe (`direction` L7, `smoothness` L9); CrossZoom (`strength` L13, `@range(0, 1)` L12); SimpleZoom (`zoom_quickness` L7, `@range(0.2, 1)` L6); ZoomInCircles (sin parámetros); Doorway (`reflection` L8, `perspective` L10, `depth` L12); LightWipe (`direction` L7, `width` L9, `intensity` L11, `color` L13 con `@color`); CircleOpen (`smoothness` L6, `opening` L8); BlockSlide (`grid` L7, `direction` L9, `stagger` L11, `zoom` L13, `background` L15). Las 10 llevan `// License: MIT` (línea 1 en `CrossZoom` y `ZoomInCircles`; línea 2 en el resto).
- Decisión provisional: se mantiene. Las 10 candidatas son MIT, sus parámetros coinciden con la tabla y el README confirma GLSL ES 1.00, `getFromColor`/`getToColor` y el uso de texturas extra (`luma`, `displacement`). Nota: `SimpleZoom` aparece en el propio repo como nombre anterior a sus reglas de nomenclatura; el id es estable, pero no debe renombrarse sin versión mayor.
