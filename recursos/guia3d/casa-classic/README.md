# Guía 3D del vertido de Casa Classic

La escena y el proyector proceden del prototipo local de Society registrado en [SOCI-34](https://pagola.atlassian.net/browse/SOCI-34). `original.sha256` conserva las huellas de los insumos tomados del prototipo. Las imágenes se rasterizan a partir de geometría, materiales y poses del código. El proceso no abre las fotografías que estaban junto al prototipo.

`./reproducir.sh /ruta/nueva` usa Python 3, Node, Sharp (la dependencia del estudio) y FFmpeg. Produce tres PNG RGB por plano y un MP4 9:16 de 180 cuadros a 15 FPS. `python3 -B verificar.py` comprueba la continuidad de los objetos, el nivel del líquido y el eje de cámara en el corte.

Los expedientes existentes de Casa Classic usan los tres PNG de vertido de `fotogramas/`. Consulta la [ruta real para nuevos reels](../reel-real.md). Se fijan sus huellas y las cuatro restricciones en el adaptador de Casa Classic. Si cambian las imágenes o las restricciones, hay que reconstruir la guía y actualizar las huellas del adaptador. El chat vuelve a comprobar la revisión y las imágenes antes de autorizar y antes del POST. El arranque del estudio consume los PNG incluidos y no ejecuta el renderizador.
