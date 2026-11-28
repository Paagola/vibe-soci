/**
 * Revelado del rótulo columna a columna tras el borde del sujeto (generaliza piloto-cocteles/montaje-v3/capas.mjs).
 * El borde se mide en el propio plano con la máscara del sujeto (diferencia contra el fondo vacío o Segmentador) y se
 * acumula: si el sujeto sale hacia la izquierda, mínimo de su lado derecho; si sale hacia la derecha, máximo de su lado
 * izquierdo. Así el texto nunca vuelve a ocultarse cuando el sujeto retrocede un poco.
 */

export type SentidoDeSalida = 'izquierda' | 'derecha';

export interface DeteccionDeSujeto {
  /** Filas [desde, hasta) del plano donde se cuenta el sujeto. */
  readonly filas: { readonly desde: number; readonly hasta: number };
  /** Píxeles de sujeto que hacen falta para que una columna cuente como ocupada. */
  readonly minPixelesPorColumna: number;
}

export interface Extremos { readonly lo: number; readonly hi: number }

/** Máscara binaria (0/255) de los píxeles que difieren del fondo vacío más que el umbral, en escala de grises. */
export function mascaraPorDiferencia(gris: Uint8Array, fondo: Uint8Array, umbral: number): Uint8Array {
  if (gris.length !== fondo.length) throw new Error('El fotograma y el fondo vacío deben tener el mismo tamaño.');
  const salida = new Uint8Array(gris.length);
  for (let i = 0; i < gris.length; i++) if (Math.abs(gris[i]! - fondo[i]!) > umbral) salida[i] = 255;
  return salida;
}

/** Primera y última columna ocupadas por el sujeto (píxel > 127), o null si no hay sujeto en las filas medidas. */
export function extremosDelSujeto(mascara: Uint8Array, ancho: number, alto: number, deteccion: DeteccionDeSujeto): Extremos | null {
  if (mascara.length !== ancho * alto) throw new Error('La máscara no coincide con el tamaño del plano.');
  const desde = Math.max(0, deteccion.filas.desde);
  const hasta = Math.min(alto, deteccion.filas.hasta);
  const cuenta = new Uint16Array(ancho);
  for (let y = desde; y < hasta; y++) {
    const fila = y * ancho;
    for (let x = 0; x < ancho; x++) if (mascara[fila + x]! > 127) cuenta[x]!++;
  }
  let lo = -1;
  let hi = -1;
  for (let x = 0; x < ancho; x++) {
    if (cuenta[x]! < deteccion.minPixelesPorColumna) continue;
    if (lo < 0) lo = x;
    hi = x;
  }
  return lo < 0 ? null : { lo, hi };
}

/**
 * Borde acumulado por fotograma. Mientras el sujeto no ha entrado en cuadro no se revela nada (un rótulo nunca
 * aparece antes que su objeto); cuando ya ha pasado y sale, el borde se va al extremo y el rótulo queda entero.
 */
export function bordesAcumulados(extremos: readonly (Extremos | null)[], sentido: SentidoDeSalida, ancho: number): number[] {
  let borde = sentido === 'izquierda' ? ancho : -1;
  let visto = false;
  return extremos.map(extremo => {
    if (!extremo && !visto) return borde;
    visto = true;
    borde = sentido === 'izquierda'
      ? Math.min(borde, extremo ? extremo.hi : 0)
      : Math.max(borde, extremo ? extremo.lo : ancho);
    return borde;
  });
}

/** Opacidad de la columna x: 0 sobre el borde, rampa lineal de suavePx detrás de él en el sentido de la salida. */
export function alfaDeColumna(x: number, borde: number, sentido: SentidoDeSalida, suavePx: number): number {
  const t = sentido === 'izquierda' ? (x - borde) / suavePx : (borde - x) / suavePx;
  return Math.max(0, Math.min(1, t));
}

/** Copia RGBA de la capa con el alfa de cada columna multiplicado por la rampa del borde. */
export function aplicarRevelado(capa: Buffer, ancho: number, alto: number, borde: number, sentido: SentidoDeSalida, suavePx: number): Buffer {
  if (capa.length !== ancho * alto * 4) throw new Error('La capa RGBA no coincide con el tamaño indicado.');
  const salida = Buffer.from(capa);
  const factores = Float64Array.from({ length: ancho }, (_, x) => alfaDeColumna(x, borde, sentido, suavePx));
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const k = (y * ancho + x) * 4 + 3;
      if (salida[k]) salida[k] = Math.round(salida[k]! * factores[x]!);
    }
  }
  return salida;
}

/** Índice del primer fotograma con toda la tinta del rótulo a opacidad plena, o null si no llega a revelarse. */
export function primerFotogramaRevelado(
  bordes: readonly number[], tinta: { readonly x0: number; readonly x1: number }, sentido: SentidoDeSalida, suavePx: number,
): number | null {
  const indice = bordes.findIndex(borde => sentido === 'izquierda'
    ? alfaDeColumna(tinta.x0, borde, sentido, suavePx) >= 1
    : alfaDeColumna(tinta.x1, borde, sentido, suavePx) >= 1);
  return indice < 0 ? null : indice;
}

/**
 * Tramo [desde, hasta) más largo dentro del intervalo en que el sujeto no pisa las columnas de la tinta. Con el texto
 * detrás del sujeto, ese es el único tramo donde el rótulo está entero y donde tiene sentido medir su legibilidad.
 */
export function tramoSinOclusion(
  extremos: readonly (Extremos | null)[], tinta: { readonly x0: number; readonly x1: number }, desde: number, hasta: number,
): { desde: number; hasta: number } | null {
  let mejor: { desde: number; hasta: number } | null = null;
  let inicio = -1;
  for (let k = desde; k <= hasta; k++) {
    const extremo = k < hasta ? extremos[Math.min(k, extremos.length - 1)] : undefined;
    const libre = k < hasta && (!extremo || extremo.hi < tinta.x0 || extremo.lo > tinta.x1);
    if (libre && inicio < 0) inicio = k;
    if (!libre && inicio >= 0) {
      if (!mejor || k - inicio > mejor.hasta - mejor.desde) mejor = { desde: inicio, hasta: k };
      inicio = -1;
    }
  }
  return mejor;
}
