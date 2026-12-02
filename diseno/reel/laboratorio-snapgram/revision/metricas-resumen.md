# Comparación de v1 y v2

Error absoluto medio RGB en niveles 0–255 sobre píxeles de señal, antes de codificar H.264. Menor es mejor. Máscara común entre versiones en cada evento; incluye entrada y salida. No es un porcentaje de fidelidad ni una medida perceptual universal.

| Efecto | MAE v1 | MAE v2 | Reducción de error |
|---|---:|---:|---:|
| V07 | 29.036 | 30.333 | -4.5 % |
| V11 | 37.080 | 26.528 | 28.5 % |
| V15 | 38.833 | 33.173 | 14.6 % |
| V20 | 27.022 | 16.766 | 38.0 % |
| V26 | 41.717 | 38.148 | 8.6 % |
| V27 | 42.940 | 41.362 | 3.7 % |

Cinco efectos mejoran en este indicador. V07 empeora y su v2 no se considera mejora uniforme. V26/V27 comparten el compuesto en los frames donde sus capas se solapan: no son medidas independientes en ese intervalo. Los fondos que quedan en la región de intervención se informan aparte en la medida común del JSON.

[Método, medidas por frame y tercios](../recreacion/metricas-roi.json) · [Crítica visual](critica.md).
