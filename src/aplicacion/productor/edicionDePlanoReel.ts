import { z } from 'zod';
import { aprobacionVigente, caducarPeticion, ErrorDeComanda, invalidarPorEdicionDePlano } from '../../dominio/reel/comanda.js';
import { Id, Texto } from '../../dominio/reel/contratos/comun.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { ShotContract } from '../../dominio/reel/contratos/plano.js';
import { huella } from '../../dominio/reel/huella.js';
import { pautaDeTomas } from '../../dominio/reel/pautaDeTomas.js';
import { agruparPlanosMagi } from '../../dominio/reel/multitoma.js';
import { MENSAJE_HUELLA_OBSOLETA } from '../../dominio/reel/tableroDeActivos.js';
import { promptsDelPlanoEditado } from '../reel/planDeDireccion.js';
import { analisisDe, aplicar, comoJson, huellasDe, magiEnCurso, planDe, type Estado } from './estadoDeComandaReel.js';
import { contratoDelMaster, FPS_REEL, inventarioDeLaComanda } from './piezasDeComandaReel.js';

export const CambiosDePlano = z.strictObject({
  frames: z.int().positive().max(15_000).optional(),
  antesDe: z.union([Id, z.null()]).optional(),
  camera: ShotContract.shape.camera.optional(),
  camaraMagi: Texto.optional(),
}).refine(c => Object.values(c).some(v => v !== undefined), 'Indica un cambio de duración, cámara u orden.');

type Plano = PlanDeDireccionReel['planos'][number];

function planoEditable(e: Estado): boolean {
  return Boolean(e.prod.plan && aprobacionVigente(e.comanda, 'concepto', huellasDe(e)))
    && !e.prod.cambiosPendientes.length && !magiEnCurso(e.exp.generacion).length
    && e.exp.generacion?.solicitud?.parada !== 'conciliacion';
}

export function vistaDePlanEditable(e: Estado) {
  const plan = planDe(e.prod);
  if (!plan || !e.prod.plan || !planoEditable(e)) return undefined;
  return { revision: e.prod.plan.huella, planos: plan.planos.map(({ bandaId, inicioFrame, contrato, adaptacionDeReferencia, tramoId }) => ({
    shotId: contrato.shotId, bandaId, inicioFrame, frames: contrato.duration.targetFrames, fps: contrato.duration.fps,
    camera: contrato.camera, tramoId, funcionNarrativa: contrato.storyFunction,
    ...(adaptacionDeReferencia ? { adaptacionDeReferencia } : {}),
  })) };
}

const framesEnLienzo = (p: Plano) => Math.round(p.contrato.duration.targetFrames / p.contrato.duration.fps * FPS_REEL);
const invalido = (motivo: string) => new ErrorDeComanda('DATOS_NO_VALIDOS', motivo);

export function editarPlano(e: Estado, d: {
  revision: string; shotId: string; cambios: z.input<typeof CambiosDePlano>; persona: string; via: string; fecha: string;
}) {
  const plan = planDe(e.prod);
  const actual = e.prod.plan;
  if (!actual || !plan || !planoEditable(e)) {
    throw new ErrorDeComanda('FUERA_DE_PASO', 'La escaleta requiere un concepto vigente y no se puede editar durante una generación o conciliación.');
  }
  if (actual.huella !== d.revision) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  const validado = CambiosDePlano.safeParse(d.cambios);
  if (!validado.success) throw invalido(validado.error.issues[0]?.message ?? 'El cambio del plano es inválido.');
  const c = validado.data;
  const original = plan.planos.find(p => p.contrato.shotId === d.shotId);
  if (!original) throw invalido(`El plano ${d.shotId} no pertenece a la escaleta.`);
  const anterior = original.contrato;
  const conCamara = c.camera !== undefined && huella(c.camera) !== huella(anterior.camera);
  if (c.camaraMagi !== undefined && !anterior.magiEnIngles) throw invalido('El plano no admite una indicación de cámara de Magi.');
  const duration = c.frames === undefined ? anterior.duration : { ...anterior.duration, targetFrames: c.frames };
  const maxSegundos = (plan.montajeCompacto && pautaDeTomas(analisisDe(e.prod))?.segundosMaximosPorVideo) || 15;
  if (c.frames !== undefined && anterior.medio === 'video' && c.frames / duration.fps > maxSegundos) {
    throw invalido(`El plano de vídeo admite hasta ${maxSegundos} segundos.`);
  }
  const { contactoFrame, antesDelFrame } = anterior.movimientoSujeto;
  if ((contactoFrame !== undefined && contactoFrame >= duration.targetFrames)
    || (antesDelFrame !== undefined && antesDelFrame > duration.targetFrames)) throw invalido('La duración deja el contacto o la salida del sujeto fuera del plano.');

  const contrato = ShotContract.parse({ ...anterior, duration, camera: c.camera ?? anterior.camera,
    ...(anterior.magiEnIngles && (conCamara || c.camaraMagi) ? { magiEnIngles: { ...anterior.magiEnIngles,
      camara: c.camaraMagi ?? Object.values(c.camera!).join(', ') } } : {}) });
  const nuevo = { ...original, contrato };
  if (conCamara || c.camaraMagi) nuevo.prompts = promptsDelPlanoEditado(nuevo, inventarioDeLaComanda(e.comanda.entrada));
  const carril = (p: Plano) => plan.montajeCompacto || p.bandaId === original.bandaId;
  const secuencia = plan.planos.filter(carril).sort((a, b) => a.inicioFrame - b.inicioFrame);
  const indice = secuencia.indexOf(original);
  let orden = secuencia.map(p => p === original ? nuevo : p);
  if (c.antesDe !== undefined && c.antesDe !== d.shotId) {
    orden = orden.filter(p => p !== nuevo);
    const destino = c.antesDe === null ? orden.length : orden.findIndex(p => p.contrato.shotId === c.antesDe);
    if (destino < 0) throw invalido('La posición debe pertenecer al mismo carril.');
    orden.splice(destino, 0, nuevo);
  }
  const inicioDelCambio = orden.findIndex((p, i) => p.contrato.shotId !== secuencia[i]?.contrato.shotId);
  const inicio = inicioDelCambio < 0 ? indice : Math.min(indice, inicioDelCambio);
  let frame = secuencia[inicio]!.inicioFrame;
  const actualizado = orden.map((p, i) => {
    if (i < inicio) return p;
    const colocado = p.inicioFrame === frame ? p : { ...p, inicioFrame: frame };
    const previo = secuencia[i]!;
    const siguiente = secuencia[i + 1];
    const margen = siguiente ? Math.max(0, siguiente.inicioFrame - previo.inicioFrame - framesEnLienzo(previo)) : 0;
    frame += framesEnLienzo(p) + margen;
    return colocado;
  });
  const porId = new Map(actualizado.map(p => [p.contrato.shotId, p]));
  const planos = plan.planos.map(p => porId.get(p.contrato.shotId) ?? p).sort((a, b) => a.inicioFrame - b.inicioFrame);
  try { agruparPlanosMagi(planos, plan.montajeCompacto); }
  catch (error) { throw invalido(error instanceof Error ? error.message : String(error)); }
  if (huella(planos) === huella(plan.planos)) return;
  if (c.frames !== undefined || c.antesDe !== undefined) {
    const { duracionMinS, duracionMaxS } = contratoDelMaster(e.comanda.entrada);
    const duracionS = Math.max(...planos.map(p => p.inicioFrame + framesEnLienzo(p))) / FPS_REEL;
    if (duracionS < duracionMinS || duracionS > duracionMaxS) {
      throw invalido(`La duración del máster quedaría en ${duracionS} s. Debe estar entre ${duracionMinS} y ${duracionMaxS} s.`);
    }
  }

  const motivo = `se editó el plano ${d.shotId}`;
  for (const p of e.comanda.peticiones) {
    if (p.origen === 'generacion' && p.id.startsWith('gasto:') && p.estado === 'pendiente') {
      aplicar(e, caducarPeticion(e.comanda, p.id, motivo, d.fecha));
    }
  }
  aplicar(e, invalidarPorEdicionDePlano(e.comanda, d.shotId, d.fecha));
  const editado = { ...plan, planos };
  const revision = huella([actual.huella, editado]);
  e.prod = {
    ...e.prod, plan: { ...actual, huella: revision, plan: comoJson(editado) as never }, montaje: undefined, bloqueo: undefined,
    insumos: { analisis: e.prod.insumos.analisis, lecturaReferencia: e.prod.insumos.lecturaReferencia, huellaDelLote: e.prod.insumos.huellaDelLote,
      gastoEstimadoUsd: e.prod.insumos.gastoEstimadoUsd },
  };
  const evento = { tipo: 'plano_editado', quien: 'usuario', registro: 'DECISION', shotId: d.shotId, persona: d.persona, via: d.via, huella: revision, motivo };
  e.eventos.push(evento);
}
