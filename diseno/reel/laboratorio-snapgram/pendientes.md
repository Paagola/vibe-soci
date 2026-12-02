# Ampliaciones registradas

Esta sesión corresponde a una sola fase de laboratorio. No se activan herramientas experimentales del catálogo en el sistema de producción.

El diseño posterior del circuito Hydrogen 4 y del lenguaje creativo propio de Astra está en [sistema de efectos propios](../sistema-efectos-propios/README.md). Es una fase de diseño independiente; no convierte estos prototipos en herramientas productivas.

## Siguientes efectos

El inventario autoritativo es `catalogo.json`. Los IDs que el manifiesto de recreación no marque como reconstruidos continúan pendientes, aunque aparezcan en la composición por conservarse el vídeo original en esa región.

- V01/V09: siluetas invertidas y fantasmas de entrada/salida.
- V02/V04/V06/V14/V19/V29: zooms, reencuadres, blur y cambios de plano; medir trayectoria al frame.
- V03: sell con oclusión correcta de la cabeza y ajuste de fuente.
- V05/V08/V28/V31: tarjetas y miniaturas con profundidad, perspectiva y máscaras.
- V10/V12/V13/V16/V17: teléfono/vidrio, price/value/Growing y pulso alrededor de palabra.
- V18/V21/V22/V23/V24/V25: trazos, portal eléctrico, esfera orgánica, bloques, grafo y franja monocroma.
- V30: display ultracondensada GYMS y California por trazo, con oclusión del sujeto.
- S01–S06: síntesis o fuentes limpias independientes, con validación auditiva; los recortes actuales son mezclas de referencia.

## Integración futura al flujo agéntico

1. Acordar cuáles de los prototipos alcanzan fidelidad suficiente mediante la crítica comparada de esta fase.
2. Adaptarlos como implementaciones del puerto `CompositorMotionGraphics`, respetando la arquitectura de `src/`.
3. Ampliar el catálogo versionado `src/dominio/reel/catalogoDeEfectos.ts`, con IDs, Zod estricto, función narrativa, intervalos y alternativas reales. El catálogo actual admite transiciones/títulos; no forzar partículas o SFX bajo una categoría incorrecta.
4. Registrar ejecutores y permisos de rol en `crearRegistroDeHerramientasReel`/catálogo de herramientas; exponer solo IDs y parámetros validados, nunca filtros/shells arbitrarios del modelo.
5. Hacer que el agente consulte ficha, referencia y preview antes de elegir un efecto; guardar parámetros y versión en el expediente de montaje.
6. Añadir pruebas de integración que ejecuten el efecto sobre entradas diferentes al vídeo de estudio, con límites, transparencia, fps/duración, tipografía y alternativa verificados.
7. Registrar licencias de código, fuentes y activos. Los medios originales de este laboratorio son referencia de estudio y no tienen licencia comercial aportada.

## Límites que requieren nuevo material o decisión

- No se dispone de las capas originales ni de las fuentes exactas; ajustar tipografía por contorno y mediciones, sin declarar identificación sin prueba.
- El vídeo ya está comprimido y las caras pixeladas. La recuperación de fotografía limpia necesitaría los originales de cámara.
- Los cuatro paneles comparten una pista; no se puede atribuir causalmente cada sonido a un panel solo por coincidencia temporal.
- La réplica de toda la escena y de todos los efectos requiere continuar con los IDs aún no implementados; el número mínimo de cinco efectos no equivale a reconstruir todas las capas del vídeo.
