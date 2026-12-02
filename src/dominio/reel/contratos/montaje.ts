import { z } from 'zod';
import { CajaPx, EnteroNoNegativo, EnteroPositivo, Id, Texto } from './comun.js';
import { Capas } from './plano.js';

const TextoAnclado = z.strictObject({
  layerId: Id,
  texto: Texto,
  typographyRef: Id,
  bandaId: Id,
  frameIn: EnteroNoNegativo,
  frameOut: EnteroPositivo,
});

// Los intervalos de origen y destino son semiabiertos [in, out).
const Segmento = z.strictObject({
  segmentId: Id,
  shotId: Id,
  sourceAssetId: Id,
  sourceInFrame: EnteroNoNegativo,
  sourceOutFrame: EnteroPositivo,
  timelineInFrame: EnteroNoNegativo,
  timelineOutFrame: EnteroPositivo,
  bandaId: Id.optional(),
  speed: z.number().positive(),
  reverse: z.boolean().optional(),
  transitionIn: z.strictObject({ id: Id, durationFrames: EnteroNoNegativo, version: Id.optional(), params: z.record(Id, z.json()).optional() }),
  layers: Capas,
  textoAnclado: z.array(TextoAnclado),
  approvalRef: Id,
}).superRefine((segmento, ctx) => {
  if (segmento.sourceInFrame >= segmento.sourceOutFrame) {
    ctx.addIssue({ code: 'custom', path: ['sourceOutFrame'], message: 'El intervalo de origen debe tener duración positiva.' });
  }
  if (segmento.timelineInFrame >= segmento.timelineOutFrame) {
    ctx.addIssue({ code: 'custom', path: ['timelineOutFrame'], message: 'El intervalo de destino debe tener duración positiva.' });
  }
  for (const [i, texto] of segmento.textoAnclado.entries()) {
    if (!segmento.layers.texto.includes(texto.layerId)) {
      ctx.addIssue({ code: 'custom', path: ['textoAnclado', i, 'layerId'], message: 'El rótulo debe referirse a una capa de texto del segmento.' });
    }
    if (texto.frameIn < segmento.timelineInFrame || texto.frameOut > segmento.timelineOutFrame || texto.frameIn >= texto.frameOut) {
      ctx.addIssue({ code: 'custom', path: ['textoAnclado', i, 'frameOut'], message: 'El rótulo necesita un intervalo positivo dentro del segmento.' });
    }
  }
});

export const TimelineManifest = z.strictObject({
  timelineId: Id,
  format: z.strictObject({ width: EnteroPositivo, height: EnteroPositivo, fps: z.number().positive(), durationFrames: EnteroPositivo }),
  segments: z.array(Segmento).min(1),
  audioTracks: z.array(Id),
  graphics: z.array(Id),
  renderProfile: Id,
}).superRefine(({ segments, format }, ctx) => {
  const ids = new Set<string>();
  for (const [i, segmento] of segments.entries()) {
    if (segmento.timelineOutFrame > format.durationFrames) {
      ctx.addIssue({ code: 'custom', path: ['segments', i, 'timelineOutFrame'], message: 'El segmento debe terminar dentro del montaje.' });
    }
    if (ids.has(segmento.segmentId)) {
      ctx.addIssue({ code: 'custom', path: ['segments', i, 'segmentId'], message: 'El identificador de segmento debe ser único.' });
    }
    ids.add(segmento.segmentId);
  }
});
export type TimelineManifest = z.infer<typeof TimelineManifest>;

const EfectoVersionado = z.strictObject({ effectId: Id, version: Id });

export const EffectRecipe = EfectoVersionado.extend({
  params: z.record(Id, z.json()),
  frameIn: EnteroNoNegativo,
  frameOut: EnteroPositivo,
  easing: Id,
  region: z.union([z.literal('lienzo_completo'), CajaPx]),
  layerPriority: z.int(),
  license: Texto,
  purpose: Texto,
  fallback: EfectoVersionado,
  previewRef: Id,
}).refine(({ frameIn, frameOut }) => frameIn < frameOut, {
  path: ['frameOut'],
  message: 'El efecto debe ocupar al menos un fotograma.',
});
export type EffectRecipe = z.infer<typeof EffectRecipe>;
