import { z } from 'zod';
import type { ConceptoDeReel } from './contratos/conceptos.js';
import { distanciaDePaletas, ENERGIA_DE_ACCION, UMBRAL_LUZ, type EvidenciaComparada, type EvidenciaDeTramo } from './evidenciaComparada.js';
import type { LecturaDeReferencia } from './lecturaDeReferencia.js';

const Texto = z.string().trim().min(1);
const EstadoDeRasgo = z.enum(['conservado', 'no_conservado', 'sin_evidencia']);
const RasgoRevisado = z.strictObject({ id: Texto, nombre: Texto, estado: EstadoDeRasgo, evidencia: Texto });
const EvidenciaDelCambio = z.strictObject({
  fotograma: z.int().nonnegative().describe('Índice desde cero de un fotograma del máster mostrado en la hoja comparada.'),
  observacion: Texto.describe('Qué se ve en ese fotograma que respalda el valor del cambio.'),
});
const VerificacionDelCambio = z.discriminatedUnion('estado', [
  z.strictObject({ estado: z.literal('pendiente') }),
  EvidenciaDelCambio.extend({ estado: z.literal('verificada'), tiempoS: z.number().nonnegative() }),
]);
const Cambio = z.strictObject({
  eje: z.enum(['idea', 'fotografia', 'edicion']),
  referencia: Texto, propuesta: Texto, valor: Texto,
  evaluacion: z.enum(['mejora', 'neutro', 'empeora']),
  tramo: Texto.optional(), banda: Texto.optional(),
});
const CambioRevisado = Cambio.extend({ verificacion: VerificacionDelCambio.optional() });

export const RevisionCreativa = z.strictObject({
  fidelidad: z.strictObject({ rasgos: z.array(RasgoRevisado) }),
  cambios: z.array(CambioRevisado),
  similitud: z.strictObject({
    estado: z.enum(['dentro_del_limite', 'supera_el_limite', 'sin_evidencia']),
    evidencia: z.array(Texto).min(1),
  }),
});
export type RevisionCreativa = z.infer<typeof RevisionCreativa>;

/** Observaciones de los críticos sobre el corte, con la localización o evidencia que permite revisarlas. */
export const ObservacionesCreativas = z.strictObject({
  rasgos: z.array(RasgoRevisado.omit({ nombre: true })),
  cambios: z.array(Cambio.extend({ indiceDeclarado: z.int().nonnegative().optional(), evidencia: EvidenciaDelCambio.optional() })),
});
export type ObservacionesCreativas = z.infer<typeof ObservacionesCreativas>;

/** Índice del máster en una celda de la hoja efectivamente enviada al crítico. */
export interface FotogramaMostrado { tramo: string; banda: string; fotograma: number }

export interface ContextoRevisionCreativa {
  lectura?: Pick<LecturaDeReferencia, 'conservarIds' | 'mecanismos' | 'recursos'>;
  concepto?: Pick<ConceptoDeReel, 'cambia' | 'porQueCambia'>;
  shaReferencia?: string;
}

type Rasgo = NonNullable<ContextoRevisionCreativa['lectura']>['recursos'][number];
type ResultadoRasgo = Pick<z.infer<typeof RasgoRevisado>, 'estado' | 'evidencia'>;
const medido = (coincide: boolean, evidencia: string): ResultadoRasgo => ({
  estado: coincide ? 'conservado' : 'no_conservado', evidencia,
});
const noMedido = (evidencia: string): ResultadoRasgo => ({ estado: 'sin_evidencia', evidencia });

function medirRasgo(rasgo: Rasgo, evidencia: EvidenciaComparada): ResultadoRasgo | undefined {
  const celdasDe = (intervalo: Rasgo['evidencia'][number]) => evidencia.tramos.filter(c =>
    c.tramo === intervalo.tramoId && (!intervalo.bandaId || c.bandaReferencia === intervalo.bandaId));
  if (rasgo.id === 'montaje-en-bandas') {
    const bandasDe = (celdas: { banda: string }[]) => new Set(celdas.map(c => c.banda)).size;
    const conteos = rasgo.evidencia.map(i => {
      const pares = celdasDe(i);
      const idMaster = pares[0]?.tramoMaster;
      const otras = idMaster ? (evidencia.sobrantes ?? []).filter(c => c.tramo === idMaster) : [];
      const esperadas = evidencia.esperados.filter(c => c.tramo === i.tramoId);
      return { id: i.tramoId, referencia: esperadas.length, master: bandasDe([...pares, ...otras]) };
    });
    if (!conteos.length || conteos.some(c => !c.referencia || !c.master)) return noMedido('Faltan tramos medidos para comprobar el montaje en bandas.');
    return medido(conteos.every(c => c.referencia === c.master),
      conteos.map(c => `${c.id}: ${c.master} de ${c.referencia} bandas.`).join(' '));
  }
  if (rasgo.id === 'ritmo-tramos') {
    const pares = rasgo.evidencia.map(i => celdasDe(i)[0]);
    if (pares.some(c => !c)) return noMedido('Faltan tiempos del máster para comprobar su ritmo.');
    const duraciones = pares.map(c => [c!.tiempo.referencia.tOut - c!.tiempo.referencia.tIn, c!.tiempo.master.tOut - c!.tiempo.master.tIn] as const);
    const total = duraciones.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
    const orden = pares.every((c, i) => i === 0 || c!.tiempo.master.tIn > pares[i - 1]!.tiempo.master.tIn);
    const proporciones = duraciones.every(([x, y]) => Math.abs(x / total[0]! - y / total[1]!) <= 0.12);
    const emparejados = new Set(pares.map(c => c!.tramoMaster));
    const extras = new Set((evidencia.sobrantes ?? []).filter(c => !emparejados.has(c.tramo)).map(c => c.tramo));
    const detalle = duraciones.map(([a, b], i) => `${rasgo.evidencia[i]!.tramoId}: ${a.toFixed(2)} s en referencia y ${b.toFixed(2)} s en máster.`);
    if (extras.size) detalle.push(`Tramos adicionales: ${[...extras].join(', ')}.`);
    return medido(orden && proporciones && !extras.size, detalle.join(' '));
  }
  if (rasgo.id === 'revelado-por-capas') {
    const capas = rasgo.evidencia.map(i => evidencia.rotulos.flatMap(r => r.capas).filter(c =>
      c.tramo === i.tramoId && celdasDe(i).some(par => par.banda === c.banda) && c.referenciaDelante === false));
    if (capas.some(cs => cs.some(c => c.rotuloDelante === true))) return medido(false, 'El rótulo queda delante del sujeto en un revelado elegido.');
    if (capas.some(cs => !cs.some(c => c.rotuloDelante === false))) return noMedido('Faltan cruces medidos de sujeto y rótulo en los revelados elegidos.');
    return medido(true, capas.flat().filter(c => c.rotuloDelante === false).map(c => `${c.tramo}/${c.banda}: rótulo detrás, ${c.tiempo}.`).join(' '));
  }
  if (rasgo.id === 'contraste-fondos') {
    const pares = rasgo.evidencia.map(i => celdasDe(i)[0]).filter((c): c is EvidenciaDeTramo => !!c);
    const luces = pares.map(c => c.master?.luz);
    const [primera, segunda] = luces;
    if (!primera || !segunda) return noMedido('Faltan medidas de los dos fondos en el máster.');
    const distancia = distanciaDePaletas(primera.paleta, segunda.paleta);
    const luminancia = primera.muestras.reduce((suma, m, i) => suma + Math.abs(m.media - segunda.muestras[i]!.media), 0) / (3 * 255);
    return medido(distancia >= UMBRAL_LUZ.paleta || luminancia >= UMBRAL_LUZ.luminancia,
      `Contraste entre ${pares[0]!.tramo} y ${pares[1]!.tramo}: distancia de paletas ${distancia.toFixed(3)}, diferencia de luminancia ${luminancia.toFixed(3)}.`);
  }
}

function evaluarSimilitud(evidencia: EvidenciaComparada, copiaExacta: boolean): RevisionCreativa['similitud'] {
  if (copiaExacta) return { estado: 'supera_el_limite', evidencia: ['El archivo del máster tiene el mismo SHA-256 que la referencia.'] };
  const medida = evidencia.similitudVisual;
  if (!medida || medida.muestras < 3) return { estado: 'sin_evidencia', evidencia: ['No hay suficientes planos comparables para medir la similitud del corte.'] };
  const proporcion = medida.coincidentes / medida.muestras;
  const rotulosRepetidos = evidencia.rotulos.filter(r => r.tipografia.origenEsperado === 'medida_referencia').length;
  const trayectorias = evidencia.tramos.filter(t => (t.referencia?.movimiento.energiaMedia ?? 0) >= ENERGIA_DE_ACCION
    && (t.master?.movimiento.energiaMedia ?? 0) >= ENERGIA_DE_ACCION && t.puntuacionTrayectoria !== null);
  const trayectoriasRepetidas = trayectorias.filter(t => t.puntuacionTrayectoria! >= 9.5).length;
  const textosYTrayectorias = rotulosRepetidos > 0 && rotulosRepetidos === evidencia.rotulos.length
    && trayectorias.length >= 3 && trayectoriasRepetidas >= 0.8 * trayectorias.length;
  // El texto o el movimiento por sí solos no prueban copia. Refuerzan una coincidencia ya alta de planos.
  const limite = textosYTrayectorias ? 0.8 : 0.9;
  return {
    estado: proporcion >= limite ? 'supera_el_limite' : 'dentro_del_limite',
    evidencia: [`${medida.coincidentes} de ${medida.muestras} muestras visuales coinciden en orden cronológico tras alinear los cortes (límite: ${limite * 100} %).`,
      ...(textosYTrayectorias ? [`${rotulosRepetidos} rótulos repetidos y ${trayectoriasRepetidas} de ${trayectorias.length} trayectorias activas coincidentes.`] : []),
      ...(medida.duracionComparable ? [] : ['La alineación temporal tiene en cuenta la diferencia de duración.'])],
  };
}

export function motivoDeVetoCreativo(revision?: RevisionCreativa): string | undefined {
  if (revision?.similitud.estado === 'supera_el_limite') return 'El máster supera el límite de similitud con la referencia.';
  if (revision?.cambios.some(c => c.verificacion?.estado === 'pendiente')) return 'El máster tiene cambios pendientes de verificar.';
}

function revisarCambio(
  { indiceDeclarado: _indice, evidencia: observada, ...cambio }: ObservacionesCreativas['cambios'][number],
  fps: number, mostrados: readonly FotogramaMostrado[],
): z.infer<typeof CambioRevisado> {
  if (observada && cambio.tramo) {
    const mostrado = mostrados.some(c => c.tramo === cambio.tramo && (!cambio.banda || c.banda === cambio.banda)
      && c.fotograma === observada.fotograma);
    if (mostrado) return { ...cambio, verificacion: { estado: 'verificada', tiempoS: observada.fotograma / fps, ...observada } };
  }
  return {
    ...cambio, evaluacion: 'neutro', verificacion: { estado: 'pendiente' },
    valor: `Aporte alegado: ${cambio.valor} Falta una observación en un fotograma de esa celda que recibió el crítico.`,
  };
}

export function evaluarRevisionCreativa(
  evidencia: EvidenciaComparada, contexto: ContextoRevisionCreativa,
  observaciones?: ObservacionesCreativas, copiaExacta = false,
  mostrados: readonly FotogramaMostrado[] = [],
): RevisionCreativa {
  const { lectura, concepto } = contexto;
  const elegidos = new Set(lectura?.conservarIds);
  const rasgos = [...(lectura?.mecanismos ?? []), ...(lectura?.recursos ?? [])].filter(r => elegidos.has(r.id));
  const cambios = (observaciones?.cambios ?? []).map(c => revisarCambio(c, evidencia.master.fps, mostrados));
  for (const [indice, propuesta] of (concepto?.cambia ?? []).entries()) {
    if (observaciones?.cambios.some(c => c.indiceDeclarado === indice)) continue;
    cambios.push({
      eje: 'idea', referencia: 'Comparación concreta pendiente.', propuesta, evaluacion: 'neutro', verificacion: { estado: 'pendiente' },
      valor: concepto?.porQueCambia ? `Intención declarada: ${concepto.porQueCambia} Aporte pendiente de verificar.` : 'Aporte pendiente de verificar.',
    });
  }
  return RevisionCreativa.parse({
    fidelidad: { rasgos: rasgos.map(r => {
      const observadas = observaciones?.rasgos.filter(o => o.id === r.id) ?? [];
      const observada = observadas.find(o => o.estado === 'no_conservado') ?? observadas.find(o => o.estado === 'conservado') ?? observadas[0];
      const medida = medirRasgo(r, evidencia);
      const resultado = medida ?? observada ?? noMedido('Falta una observación localizada del rasgo en el máster.');
      return { id: r.id, nombre: r.descripcion, ...resultado };
    }) },
    cambios, similitud: evaluarSimilitud(evidencia, copiaExacta),
  });
}
