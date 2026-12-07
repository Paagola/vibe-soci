import { z } from 'zod';
import { FichaReferencia } from '../../dominio/referencia.js';
import { Id, Texto } from '../../dominio/reel/contratos/comun.js';
import { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import { RespuestaDeAnalisis } from '../../puertos/AnalistaDeReferencias.js';

const BandaLeida = AnalisisDeReferencia.shape.tramos.element.shape.porBanda.element;
const FichaDeVision = RespuestaDeAnalisis.shape.ficha.omit({ paleta: true, tipografia: true }).extend({
  tipografia: z.array(FichaReferencia.shape.tipografia.element.omit({ escala: true })),
  rolesPaleta: z.array(Texto.min(2)).max(5),
});
export const LecturaDeFotograma = z.strictObject({
  id: z.enum(['inicio', 'mitad', 'final']),
  ficha: FichaDeVision,
  aptitud: BandaLeida.shape.aptitud,
  cambioRespectoAlAnterior: Texto,
});

export const MomentosDeCelda = LecturaDeFotograma.shape.id.options;
export const LecturaDeCelda = BandaLeida.omit({ ficha: true, aptitud: true }).extend({
  tramoId: Id,
  fotogramas: z.tuple([LecturaDeFotograma, LecturaDeFotograma, LecturaDeFotograma]),
  decisiones: AnalisisDeReferencia.shape.decisiones.element.omit({ tramoId: true, bandaId: true }).array().max(8),
});
export type LecturaDeCelda = z.output<typeof LecturaDeCelda>;
export const ContradiccionesDeReferencia = z.strictObject({
  contradicciones: z.array(z.strictObject({ tramoId: Id, bandaId: Id, t: z.number().nonnegative(), detalle: Texto })).max(100),
});
