# Reconstrucción de seis efectos de Snapgram

La flecha central, las tres cruces, «show», «Scripts», «content» y «phone» se dibujan por código y se entregan en seis secuencias RGBA independientes. El montaje de estudio conserva los cuatro paneles del vídeo, las personas y la mezcla sonora original. Para examinar exclusivamente las gráficas, el montaje neutro del coordinador presenta cada capa por separado. [Montaje neutro v2](../revision/estado-neutral-v2.mp4) · [Composición v2](renders/v2/composicion.mp4) · [Primera versión](renders/v1/composicion.mp4)

La versión preferida por efecto es v2 en cinco casos y v1 en «Scripts». La tipografía y los fondos ocultos por los gráficos originales siguen siendo aproximaciones. El montaje v2 contiene las seis capas de ese ensayo, incluido «Scripts» v2. [Crítica del coordinador](../revision/critica.md) · [Comparativa cuantitativa](../revision/metricas-resumen.md)

## Resultados por efecto

Los intervalos indican el primer fotograma incluido y el primero excluido. El proyecto emplea el reloj del MP4 a 30 fps. Las posiciones se miden en los paneles nativos de 360 × 640. En las hojas se ve la referencia arriba y la reconstrucción abajo.

| Efecto | Panel e intervalo | Capa programática y resultado | Hojas |
|---|---|---|---|
| V07 «Scripts» | A, [99, 122) | Aguja, titular, «Make/better», cuadrados giratorios, bloques y resplandor. V2 reduce las celdas espurias y ajusta el espaciado. La reconstrucción del fondo gris y la distribución de la luz roja empeoran el error en entrada y pico. Se prefiere v1 en el agregado. El titular que permanece después de f121 procede del montaje fuente. | [v1](renders/v1/hojas/V07.png) · [v2](renders/v2/hojas/V07.png) |
| V11 cruces | B, [3, 94) | Tres cruces de brazos redondeados con posición, giro, tamaño y blur variables. V2 ajusta cada trazo sobre el amarillo original. El trazo blanco orbital, la placa y la figura humana proceden de la referencia. | [v1](renders/v1/hojas/V11.png) · [v2](renders/v2/hojas/V11.png) |
| V15 «show» | B, [139, 179) | Titular, frase pequeña, «it?», arcos, iluminación y desplazamiento. V2 interpola color tomado de franjas de tinta y suaviza la pregunta. El punto de corte observado está en f179, dos fotogramas antes del límite estimado en catálogo. | [v1](renders/v1/hojas/V15.png) · [v2](renders/v2/hojas/V15.png) |
| V20 flecha | C, [63, 103) | Tres segmentos comparten la punta. V2 ajusta extremos, grosor, cromatismo y blur por fotograma. El ajuste arroja un grosor de 10,05 px en f72 y 10,75 px en f80. El acabado dependía tanto del borde como del grosor. La tarjeta, pie, halo y portal proceden del original. Se pierde detalle de las partículas que cruzaban la huella de la flecha. | [v1](renders/v1/hojas/V20.png) · [v2](renders/v2/hojas/V20.png) |
| V26 «content» | D, [4, 52) | Frase y titular con revelado, inclinación, contracción y blur por glifo. V2 retrasa «creating», introduce el punto luminoso inicial y suaviza «c/o». En la disolución tardía todavía difieren el borde y las posiciones de los fragmentos. | [v1](renders/v1/hojas/V26.png) · [v2](renders/v2/hojas/V26.png) |
| V27 «phone» | D, [41, 97) | Frase superior, letras, dos arcos y barra viajera. La primera tinta superior aparece antes del intervalo estimado en catálogo. En f96 queda el arco superior y comienzan los retratos conservados. V2 corrige la progresión inicial de las letras. | [v1](renders/v1/hojas/V27.png) · [v2](renders/v2/hojas/V27.png) |

## Activos, máscaras y métricas

Cada frame del montaje empieza con la imagen original. En cada zona seleccionada se borra la gráfica completa que se atribuye al efecto, se interpola el fondo a partir de píxeles vecinos y se compone la capa trazada. El decorado dentro de la intervención es una estimación a partir del mismo plano. Los ejemplos de base guardan el panel entero y conservan cualquier gráfica ajena a la intervención. El manifiesto indica la procedencia de las fuentes, tablas, medios, efectos e intervalos. [Manifiesto y SHA-256](manifiesto.json) · [Ejemplos de base](activos/v2)

Para cada versión hay 185 máscaras binarias PNG de 720 × 1280, el límite de las regiones por efecto y frame, y 298 PNG RGBA de 360 × 640 repartidos entre los seis efectos. En v2, V11 y V20 usan una huella alrededor de los segmentos ajustados. El JSON de regiones aporta sus cajas exteriores y el PNG binario delimita la intervención efectiva. En ambas versiones, la auditoría de todos los píxeles RGB de los 185 frames detectó **cero píxeles modificados fuera de máscara** antes de la compresión H.264. V2 reemplaza el 3,91 % de los píxeles acumulados de la cuadrícula durante la secuencia completa. [Máscaras](renders/v2/mascaras) · [Regiones](renders/v2/regiones.json) · [Capas](renders/v2/capas) · [Auditoría](verificacion/entrega.json)

Se compararon ambas versiones con los mismos píxeles de la intervención v2 por ID. Para la medida de señal se exige contraste mayor de 32 niveles en algún canal entre referencia y base, o entre reconstrucción y base de cualquiera de las versiones. Esta unión mide tinta, bordes y errores visibles sin que el fondo amplio de «show» diluya el resultado. Los valores son error absoluto medio RGB en niveles de 0 a 255, ponderado por píxel. Las tablas de medición contienen también error cuadrático medio con raíz, cada fotograma y cada tercio del intervalo. V26 y V27 comparten el compuesto en f41–51. La atribución individual en esos píxeles es parcial. [Mediciones completas](metricas-roi.json)

| ID | MAE en toda la región v1 → v2 | MAE sobre señal v1 → v2 |
|---|---:|---:|
| V07 | 14,020 → 15,368 | 29,036 → 30,333 |
| V11 | 20,492 → 15,317 | 37,080 → 26,528 |
| V15 | 9,375 → 8,317 | 38,833 → 33,173 |
| V20 | 16,779 → 10,973 | 27,022 → 16,766 |
| V26 | 13,365 → 12,286 | 41,717 → 38,148 |
| V27 | 9,005 → 8,730 | 42,940 → 41,362 |

V07 mejora en el tercio final y pierde en los dos primeros. V20 y V26 mejoran en el agregado y empeoran en su último tercio. El ajuste de color y trazo usa estadísticas de la misma referencia que se mide. Estas cifras describen la reconstrucción de este clip. [Desglose por tercios y fotogramas](metricas-roi.json)

## Técnica y reproducción

La geometría se dibuja en SVG y se rasteriza con Sharp. Las letras son contornos del motor de texto y catálogo tipográfico existentes del estudio. Se compararon cinco familias del repositorio mediante intersección sobre unión de tinta a tamaño nativo. La decisión visual final mantiene Archivo para «Scripts», «show» y «content» y utiliza Anybody para «phone». Las familias originales exactas son desconocidas. El modelo gráfico acepta ID, frame absoluto, versión, opacidad y escala de 0,25 a 3 alrededor del centro del panel. Una prueba comprueba tinta real después de escalar y la cobertura de la huella. [Motor](efectos.ts) · [Ajuste tipográfico](activos/tipos-v2.json) · [Pruebas](efectos.test.ts)

La instantánea contiene los módulos TypeScript finales y las cinco tablas de calibración. No se archivó el código en el instante exacto del primer ensayo. Se conservaron los renders históricos y se comprobó la reproducibilidad del código final con ambas ramas en directorios temporales independientes. Los 185 frames regenerados de v1 y los 185 de v2 coinciden píxel a píxel en RGB con sus respectivos renders. La auditoría compara el contenido visual decodificado, sin exigir coincidencia binaria del contenedor MP4. [Fuente y calibración final](fuente-final.tar.gz) · [Comparación de reproducción](verificacion/reproduccion.json)

El entorno del estudio utiliza Node 24.23.0, Sharp 0.35.5, libvips 8.18.7, fontkit 2.0.4, Zod 4.6.7, FFmpeg 7.0.2-static y FFprobe 4.0.2-static. Los siguientes comandos parten de la raíz del proyecto. Las tablas se incluyen ya calculadas. Los dos comandos de render reescriben los derivados de su versión. Para contrastar la fuente con el histórico conservado, el comando de reproducción usa carpetas temporales.

```bash
export PATH="/tmp/vibe-soci-media-tools/bin:$PATH"
R=diseno/reel/laboratorio-snapgram/recreacion
TS=node_modules/tsx/dist/cli.mjs
node "$TS" --test "$R/efectos.test.ts"
node "$TS" "$R/renderizar.ts" v1
node "$TS" "$R/renderizar.ts" v2
node "$TS" "$R/medir-regiones.ts"
node "$TS" "$R/verificar-entrega.ts"
node "$TS" "$R/reproducir-frames.ts"
node "$TS" "$R/guardar-manifiesto.ts"
```

Para recalibrar a partir de los PNG originales se pueden ejecutar en este orden `mediciones.ts`, `calibrar-bloques.ts`, `ajustar-trazos.ts`, `ajustar-luz.ts` y `ajustar-tipos.ts` con el mismo ejecutor. Las llamadas a FFmpeg y FFprobe utilizan ejecutables fijos y argumentos separados.

## Verificación

FFprobe leyó 185 frames H.264 a 30/1 y 720 × 1280 en cada composición. Las doce vistas individuales tienen 360 × 640, 30 fps y exactamente tantos frames como indica su intervalo. Las composiciones conservan la mezcla del MP4 en AAC durante 6,201 s. Cada vista individual es silenciosa. Los PNG RGBA y el audio proceden de pistas independientes. Los cortes de audio son fragmentos de una mezcla. [Resultado por archivo](verificacion/entrega.json)

Las pruebas de contrato y determinismo se escribieron y fallaron antes de la primera implementación. La revisión de escala añadió un fallo reproducible de geometría, después resuelto y comprobado sobre el raster. Pasaron las tres pruebas enfocadas, el typecheck del repositorio y el del laboratorio. El coordinador ejecutó también `npm test`: 1.074 pruebas, 1.055 aprobadas, 18 fallidas y una omitida. La línea base tenía 19 fallos. El informe comparativo enumera todos los nombres. [Rojo inicial](verificacion/tdd-rojo.log) · [Rojo de escala](verificacion/escala-rojo.log) · [Verde](verificacion/tdd-verde.log) · [Comparación de la suite completa](../revision/comparacion-tests.json)
