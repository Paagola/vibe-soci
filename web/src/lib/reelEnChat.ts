export interface AutorizacionReelChat {
  revision: string;
  importeUsd: number;
}

export interface AutorizacionPreparacion {
  revision: string;
  maximoUsd: number;
}

export interface PresupuestoEtapa {
  revision: string;
  estimadoUsd?: number;
  maximoUsd?: number;
  reservadoUsd: number;
  cargoUsd?: number;
  estado: 'cotizando' | 'por_autorizar' | 'reservado' | 'en_curso' | 'liquidado' | 'liberado' | 'incierto';
  partidas: Array<{ id: string; concepto: string; estimadoUsd: number }>;
}

export interface BloqueoPresupuesto {
  etapa: 'preparacion' | 'video';
  motivo: 'saldo' | 'tope' | 'incertidumbre';
  solicitadoUsd?: number;
  disponibleUsd?: number;
  topeUsd?: number;
}

export interface ReelChat {
  reelId: string;
  estado: 'propuesta' | 'por_autorizar' | 'generando' | 'entregado' | 'bloqueado';
  referencia: { tipo: 'adjunto' | 'enlace'; nombre: string };
  propuesta: { idea: string; duracionS: number; revision: string };
  autorizacion?: AutorizacionReelChat;
  entrega?: { url: string; nombre: string };
  presupuesto?: { preparacion?: PresupuestoEtapa; video?: PresupuestoEtapa };
  reanudacion?: { permitida: boolean; motivo?: 'ya_enviado' | 'sin_intento' | 'requiere_conciliacion' };
  bloqueo?: { codigo: string; mensaje: string; reintentable: boolean; presupuesto?: BloqueoPresupuesto };
  simulado: true;
}

export class ReelChatError extends Error {
  constructor(
    readonly status: number, readonly code: string | undefined, message: string, readonly reel?: ReelChat | null,
  ) {
    super(message);
  }
}

async function pedir(id: string, accion: string, init?: RequestInit): Promise<ReelChat | null> {
  const respuesta = await fetch(`/api/chat/${encodeURIComponent(id)}/reel${accion}`, init);
  const cuerpo = await respuesta.json().catch(() => undefined);
  const reel: ReelChat | null | undefined = cuerpo?.reel === null || cuerpo?.reel?.simulado === true ? cuerpo.reel : undefined;
  if (!respuesta.ok) {
    throw new ReelChatError(respuesta.status, cuerpo?.error?.code, cuerpo?.error?.message ?? `Error ${respuesta.status}`, reel);
  }
  if (reel !== undefined) return reel;
  throw new Error('El estudio no pudo leer el estado del reel.');
}

function json(body: object): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

const enlaceDeBruma = 'https://referencias.society.test/bruma.mp4';

export function requierePermisoDeReferencia(url: string): boolean {
  const enlace = url.trim();
  return enlace !== '' && enlace !== enlaceDeBruma;
}

export function maximoAutorizable(etapa?: PresupuestoEtapa): AutorizacionPreparacion | undefined {
  const maximo = etapa?.maximoUsd;
  if (etapa?.estado !== 'por_autorizar' || !etapa.revision || maximo === undefined || !Number.isFinite(maximo) || maximo < 0) return;
  return { revision: etapa.revision, maximoUsd: maximo };
}

export function envioIncierto(reel?: ReelChat | null): boolean {
  return reel?.presupuesto?.preparacion?.estado === 'incierto'
    || reel?.presupuesto?.video?.estado === 'incierto'
    || reel?.bloqueo?.presupuesto?.motivo === 'incertidumbre'
    || reel?.reanudacion?.motivo === 'requiere_conciliacion';
}

function esExpedienteAnterior(reel: ReelChat): boolean {
  return reel.presupuesto === undefined && reel.reanudacion === undefined && reel.bloqueo?.presupuesto === undefined;
}

export function permiteAprobarIdea(reel?: ReelChat | null): boolean {
  return reel?.estado === 'propuesta' && !reel.bloqueo?.presupuesto && !envioIncierto(reel) && !permiteReanudar(reel)
    && (esExpedienteAnterior(reel) || maximoAutorizable(reel.presupuesto?.preparacion) !== undefined);
}

export function permiteReanudar(reel?: ReelChat | null, vistaRecuperada = false): boolean {
  if (!reel || reel.estado === 'entregado' || envioIncierto(reel)) return false;
  if (!esExpedienteAnterior(reel)) return reel.reanudacion?.permitida === true;
  return (reel.estado === 'generando' && vistaRecuperada)
    || (reel.estado === 'bloqueado' && Boolean(reel.autorizacion && reel.bloqueo?.reintentable));
}

export function autorizacionDeVideo(reel?: ReelChat | null): AutorizacionReelChat | undefined {
  if (reel?.estado !== 'por_autorizar' || reel.bloqueo?.presupuesto || envioIncierto(reel) || permiteReanudar(reel)) return;
  if (reel.presupuesto) {
    const vigente = maximoAutorizable(reel.presupuesto.video);
    if (vigente && vigente.maximoUsd > 0) return { revision: vigente.revision, importeUsd: vigente.maximoUsd };
    return;
  }
  if (!esExpedienteAnterior(reel)) return;
  const anterior = reel.autorizacion;
  if (anterior?.revision && Number.isFinite(anterior.importeUsd) && anterior.importeUsd > 0) return anterior;
}

export const reelEnChat = {
  leer: (id: string, signal?: AbortSignal) => pedir(id, '', { signal, cache: 'no-store' }),
  referencia: (id: string, origen: string | File, permisoUso = false) => pedir(id, '/referencia?presupuesto=etapas', typeof origen === 'string'
    ? json(permisoUso && requierePermisoDeReferencia(origen) ? { url: origen, permisoUso: true } : { url: origen })
    : {
        method: 'POST',
        headers: { 'Content-Type': 'video/mp4', 'X-Nombre-Archivo': encodeURIComponent(origen.name) },
        body: origen,
      }),
  propuesta: (id: string, revision: string, idea?: string, autorizacionPreparacion?: AutorizacionPreparacion) =>
    pedir(id, '/propuesta', json({ revision, idea, autorizacionPreparacion })),
  autorizar: (id: string, autorizacion: AutorizacionReelChat) => pedir(id, '/autorizar', json(autorizacion)),
  reanudar: (id: string) => pedir(id, '/reanudar', { method: 'POST' }),
};
