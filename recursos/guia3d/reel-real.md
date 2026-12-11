# Crear un reel real para un local

El estudio ofrece dos modos en **Crear → Nuevo reel**. El resultado se entrega en el mismo chat.

## Analizar reel

1. Elige un local registrado, adjunta un MP4 o un enlace HTTPS directo autorizado y añade de una a tres fotos JPG o PNG de sus platos (hasta 3 MiB cada una). Confirma que puedes usar y enviar los materiales. Pulsa **Enviar material y calcular presupuesto**.
2. **Autoriza la preparación** por el máximo mostrado. Gemini analiza tres momentos del vídeo y elige una de las fotos. El estudio proyecta un boceto en tres dimensiones según la cámara elegida y Nano Banana 3 crea los tres fotogramas verticales.
3. Revisa la idea y los tres fotogramas. Si quieres generar el vídeo, confirma el segundo importe con **Autorizar vídeo**. Happy Wan recibe la guía aprobada y sus restricciones, y entrega el MP4 al chat.

El modo automático requiere `GEMINI_API_KEY`, `GEMINI_FACTURACION=si`, un `GEMINI_TOPE_USD` de imagen positivo y un `GEMINI_TOPE_USD_REEL` de texto y visión positivo. El piloto Happy Wan real debe estar configurado con su conciliación. El boceto sirve de referencia de cámara para un solo plano. No reconstruye la geometría del establecimiento.

## Avanzado

Selecciona el local, adjunta la referencia e indica la idea. Adjunta tres PNG 9:16 de tu escena de inicio, desarrollo y cierre (hasta 3 MiB cada uno), más cámara y movimiento, posición, continuidad y objetos. Confirma los permisos y pulsa **Enviar referencia**. Revisa los fotogramas, pulsa **Aprobar idea** y autoriza el importe de Happy Wan cuando estés conforme.

El piloto se habilita al arrancar. Si el chat muestra «Happy Wan no está disponible», **Consultar estado** indica qué falta. Tras corregirlo, reinicia con `npm run estudio`. Si cambias de local o quieres probar otra guía, abre un chat nuevo.

[Laboratorio 3D local](laboratorio/README.md) · [SOCI-34](https://pagola.atlassian.net/browse/SOCI-34) · [SOCI-82](https://pagola.atlassian.net/browse/SOCI-82)
