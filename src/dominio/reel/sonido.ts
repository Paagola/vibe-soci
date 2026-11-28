/** Objetivos de entrega del audio del reel (skill sound/mezcla-y-sonoridad): EBU R128 medido con loudnorm. */

export const RANGO_LUFS = { min: -16, max: -14 } as const;
export const PICO_MAX_DBTP = -1;
export const TOLERANCIA_LU = 0.5;
export const FRECUENCIA_DE_MUESTREO = 48_000;

export interface MedidaDeSonoridad {
  readonly integradoLufs: number | null;
  readonly picoDbtp: number | null;
  readonly lraLu?: number | null;
}

export interface Evaluacion { readonly cumple: boolean; readonly incidencias: readonly string[] }

export function evaluarSonoridad(medida: MedidaDeSonoridad, objetivo?: { integradoLufs: number }): Evaluacion {
  const incidencias: string[] = [];
  const { integradoLufs: i, picoDbtp: tp } = medida;
  if (i === null || !Number.isFinite(i)) incidencias.push('Audio mudo o sin medida de LUFS integrados.');
  else {
    if (i < RANGO_LUFS.min || i > RANGO_LUFS.max) incidencias.push(`LUFS integrados ${i.toFixed(1)} fuera de [${RANGO_LUFS.min}, ${RANGO_LUFS.max}].`);
    if (objetivo && Math.abs(i - objetivo.integradoLufs) > TOLERANCIA_LU) {
      incidencias.push(`LUFS integrados ${i.toFixed(1)} a más de ${TOLERANCIA_LU} LU del objetivo ${objetivo.integradoLufs}.`);
    }
  }
  if (tp === null || !Number.isFinite(tp)) incidencias.push('Sin pico real medido (dBTP).');
  else if (tp > PICO_MAX_DBTP) incidencias.push(`Pico real ${tp.toFixed(2)} dBTP por encima de ${PICO_MAX_DBTP} dBTP.`);
  return { cumple: incidencias.length === 0, incidencias };
}

/** Muestras de audio por fotograma: la rejilla a la que se alinean las pistas. */
export function muestrasPorFotograma(fps: number, frecuencia = FRECUENCIA_DE_MUESTREO): number {
  const muestras = frecuencia / fps;
  if (!Number.isInteger(muestras)) throw new Error(`A ${fps} fps un fotograma no cae en una muestra entera a ${frecuencia} Hz.`);
  return muestras;
}
