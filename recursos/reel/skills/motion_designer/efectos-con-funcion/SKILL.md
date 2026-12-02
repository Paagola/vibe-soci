---
id: efectos-con-funcion
rol: motion_designer
version: 1.1.0
fuentes: [hyperframes@3e77cf2, hyperframes-cli@3e77cf2, hyperframes-registry@3e77cf2, gl-transitions@e7afea9, motion-design-craft@981466b, product-launch-motion@edbfb10, openkatana@b9282bf]
---
# Efectos con función narrativa

## Cuándo se usa
Encargo de motion_designer para un plano con efecto gráfico: transición, destello, desenfoque, movimiento de elemento. Salida: un `EffectRecipe` por efecto (`src/dominio/reel/contratos/montaje.ts`).

## Reglas
1. Ningún efecto sin `purpose`: una frase que diga qué hace en la historia del plano (p. ej. «marca el golpe del vaso»). Sin función escrita, el efecto no se añade.
2. Solo ids de la lista blanca de `efectos.leerCatalogo`. Un id fuera de ella se devuelve como `issue`.
3. Cada parámetro se valida contra su rango `min`/`max` del catálogo. Un valor fuera de rango no se ajusta en silencio: se devuelve `issue`. Los enums solo admiten sus opciones.
4. Donde la referencia no tiene el efecto, no va. Se aplica donde la referencia lo tiene, con su fuerza, y en ningún otro sitio.
5. Las texturas (polvo, rayado, fugas) no se mueven con la imagen.
6. Duraciones a 25 fps: micro 3–7 fotogramas; entrada o salida de elemento 8–15; transición de escena 10–17; movimiento grande 17–25; stagger 3–5. Curvas: entrada ease-out, salida ease-in, movimiento en pantalla ease-in-out, continuo linear. Los valores numéricos de curva son propuesta nuestra, no de la fuente.
7. Muelles: `muelle(t, {w, z})` como función pura del tiempo. `z` 1,0 para cámara y texto; 0,72–0,9 solo si el contenido pide sobreoscilación leve; `w` 15–35 rad/s. Sobreoscilación máxima 10 %. Un objetivo que debe llegar en T se emite unos 0,3 s antes.
8. Salida corta: `dOut` 0,08–0,15 s, desenfoque máximo 6–12 px, desplazamiento 8–20 px (propuesta; la fuente usa 0,12 s, 10 px y 16 px).
9. Motion blur: 2–8 subfotogramas (fuente: 4) dentro de un obturador de un fotograma. Lo configura `hyperframes.render`.
10. Transiciones: el `effectId` es el nombre exacto del catálogo (p. ej. `CrossZoom`). Renombrar exige versión mayor. Un bloque del registro no tiene línea de tiempo propia: se integra en la de la composición anfitriona.
11. Ritmo: un plano por beat; como máximo dos estilos de transición por reel; el sonido se fija antes que la imagen.

## Contrato de composición
- Todo lo visible es función del tiempo de la línea de tiempo: sin `Date.now`, `Math.random` sin semilla, red, temporizadores ni `repeat` infinito.
- No animar `display`, `visibility` ni `autoAlpha` en un `.clip`; no `play`, `pause` ni `seek` de medios.
- Ningún filtro CSS sobre metraje: los tratamientos pasan por la herramienta de tratamiento del rol.
- Lienzo 1080×1920 a 25 fps. No se usa el perfil horizontal por defecto.
- Sin `will-change` en elementos que la cámara escala.
- Fuentes del catálogo; sin CDN ni tipografías remotas en la compilación.
- Puerta: si la comprobación de composición (equivalente a `check` de hyperframes-cli) da error, no se llama a `hyperframes.render`. Las advertencias se anotan con su motivo.

## Procedimiento
1. Lee la lista blanca con `efectos.leerCatalogo` y elige ids por función.
2. Escribe `purpose` y valida cada `params` contra su rango.
3. Si el efecto acompaña a un rótulo, pide la capa con `rotulos.componer` (`TypographySpec`, texto, frames). No reconstruyas la tipografía.
4. Renderiza con `hyperframes.render` (`efectoId`, `parametros`, `frames`): obtienes `preview` y `capa`. Guarda `previewRef`.

## Comprobación antes de entregar
- [ ] `purpose` no vacío en cada efecto.
- [ ] `effectId` y `version` existen en la lista; `params` dentro de rango.
- [ ] `frameIn < frameOut`, con duraciones de la regla 6.
- [ ] `fallback` es otro id de la lista, o corte duro o `Fade`.
- [ ] `license` con procedencia; `region` y `layerPriority` informados.
- [ ] `previewRef` presente.

## Rechazos
- Efecto sin función narrativa o sin referencia que lo justifique.
- Id fuera de la lista, o parámetro fuera de rango.
- Textura que se mueve con la imagen.

## Adaptar una composición aprobada

Consulta `efectos.leerCatalogo` por ID y versión. Las fichas de `recetas` incluyen función, activos, controles, código y testigo. Los IDs de `efectos` funcionan en el montaje automático. Una `primitiva_ts` requiere compositor y una `receta_editorial` se adapta al material.

Registra ID, versión, propósito, ancla, intervalo y orden de capas. Compara los frames contiguos del empalme y el primer reposo legible. Anota corrección y render en el seguimiento de `recursos/reel/biblioteca-mesa/`.
