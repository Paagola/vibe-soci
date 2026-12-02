# Crítica comparada del coordinador

## Primera mirada · v1 parcial

Inspección directa de las hojas nativas de V07, V11, V15 y V20: fila superior referencia, inferior recreación. Cada hoja contiene cuatro momentos, incluidos entrada y salida. Las posiciones y duraciones se valoran sobre la región intervenida; el resto conserva material original. Esta revisión no considera reconstruidos el trazo orbital blanco de V11 ni la tarjeta/fondo/portal de V20.

Hojas inspeccionadas: [V07](../recreacion/renders/v1/hojas/V07.png), [V11](../recreacion/renders/v1/hojas/V11.png), [V15](../recreacion/renders/v1/hojas/V15.png), [V20](../recreacion/renders/v1/hojas/V20.png).

### V07 · Scripts y glitch

- La composición, palabra, posición general y aparición de bloques se reconocen bien.
- En frames 105/110, los bloques de v1 abarcan una zona mayor y muestran más celdas que el original. Su desaparición deja una retícula tenue más persistente, especialmente arriba a la derecha de better. Ajustar cantidad, tamaño y opacidad por frame; la fuente de evidencia permite medir cada rectángulo.
- El glow rojo de v1 es más amplio y uniforme. El original concentra la mancha alrededor del texto durante la entrada y pierde rápidamente ese exceso al asentarse.
- En frame 117, Scripts se ve más pesado y geométrico. Comparar contornos de S/r/p/t, grosor de astas y huecos internos, además de igualar la caja exterior. Make/better también requieren comprobar que su peso corresponde al original.

### V11 · Cruces lima

- La ubicación y rotación general de las tres cruces coincide de manera convincente.
- Frames 7 y 91: v1 conserva bordes limpios y geometría perfecta donde el original tiene blur/estela. Aplicar blur dependiente del movimiento y del transitorio de plano, no un suavizado constante.
- La cruz grande de v1 parece algo más gruesa, saturada y uniforme, sobre todo frame 91. Ajustar grosor y luminancia después de medir contra el núcleo visible del original; no medir solo su caja.
- Declarar que el arco blanco circundante sigue siendo original; este prototipo reconstruye las cruces de la familia V11.

### V15 · Show y arcos

- Buena correspondencia de encuadre y disposición de título, pregunta y arcos.
- La coloración de v1 resulta más plana: el original tiene lima concentrado en zonas concretas de h/o/w y blanco en extremos, con brillo que varía en el tiempo. Reproducir esa distribución espacial/temporal; un gradiente uniforme no alcanza la misma textura luminosa.
- Comprobar el pequeño it? en frames 145/160: en v1 se ve más grande/definido respecto al original, que también conserva blur transitorio.
- Revisar entrada frame139 y salida frame177, no solo el reposo. El original mezcla blur direccional y cambio de escala; la reconstrucción debe conservar ambos.

### V20 · Flecha

- Dirección, giro y secuencia cromática están bien encaminados; la permanencia sobre el fondo original mantiene el contexto.
- Frames 72/80/99: la flecha recreada se ve más gruesa y perfecta, y en rojo más saturada. Afinar grosor, remates y color por frame, especialmente en la punta y el codo.
- Frame63: el original tiene un arrastre asimétrico; la v1 parece suavizada de forma más uniforme. El blur debería seguir la trayectoria de entrada.
- Declarar como conservados la tarjeta, el texto inferior, el halo rojo y el portal. Solo la flecha central cuenta como reconstruida aquí.

**Resolución del grosor:** la medición posterior de Astra estima unos 10,05 px en frame72 y 10,75 px en frame80 para la flecha original. Es evidencia más concreta que mi impresión sobre la hoja; la instrucción se corrige a reproducir el grosor medido, sin adelgazar por apariencia. La calibración de halo, color de bordes y blur sigue pendiente de comparación v2.

## Próximo pase

Completar V26/V27, conservar estas hojas v1 y producir v2 atendiendo primero a textura del glitch, distribución de color de show y blur/grosor de figuras. Después comparar con métricas por ROI y volver a inspeccionar entradas, reposos y salidas. Todavía no se afirma igualdad exacta del vídeo.

## Segunda mirada · V26 y V27 de v1

Hojas inspeccionadas: [V26](../recreacion/renders/v1/hojas/V26.png) y [V27](../recreacion/renders/v1/hojas/V27.png).

- **V26, frame8:** la referencia todavía muestra «If you are» y un punto/incipiente letra difusa debajo; la recreación deja ver bastante de «creating» y una c reconocible. Corregir el orden y retraso del revelado por carácter, con umbral de aparición basado en cada frame original.
- **V26, frame17:** el original mantiene letras posteriores más desenfocadas mientras la recreación deja «con» demasiado definido. Ajustar blur y opacidad por letra, no solo el progreso total de la palabra.
- **V26, frame40:** buena correspondencia de caja exterior y ubicación, pero siguen diferencias de contorno/peso de los glifos. Documentar la fuente aproximada elegida en vez de llamarla identificación exacta.
- **V27, frame49:** «content» original está en descomposición: baseline irregular, blur y fragmentos inclinados. La recreación lo mantiene demasiado alineado y legible. Recuperar la deformación y salida antes de estabilizar phone. La frase pequeña también adelanta caracteres frente a la referencia.
- **V27, frames72/89:** la disposición estable y los arcos se aproximan bien. El detalle a corregir se concentra en la entrada/sustitución, no en desplazar una caja que ya corresponde razonablemente.

## Pase final · v2

Se inspeccionaron las seis hojas finales de v2 después de que Astra confirmara `renderfinalestable`. Una versión intermedia de v2 había cerrado demasiado el espaciado y engordado Scripts/show; se rechazó y se recuperaron los contornos de v1 manteniendo ajustes de color. La v1 permanece conservada.

- **V07:** se reduce la retícula tenue más extensa de la primera versión y se mantiene la distribución de bloques. Persisten diferencias de opacidad/tamaño de rectángulos y contorno/peso de Scripts; el render no es una copia exacta. La placa de fondo por interpolación deja zonas de tono plano durante el glitch: conviene sustituirla por fondo limpio original si se obtiene.
- **V11:** mejora clara del blur transitorio en frames7/91; los estados estables mantienen buena posición. Aún hay diferencias de grosor efectivo y tamaño de la cruz pequeña. Solo se reconstruyen cruces; el arco blanco se conserva del original.
- **V15:** el color lima varía ahora espacial y temporalmente, en lugar de una única mancha uniforme. Fuente, antialias y peso todavía difieren del original, particularmente en h/o. Se reduce/ablanda it? durante su entrada. No basta con igualar la caja para declarar la tipografía exacta.
- **V20:** la flecha se ajusta con medidas de segmentos/grosor/color por frame y la entrada presenta una estela más parecida. El fondo y portal se conservan. Se observan diferencias pequeñas en el codo y el blur; no se considera reconstruido el portal.
- **V26:** frame8 mejora el retraso de creating y la aparición como destello difuso. Frame17 es más suave que v1; todavía son legibles antes de tiempo algunos contornos de c/o. La palabra estable sigue siendo una fuente aproximada.
- **V27:** la salida de content introduce torsión/blur y se retrasa el subtítulo pequeño. El cambio aún se ve algo más regular y legible que en la referencia; las posiciones estables de phone/arcos son una aproximación útil.

**Valoración:** seis capas reconstruidas y corregidas como prototipos de laboratorio; mejoradas mediante crítica y medición, con diferencias residuales expresas. Las personas, escenas, tarjetas, otros efectos y audio de la composición completa continúan siendo material original. No se afirma reconstrucción integral del vídeo, igualdad píxel a píxel ni preparación para producción. La muestra neutra permite inspeccionar únicamente las capas programáticas, centradas y ampliadas.
