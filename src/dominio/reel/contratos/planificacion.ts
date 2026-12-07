import { z } from 'zod';
import { CajaPx, Id, Texto } from './comun.js';

export const DudaDeReferencia = z.strictObject({
  tramoId: Id, tIn: z.number().nonnegative(), tOut: z.number().positive(), motivo: Texto,
}).refine(({ tIn, tOut }) => tIn < tOut, 'La duda necesita un intervalo positivo.');

export const MovimientoDeCamara = z.enum(['estatica', 'desplazamiento', 'zoom_in', 'zoom_out', 'incierto']);
export const ApunteDeReferencia = z.strictObject({
  tramoId: Id,
  encuadre: Texto,
  angulo: Texto,
  elementos: z.array(Texto).max(16),
  capas: z.array(Texto).max(12),
  efectoOTransicion: Texto,
  funcionNarrativa: Texto,
  evidencia: z.array(z.strictObject({ segundo: z.number().nonnegative(), observacion: Texto })).min(1).max(6),
  inferencias: z.array(Texto).max(6),
  incognitas: z.array(Texto).max(6),
});
export const DetallePendiente = DudaDeReferencia.safeExtend({
  tipo: z.enum(['fundido', 'texto', 'otro']),
  cambiaMontaje: z.boolean(),
  textoPequeno: CajaPx.optional(),
});

export const MetricasDePlanificacion = z.strictObject({
  llamadas: z.int().nonnegative().optional(),
  imagenes: z.int().nonnegative().optional(),
  segundosVideo: z.number().nonnegative().optional(),
  tokensEntrada: z.int().nonnegative().optional(),
  tokensSalida: z.int().nonnegative().optional(),
  duracionMs: z.number().nonnegative().optional(),
});
export const PlanificacionDeReel = z.strictObject({
  dudas: z.array(DudaDeReferencia).optional(),
  fases: z.array(z.strictObject({
    fase: z.enum(['referencia', 'detalle', 'direccion']),
    previsto: MetricasDePlanificacion.optional(),
    registrado: MetricasDePlanificacion.optional(),
    estimadoUsd: z.number().nonnegative().optional(),
  })),
});
export type PlanificacionDeReel = z.infer<typeof PlanificacionDeReel>;
