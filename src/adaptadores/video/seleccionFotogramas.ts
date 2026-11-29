import { fotogramasCrudos } from './ffmpegMontaje.js';

type Region = { x: number; y: number; ancho: number; alto: number };

/**
 * FFmpeg no admite expresiones `select` con más de ~100 términos (`eq(n,…)+…` con 140 falla). Por eso los fotogramas pedidos se
 * agrupan en progresiones aritméticas (`between(n,a,b)*not(mod(n-a,paso))`): un muestreo regular es un único término, y los
 * conjuntos irregulares se reparten en tandas de como mucho MAX_TERMINOS términos.
 */
export const MAX_TERMINOS = 50;

type Progresion = { desde: number; hasta: number; paso: number };

function progresiones(frames: readonly number[]): Progresion[] {
  for (let i = 1; i < frames.length; i++) {
    if (!(frames[i]! > frames[i - 1]!)) throw new Error(`Los fotogramas a muestrear deben ir en orden estrictamente creciente (${frames[i - 1]} → ${frames[i]}).`);
  }
  const salida: Progresion[] = [];
  let i = 0;
  while (i < frames.length) {
    const desde = frames[i]!;
    if (i + 1 >= frames.length) { salida.push({ desde, hasta: desde, paso: 1 }); break; }
    const paso = frames[i + 1]! - desde;
    let j = i + 1;
    while (j + 1 < frames.length && frames[j + 1]! - frames[j]! === paso) j++;
    salida.push({ desde, hasta: frames[j]!, paso });
    i = j + 1;
  }
  return salida;
}

const termino = ({ desde, hasta, paso }: Progresion): string =>
  desde === hasta ? `eq(n\\,${desde})`
    : paso === 1 ? `between(n\\,${desde}\\,${hasta})`
      : `between(n\\,${desde}\\,${hasta})*not(mod(n-${desde}\\,${paso}))`;

const cuantosEn = ({ desde, hasta, paso }: Progresion): number => Math.floor((hasta - desde) / paso) + 1;

/** Filtros `select` (uno por tanda) que eligen exactamente `frames`, y cuántos fotogramas devuelve cada tanda. */
export function seleccionesDeFotogramas(frames: readonly number[]): { filtro: string; cuantos: number }[] {
  const ps = progresiones(frames);
  const tandas: { filtro: string; cuantos: number }[] = [];
  for (let k = 0; k < ps.length; k += MAX_TERMINOS) {
    const grupo = ps.slice(k, k + MAX_TERMINOS);
    tandas.push({ filtro: `select='${grupo.map(termino).join('+')}'`, cuantos: grupo.reduce((s, p) => s + cuantosEn(p), 0) });
  }
  return tandas;
}

/** Recortes RGB de `frames` (orden estrictamente creciente) en `region`; comprueba que FFmpeg devuelve uno por fotograma pedido. */
export async function muestrearFotogramas(ruta: string, frames: readonly number[], region: Region): Promise<Uint8Array[]> {
  const recorte = `format=rgb24,crop=${region.ancho}:${region.alto}:${region.x}:${region.y}:exact=1`;
  const tamano = region.ancho * region.alto * 3;
  const salida: Uint8Array[] = [];
  for (const { filtro, cuantos } of seleccionesDeFotogramas(frames)) {
    const datos = await fotogramasCrudos({ ruta }, `${filtro},${recorte}`, 'rgb24', ['-fps_mode', 'passthrough']);
    const n = Math.floor(datos.length / tamano);
    if (n !== cuantos) throw new Error(`Se esperaban ${cuantos} fotogramas y FFmpeg devolvió ${n} (${ruta}).`);
    for (let i = 0; i < n; i++) salida.push(new Uint8Array(datos.buffer, datos.byteOffset + i * tamano, tamano));
  }
  return salida;
}
