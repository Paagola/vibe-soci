import { CATALOGO_DE_EFECTOS, resolverEfecto, validarTransicion, type EfectoResuelto, type EntradaDeEfecto } from './catalogoDeEfectos.js';
import { BANDA_LIENZO, MascaraDelSujeto, PaqueteDeMontaje, PistaDeAudio } from './contratos/paqueteMontaje.js';
import type { TypographySpec } from './contratos/tipografia.js';
import type { SentidoDeSalida } from './reveladoPorMascara.js';

/**
 * Traduce un PaqueteDeMontaje validado a un plan ejecutable por cualquier montador. Es puro: no lee medios ni llama a
 * binarios. Los fotogramas de destino del rótulo se expresan relativos al segmento; los del origen, en el activo.
 */

export interface Region { readonly x: number; readonly y: number; readonly ancho: number; readonly alto: number }

export type AparicionDeRotulo =
  | { readonly tipo: 'directa' }
  | { readonly tipo: 'fundido'; readonly frames: number }
  | { readonly tipo: 'revelado'; readonly sentido: SentidoDeSalida; readonly mascaraRef: string };
export type SalidaDeRotulo = { readonly tipo: 'corte' } | { readonly tipo: 'fundido'; readonly frames: number };

export interface RotuloPlanificado {
  readonly layerId: string;
  readonly texto: string;
  readonly typographyRef: string;
  readonly spec: TypographySpec;
  /** Origen de la pluma y línea de base en coordenadas de la banda. */
  readonly x: number;
  readonly lineaDeBase: number;
  /** Intervalo [desde, hasta) relativo al inicio del segmento. */
  readonly desde: number;
  readonly hasta: number;
  readonly aparicion: AparicionDeRotulo;
  readonly salida: SalidaDeRotulo;
}

export interface SegmentoPlanificado {
  readonly segmentId: string;
  readonly bandaId: string;
  readonly origen: { readonly assetId: string; readonly ruta: string; readonly desde: number; readonly hasta: number };
  readonly destino: { readonly desde: number; readonly hasta: number };
  readonly duracion: number;
  readonly speed: number;
  readonly reverse: boolean;
  readonly transicion: { readonly entrada: EntradaDeEfecto; readonly frames: number; readonly params: Record<string, unknown> };
  readonly capas: readonly ('fondo' | 'texto' | 'sujeto')[];
  readonly sujeto: { readonly mascaraRef: string; readonly mascara: MascaraDelSujeto; readonly fondoVacio?: { readonly ruta: string; readonly frame: number | 'ultimo' } } | null;
  readonly rotulos: readonly RotuloPlanificado[];
  readonly approvalRef: string;
}

export interface BandaPlanificada { readonly bandaId: string; readonly region: Region; readonly segmentos: readonly SegmentoPlanificado[] }

export interface GraficoPlanificado {
  readonly ref: string;
  readonly efecto: EfectoResuelto;
  readonly spec: TypographySpec;
  readonly x: number;
  readonly lineaDeBase: number;
}

export interface PlanDeMontaje {
  readonly timelineId: string;
  readonly formato: { readonly width: number; readonly height: number; readonly fps: number; readonly durationFrames: number };
  readonly bandas: readonly BandaPlanificada[];
  readonly graficos: readonly GraficoPlanificado[];
  readonly audio: readonly PistaDeAudio[];
  readonly sonoridad: PaqueteDeMontaje['sonoridad'];
  readonly renderProfile: string;
}

function aparicion(spec: TypographySpec, sujeto: SegmentoPlanificado['sujeto'], segmentId: string): AparicionDeRotulo {
  const { aparicion: datos } = spec;
  if (datos.tipo === 'directa') return { tipo: 'directa' };
  if (datos.tipo === 'fundido') return { tipo: 'fundido', frames: datos.duracionFrames };
  if (!sujeto) throw new Error(`El rótulo de ${segmentId} aparece al paso del sujeto, pero el segmento no tiene capa de sujeto con máscara.`);
  return { tipo: 'revelado', sentido: sujeto.mascara.sentidoDeSalida, mascaraRef: sujeto.mascaraRef };
}

export function planificarMontaje(datos: PaqueteDeMontaje): PlanDeMontaje {
  const paquete = PaqueteDeMontaje.parse(datos);
  const { manifest, activos, tipografias, mascaras } = paquete;
  const { format } = manifest;
  const bandas = paquete.bandas.length
    ? paquete.bandas.map(({ bandaId, y, alto }) => ({ bandaId, region: { x: 0, y, ancho: format.width, alto } }))
    : [{ bandaId: BANDA_LIENZO, region: { x: 0, y: 0, ancho: format.width, alto: format.height } }];

  const planificadas = bandas.map(({ bandaId, region }) => {
    const propios = manifest.segments
      .filter(segmento => (segmento.bandaId ?? BANDA_LIENZO) === bandaId)
      .sort((a, b) => a.timelineInFrame - b.timelineInFrame);
    let cursor = 0;
    const segmentos = propios.map((segmento, indice): SegmentoPlanificado => {
      const { segmentId } = segmento;
      const entrada = validarTransicion(segmento.transitionIn);
      if (indice === 0 && entrada.effectId !== 'cut') throw new Error(`El primer segmento de ${bandaId} no puede entrar con transición.`);
      const solape = indice === 0 ? 0 : segmento.transitionIn.durationFrames;
      if (segmento.timelineInFrame !== cursor - solape) {
        throw new Error(`La banda ${bandaId} tiene un hueco o solape en el fotograma ${cursor} (segmento ${segmentId}).`);
      }
      const duracion = segmento.timelineOutFrame - segmento.timelineInFrame;
      const anterior = propios[indice - 1];
      if (solape > duracion || (anterior && solape > anterior.timelineOutFrame - anterior.timelineInFrame)) {
        throw new Error(`El solape de ${segmentId} debe caber en los dos segmentos adyacentes.`);
      }
      const fuente = segmento.sourceOutFrame - segmento.sourceInFrame;
      if (Math.round(fuente / segmento.speed) !== duracion) {
        throw new Error(`La velocidad de ${segmentId} no cuadra: ${fuente} fotogramas a ×${segmento.speed} no dan ${duracion}.`);
      }
      cursor = segmento.timelineOutFrame;

      const { sujeto: capaSujeto } = segmento.layers;
      if (capaSujeto && capaSujeto.assetRef !== segmento.sourceAssetId) {
        throw new Error(`El sujeto de ${segmentId} debe recortarse del mismo activo del segmento.`);
      }
      const mascara = capaSujeto ? mascaras[capaSujeto.mascaraRef]! : undefined;
      const sujeto = capaSujeto && mascara ? {
        mascaraRef: capaSujeto.mascaraRef, mascara,
        ...(mascara.metodo === 'diferencia'
          ? { fondoVacio: { ruta: activos[mascara.fondoVacio.assetId]!.ruta, frame: mascara.fondoVacio.frame } }
          : {}),
      } : null;

      const rotulos = segmento.textoAnclado.map((texto): RotuloPlanificado => {
        const spec = tipografias[texto.typographyRef]!;
        if (spec.tratamiento) throw new Error(`El rótulo ${texto.layerId} pide un tratamiento: los rótulos de vídeo de esta fase son planos.`);
        const posicion = spec.posicionPorBanda.find(({ bandaId: id }) => id === bandaId)!;
        const desde = texto.frameIn - segmento.timelineInFrame;
        const hasta = texto.frameOut - segmento.timelineInFrame;
        const salida: SalidaDeRotulo = spec.salida.tipo === 'corte' ? { tipo: 'corte' } : { tipo: 'fundido', frames: spec.salida.duracionFrames };
        const entradaRotulo = aparicion(spec, sujeto, segmentId);
        const rampas = (entradaRotulo.tipo === 'fundido' ? entradaRotulo.frames : 0) + (salida.tipo === 'fundido' ? salida.frames : 0);
        if (rampas > hasta - desde) throw new Error(`Los fundidos del rótulo ${texto.layerId} no caben en su intervalo.`);
        return {
          layerId: texto.layerId, texto: texto.texto, typographyRef: texto.typographyRef, spec,
          x: posicion.x, lineaDeBase: posicion.lineaDeBase, desde, hasta, aparicion: entradaRotulo, salida,
        };
      });
      const transicion = { entrada, frames: segmento.transitionIn.durationFrames, params: entrada.parametros.parse(segmento.transitionIn.params ?? {}) };
      return {
        segmentId, bandaId,
        origen: { assetId: segmento.sourceAssetId, ruta: activos[segmento.sourceAssetId]!.ruta, desde: segmento.sourceInFrame, hasta: segmento.sourceOutFrame },
        destino: { desde: segmento.timelineInFrame, hasta: segmento.timelineOutFrame }, duracion,
        speed: segmento.speed, reverse: segmento.reverse ?? false, transicion,
        capas: ['fondo', ...(rotulos.length ? ['texto' as const] : []), ...(sujeto ? ['sujeto' as const] : [])],
        sujeto, rotulos, approvalRef: segmento.approvalRef,
      };
    });
    if (cursor !== format.durationFrames) throw new Error(`La banda ${bandaId} termina en ${cursor} y el montaje dura ${format.durationFrames} fotogramas (hueco al final).`);
    return { bandaId, region, segmentos };
  });

  const graficos = manifest.graphics.map((id): GraficoPlanificado => {
    const efecto = resolverEfecto(paquete.efectos[id]!, CATALOGO_DE_EFECTOS);
    if (efecto.entrada.tipo !== 'titulo') throw new Error(`El gráfico ${id} debe ser un título del catálogo.`);
    if (efecto.receta.frameOut > format.durationFrames) throw new Error(`El gráfico ${id} termina fuera del montaje.`);
    const typographyRef = String(efecto.params.typographyRef);
    const spec = tipografias[typographyRef];
    if (!spec) throw new Error(`El gráfico ${id} usa una tipografía sin definir: ${typographyRef}.`);
    if (efecto.params.bandaId !== BANDA_LIENZO) throw new Error(`El gráfico ${id} se coloca en el lienzo completo («${BANDA_LIENZO}»).`);
    const posicion = spec.posicionPorBanda.find(({ bandaId }) => bandaId === BANDA_LIENZO);
    if (!posicion) throw new Error(`El gráfico ${id} no tiene posición en el lienzo.`);
    return { ref: id, efecto, spec, x: posicion.x, lineaDeBase: posicion.lineaDeBase };
  }).sort((a, b) => a.efecto.receta.layerPriority - b.efecto.receta.layerPriority);

  return {
    timelineId: manifest.timelineId, formato: format, bandas: planificadas, graficos,
    audio: manifest.audioTracks.map(id => paquete.audio[id]!), sonoridad: paquete.sonoridad, renderProfile: manifest.renderProfile,
  };
}
