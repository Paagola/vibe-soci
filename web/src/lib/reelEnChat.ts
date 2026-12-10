export interface AutorizacionReelChat {
  revision: string;
  importeUsd: number;
}

export interface ReelChat {
  reelId: string;
  estado: 'propuesta' | 'por_autorizar' | 'generando' | 'entregado' | 'bloqueado';
  referencia: { tipo: 'adjunto' | 'enlace'; nombre: string };
  propuesta: { idea: string; duracionS: number; revision: string };
  autorizacion?: AutorizacionReelChat;
  entrega?: { url: string; nombre: string };
  bloqueo?: { codigo: string; mensaje: string; reintentable: boolean };
  simulado: true;
}

export class ReelChatError extends Error {
  constructor(readonly status: number, readonly code: string | undefined, message: string) {
    super(message);
  }
}

async function pedir(id: string, accion: string, init?: RequestInit): Promise<ReelChat | null> {
  const respuesta = await fetch(`/api/chat/${encodeURIComponent(id)}/reel${accion}`, init);
  const cuerpo = await respuesta.json().catch(() => undefined);
  if (!respuesta.ok) {
    throw new ReelChatError(respuesta.status, cuerpo?.error?.code, cuerpo?.error?.message ?? `Error ${respuesta.status}`);
  }
  if (cuerpo?.reel === null || cuerpo?.reel?.simulado === true) return cuerpo.reel;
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

export const reelEnChat = {
  leer: (id: string, signal?: AbortSignal) => pedir(id, '', { signal, cache: 'no-store' }),
  referencia: (id: string, origen: string | File, permisoUso = false) => pedir(id, '/referencia', typeof origen === 'string'
    ? json(permisoUso && requierePermisoDeReferencia(origen) ? { url: origen, permisoUso: true } : { url: origen })
    : {
        method: 'POST',
        headers: { 'Content-Type': 'video/mp4', 'X-Nombre-Archivo': encodeURIComponent(origen.name) },
        body: origen,
      }),
  propuesta: (id: string, revision: string, idea?: string) => pedir(id, '/propuesta', json({ revision, idea })),
  autorizar: (id: string, autorizacion: AutorizacionReelChat) => pedir(id, '/autorizar', json(autorizacion)),
  reanudar: (id: string) => pedir(id, '/reanudar', { method: 'POST' }),
};
