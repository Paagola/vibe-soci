# Revisión de la nueva versión

El usuario rechazó el reel de papel por alejarse del lenguaje visual de las referencias. Esta fase rehace la demostración con GPT‑6.2 Astra como implementador y dirección creativa, con revisión independiente del coordinador.

## Diagnóstico de la entrega rechazada

- 33 segundos de planos largos, frente a cambios de composición frecuentes en la referencia.
- Tipografía pequeña y uniforme, sin la jerarquía dominante ni el comportamiento de entrada de las palabras de referencia.
- Papel plano, apertura por escala vertical y rótulos: no equivalen a capas con oclusión, tarjetas en profundidad, portal o partículas.
- El movimiento dependía sobre todo del stock y de retirar un rectángulo. Los elementos gráficos propios tenían poca transformación.
- Música lounge poco conectada a los transitorios. La corrección de LUFS no resolvía el diseño sonoro.
- La propuesta de identidad propia se aplicó suprimiendo demasiadas características del lenguaje estudiado.

## Criterios para revisar la nueva versión

1. Composición nueva con texto dominante y legible, fotografía recortada/capas y al menos seis mecanismos diferentes visibles. No contar cada rótulo o color como un mecanismo.
2. Entradas, reposos y salidas dirigidos: aceleración, overshoot, blur y cambios de profundidad congruentes. La velocidad por sí sola no es mejora.
3. Efectos que cambien las relaciones entre elementos: oclusión, máscara, perspectiva, revelado, dibujo de trazos o partículas con función.
4. Relato breve con escenas distintas y focos claros. No mantener todo adornado ni comprimir la lectura de las palabras principales.
5. Tipografía y audio con personalidad propia; no reutilizar píxeles, textos, logos ni la mezcla de Snapgram.
6. Acabado: sin bordes de máscara sucios, cajas involuntarias, texto cortado, jitter, estelas permanentes o flashes no intencionados.
7. Audio sincronizado y nivel final entre −16 y −14 LUFS con pico real ≤−1 dBTP después de AAC.
8. Evidencia: fotogramas reales de estilo, clips de movimiento, render completo, identificación de mecanismos y fuentes. La validación técnica no demuestra por sí sola calidad visual.

Las hojas de referencia sirven para estudiar relaciones y complejidad, no como objetivo de igualdad de píxeles entre escenas distintas. El reel anterior se conserva para comparar los cambios. La aceptación final del usuario no se presupone.

## Trabajo delegado

Implementador: `gpt-6.2-astra`, esfuerzo `xhigh`, agente `astra_reel_mejora`. Carpeta exclusiva `mejora-astra/`. Stock y licencias del directorio padre disponibles. El coordinador ejecuta las comprobaciones generales y revisa los fotogramas antes de cerrar.
