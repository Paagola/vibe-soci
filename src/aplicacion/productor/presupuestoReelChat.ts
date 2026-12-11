import { ErrorDePresupuestoReelChat, type ExpedienteDeReelChat, type MaterialDeGuia3D, type PresupuestoEtapa } from '../../dominio/reel/reelDeChat.js';
import { huella } from '../../dominio/reel/huella.js';
import type { GeneradorVideo, PeticionVideo } from '../../puertos/GeneradorVideo.js';
import type { RegistroDePilotoVideo } from '../../puertos/RegistroDePilotoVideo.js';
import { redondearUsd } from '../reel/presupuestoDeModelos.js';

export interface EtapasDeReelChat {
  video: GeneradorVideo;
  registro: RegistroDePilotoVideo;
  saldo(): number | undefined;
  estimarPreparacion(e: ExpedienteDeReelChat): number | undefined;
  preparar(e: ExpedienteDeReelChat, maximoUsd: number): Promise<number>;
  topeUsd: number;
}

export interface PilotoHappyWanDeReelChat extends EtapasDeReelChat {
  historicoConciliadoUsd?: number;
  identidadPresupuesto?: string;
  enviarReservado(peticion: PeticionVideo, clave: string, antesDelPost: () => Promise<void>, comprobarVigencia?: () => Promise<void>): ReturnType<GeneradorVideo['enviar']>;
  revisionEscena(e: ExpedienteDeReelChat): string | undefined;
  prepararGuia(e: ExpedienteDeReelChat): Promise<MaterialDeGuia3D | undefined> | MaterialDeGuia3D | undefined;
  verificarEscena?(guia: MaterialDeGuia3D): Promise<boolean>;
}

export function presupuestoPreparacion(e: ExpedienteDeReelChat, importe?: number): PresupuestoEtapa {
  const usd = importe === undefined ? undefined : redondearUsd(importe);
  return {
    revision: huella(['preparacion-reel-chat', e.propuesta.revision, e.fotogramaSha256, e.guia3D?.estado === 'vigente' ? e.guia3D.revision : (e.identidadPiloto ?? 'preparacion-simulada-v1'), usd ?? null,
      ...(e.automatica ? [e.guiaLocal?.local, e.guiaLocal?.revision] : [])]),
    estimadoUsd: usd, maximoUsd: usd, reservadoUsd: 0,
    estado: usd === undefined ? 'cotizando' : 'por_autorizar',
    partidas: usd === undefined ? [] : [{ id: 'preparacion', concepto: 'Preparación de la toma', estimadoUsd: usd }],
  };
}

export function cotizacionVideo(e: ExpedienteDeReelChat, p: PeticionVideo, importe: number): void {
  const estimadoUsd = redondearUsd(importe);
  const maximoUsd = Math.ceil(Math.round(estimadoUsd * 1e9) / 1e5) / 1e4;
  const identidad = { ...p, estimadoMaximoUsd: undefined, fotogramas: p.fotogramas.map(({ ruta: _ruta, ...f }) => f) };
  const guia = e.guia3D?.estado === 'vigente' ? e.guia3D : undefined;
  const revision = huella(['video-reel-chat', e.propuesta.revision, identidad, estimadoUsd, maximoUsd, ...(guia ? [guia.revision] : [])]);
  if (guia) guia.revisionVideo = revision;
  e.presupuesto!.video = {
    revision, estimadoUsd, maximoUsd, reservadoUsd: 0, estado: 'por_autorizar',
    partidas: [{ id: 'happy-wan', concepto: `Happy Wan HTTP, ${p.duracion} s`, estimadoUsd }],
  };
  e.autorizacion = { revision, importeUsd: maximoUsd };
}

export const nuevoConsentimiento = (revision: string, maximoUsd: number) => ({
  revision, maximoUsd, persona: 'usuario-local' as const, via: 'web' as const, fecha: new Date().toISOString(),
});

export function revisarConsentimiento(e: ExpedienteDeReelChat, revision?: string, importe?: number, etapa = e.presupuesto!.preparacion): void {
  if (revision !== undefined && revision !== etapa.revision) {
    throw new ErrorDePresupuestoReelChat('REVISION_OBSOLETA', e, 'Revisa el presupuesto vigente antes de autorizar.');
  }
  if (etapa.maximoUsd === undefined || importe === undefined || revision === undefined || importe !== etapa.maximoUsd) {
    throw new ErrorDePresupuestoReelChat('AUTORIZACION_INSUFICIENTE', e, 'Confirma el máximo mostrado de esta revisión.');
  }
}

export function marcarIncierto(e: ExpedienteDeReelChat, etapa: 'preparacion' | 'video'): void {
  e.presupuesto![etapa]!.estado = 'incierto';
  e.estado = 'bloqueado';
  e.bloqueo = {
    codigo: 'ENVIO_INCIERTO', mensaje: 'El envío puede haberse cobrado. Pendiente de conciliación.', reintentable: false,
    presupuesto: { etapa, motivo: 'incertidumbre', solicitadoUsd: e.presupuesto![etapa]!.reservadoUsd },
  };
}

export function claveDeVideo(e: ExpedienteDeReelChat): string {
  return huella(['happy-wan-chat', e.conversacionId, e.reelId, e.consentimientoVideo!.revision]);
}
