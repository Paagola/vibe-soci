import { normalizarTexto } from '../inventario.js';
import type { AnalisisDeReferencia } from './contratos/referencia.js';

type Banda = AnalisisDeReferencia['tramos'][number]['porBanda'][number];

export function admiteFoto(banda: Banda): boolean {
  const { verbo, direccion, saleDeCuadro } = banda.queHaceElSujeto;
  return direccion === 'sin_desplazamiento' && !saleDeCuadro
    && /^(?:ausente|estatic[oa]|inmovil|quiet[oa]|reposar|reposa|permanece|permanecer)$/.test(normalizarTexto(verbo))
    && (banda.queHaceElTexto.estado === 'ausente' || banda.queHaceElTexto.estado === 'se_mantiene');
}

/** Una referencia con cortes rápidos guía el montaje, no el número de brutos que se encargan. */
export function pautaDeTomas({ tramos, fuente }: AnalisisDeReferencia) {
  const breves = tramos.filter(t => t.tOut - t.tIn <= 1).length;
  if (tramos.length < 8 || breves * 2 < tramos.length) return undefined;
  const videos = Math.max(1, Math.floor(fuente.duracion / 10));
  return { planos: Math.max(4, videos * 2), videos, segundosMaximosPorVideo: 6 };
}
