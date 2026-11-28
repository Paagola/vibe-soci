import { z } from 'zod';
import { Receta } from '../../tipografia/receta.js';
import { CajaPx, EnteroNoNegativo, EnteroPositivo, Hex, Id, Proporcion, Texto } from './comun.js';

const Peso = z.number().min(1).max(1000);
const Ejes = z.record(z.string().regex(/^[A-Za-z0-9]{4}$/), z.number());
const FuenteDelCatalogo = z.strictObject({ familia: Texto, archivo: Texto });

export const TextoMedido = z.strictObject({
  texto: Texto,
  cajaDeTinta: CajaPx,
  alturaVersalPx: EnteroPositivo,
  xInicio: EnteroNoNegativo,
  lineaDeBase: EnteroNoNegativo,
  color: Hex,
  efectos: z.array(Texto),
  fuenteCandidata: FuenteDelCatalogo.extend({
    peso: Peso.optional(),
    cuerpoPx: z.number().positive(),
    errorDeAnchoPct: z.number().nonnegative(),
  }),
  apareceAlPasoDe: Texto.optional(),
  tMedicion: z.number().nonnegative().optional(),
  bandaId: Id.optional(),
});
export type TextoMedido = z.infer<typeof TextoMedido>;

const Fundido = z.strictObject({ tipo: z.literal('fundido'), duracionFrames: EnteroPositivo });

export const TypographySpec = FuenteDelCatalogo.extend({
  peso: Peso.optional(),
  ejes: Ejes.optional(),
  cuerpoPx: z.number().positive(),
  posicionPorBanda: z.array(z.strictObject({
    bandaId: Id,
    x: EnteroNoNegativo,
    lineaDeBase: EnteroNoNegativo,
  })).min(1),
  color: Hex,
  sombra: z.strictObject({ color: Hex, opacidad: Proporcion, difusionPx: z.number().nonnegative(), x: z.number(), y: z.number() }).optional(),
  aparicion: z.discriminatedUnion('tipo', [
    z.strictObject({ tipo: z.literal('directa') }),
    Fundido,
    z.strictObject({ tipo: z.literal('al_paso_de'), sujeto: Texto }),
  ]),
  salida: z.discriminatedUnion('tipo', [
    z.strictObject({ tipo: z.literal('corte') }),
    Fundido,
  ]),
  tratamiento: Receta.optional(),
}).refine(({ peso, ejes }) => peso !== undefined || Object.keys(ejes ?? {}).length > 0, {
  path: ['peso'],
  message: 'La fuente necesita un peso o al menos un eje variable.',
});
export type TypographySpec = z.infer<typeof TypographySpec>;
