# Efectos de reels

Biblioteca de reconstrucciones en Python. Cada ficha describe la escena de referencia y el orden visual de sus elementos. Los programas reproducen la técnica sobre fondos sólidos.

## De8GO2-RItV · Transiciones y tipografía

[Reel de referencia](https://www.instagram.com/reel/De8GO2-RItV/). Los tiempos son aproximados y las fuentes de las reconstrucciones son candidatas.

| Efecto | Escena y uso | Alineación y capas |
| --- | --- | --- |
| [Corte en cuadrícula](De8GO2-RItV/01-cuadricula.py) · 0,40–0,98 s | Da paso de un exterior con vegetación a una calle urbana. | La cuadrícula 3 × 3 ocupa todo el cuadro. Las celdas del plano entrante aparecen desde la esquina superior izquierda hacia la inferior derecha y cubren el plano saliente por partes. |
| [Rótulo y marco](De8GO2-RItV/02-rotulo-grid.py) · 1,40–2,55 s | Introduce el nombre de la técnica en un plano de calle con una persona en el centro. | La persona está por delante del rótulo. El plano urbano se reduce a una franja horizontal centrada sobre fondo claro, con la figura todavía en primer plano. |
| [Texto con oclusión central](De8GO2-RItV/03-oclusion-tipo.py) · 3,58–4,48 s | Enfatiza una palabra mientras una persona habla sentada en una habitación. | La palabra aumenta de escala detrás de la persona centrada. Se ven fragmentos a la izquierda y a la derecha de su silueta. El tramo termina con un corte a fondo claro. |
| [Cifra deslizante](De8GO2-RItV/04-cifra-con-zoom.py) · 7,23–8,43 s | Destaca una cifra durante una intervención a cámara en el mismo interior. | La cifra blanca se desplaza del centro hacia la derecha y desacelera. Su altura permanece aproximadamente estable. |
| [Palabras dispersas y rótulo final](De8GO2-RItV/05-palabras-y-cartela.py) · 30,17–32,47 s | Cierra la explicación a cámara y destaca la palabra final. | Las palabras pequeñas aparecen por turnos a ambos lados de la persona. Las sustituye un rótulo mayor, centrado y por delante de la figura. |

## DdSNI2nADat · Cartela de subtítulos y fila de tarjetas

[Reel de referencia](https://www.instagram.com/p/DdSNI2nADat/).

| Efecto | Escena y uso | Alineación y capas |
| --- | --- | --- |
| [Cartela de subtítulos con marcas diagonales](DdSNI2nADat/rotulo-con-cartela.py) | En una presentación a cámara con iluminación cálida, el rótulo enfatiza una palabra mientras se incorporan líneas de subtítulo. Prototipo con texto y tipografía de muestra. | La cartela blanca queda centrada a la altura del pecho y delante del presentador. La palabra naranja va sobre la cartela, con marcas en extremos diagonales. El texto auxiliar queda arriba y debajo. |
| [Fila inferior de tarjetas bajo el rótulo](DdSNI2nADat/fila-de-tarjetas.py) | En una presentación a cámara junto a un escritorio, una fila de tarjetas acompaña la mención de varias herramientas. Prototipo con símbolos propios y tipografía de muestra. | El rótulo en tres líneas queda delante del torso y encima de las tres tarjetas, en la zona inferior. La tarjeta izquierda sube y se estabiliza. El rótulo desaparece mientras la fila sigue visible. |

## Piezas creadas por Astra en los reels de Society

Piezas de montaje que Astra inventó al componer un reel y que los siguientes pueden reutilizar. Son código de HyperFrames (HTML, CSS y GSAP) con tiempos marcadores.

| Pieza | Escena y uso | Alineación y capas |
| --- | --- | --- |
| [Subrayado oliva de trayectoria ligeramente irregular que despierta brevemente el halo blanco de una palabra.](subrayado-oliva-brasa/pieza.html) | Conviene para destacar una palabra concreta sobre un fondo oscuro y no para señalar texturas de comida ni decorar una tarjeta de marca. Creada en torre-de-vega-t18-edicion. | La copia desenfocada queda detrás de la palabra nítida y el trazo se dibuja inmediatamente debajo de su línea de base, sin invadir el alimento. |
