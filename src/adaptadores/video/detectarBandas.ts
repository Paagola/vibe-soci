import sharp from 'sharp';
import type { BandaTemporal } from '../../puertos/AnalizadorTemporal.js';

/** Busca discontinuidades horizontales anchas, en la misma fila durante varias muestras. */
export async function detectarBandas(
  fotogramas: readonly string[], { ancho, alto }: { ancho: number; alto: number },
): Promise<BandaTemporal[]> {
  const columnas = Math.min(ancho, 96);
  const muestras = Math.min(fotogramas.length, 15);
  const filas = new Float64Array(alto);
  for (let i = 0; i < muestras; i++) {
    const indice = muestras === 1 ? 0 : Math.round(i * (fotogramas.length - 1) / (muestras - 1));
    const { data, info } = await sharp(fotogramas[indice]!)
      .resize(columnas, alto, { fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const stride = columnas * info.channels;
    for (let y = 1; y < alto; y++) {
      let diferencia = 0;
      for (let x = 0; x < stride; x++) {
        diferencia += Math.abs(data[y * stride + x]! - data[(y - 1) * stride + x]!);
      }
      filas[y] = filas[y]! + diferencia / (stride * muestras);
    }
  }

  const distanciaMinima = Math.max(8, Math.round(alto * 0.1));
  const candidatos: number[] = [];
  for (let y = distanciaMinima; y <= alto - distanciaMinima; y++) {
    const diferencia = filas[y]!;
    if (diferencia < 12) continue;
    const cerca = [filas[y - 4]!, filas[y - 5]!, filas[y + 4]!, filas[y + 5]!];
    if (diferencia > 1.7 * cerca.reduce((suma, valor) => suma + valor, 0) / cerca.length) candidatos.push(y);
  }
  const limites = [0, alto];
  candidatos.sort((a, b) => filas[b]! - filas[a]!);
  for (const y of candidatos) {
    if (limites.every(limite => Math.abs(y - limite) >= distanciaMinima)) limites.push(y);
  }
  limites.sort((a, b) => a - b);
  return limites.slice(0, -1).map((y, i) => ({ id: `banda-${i + 1}`, x: 0, y, ancho, alto: limites[i + 1]! - y }));
}
