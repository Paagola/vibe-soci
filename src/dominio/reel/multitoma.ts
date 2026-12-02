import type { ShotContract } from './contratos/plano.js';

export const FPS_MULTITOMA = 25;
export const SEGUNDOS_MULTITOMA = 4;
export const MAX_TOMAS_MULTITOMA = 4;
const MAX_FOTOGRAMAS_POR_TOMA = 32;
const MARGEN = 2;

interface PlanoAgrupable { bandaId: string; grupoMagi?: string; inicioFrame: number; contrato: Pick<ShotContract, 'shotId' | 'medio' | 'duration' | 'subjectIdentity' | 'sourceAssets'> }

/** Un grupo representa una misma acción con varios encuadres consecutivos en el mismo carril. */
export function agruparPlanosMagi<T extends PlanoAgrupable>(planos: readonly T[], lienzoUnico = false): T[][] {
  const ordenados = [...planos].sort((a, b) => a.inicioFrame - b.inicioFrame);
  const grupos: T[][] = [];
  const declarados = new Map<string, T[]>();
  const anteriorPorCarril = new Map<string, string | undefined>();
  for (const plano of ordenados) {
    const grupo = plano.grupoMagi;
    const carril = lienzoUnico ? 'lienzo' : plano.bandaId;
    const anterior = anteriorPorCarril.get(carril);
    anteriorPorCarril.set(carril, grupo);
    if (plano.contrato.medio === 'foto') {
      if (grupo) throw new Error(`El grupo Magi ${grupo} solo admite planos de vídeo.`);
      continue;
    }
    const existente = grupo ? declarados.get(grupo) : undefined;
    if (existente) {
      if (anterior !== grupo) throw new Error(`Los planos del grupo Magi ${grupo} deben ser consecutivos en el mismo carril.`);
      existente.push(plano);
      continue;
    }
    const nuevo = [plano];
    if (grupo) declarados.set(grupo, nuevo);
    grupos.push(nuevo);
  }
  for (const grupo of grupos.filter(([p]) => p!.grupoMagi)) {
    const primero = grupo[0]!;
    const compatible = grupo.every((p, i) => {
      const { duration, subjectIdentity, sourceAssets } = p.contrato;
      const anterior = grupo[i - 1];
      return (lienzoUnico || p.bandaId === primero.bandaId) && duration.fps === FPS_MULTITOMA
        && duration.targetFrames <= MAX_FOTOGRAMAS_POR_TOMA
        && subjectIdentity === primero.contrato.subjectIdentity && sourceAssets[0] === primero.contrato.sourceAssets[0]
        && (!anterior || anterior.inicioFrame + anterior.contrato.duration.targetFrames === p.inicioFrame);
    });
    const necesarios = grupo.reduce((total, p) => total + p.contrato.duration.targetFrames + 2 * MARGEN, 0);
    if (grupo.length < 2 || grupo.length > MAX_TOMAS_MULTITOMA || !compatible || necesarios > FPS_MULTITOMA * SEGUNDOS_MULTITOMA) {
      throw new Error(`Grupo Magi ${primero.grupoMagi}: usa de dos a cuatro planos contiguos de la misma acción y fuente a 25 fps. Cada plano admite hasta ${MAX_FOTOGRAMAS_POR_TOMA} fotogramas útiles y todos deben caber con margen en 4 s.`);
    }
  }
  return grupos;
}

export interface TomaMagi { planoId: string; frames: number }
export interface RecorteMagi { planoId: string; desde: number; hasta: number }

/** Los tiempos del prompt son orientativos. Solo los cortes medidos definen los límites de montaje. */
export function recortarMultitoma(tomas: readonly TomaMagi[], cortes: readonly number[], fin: number): RecorteMagi[] {
  if (cortes.length !== tomas.length - 1) {
    throw new Error(`Magi devolvió ${cortes.length + 1} tomas separadas por corte; se esperaban ${tomas.length}.`);
  }
  const limites = [0, ...cortes, fin];
  return tomas.map(({ planoId, frames }, i) => {
    const inicio = limites[i]!;
    const final = limites[i + 1]!;
    if (final - inicio < frames + 2 * MARGEN) {
      throw new Error(`La toma ${planoId} tiene ${final - inicio} fotogramas medidos y necesita ${frames} útiles más margen de corte.`);
    }
    const desde = inicio + Math.floor((final - inicio - frames) / 2);
    return { planoId, desde, hasta: desde + frames };
  });
}
