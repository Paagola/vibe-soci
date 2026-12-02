import { z } from 'zod';

const unidad = z.number().min(0).max(1);
const limitar = (n: number) => Math.max(0, Math.min(1, n));
const suave = (n: number) => { const t = limitar(n); return t * t * (3 - 2 * t); };

export const ParametrosGlifo = z.strictObject({
  desfaseFrames: z.number().min(0).max(12).default(1.25),
  entradaFrames: z.number().min(1).max(90).default(13),
  desplazamientoPx: z.number().min(-400).max(400).default(65),
  blurPx: z.number().min(0).max(32).default(3),
});
export type ParametrosGlifo = z.output<typeof ParametrosGlifo>;

/** Fotograma local desde la entrada, índice del glifo visible y medidas en el espacio del rótulo. */
export function estadoDeGlifo(frame: number, indice: number, p: ParametrosGlifo) {
  const local = frame - indice * p.desfaseFrames;
  const t = Math.max(0, Math.min(2, local / p.entradaFrames));
  const rampa = limitar((local + 2 * p.entradaFrames / 13) / (8 * p.entradaFrames / 13));
  return {
    desplazamientoPx: p.desplazamientoPx * Math.exp(-7 * t) * Math.cos(8 * t),
    opacidad: local < 0 ? 0 : 1 - (1 - rampa) ** 3,
    blurPx: p.blurPx * (1 - limitar(local / (9 * p.entradaFrames / 13))),
  };
}

export const PoseCarta = z.strictObject({
  x: z.number(), y: z.number(), ancho: z.number().positive(), alto: z.number().positive(),
  roll: z.number(), yaw: z.number(), pitch: z.number(), profundidad: z.number(),
  distanciaFocal: z.number().positive(),
});
export type PoseCarta = z.output<typeof PoseCarta>;

/** Coordenadas locales (u,v) en [0,1], ángulos en radianes y longitudes en la misma unidad del lienzo. */
export function proyectarCarta(u: number, v: number, pose: PoseCarta) {
  const x = (u - .5) * pose.ancho, y = (v - .5) * pose.alto;
  const xx = x * Math.cos(pose.yaw), z1 = -x * Math.sin(pose.yaw);
  const yy = y * Math.cos(pose.pitch) - z1 * Math.sin(pose.pitch);
  const z = pose.profundidad + z1 * Math.cos(pose.pitch) + y * Math.sin(pose.pitch);
  const distancia = pose.distanciaFocal - z;
  if (!Number.isFinite(distancia) || !(distancia >= .01 * pose.distanciaFocal) || distancia <= 0)
    throw new RangeError('El vértice entra en el 1 % reservado delante de la cámara.');
  const k = pose.distanciaFocal / distancia;
  const cos = Math.cos(pose.roll), sin = Math.sin(pose.roll);
  const proyectado = { x: pose.x + k * (xx * cos - yy * sin), y: pose.y + k * (xx * sin + yy * cos) };
  if (!Number.isFinite(proyectado.x) || !Number.isFinite(proyectado.y))
    throw new RangeError('Las coordenadas proyectadas exceden la precisión del lienzo.');
  return proyectado;
}

export const UmbralesMate = z.strictObject({
  luzInicio: unidad.default(.9), luzPlena: unidad.default(.43),
  cromaInicio: unidad.default(.10), cromaPlena: unidad.default(.42),
}).refine(p => p.luzPlena < p.luzInicio && p.cromaPlena > p.cromaInicio, {
  message: 'El mate necesita un intervalo positivo para densidad y croma.',
});
export type UmbralesMate = z.output<typeof UmbralesMate>;

/** RGB de 8 bits, alfa en [0,1]. Validar los umbrales una vez antes de recorrer los píxeles. */
export function alfaPorDensidad(r: number, g: number, b: number, p: UmbralesMate) {
  const luz = (.24 * r + .57 * g + .19 * b) / 255;
  const croma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  return Math.max(suave((p.luzInicio - luz) / (p.luzInicio - p.luzPlena)),
    suave((croma - p.cromaInicio) / (p.cromaPlena - p.cromaInicio)));
}
