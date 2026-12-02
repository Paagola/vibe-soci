# Película de concepto con las familias creativas de Astra

**[Ver vídeo completo de Mesa del Olmo](renders/mesa-del-olmo-demo.mp4)** · 33 segundos · vertical 1080 × 1920 · 30 fps · música estéreo.

Demostración de las tres familias propuestas en el [diseño creativo de GPT‑6.2 Astra](../sistema-efectos-propios/02-sistema-creativo-astra.md). La marca es ficticia; los planos son de archivo y no se atribuyen a un restaurante real. La pieza se monta con código TypeScript, el motor tipográfico existente, Sharp y FFmpeg. No utiliza los medios, gráficos o audio del reel Snapgram ni ejecuta todavía el circuito autónomo Hydrogen diseñado anteriormente.

## Qué se muestra

| Tiempo | Familia aplicada | Decisión visual |
|---|---|---|
| 0–10 s | Oficio · gesto, prueba y nombre | El corte de la carne motiva la división de una banda de papel en dos piezas con muescas. La banda se retira, deja ver el interior y después entra «El primer corte». |
| 10–20 s | Elección · pareja y comparación | Una página despliega dos campos de vídeo, verduras y pasta. Las dos opciones permanecen simultáneamente con sus nombres. Son platos distintos; no se presenta una comparación de cantidades. |
| 20–30 s | Encuentro · ocasión, hueco y acción | El vino y la puesta de mesa llevan a una franja de papel que se recoge para liberar el mensaje. La acción final es «Comparte este plan»; no se inventa un canal de reservas de un negocio. |
| 30–33 s | Firma de la pieza | Cierre de la marca ficticia y créditos de vídeo/música. |

Se adapta el diseño al material disponible: no se simula una cuchara abriendo un puré ni se presenta el stock como un rodaje propio. La animación de página usa proyección 2D por escala y sombra, y el papel/mantel es un elemento gráfico, no una simulación física de tela.

## Material y licencias

Los vídeos seleccionados indican **Mixkit Stock Video Free License** en sus páginas. La [licencia de vídeo](https://mixkit.co/license/modal/videoFree/) permite uso gratuito y edición en proyectos comerciales y no comerciales, con sus condiciones. La música tiene [Mixkit Stock Music Free License](https://mixkit.co/license/modal/musicFree/), aplicable a esta obra audiovisual para web. Es material con licencia gratuita, no una declaración de dominio público.

| Recurso utilizado | Página original | Uso |
|---|---|---|
| Cutting a pork chop, 2439 | [Mixkit](https://mixkit.co/free-stock-video/cutting-a-pork-chop-2439/) | Apertura y corte. |
| Vegan-looking food on a plate, 3085 | [Mixkit](https://mixkit.co/free-stock-video/vegan-looking-food-on-a-plate-3085/) | Primera opción de la página. |
| Fork in fettuccine, 2433 | [Mixkit](https://mixkit.co/free-stock-video/fork-in-fettuccine-2433/) | Segunda opción de la página. |
| Pouring red wine, 2448 | [Mixkit](https://mixkit.co/free-stock-video/pouring-red-wine-2448/) | Encuentro. |
| Couple preparing for dinner, 12161 | [Mixkit](https://mixkit.co/free-stock-video/couple-preparing-for-dinner-12161/) | Puesta de mesa. |
| Soul Jazz, Francisco Alvear, 652 | [Mixkit Jazz](https://mixkit.co/free-stock-music/jazz/) | Banda sonora, corte de 14 a 47 s con fundidos y normalización. |

Crédito de los planos: Mixkit; las páginas consultadas no identifican un autor individual. Se conservan las páginas de cada clip, los modales de descarga y las licencias en `licencias/`, metadatos/URL/hash en [fuentes.json](fuentes.json) y datos de la canción en [musica.json](musica.json). Los clips 2430 y 3082 se descargaron como candidatos y no se usaron en el montaje. Se descartó otro clip de emplatado cuya versión gratuita estaba limitada a uso personal. Pexels se consultó como otra biblioteca, pero su descarga devolvió 403 y no se incorporó material suyo.

La tipografía se resuelve con `MotorTexto` y las fuentes locales Instrument Serif y Work Sans. No se duplica el motor de texto ni se usan tipografías extraídas del vídeo de estudio.

## Reproducir

Desde la raíz del proyecto con Node ≥24, FFmpeg/FFprobe y las dependencias del repo:

```bash
export PATH=/tmp/vibe-soci-media-tools/bin:$PATH
R=diseno/reel/demo-creativa-stock
node node_modules/tsx/dist/cli.mjs "$R/descargar.ts"
curl --fail -L https://assets.mixkit.co/music/652/652.mp3 -o "$R/fuentes/soul-jazz-652.mp3"
node node_modules/tsx/dist/cli.mjs "$R/preparar.ts"
node node_modules/tsx/dist/cli.mjs "$R/renderizar.ts" --muestras
node node_modules/tsx/dist/cli.mjs "$R/renderizar.ts"
node node_modules/typescript/bin/tsc --noEmit -p "$R/tsconfig.json"
```

La canción se obtiene desde la URL pública registrada en `musica.json`. Los ejecutores usan programas fijos y argumentos separados. Los derivados se regeneran en esta carpeta; no se modifica código productivo, ni los originales o cambios locales del usuario.

## Revisión

Se inspeccionaron frames de los tres bloques, entradas/salidas y cierre. Se corrigieron la separación entre la primera fotografía y su etiqueta, el encuadre de la puesta de mesa y el tamaño de la llamada final para móvil. La normalización deja margen para los picos de la codificación AAC. Los metadatos y la auditoría audiovisual final quedan en `verificacion/`.

Las pruebas generales se ejecutaron en esta fase: 1074 en total, 1055 aprobadas, 18 fallos previos del entorno y una omitida. No aparecen fallos nuevos respecto a la fase de diseño. Se comprueba también TypeScript para los scripts de esta demostración, que están fuera del `include` habitual del repo.
