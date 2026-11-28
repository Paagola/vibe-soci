---
id: tipografia-cinetica
rol: motion_designer
version: 1.0.0
fuentes: [motionboard@f5b0ad3, motion-design-craft@981466b]
---
# Tipografía cinética

## Cuándo se usa
Plano con texto en movimiento: palabras que entran, revelado por máscara, titular o cierre. Salida: el `EffectRecipe` del movimiento y la capa de `rotulos.componer`.

## Reglas
1. Los rótulos los pinta `rotulos.componer` con una `TypographySpec` del catálogo de fuentes reales (familia, archivo, peso, cuerpoPx). No se mueve lo ya medido: si el plano exige cambiar tamaño, posición o color de un `TextoMedido` o de una `TypographySpec`, se devuelve `issue` a la fase de medición.
2. Tiempo de lectura: `max(1,5 s; palabras × 0,35 s + 0,5 s)`. Además, cada palabra dura al menos 0,3 s y el texto asentado al menos 0,8 s. Se aplica el valor mayor.
3. Zona segura: 80 % del marco en vertical. Cuerpo de 36 px o más y titular de 72 px o más a 1080 de ancho. Contraste de 4,5:1 o más.
4. Palabra a palabra: cada palabra pasa de gris a blanco en 0,42 s con `linear`, sin mover el texto. Hueco entre palabras: 0,075 s + 0,0125 s por letra.
5. Frases en corte duro, sin fundido. Desfase entre palabras de 0,12 a 0,42 s. Asentamiento de 0,4 a 0,55 s (curva de la fuente).
6. Escalera de letras de conectores: 24–26 px en x y −28 a −30 px en y por letra; ±20 % en 9:16 (propuesta).
7. Tecleo, solo para texto de prompt o de terminal: un carácter por corte, huecos de 0,04 a 0,11 s.
8. Revelado por máscara: el titular sube línea a línea a través de una máscara en 0 a 0,8 s; la segunda línea entra 0,12 s después. Un texto que aparece al paso de un objeto lleva capas y máscara desde el plan.
9. Entrada por desenfoque: desde 52 px, escala 1,12 y opacidad 0 hacia el reposo, con curva de la fuente. Salida en orden inverso. La semilla de los desplazamientos es fija, nunca aleatoria sin semilla.
10. Match cut: un elemento fijo a través de escenas; corte de un fotograma sin fundido; pulsación de escala 0,85 a 0,95 en 0,05 a 0,10 s; la marca se mantiene 1,0 a 2,5 s tras aparecer.
11. Texto con objeto: capa de texto detrás, producto en medio y texto delante, con corte duro.

## Procedimiento
1. Lee el `TextoMedido` y la `TypographySpec` del plano.
2. Calcula el tiempo de lectura de cada texto (regla 2) y comprueba que cabe en el plano.
3. Elige la receta por función: palabra a palabra para lectura controlada, escalera para conectores, máscara para la frase final, match cut para enlazar platos.
4. Pide la capa con `rotulos.componer` y el movimiento con `hyperframes.render`.

## Comprobación antes de entregar
- [ ] Ninguna cifra de `TypographySpec` o `TextoMedido` cambiada, o `issue` abierto.
- [ ] Tiempo de lectura igual o mayor que la regla 2.
- [ ] Texto dentro de la zona segura y con tamaños mínimos.
- [ ] Cortes duros donde la receta lo pide.
- [ ] Texto que pasa por detrás o por delante de un objeto con capas y máscara.

## Rechazos
- Fuente fuera del catálogo o sin medida previa.
- Texto que no cabe en el plazo de lectura: se devuelve el plano como `issue`.
