# Pruebas de secuencias 3D desde el chat

En modo simulado, el laboratorio crea un boceto por reel. Sculta construye la geometría y Blender interpola los movimientos y renderiza los tres puntos de la guía. Al autorizar el render de prueba, el chat entrega el MP4 vertical local de esa misma escena. El vídeo de referencia permanece en el estudio.

## Arranque

Instala Sculta 0.4.6 en una carpeta independiente con `npm install --prefix /ruta/sculta --ignore-scripts --save-exact sculta-3d@0.4.6`. Hace falta Blender con soporte para importar glTF y ejecutar el render Workbench en segundo plano, además de FFmpeg. Prueba verificada con Blender 5.1.2. Sculta se ejecuta como proceso separado y Society no incluye sus binarios ni instala ese paquete como dependencia.

Configura `ESTUDIO_REEL_SCULTA_CLI` con la ruta absoluta de `node_modules/sculta-3d/bin/sculta.mjs` y `ESTUDIO_REEL_BLENDER` con la del ejecutable de Blender. Arranca `npm run estudio:simulado`. Para aislar la prueba, usa carpetas de datos y biblioteca independientes según `.env.ejemplo`.

Abre un chat nuevo, marca **Usar laboratorio 3D** y comparte un MP4 o el enlace de ensayo `https://referencias.society.test/bruma.mp4`. La idea inicial genera un detalle de vaso. Escribe una idea que incluya *plato*, *emplatar* o *bandeja* para comprobar el desplazamiento de un plato. Tras un cambio de idea, el chat actualiza la guía y pide confirmar la nueva revisión. Termina con **Aprobar idea** y **Autorizar render de prueba**.

Los archivos editables `escena.blend`, `escena.glb` y `secuencia.json` quedan en la carpeta de datos simulados bajo `reel-chat/laboratorio-3d/guias`.

Este primer corte elige entre dos acciones acotadas por la idea del chat. El plan de escena, posiciones y cámara se genera localmente. Quedan por incorporar la planificación abierta del agente, más acciones y la carga de entornos persistentes de SOCI-80.
