import { z } from 'zod';
import type { ModoDeLuz } from '../../luzFotografica.js';
import { EnteroNoNegativo, Id, Texto } from './comun.js';
import type { TransicionDelPlan } from '../encargo.js';
import { Capas, ShotContract } from './plano.js';
import { TypographySpec, type TextoMedido } from './tipografia.js';

export const AdaptacionDeReferencia = z.strictObject({
  tecnica: Texto, mejora: Texto, recurso: Texto, segundoReferencia: z.number().nonnegative(),
});

const PlanoPropuesto = z.strictObject({
  adaptacionDeReferencia: AdaptacionDeReferencia.optional(),
  tramoId: Id,
  bandaId: Id,
  inicioFrame: EnteroNoNegativo,
  grupoMagi: Id.optional().describe('Mismo ID para entre dos y cuatro encuadres consecutivos de un único gesto. Omítelo en planos independientes.'),
  elementos: z.array(Texto).min(1).describe('Nombres literales de elementos del inventario que intervienen en el plano.'),
  contrato: ShotContract.omit({ lighting: true }),
});

const RotuloPropuesto = z.strictObject({
  id: Id,
  texto: Texto,
  medida: EnteroNoNegativo.optional().describe('Índice de TextoMedido en el análisis. Omítelo para un rótulo nuevo.'),
  celdas: z.array(z.strictObject({ tramoId: Id, bandaId: Id })).optional()
    .describe('Asigna celdas solo cuando la asociación histórica sea ambigua y dentro de las candidatas indicadas.'),
  spec: TypographySpec.optional().describe('Se deriva de la medida salvo si aquí se propone una adaptación.'),
});

const DesviacionTipografica = z.strictObject({ tipo: z.literal('tipografia'), rotuloId: Id, motivo: Texto });

const Desviacion = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('omision_tramo'), tramoId: Id, bandaId: Id.optional(), motivo: Texto }),
  z.strictObject({ tipo: z.literal('medio'), shotId: Id, motivo: Texto }),
  DesviacionTipografica,
  z.strictObject({ tipo: z.literal('omision_rotulo'), medida: EnteroNoNegativo, motivo: Texto }),
  z.strictObject({ tipo: z.literal('aparicion_rotulo'), medida: EnteroNoNegativo, tramoId: Id, bandaId: Id, motivo: Texto }),
  z.strictObject({ tipo: z.literal('puesta_en_escena'), tramoId: Id, bandaId: Id.optional(), cambio: Texto, motivo: Texto }),
]);

export const BorradorDeDireccionReel = z.strictObject({
  planos: z.array(PlanoPropuesto).min(1),
  rotulos: z.array(RotuloPropuesto),
  desviaciones: z.array(Desviacion),
  riesgo: z.strictObject({ shotId: Id, motivo: Texto }),
});
export type BorradorDeDireccionReel = z.infer<typeof BorradorDeDireccionReel>;

/** Decisiones de guion que fotografía recibe fijadas. */
export const PlanoDeEscaleta = PlanoPropuesto.omit({ contrato: true }).extend({
  shotId: ShotContract.shape.shotId,
  medio: ShotContract.shape.medio,
  storyFunction: ShotContract.shape.storyFunction,
  rotulosNuevos: z.array(Id).describe('Solo IDs de rótulos nuevos. El código asigna los rótulos medidos por tramo y banda.'),
});

export const EscaletaDeDireccion = BorradorDeDireccionReel.extend({
  planos: z.array(PlanoDeEscaleta).min(1),
  rotulos: z.array(RotuloPropuesto.omit({ spec: true })),
});
export type EscaletaDeDireccion = z.infer<typeof EscaletaDeDireccion>;

export const FotografiaDeDireccion = z.strictObject({
  contratos: z.array(PlanoPropuesto.shape.contrato.omit({ medio: true, storyFunction: true, capas: true }).extend({
    capas: Capas.omit({ texto: true }).describe('El código compone el texto entre el fondo y el sujeto.'),
  })),
  tipografias: z.array(RotuloPropuesto.pick({ id: true }).extend({ spec: TypographySpec })),
  desviacionesTipograficas: z.array(DesviacionTipografica).optional(),
});
export type FotografiaDeDireccion = z.infer<typeof FotografiaDeDireccion>;

export interface PlanDeDireccionReel {
  montajeCompacto?: true;
  reelId: string;
  revisionHash: string;
  conceptoId: string;
  planos: Array<Omit<z.infer<typeof PlanoPropuesto>, 'contrato'> & {
    contrato: ShotContract;
    rotulosAlPaso: string[];
    /** Transición hacia el plano siguiente (solo con encargo por planos; sin ella, corte). */
    transicion?: TransicionDelPlan;
    pautaDeLuz: { modo: ModoDeLuz; lectura: string; pauta: string };
    prompts: { fotograma: string; movimiento?: string };
  }>;
  rotulos: Array<Omit<z.infer<typeof RotuloPropuesto>, 'spec'> & {
    spec: TypographySpec;
    medidaOriginal?: TextoMedido;
  }>;
  desviaciones: z.infer<typeof Desviacion>[];
  riesgo: z.infer<typeof BorradorDeDireccionReel>['riesgo'] & { duracionSegundos: 4 };
}
