import { z } from 'zod';
import type { ModoDeLuz } from '../../luzFotografica.js';
import { EnteroNoNegativo, Id, Texto } from './comun.js';
import { ShotContract } from './plano.js';
import { TypographySpec, type TextoMedido } from './tipografia.js';

const PlanoPropuesto = z.strictObject({
  tramoId: Id,
  bandaId: Id,
  inicioFrame: EnteroNoNegativo,
  elementos: z.array(Texto).min(1).describe('Nombres literales de elementos del inventario que intervienen en el plano.'),
  contrato: ShotContract.omit({ lighting: true }),
});

const RotuloPropuesto = z.strictObject({
  id: Id,
  texto: Texto,
  medida: EnteroNoNegativo.optional().describe('Índice de TextoMedido en el análisis. Omítelo para un rótulo nuevo.'),
  spec: TypographySpec.optional().describe('Se deriva de la medida salvo si aquí se propone una adaptación.'),
});

const Desviacion = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('omision_tramo'), tramoId: Id, motivo: Texto }),
  z.strictObject({ tipo: z.literal('medio'), shotId: Id, motivo: Texto }),
  z.strictObject({ tipo: z.literal('tipografia'), rotuloId: Id, motivo: Texto }),
  z.strictObject({ tipo: z.literal('omision_rotulo'), medida: EnteroNoNegativo, motivo: Texto }),
  z.strictObject({ tipo: z.literal('puesta_en_escena'), tramoId: Id, bandaId: Id.optional(), cambio: Texto, motivo: Texto }),
]);

export const BorradorDeDireccionReel = z.strictObject({
  planos: z.array(PlanoPropuesto).min(1),
  rotulos: z.array(RotuloPropuesto),
  desviaciones: z.array(Desviacion),
  riesgo: z.strictObject({ shotId: Id, motivo: Texto }),
});
export type BorradorDeDireccionReel = z.infer<typeof BorradorDeDireccionReel>;

export interface PlanDeDireccionReel {
  reelId: string;
  revisionHash: string;
  conceptoId: string;
  planos: Array<Omit<z.infer<typeof PlanoPropuesto>, 'contrato'> & {
    contrato: ShotContract;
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
