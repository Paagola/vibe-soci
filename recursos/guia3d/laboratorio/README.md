# Pruebas de secuencias 3D desde el chat

En modo simulado, el laboratorio crea un boceto por reel. Sculta construye la geometría y Blender interpola los movimientos y renderiza los tres puntos de la guía. Al autorizar el render de prueba, el chat entrega el MP4 vertical local de esa misma escena. El vídeo de referencia permanece en el estudio.

## Arranque

Instala Sculta 0.4.6 en una carpeta independiente con `npm install --prefix /ruta/sculta --ignore-scripts --save-exact sculta-3d@0.4.6`. Hace falta Blender con soporte para importar glTF y ejecutar el render Workbench en segundo plano, además de FFmpeg. Prueba verificada con Blender 5.1.2. Sculta se ejecuta como proceso separado y Society no incluye sus binarios ni instala ese paquete como dependencia.

Configura `ESTUDIO_REEL_SCULTA_CLI` con la ruta absoluta de `node_modules/sculta-3d/bin/sculta.mjs` y `ESTUDIO_REEL_BLENDER` con la del ejecutable de Blender. Arranca `npm run estudio:simulado`. Para aislar la prueba, usa carpetas de datos y biblioteca independientes según `.env.ejemplo`.

Abre un chat nuevo, marca **Usar laboratorio 3D** y comparte un MP4 o el enlace de ensayo `https://referencias.society.test/bruma.mp4`. El laboratorio interpreta la idea y elige una toma. Tras un cambio de idea, el chat actualiza la guía y pide confirmar la nueva revisión. Termina con **Aprobar idea** y **Autorizar render de prueba**.

## Dirección de cámara

- **Revelar el espacio:** empieza cerca y retrocede para mostrar la barra. Ejemplo: «Revela la barra desde arriba con un vaso, a ritmo lento».
- **Mostrar volumen:** usa un arco corto a distancia similar. Ejemplo: «Órbita rápida a ras de barra para mostrar el vaso».
- **Acompañar una acción:** sigue al plato sin cruzar el eje y respeta su sentido de entrada. Ejemplo: «Sigue el plato que entra por la derecha».
- **Comparar encuadres:** pide una vista cenital, picada, baja o en tres cuartos. Un plano lateral aporta paralaje y uno fijo deja que se lea la acción del objeto.

El ritmo ágil alcanza antes el encuadre final. El pausado dedica más tiempo al recorrido. Los dos sostienen el cierre. Si la idea se centra en el objeto y omite la instrucción de cámara, el laboratorio elige un acercamiento suave.

Los archivos editables `escena.blend`, `escena.glb` y `secuencia.json` quedan en la carpeta de datos simulados bajo `reel-chat/laboratorio-3d/guias`.

El render usa una copia privada de la escena y comprueba su huella contra la guía. Si editas el archivo Blender, prepara una nueva guía desde otro chat antes de autorizar. Los MP4 ya entregados siguen disponibles. Las guías antiguas sin huella requieren una guía nueva para lanzar un render.

El agente del laboratorio decide por reglas locales sobre dos objetos de prueba. Quedan la planificación abierta de escenas y la carga de entornos persistentes de SOCI-80.
