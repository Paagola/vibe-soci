import { z } from 'zod';
import { IncidenciaDeAgente, RolDeAgente } from './agentes.js';
import { EnteroNoNegativo, Id, PuntuacionSobreDiez, Texto } from './comun.js';

const Incidencia = IncidenciaDeAgente.extend({
  timecodeIn: z.number().nonnegative(),
  timecodeOut: z.number().nonnegative(),
  evidenceFrames: z.array(EnteroNoNegativo).min(1),
  sourceRefs: z.array(Id),
  repairOwner: RolDeAgente,
  suggestedRepair: Texto,
  regeneratingRequired: z.boolean(),
}).refine(({ timecodeIn, timecodeOut }) => timecodeIn <= timecodeOut, {
  path: ['timecodeOut'],
  message: 'La incidencia no puede terminar antes de comenzar.',
});

export const VisualReviewReport = z.strictObject({
  reviewId: Id,
  assetId: Id,
  reviewerRole: z.enum(['visual_fidelity', 'editorial_social']),
  model: Id,
  verdict: z.enum(['passes', 'needs_correction', 'blocked']),
  score: PuntuacionSobreDiez,
  issues: z.array(Incidencia),
  criterio: z.literal('oficio').optional(),
  parecidoConReferencia: z.array(z.strictObject({
    tramoId: Id,
    bandaId: Id,
    score: PuntuacionSobreDiez,
    motivo: Texto,
    evidenceRefs: z.array(Id).min(1),
  })),
}).superRefine(({ parecidoConReferencia, criterio }, ctx) => {
  if (!criterio && !parecidoConReferencia.length) {
    ctx.addIssue({ code: 'custom', path: ['parecidoConReferencia'], message: 'El informe comparativo requiere alguna puntuación.' });
  }
  const pares = new Set<string>();
  for (const [i, { tramoId, bandaId }] of parecidoConReferencia.entries()) {
    const par = JSON.stringify([tramoId, bandaId]);
    if (pares.has(par)) {
      ctx.addIssue({ code: 'custom', path: ['parecidoConReferencia', i], message: 'Solo se admite una puntuación por tramo y banda.' });
    }
    pares.add(par);
  }
});
export type VisualReviewReport = z.infer<typeof VisualReviewReport>;
