import { z } from 'zod';
import { FichaReferencia } from '../dominio/referencia.js';
import { CajaPx, Hex, Id } from '../dominio/reel/contratos/comun.js';
import type { TextoMedido } from '../dominio/reel/contratos/tipografia.js';
import type { PreparacionTemporal } from './AnalizadorTemporal.js';

const RolTipografico = FichaReferencia.shape.tipografia.element.shape.rol;

export const RotuloDeReferencia = z.strictObject({
  texto: z.string().trim().min(1).max(120),
  t: z.number().nonnegative(),
  region: CajaPx,
  regionVersal: CajaPx.optional(),
  bandaId: Id.optional(),
  rol: RolTipografico.default('TITULAR'),
  color: Hex.optional(),
  umbral: z.int().min(0).max(255).optional(),
});
export type RotuloDeReferencia = z.output<typeof RotuloDeReferencia>;
export type RotuloMedido = { t: number; rol: z.infer<typeof RolTipografico>; medida: TextoMedido };

export interface MetrologiaDeReferencia {
  medir(preparacion: PreparacionTemporal, rotulos: readonly RotuloDeReferencia[]): Promise<RotuloMedido[]>;
}
