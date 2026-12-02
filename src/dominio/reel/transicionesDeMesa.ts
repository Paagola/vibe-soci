import { z } from 'zod';
import type { EntradaDeEfecto } from './catalogoDeEfectos.js';

const centro = { centroX: z.number().min(0).max(1).default(.5), centroY: z.number().min(0).max(1).default(.5) };
export const IrisAnclado = z.strictObject({ ...centro, aspecto: z.number().min(.4).max(2).default(.87) });
export const Cresta = z.strictObject({
  inclinacion: z.number().min(-.6).max(.6).default(.22),
  amplitud: z.number().min(0).max(.35).default(.10),
});
export const Flor = z.strictObject({
  ...centro, petalos: z.int().min(3).max(12).default(6), amplitud: z.number().min(.04).max(.38).default(.16),
});
const base = {
  tipo: 'transicion', motor: 'ffmpeg', origen: 'interno', version: '1.0.0', alternativa: null,
  licencia: { nombre: 'Código interno SOCIETY / El Pase', procedencia: 'Máscaras de Todo al centro, portadas al filtro xfade de FFmpeg.', usoComercial: 'si' },
  duracionFrames: { min: 3, max: 90 }, coste: { gasta: false, render: 'filtro_ffmpeg' }, preview: 'render_reducido',
} as const;
export const transicionesDeMesa: readonly EntradaDeEfecto[] = [
  { ...base, effectId: 'mesa/iris-anclado', funcion: 'Abrir un nuevo plano desde el punto de contacto del ingrediente.', parametros: IrisAnclado },
  { ...base, effectId: 'mesa/cresta', funcion: 'Descubrir el plano con una cresta ascendente ligada al vertido.', parametros: Cresta },
  { ...base, effectId: 'mesa/flor', funcion: 'Abrir una silueta lobulada desde la marca o el ingrediente.', parametros: Flor },
];
