# Revisión de Nueve cubiertos

## Referencia confirmada

El usuario eligió el montaje en cuadrícula de [Osteria Renata](https://www.instagram.com/p/DYtiljVlOxT/). El coordinador descargó el vídeo desde el medio vinculado al embed público de Instagram y examinó una hoja de la secuencia completa antes de proponerlo. No se verificó un pin de Pinterest que enlazase este vídeo. El pin de sketch London fue rechazado por el usuario y se conserva como descartado.

El reel elegido comienza con ventanas de servido que ocupan progresivamente una cuadrícula 3 × 3. Cambia a texturas de pasta, introduce acciones por bandas y finalmente combina regiones de una sola toma exterior. El vídeo de estudio mide 920 × 718, contiene 302 cuadros a 25 fps y dura 12,08 s; su audio llega a 12,259 s. El objetivo es trasladar esa estructura y su movimiento a una pieza vertical propia, documentando sustituciones de imágenes, marca, sonido y proporción.

## Primera composición

Se revisó [la hoja inicial del renderer](../muestras/contacto-propuesta.jpg), con doce estados de la pieza. No era todavía una evaluación del máster codificado.

- La sucesión de servido, texturas, banda de corte y exterior conserva el dispositivo de la referencia.
- El formato vertical deja el primer plato en una ventana pequeña, con gran parte de la pantalla vacía. Se pidió aumentar la acción del gancho en una franja central que se convierta en la retícula, conservando el punto de interés.
- Las texturas de albahaca y conchas aportan variedad; son fotografías animadas por código, no tomas filmadas de pasta verde y amarilla idénticas a las del ejemplo.
- El cierre con terraza y firma tiene contraste en la muestra. Debe mantener el plano unificado durante la lectura y evitar movimientos independientes de las nueve regiones una vez reconstruida la imagen.
- Falta comprobar el movimiento, los cortes contiguos, la sincronía sonora y el MP4 definitivo.

## Biblioteca y controles

Se consultó la herramienta real `efectos.leerCatalogo` con el rol motion_designer y se guardó [su respuesta](consulta-biblioteca.json): ocho efectos de montaje y quince fichas. La consulta distingue tres nuevas transiciones de montaje, tres primitivas TypeScript y nueve recetas editoriales.

Las cuatro pruebas específicas de biblioteca pasaron con render real de máscaras. Una auditoría independiente revisó los límites de solape y cámara, la separación entre recetas y ejecución, y los hashes de las instrucciones. No encontró errores bloqueantes después de las correcciones. La verificación general válida de esta entrega es la ejecutada con Node 24, FFmpeg 7 y FFprobe 4; los intentos cancelados o realizados sin esas herramientas no se toman como resultado final.

## Segunda revisión: proporción y movimiento

Se examinó la secuencia completa de la prueba con sonido a dos fotogramas por segundo y una tira más densa del gancho. La ampliación del primer plano resuelve parte de la ausencia de comida al empezar. También hizo visible una deformación: la extracción forzaba la toma vertical de espaguetis a 16:9. Astra corrigió la extracción para conservar la proporción y ajustó de nuevo el encuadre. En [la tira corregida](../muestras/gancho-corregido.jpg) se ve un plato redondo y dos manos; al contraerse el campo mantiene el mismo eje. La [secuencia anterior](gancho-secuencia.png) conserva evidencia del problema.

La progresión de las ventanas, la continuidad de la franja horizontal de cuchillo y la convergencia de las columnas en la terraza se leen en la prueba. Se pidió moderar la saturación de la albahaca respecto a las tomas cálidas. El máster incorpora esa corrección y se revisa por separado una vez codificado. La nueva pieza alarga 1,25 veces el tiempo del vídeo de estudio: cada cuadro de referencia corresponde a 1,5 cuadros de salida, pasando de 25 a 30 fps.

## Revisión independiente del máster

Artefacto: [nueve-cubiertos.mp4](../nueve-cubiertos.mp4), SHA-256 `4fe9c050eeb22eb9ddad0f4b95b8c55405516e928571e4e1f1951ae597e6bb40`. Se revisaron las cuatro hojas comparadas completas y las tres tiras de empalmes, además del contacto del máster y la secuencia temporal de la prueba. Los catorce tramos incluyen inicio, mitad y final; las tiras muestran anterior, entrada y posterior de diecinueve cambios.

- **Apertura y servicio:** el plato aparece reconocible desde el primer cuadro. Conserva su proporción y el mismo eje al contraerse al centro. La ocupación escalonada de los huecos conserva el dispositivo del original, con escenas nuevas.
- **Texturas:** el descenso cubre la retícula y los dos cambios de textura son cortes globales. La corrección de saturación de la albahaca modera la diferencia con las tomas cálidas. El café sustituye a los nidos de pasta oscura y las conchas tienen una escala mayor: son desviaciones documentadas de contenido y densidad, no una reproducción exacta de esas superficies.
- **Franja central:** las tres ventanas revelan regiones de un mismo plano, conservando continuidad del cuchillo, la mano y el tenedor. No se repite una toma independiente en cada hueco.
- **Columnas y exterior:** las regiones comparten el fotograma y el encuadre del plano de terraza, y al completarse forman una imagen continua. La firma permanece legible después de la reconstrucción.
- **Ritmo:** los eventos mantienen su orden y posición relativa; la duración aumenta un 25 %. Algunas aperturas suavizan los cortes inmediatos de la referencia. La adaptación conserva la estructura con una cadencia menos seca.

La [verificación del archivo codificado](verificacion-master.json) decodificó 453 imágenes H.264 a 30 fps y confirmó 1080 × 1920, vídeo de 15,100 s, AAC estéreo a 48 kHz y crédito fotográfico embebido. EBU R128 mide −15,0 LUFS y −2,6 dBTP en el AAC final. No aparecen intervalos negros con el criterio documentado. El [contacto independiente](contacto-codificado.jpg) procede de ese archivo y su hash coincide con el del expediente de Astra.

Los siete vídeos nuevos conservan la etiqueta Free en sus páginas de descarga archivadas; las seis tomas previas mantienen el inventario del estudio anterior. Las dos fotografías tienen créditos separados, incluida la atribución de AS Photography y sus modificaciones. La música y los acentos se sintetizaron para esta pieza. [Revisión de fuentes](fuentes-verificadas.json) · [Créditos](../creditos.md).

Estado: preparado para revisión del usuario. La inspección visual se basa en los fotogramas y las secuencias descritas; las medidas de audio son instrumentales. La comprobación automática de manos queda `UNVERIFIED`, al no haber ejecutor disponible. No se atribuye una aprobación perceptiva externa ni una escucha crítica documentada. La aceptación previa de «Todo al centro» no se extiende automáticamente a este reel.

## Verificación general definitiva

`npm run typecheck` pasa. `npm test` termina con 1.078 pruebas: 1.073 aprobadas, cuatro fallidas, una omitida y ninguna cancelada. Pasan las cuatro pruebas nuevas de biblioteca y los casos existentes de duración, montaje y motion después de corregir las fronteras CFR/EOF. Los dos problemas de vídeo diferido y el import absoluto de fontkit del test de planificación mantienen nombres de la línea base anterior.

La cuarta incidencia es un `ENOTEMPTY` durante la limpieza del test de concurrencia de la comanda. La repetición aislada de ese test pasó, sin modificar código de posts ni web. No se presenta la suite completa como verde ni se atribuye automáticamente la causa de ese fallo a la nueva biblioteca. [Resultado y comandos](resumen-tests.json) · [Suite completa](tests-definitivos.log) · [Repetición focalizada](focal-concurrencia.log).
