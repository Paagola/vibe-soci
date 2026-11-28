import { z } from 'zod';
import { AnalisisDeReferencia } from '../dominio/reel/contratos/referencia.js';

export const EntradaAnalizadorTemporal = z.strictObject({
  url: AnalisisDeReferencia.shape.fuente.shape.url,
  rutaVideo: AnalisisDeReferencia.shape.fuente.shape.rutaLocal.optional(),
  directorioSalida: z.string().min(1),
  bandas: AnalisisDeReferencia.shape.bandas.max(12).optional(),
});
export type EntradaAnalizadorTemporal = z.input<typeof EntradaAnalizadorTemporal>;

export type BandaTemporal = AnalisisDeReferencia['bandas'][number];
export type MuestraTemporal = AnalisisDeReferencia['tramos'][number]['fotogramas'][number];
export type TresMuestras = [MuestraTemporal, MuestraTemporal, MuestraTemporal];
export type TramoTemporal = Pick<AnalisisDeReferencia['tramos'][number], 'id' | 'tIn' | 'tOut' | 'fotogramas'> & {
  evidencias: { bandaId: string; fotogramas: TresMuestras }[];
};
type PaginaTemporal = { rutaLocal: string; fotogramas: MuestraTemporal[] };
export type HojaTemporal = PaginaTemporal & { paginas: PaginaTemporal[] };

export interface PreparacionTemporal {
  fuente: AnalisisDeReferencia['fuente'];
  bandas: BandaTemporal[];
  cortes: AnalisisDeReferencia['cortes'];
  tramos: TramoTemporal[];
  hoja: HojaTemporal;
  hojaDesplazada: HojaTemporal;
}

export interface AnalizadorTemporal {
  analizar(solicitud: EntradaAnalizadorTemporal): Promise<PreparacionTemporal>;
}
