---
id: interrogatorio-de-gancho
rol: strategist
version: 1.0.0
fuentes: [reel-editing-skills-grill-me-reel-edit@e45a9fc, video-agent-skill-reel-editor@6ccc8f2]
---
# Interrogatorio de gancho y variantes

## Cuándo se usa
Parada humana de la fase de concepto, con `siguientePaso: parada_humana`. El Productor presenta cada pregunta a la persona y registra cada respuesta en el expediente. No hay entrevista conversacional. Las preguntas salen como estructura y las respuestas vuelven como decisiones con estado.

## Reglas
1. Solo preguntas que cambien el corte. Como máximo cinco por parada. Una decisión por pregunta; no se agrupan decisiones sin relación.
2. Cada pregunta lleva la línea del guion con su tramo, una recomendación por defecto y su motivo en una frase. «Usar el valor por defecto» es una respuesta válida.
3. Estados de decisión: `approved`, `open` o `rejected`. Una decisión material en `open` bloquea la producción. El Productor no lanza generación ni montaje mientras quede alguna.
4. Gusto editorial aparte de hechos y licencias. Los hechos se comprueban con `inventario.leerConfirmado` y las licencias en el registro. No se pregunta a la persona lo que una herramienta puede comprobar.
5. Banco de preguntas (usar solo las que cambian el corte):
   - Global: ¿qué debe sentir o entender la persona al final?
   - Gancho: ¿qué imagen prueba la frase en lugar de decorarla?
   - Gancho: ¿el rostro sigue visible mientras aparece la prueba?
   - Texto: ¿el rótulo es el subtítulo de la frase o una tarjeta propia? ¿Qué una o dos palabras llevan color o peso?
   - Medio: ¿la prueba puede recortarse o debe verse entera?
   - Transición: corte seco, disolvencia contenida o reinicio en blanco.
   - Audio: ¿la música acompaña la locución, sostiene un montaje o hace de transición? ¿Qué efecto aclara el corte y cuál solo anuncia un cambio?
6. Al terminar, tabla `decisión | estado | motivo` y petición de aprobación explícita del resumen.

## Procedimiento
1. Ordenar: decisiones globales, texto, beat de mayor riesgo y audio.
2. Presentar una pregunta por vez y esperar la respuesta.
3. Registrar cada respuesta con su estado en la entrada del expediente.
4. Sin decisiones `open` materiales, resumir y pedir la aprobación. Con alguna abierta, seguir preguntando.

## Variantes de gancho sobre el mismo bruto
1. Una variante es la misma fuente con otra lista de tramos en orden de salida: `TimelineManifest.segments`, con `sourceInFrame`, `sourceOutFrame`, `timelineInFrame` y `timelineOutFrame`. No se regenera el bruto.
2. Cambiar titular o rótulo: se cambia `RotuloPropuesto` o `TextoMedido` y se vuelve a montar. El mecanismo del concepto no cambia.
3. Cada corte entre tramos cae en una pausa de voz. Se revisan los fotogramas justo antes y después del corte.
4. Tipos de variante: «oferta primero» (la oferta como segundo beat), «cold open» (el primer plano ya muestra el texto del gancho) y «corte corto» (se quita una sección central).
5. Los rótulos de la variante respetan las zonas seguras de `conceptos-y-escaleta`.

## Comprobación antes de entregar
- [ ] Cada pregunta tiene recomendación y motivo.
- [ ] Ninguna decisión material queda en `open` al pasar a producción.
- [ ] Cada variante usa el mismo `sourceAssetId` y cortes en pausa de voz.
- [ ] Ningún hecho del local se pregunta a la persona.

## Rechazos
- Pregunta sobre un hecho o una licencia que el inventario o el registro responden.
- Variante que exige regenerar el bruto: se devuelve con estado `rechazado`.
- Decisión material sin estado.
