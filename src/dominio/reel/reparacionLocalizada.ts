/**
 * Reparación localizada (Fase 8, tarea 7). Dominio puro, sin I/O.
 *
 * Cada incidencia (de crítico o del validador técnico) se convierte en un `AgentTask` acotado a un segmento del
 * `TimelineManifest` y, si la hay, a una capa de ese segmento. El alcance va en `inputs` (segmentId y el id de la capa),
 * en `objective` (segmento, capa, tiempo y fotogramas) y en `allowedTools` (solo las del rol). Nunca se emite una tarea
 * global: sin segmento resoluble se lanza `ReparacionNoLocalizada`, y `validarAlcance` rechaza toda tarea que no cite un
 * segmento, que cite todos o que pida regenerar el reel o el vídeo entero.
 *
 * Única excepción de alcance: la capa de audio. La sonoridad (LUFS, dBTP) es de la mezcla, no de un segmento; su tarea
 * de `sound` queda acotada a las pistas de audio del manifiesto (capa audio), sin tocar ningún segmento de imagen.
 */
import { AgentTask } from './contratos/agentes.js';
import type { TimelineManifest } from './contratos/montaje.js';
import { BANDA_LIENZO } from './contratos/paqueteMontaje.js';
import { type Incidencia, rangoDeTiempo } from './criticaComparada.js';
import { HERRAMIENTAS_POR_ROL } from './herramientasPorRol.js';
import type { Fallo } from './validadorTecnico.js';

export class ReparacionNoLocalizada extends Error {
  override readonly name = 'ReparacionNoLocalizada';
}

type Segmento = TimelineManifest['segments'][number];

export interface BaseDeTarea {
  reelId: string;
  revisionHash: string;
  /** Prefijo del `taskId`; se completa con el índice, el segmento y la capa. */
  prefijo: string;
  indice?: number;
  /** Emparejamiento tramo de la referencia + banda del máster → segmentId (p. ej., `EvidenciaComparada.tramos`). */
  segmentoDe?: (tramo: string, banda: string) => string | undefined;
  /** Id concreto de la capa (p. ej., el rótulo que midió el validador). */
  layerId?: string | undefined;
  /** Texto de la reparación (p. ej., la del árbitro); por defecto, `incidencia.reparacion`. Siempre dentro del alcance. */
  reparacion?: string;
  maxTokens?: number;
}

/** Presupuesto de tokens de una reparación localizada: pequeño a propósito. */
export const MAX_TOKENS_REPARACION = 4_000;

const ESPACIO = String.raw`\s+`;
const PIEZA = String.raw`(?:reel|v[ií]deo|montaje|m[aá]ster|corte)`;
/** Peticiones de regenerar/rehacer el reel o el vídeo entero (español e inglés). */
export const PATRONES_REEL_ENTERO: readonly RegExp[] = [
  new RegExp(String.raw`\b(?:regenerar|rehacer|repetir|reconstruir|volver a (?:generar|hacer|montar|renderizar))${ESPACIO}(?:de nuevo${ESPACIO})?(?:(?:todo${ESPACIO})?el|la totalidad del)${ESPACIO}(?:reel|montaje|m[aá]ster)\b`, 'i'),
  new RegExp(String.raw`\btod[oa]${ESPACIO}(?:el|la)${ESPACIO}${PIEZA}`, 'i'),
  new RegExp(String.raw`\b(?:el|la|del|al)${ESPACIO}${PIEZA}${ESPACIO}(?:enter[oa]|complet[oa])\b`, 'i'),
  /\b(?:whole|entire|full|complete)\s+(?:reel|video|cut|edit|master)\b/i,
  /\b(?:regenerate|re-generate|redo|remake|rebuild|re-?render)\s+(?:the\s+)?(?:reel|edit|master|cut)\b/i,
  /\b(?:reel|video)\s+from\s+scratch\b/i,
];

const porId = (manifiesto: TimelineManifest, id: string | undefined): Segmento | undefined =>
  id === undefined ? undefined : manifiesto.segments.find(s => s.segmentId === id);

const bandaDe = (s: Segmento): string => s.bandaId ?? BANDA_LIENZO;
const fotogramaEn = (segundos: number, fps: number): number => Math.floor(segundos * fps + 1e-6);
const contiene = (s: Segmento, fotograma: number): boolean => s.timelineInFrame <= fotograma && fotograma < s.timelineOutFrame;

/**
 * Segmento de una incidencia: su `segmentId`; si no, el emparejamiento de la evidencia, `<banda>.<tramo>` o, en último
 * lugar, el único segmento de esa banda que contiene el inicio de `tiempo`.
 */
export function resolverSegmento(
  incidencia: Incidencia, manifiesto: TimelineManifest, segmentoDe?: BaseDeTarea['segmentoDe'],
): Segmento | undefined {
  const directo = porId(manifiesto, incidencia.segmentId)
    ?? porId(manifiesto, segmentoDe?.(incidencia.tramo, incidencia.banda))
    ?? porId(manifiesto, `${incidencia.banda}.${incidencia.tramo}`);
  if (directo) return directo;
  let desde: number;
  try {
    [desde] = rangoDeTiempo(incidencia.tiempo);
  } catch {
    return undefined;
  }
  const fotograma = fotogramaEn(desde, manifiesto.format.fps);
  const candidatos = manifiesto.segments.filter(s => bandaDe(s) === incidencia.banda && contiene(s, fotograma));
  return candidatos.length === 1 ? candidatos[0] : undefined;
}

function idsDeCapa(segmento: Segmento, capa: Incidencia['capa'], manifiesto: TimelineManifest, layerId?: string): string[] {
  switch (capa) {
    case undefined: return [];
    case 'fondo': return [segmento.layers.fondo];
    // Sujeto null: el sujeto está integrado en el fondo, que es la capa a reparar.
    case 'sujeto': return [segmento.layers.sujeto?.assetRef ?? segmento.layers.fondo];
    case 'audio': return [...manifiesto.audioTracks];
    case 'texto': {
      if (layerId !== undefined && segmento.layers.texto.includes(layerId)) return [layerId];
      if (segmento.layers.texto.length === 0) {
        throw new ReparacionNoLocalizada(`El segmento ${segmento.segmentId} no tiene capa de texto que reparar.`);
      }
      return [...segmento.layers.texto];
    }
  }
}

const textoDeFotogramas = (f: Incidencia['fotogramas']): string => (typeof f === 'string' ? f : f.join(', '));
const comoId = (s: string): string => s.replace(/[^a-zA-Z0-9_.:/-]/g, '-');

/** `AgentTask` de reparación acotado al segmento (y la capa) de la incidencia. Lanza `ReparacionNoLocalizada` si no lo hay. */
export function incidenciaATarea(incidencia: Incidencia, manifiesto: TimelineManifest, base: BaseDeTarea): AgentTask {
  const segmento = resolverSegmento(incidencia, manifiesto, base.segmentoDe);
  let inputs: string[];
  let donde: string;
  if (segmento) {
    const capas = idsDeCapa(segmento, incidencia.capa, manifiesto, base.layerId);
    inputs = [...new Set([segmento.segmentId, ...capas])];
    const capa = incidencia.capa ? `capa ${incidencia.capa} (${capas.join(', ')})` : 'el segmento, sin cambiar sus capas salvo lo indicado';
    donde = `segmento ${segmento.segmentId} (fotogramas del montaje ${segmento.timelineInFrame}–${segmento.timelineOutFrame - 1}), ${capa}`;
  } else if (incidencia.capa === 'audio' && manifiesto.audioTracks.length > 0) {
    inputs = [...manifiesto.audioTracks];
    donde = `capa audio (pistas ${inputs.join(', ')}), sin tocar la imagen`;
  } else {
    throw new ReparacionNoLocalizada(
      `Incidencia ${incidencia.tramo}/${incidencia.banda} (${String(incidencia.tiempo)}) sin segmento resoluble en ${manifiesto.timelineId}: no se emite una tarea global.`);
  }
  const objective = `Reparación localizada en ${donde}; incidencia en ${String(incidencia.tiempo)} s, fotogramas ${textoDeFotogramas(incidencia.fotogramas)}: `
    + `${(base.reparacion ?? incidencia.reparacion).trim()} Solo este alcance: no tocar el resto de segmentos ni de capas.`;
  const taskId = comoId(`${base.prefijo}.${base.indice ?? 0}.${segmento?.segmentId ?? 'audio'}.${incidencia.capa ?? 'segmento'}`);
  return AgentTask.parse({
    taskId, reelId: base.reelId, revisionHash: base.revisionHash, agentRole: incidencia.responsable, objective, inputs,
    allowedTools: [...HERRAMIENTAS_POR_ROL[incidencia.responsable]], allowedEffects: [], outputSchema: 'AgentResult',
    modelPolicy: { preferred: 'hydrogen', maxEscalation: 'neon' },
    budget: { maxTokens: base.maxTokens ?? MAX_TOKENS_REPARACION, maxToolCalls: 6, maxRenderSeconds: 120 },
  });
}

/** Rechaza (lanza `ReparacionNoLocalizada`) toda tarea que no esté acotada a uno o varios segmentos, o a la capa de audio. */
export function validarAlcance(tarea: AgentTask, manifiesto: TimelineManifest): void {
  const pide = PATRONES_REEL_ENTERO.map(re => tarea.objective.match(re)?.[0]).find(m => m !== undefined);
  if (pide !== undefined) {
    throw new ReparacionNoLocalizada(`La tarea ${tarea.taskId} pide regenerar el reel o el vídeo entero («${pide}»).`);
  }
  const ids = new Set(manifiesto.segments.map(s => s.segmentId));
  const segmentos = new Set(tarea.inputs.filter(i => ids.has(i)));
  const soloAudio = tarea.agentRole === 'sound' && tarea.inputs.length > 0 && tarea.inputs.every(i => manifiesto.audioTracks.includes(i));
  if (segmentos.size === 0 && !soloAudio) {
    throw new ReparacionNoLocalizada(`La tarea ${tarea.taskId} no cita ningún segmento de ${manifiesto.timelineId} (inputs: ${tarea.inputs.join(', ') || 'ninguno'}).`);
  }
  if (manifiesto.segments.length > 1 && segmentos.size >= manifiesto.segments.length) {
    throw new ReparacionNoLocalizada(`La tarea ${tarea.taskId} cita todos los segmentos del montaje: no es una reparación localizada.`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Fallos del validador técnico → incidencias localizadas

export interface IncidenciaDelValidador {
  incidencia: Incidencia;
  fallo: Fallo;
  /** Capa concreta (rótulo) cuando el fallo la identifica. */
  layerId?: string | undefined;
}

const segundos = (n: number): string => String(Math.round(n * 100) / 100);
const tramoDe = (s: Segmento): string =>
  s.bandaId !== undefined && s.segmentId.startsWith(`${s.bandaId}.`) ? s.segmentId.slice(s.bandaId.length + 1) : s.segmentId;

/** Segmento y capa de texto de un `rotuloId` de `medirMaster` (`<segmentId>` o `<segmentId>/<layerId>`, o un layerId). */
function rotuloEn(rotuloId: string, manifiesto: TimelineManifest, tiempoS?: number) {
  for (const s of manifiesto.segments) {
    if (rotuloId === s.segmentId) {
      const layerId = s.textoAnclado.length === 1 ? s.textoAnclado[0]!.layerId : s.layers.texto.length === 1 ? s.layers.texto[0] : undefined;
      return { segmento: s, layerId };
    }
    if (rotuloId.startsWith(`${s.segmentId}/`) && s.layers.texto.includes(rotuloId.slice(s.segmentId.length + 1))) {
      return { segmento: s, layerId: rotuloId.slice(s.segmentId.length + 1) };
    }
  }
  const fotograma = tiempoS === undefined ? undefined : fotogramaEn(tiempoS, manifiesto.format.fps);
  const candidatos = manifiesto.segments.filter(s => s.layers.texto.includes(rotuloId) && (fotograma === undefined || contiene(s, fotograma)));
  return candidatos.length === 1 ? { segmento: candidatos[0]!, layerId: rotuloId } : undefined;
}

const REPARACION_ROTULO = {
  'rotulo-fuera-de-zona': (capa: string, detalle: string) =>
    `Recolocar el rótulo ${capa} dentro de la zona segura 9:16 (150 px arriba, 380 abajo, 120 a la derecha): ${detalle}.`,
  'rotulo-ausente': (capa: string, detalle: string) =>
    `El rótulo ${capa} no se ve en su intervalo: revisar orden de capas, opacidad y máscara (${detalle}).`,
  'salto-de-texto': (capa: string, detalle: string) =>
    `Fijar la posición del rótulo ${capa} (${detalle}) o declarar el movimiento en su tipografía.`,
} as const;

/** Tramo del máster + banda del máster → tramo de la referencia (inverso del emparejamiento de la evidencia comparada). */
export type TramoDeReferencia = (tramoMaster: string, banda: string) => string | undefined;

/**
 * Convierte los fallos de `validarMaster` en incidencias de origen `validador`, cada una con su segmento o la capa de
 * audio. Con `tramoDeReferencia`, el tramo de cada incidencia es el de la referencia; sin él (o sin equivalente), el del
 * máster. Los fallos de exportación (dimensiones, fps, duración, códecs) y los que no se localizan quedan en `globales`:
 * no admiten una tarea localizada y los resuelve el Productor en el render.
 */
export function incidenciasDelValidador(
  fallos: readonly Fallo[], manifiesto: TimelineManifest, tramoDeReferencia?: TramoDeReferencia,
): { incidencias: IncidenciaDelValidador[]; globales: Fallo[] } {
  const { fps, durationFrames } = manifiesto.format;
  const incidencias: IncidenciaDelValidador[] = [];
  const globales: Fallo[] = [];
  // El tramo de la incidencia es el de la referencia (el que usan techos, esperados y deduplicación); el segmentId conserva
  // el segmento del máster para `resolverSegmento`.
  const enSegmento = (s: Segmento) => ({
    tramo: tramoDeReferencia?.(tramoDe(s), bandaDe(s)) ?? tramoDe(s), banda: bandaDe(s), segmentId: s.segmentId,
  });
  const comun = { gravedad: 'mayor', origen: 'validador' } as const;

  for (const fallo of fallos) {
    switch (fallo.regla) {
      case 'rotulo-fuera-de-zona':
      case 'rotulo-ausente':
      case 'salto-de-texto': {
        const en = fallo.rotuloId === undefined ? undefined : rotuloEn(fallo.rotuloId, manifiesto, fallo.tiempoS);
        if (!en) { globales.push(fallo); break; }
        const { segmento: s, layerId } = en;
        const anclado = s.textoAnclado.find(t => t.layerId === layerId);
        const [fIn, fOut] = anclado ? [anclado.frameIn, anclado.frameOut] : [s.timelineInFrame, s.timelineOutFrame];
        const enTiempo = fallo.tiempoS !== undefined
          ? { tiempo: fallo.tiempoS, fotogramas: [fotogramaEn(fallo.tiempoS, fps)] }
          : { tiempo: `${segundos(fIn / fps)}-${segundos(fOut / fps)}`, fotogramas: [fIn, fOut - 1] };
        incidencias.push({
          fallo, layerId,
          incidencia: { ...comun, ...enSegmento(s), ...enTiempo, responsable: 'editor', capa: 'texto',
            reparacion: REPARACION_ROTULO[fallo.regla](layerId ?? s.layers.texto.join(', '), fallo.detalle) },
        });
        break;
      }
      case 'bloque-negro': {
        const fotograma = fallo.tiempoS === undefined ? undefined : fotogramaEn(fallo.tiempoS, fps);
        const afectados = fotograma === undefined ? [] : manifiesto.segments.filter(s => contiene(s, fotograma));
        if (afectados.length === 0) { globales.push(fallo); break; }
        for (const s of afectados) {
          incidencias.push({
            fallo,
            incidencia: { ...comun, ...enSegmento(s), tiempo: fallo.tiempoS!, fotogramas: [fotograma!], responsable: 'editor',
              reparacion: `Eliminar el negro accidental en ${s.segmentId} (${fallo.detalle}): ajustar el corte del segmento o declarar el fundido si es intencionado.` },
          });
        }
        break;
      }
      case 'lufs':
      case 'dbtp': {
        if (manifiesto.audioTracks.length === 0) { globales.push(fallo); break; }
        const reparacion = fallo.regla === 'lufs'
          ? `Normalizar la sonoridad integrada de la mezcla a [-16, -14] LUFS (objetivo -15): ${fallo.detalle}.`
          : `Limitar el pico real de la mezcla a -1 dBTP como máximo: ${fallo.detalle}.`;
        incidencias.push({
          fallo,
          incidencia: { ...comun, tramo: 'master', banda: 'mezcla', capa: 'audio', responsable: 'sound', reparacion,
            tiempo: `0-${segundos(durationFrames / fps)}`, fotogramas: [0, durationFrames - 1] },
        });
        break;
      }
      default:
        globales.push(fallo);
    }
  }
  return { incidencias, globales };
}
