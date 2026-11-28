/**
 * Legibilidad de un rótulo sobre vídeo: contraste WCAG entre el color del texto y el fondo que lo rodea, fotograma a
 * fotograma. El peor fotograma del intervalo es el de menor contraste; ese es el que se pasa por OCR.
 */

type Rgb = readonly [number, number, number];

function lineal(canal: number): number {
  const c = canal / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminancia([r, g, b]: Rgb): number {
  return 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b);
}

export function rgbDeHex(hex: string): Rgb {
  const valor = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!valor) throw new Error(`Color no válido: ${hex}.`);
  return [0, 2, 4].map(i => Number.parseInt(valor.slice(i, i + 2), 16)) as unknown as Rgb;
}

/**
 * Contraste entre el texto y el percentil desfavorable del fondo (p90 si el texto es claro, p10 si es oscuro).
 * `rgb` y `tinta` cubren la misma región: tres bytes por píxel y uno de alfa de la tinta (sin sombra).
 */
export function contrasteDeRotulo(rgb: Uint8Array, tinta: Uint8Array, color: Rgb): number {
  if (rgb.length !== tinta.length * 3) throw new Error('La región y la máscara de tinta no coinciden.');
  const fondo: number[] = [];
  for (let i = 0; i < tinta.length; i++) {
    if (tinta[i] === 0) fondo.push(luminancia([rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!]));
  }
  if (!fondo.length) throw new Error('La región no tiene fondo alrededor de la tinta.');
  fondo.sort((a, b) => a - b);
  const texto = luminancia(color);
  const percentil = fondo[Math.min(fondo.length - 1, Math.floor((texto > 0.5 ? 0.9 : 0.1) * fondo.length))]!;
  const [claro, oscuro] = texto >= percentil ? [texto, percentil] : [percentil, texto];
  return (claro + 0.05) / (oscuro + 0.05);
}

export interface MuestraDeRotulo { readonly frame: number; readonly rgb: Uint8Array }

export function elegirPeorFotograma(muestras: readonly MuestraDeRotulo[], tinta: Uint8Array, colorHex: string) {
  if (!muestras.length) throw new Error('No hay fotogramas que evaluar.');
  const color = rgbDeHex(colorHex);
  return muestras
    .map(({ frame, rgb }) => ({ frame, contraste: contrasteDeRotulo(rgb, tinta, color) }))
    .reduce((peor, actual) => (actual.contraste < peor.contraste ? actual : peor));
}
