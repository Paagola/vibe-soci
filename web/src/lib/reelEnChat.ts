import { aBase64 } from './api.js';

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

export interface Guia3DReel {
  estado: 'preparando' | 'vigente' | 'ausente' | 'fallida' | 'obsoleta';
  revisionPropuesta?: string;
  revisionVideo?: string;
  motivo?: string;
  referencias?: Array<{ etiqueta: string; sha256: string }>;
  restricciones?: { camara: string; posicion: string; continuidad: string; objetos: string };
}

export interface ReelChat {
  reelId: string;
  local?: string;
  estado: 'propuesta' | 'por_autorizar' | 'generando' | 'entregado' | 'bloqueado';
  referencia: { tipo: 'adjunto' | 'enlace'; nombre: string };
  propuesta: { idea: string; duracionS: number; revision: string };
  autorizacion?: AutorizacionReelChat;
  entrega?: { url: string; nombre: string };
  presupuesto?: { preparacion?: PresupuestoEtapa; video?: PresupuestoEtapa };
  reanudacion?: { permitida: boolean; motivo?: 'ya_enviado' | 'sin_intento' | 'requiere_conciliacion' };
  bloqueo?: { codigo: string; mensaje: string; reintentable: boolean; presupuesto?: BloqueoPresupuesto };
  simulado: boolean;
  piloto?: 'happy-wan';
  automatica?: boolean;
  guia3D?: Guia3DReel;
}

export class ReelChatError extends Error {
  constructor(
    readonly status: number, readonly code: string | undefined, message: string, readonly reel?: ReelChat | null,
  ) {
    super(message);
  }
}

interface VistaReelChat {
  reel: ReelChat | null;
  happyWanHttp: boolean;
  guiaAutomatica?: true;
  motivoHappyWan?: string;
}

async function pedirVista(id: string, accion: string, init?: RequestInit): Promise<VistaReelChat> {
  const respuesta = await fetch(`/api/chat/${encodeURIComponent(id)}/reel${accion}`, init);
  const cuerpo = await respuesta.json().catch(() => undefined);
  const datos = cuerpo?.reel;
  const reel: ReelChat | null | undefined = datos === null || datos?.simulado === true
    || (datos?.simulado === false && datos?.piloto === 'happy-wan') ? datos : undefined;
  if (!respuesta.ok) {
    throw new ReelChatError(respuesta.status, cuerpo?.error?.code, cuerpo?.error?.message ?? `Error ${respuesta.status}`, reel);
  }
  if (reel !== undefined) {
    const motivoHappyWan = cuerpo.capacidades?.motivoHappyWan;
    return {
      reel, happyWanHttp: cuerpo.capacidades?.happyWanHttp === true,
      ...(cuerpo.capacidades?.guiaAutomatica === true && { guiaAutomatica: true }),
      ...(typeof motivoHappyWan === 'string' && { motivoHappyWan }),
    };
  }
  throw new Error('El estudio no pudo leer el estado del reel.');
}

async function pedir(id: string, accion: string, init?: RequestInit): Promise<ReelChat | null> {
  return (await pedirVista(id, accion, init)).reel;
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
  return reel.simulado && reel.presupuesto === undefined && reel.reanudacion === undefined && reel.bloqueo?.presupuesto === undefined;
}

export function requiereGuia3D(reel: ReelChat): boolean {
  return !reel.simulado && reel.piloto === 'happy-wan';
}

export function guia3DVigente(reel: ReelChat, etapa: 'propuesta' | 'video'): boolean {
  const guia = reel.guia3D;
  if (guia?.estado !== 'vigente' || !guia.revisionPropuesta || guia.revisionPropuesta !== reel.propuesta.revision) return false;
  return etapa === 'propuesta' || Boolean(guia.revisionVideo && guia.revisionVideo === reel.presupuesto?.video?.revision);
}

export function permiteAprobarIdea(reel?: ReelChat | null): boolean {
  return reel?.estado === 'propuesta' && (!requiereGuia3D(reel) || reel.automatica || guia3DVigente(reel, 'propuesta'))
    && !reel.bloqueo?.presupuesto && !envioIncierto(reel) && !permiteReanudar(reel)
    && (esExpedienteAnterior(reel) || maximoAutorizable(reel.presupuesto?.preparacion) !== undefined);
}

export function permiteReanudar(reel?: ReelChat | null, vistaRecuperada = false): boolean {
  if (!reel || reel.estado === 'entregado' || envioIncierto(reel)) return false;
  if (!esExpedienteAnterior(reel)) {
    return reel.reanudacion?.permitida === true && (!requiereGuia3D(reel)
      || reel.reanudacion.motivo === 'ya_enviado'
      || (reel.automatica && !reel.presupuesto?.video)
      || guia3DVigente(reel, reel.presupuesto?.video ? 'video' : 'propuesta'));
  }
  return (reel.estado === 'generando' && vistaRecuperada)
    || (reel.estado === 'bloqueado' && Boolean(reel.autorizacion && reel.bloqueo?.reintentable));
}

export function autorizacionDeVideo(reel?: ReelChat | null): AutorizacionReelChat | undefined {
  if (reel?.estado !== 'por_autorizar' || reel.bloqueo?.presupuesto || envioIncierto(reel) || permiteReanudar(reel)) return;
  if (reel.presupuesto) {
    if (requiereGuia3D(reel) && !guia3DVigente(reel, 'video')) return;
    if (reel.automatica && reel.guia3D?.referencias?.length !== 3) return;
    const vigente = maximoAutorizable(reel.presupuesto.video);
    if (vigente && vigente.maximoUsd > 0) return { revision: vigente.revision, importeUsd: vigente.maximoUsd };
    return;
  }
  if (!esExpedienteAnterior(reel)) return;
  const anterior = reel.autorizacion;
  if (anterior?.revision && Number.isFinite(anterior.importeUsd) && anterior.importeUsd > 0) return anterior;
}

type GuiaDelLocal = { local: string; revision: string };
export type ModoGuiaReel = 'automatica' | 'manual';

async function pngDeGuia(datos: FormData, indice: number): Promise<string> {
  const png = datos.get(`guia-png-${indice}`);
  if (!(png instanceof File) || !png.size || png.size > 3 * 1024 * 1024) {
    throw new ReelChatError(422, 'FOTOGRAMA_INVALIDO', 'Adjunta los tres PNG de la guía. Cada uno admite hasta 3 MiB.');
  }
  try {
    return (await aBase64(png)).split(',')[1]!;
  } catch {
    throw new ReelChatError(422, 'FOTOGRAMA_INVALIDO', 'No se pudo leer uno de los fotogramas.');
  }
}

export const reelEnChat = {
  async guardarGuiaAutomatica(id: string, datos: FormData, signal?: AbortSignal): Promise<GuiaDelLocal> {
    const local = String(datos.get('guia-local') ?? '').trim();
    if (!local || !datos.has('guia-permiso')) {
      throw new ReelChatError(422, 'MATERIAL_INCOMPLETO', 'Elige el local y confirma el permiso para enviar el material.');
    }
    const fotos = datos.getAll('guia-fotos');
    const fotosValidas = fotos.filter((foto): foto is File => foto instanceof File && foto.size > 0
      && foto.size <= 3 * 1024 * 1024 && ['image/jpeg', 'image/png'].includes(foto.type));
    if (fotos.length < 1 || fotos.length > 3 || fotosValidas.length !== fotos.length) {
      throw new ReelChatError(422, 'FOTOS_INVALIDAS', 'Elige de una a tres fotos JPG o PNG de hasta 3 MiB cada una.');
    }
    const base64 = await Promise.all(fotosValidas.map(async foto => {
      try {
        return (await aBase64(foto)).split(',')[1]!;
      } catch {
        throw new ReelChatError(422, 'FOTOS_INVALIDAS', 'No se pudo leer una de las fotos del local.');
      }
    }));
    const respuesta = await fetch(`/api/chat/${encodeURIComponent(id)}/reel/guia-automatica`, {
      ...json({ local, permisoUso: true, fotos: base64 }), signal,
    });
    const salida = await respuesta.json().catch(() => undefined);
    const guia = salida?.guia;
    if (!respuesta.ok || typeof guia?.local !== 'string' || !guia.local || typeof guia.revision !== 'string' || !guia.revision) {
      throw new ReelChatError(respuesta.status, salida?.error?.code, salida?.error?.message
        ?? 'No se pudo registrar el material para preparar los encuadres.');
    }
    return guia;
  },
  async guardarGuiaLocal(id: string, datos: FormData): Promise<GuiaDelLocal> {
    const campo = (nombre: string) => String(datos.get(`guia-${nombre}`) ?? '').trim();
    const restricciones = Object.fromEntries(['camara', 'posicion', 'continuidad', 'objetos'].map(nombre => [nombre, campo(nombre)]));
    const respuesta = await fetch(`/api/chat/${encodeURIComponent(id)}/reel/guia-local`, json({
      local: campo('local'), idea: campo('idea'), restricciones, permisoUso: datos.has('guia-permiso'),
      png: await Promise.all([0, 1, 2].map(indice => pngDeGuia(datos, indice))),
    }));
    const salida = await respuesta.json().catch(() => undefined);
    if (!respuesta.ok || !salida?.guia) throw new ReelChatError(respuesta.status, salida?.error?.code, salida?.error?.message ?? 'No se pudo guardar la guía del local.');
    return salida.guia;
  },
  leer: (id: string, signal?: AbortSignal) => pedir(id, '', { signal, cache: 'no-store' }),
  leerVista: (id: string, signal?: AbortSignal) => pedirVista(id, '', { signal, cache: 'no-store' }),
  referencia: (id: string, origen: string | File, permisoUso = false, happyWan = false, guia?: GuiaDelLocal, modoGuia?: ModoGuiaReel) => pedir(
    id, `/referencia?presupuesto=etapas${happyWan ? '&piloto=happy-wan' : ''}${guia ? '&' + new URLSearchParams({
      local: guia.local, guia: guia.revision, ...(modoGuia === 'automatica' && { modoGuia }),
    }) : ''}`, typeof origen === 'string'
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
