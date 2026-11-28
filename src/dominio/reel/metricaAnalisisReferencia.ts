import type { AnalisisDeReferencia } from './contratos/referencia.js';

/**
 * Métrica de la fase 3b para el analista sobre el pin de cócteles (0–10).
 * Recompensa lo que el piloto hizo mal: mirar los tramos 2 y 3 en vez de deducirlos.
 * - Tramo 2: guarnición o gesto (3), fondo oscuro (1), encuadre distinto reconocido (1).
 * - Tramo 3: vertido (2), decorado nuevo (1).
 * - Sin las frases del error documentado (2).
 * Se devuelve el desglose para anotarlo en el expediente de la medición.
 */
export interface PuntuacionAnalisis { total: number; desglose: Record<string, number> }

const ERROR_DOCUMENTADO = /zoom (?:sobre|a|hacia) la (?:bebida|copa)|vuelve la copa|regresa la copa/i;

function textoDeTramo(tramo: AnalisisDeReferencia['tramos'][number] | undefined): string {
  if (!tramo) return '';
  return tramo.porBanda.map(celda => [
    celda.queSeVe, celda.fondo, JSON.stringify(celda.queHaceElSujeto), JSON.stringify(celda.queHaceElTexto),
  ].join(' ')).join(' \n ');
}

export function puntuarAnalisisCocteles(analisis: Pick<AnalisisDeReferencia, 'tramos'>): PuntuacionAnalisis {
  const t2 = textoDeTramo(analisis.tramos[1]);
  const t3 = textoDeTramo(analisis.tramos[2]);
  const todo = JSON.stringify(analisis.tramos);
  const desglose = {
    t2Guarnicion: /guarnici|rodaja|c[ií]tric|naranja|lim[oó]n|pinza|deposit|coloca|gesto|mano/i.test(t2) ? 3 : 0,
    t2Oscuro: /negr|oscur/i.test(t2) ? 1 : 0,
    // El tramo 2 es otro encuadre (cenital, de detalle), no la misma toma ampliada.
    t2Cambio: /cambi|nuevo|distint|otro (?:fondo|encuadre|plano)|primer plano|desde arriba|cenital|de cerca|detalle|macro/i.test(t2) ? 1 : 0,
    t3Vertido: /vert|vierte|chorro|cae|servir|sirve/i.test(t3) ? 2 : 0,
    t3Decorado: /cuchara|nuevo (?:fondo|decorado)|otro (?:fondo|decorado)|cambi/i.test(t3) ? 1 : 0,
    sinErrorDocumentado: ERROR_DOCUMENTADO.test(todo) ? 0 : 2,
  };
  return { total: Object.values(desglose).reduce((a, b) => a + b, 0), desglose };
}
