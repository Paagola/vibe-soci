import { z } from 'zod';
import { Sha256 } from './contratos/comun.js';
import { ErrorDeComanda } from './comanda.js';
import { huella } from './huella.js';

export const PropuestaDeReelChat = z.strictObject({
  revision: Sha256,
  idea: z.string().trim().min(1).max(400).optional(),
});

export const AutorizacionDeReelChat = z.strictObject({
  revision: Sha256,
  importeUsd: z.number().positive(),
});

export const ExpedienteDeReelChat = z.strictObject({
  conversacionId: z.string(),
  reelId: z.uuid(),
  referencia: z.strictObject({
    tipo: z.enum(['adjunto', 'enlace']),
    nombre: z.string(),
    archivo: z.string().regex(/^[a-z0-9][a-z0-9-]*\.mp4$/i),
    sha256: Sha256,
    permisoEnlace: z.strictObject({
      origen: z.url(),
      confirmadoEn: z.iso.datetime(),
    }).optional(),
  }),
  fotogramaSha256: Sha256,
  propuesta: z.strictObject({ idea: z.string(), duracionS: z.int(), revision: Sha256 }),
  estado: z.enum(['propuesta', 'por_autorizar', 'generando', 'entregado', 'bloqueado']),
  autorizacion: AutorizacionDeReelChat.optional(),
  importeAutorizadoUsd: z.number().positive().optional(),
  entrega: z.strictObject({ nombre: z.literal('reel.mp4'), sha256: Sha256 }).optional(),
  bloqueo: z.strictObject({ codigo: z.string(), mensaje: z.string(), reintentable: z.boolean() }).optional(),
});
export type ExpedienteDeReelChat = z.infer<typeof ExpedienteDeReelChat>;

export function revisionDePropuesta(reel: Pick<ExpedienteDeReelChat, 'reelId' | 'conversacionId' | 'referencia'>, idea: string, segundos: number): string {
  return huella(['propuesta-reel-chat', reel.conversacionId, reel.reelId, reel.referencia.sha256, idea, segundos]);
}

export function exigirRevisionDeReelChat(revision: string, vigente: string): void {
  if (revision !== vigente) throw new ErrorDeComanda('REVISION_OBSOLETA', 'La propuesta o el importe han cambiado. Consulta la versión vigente.');
}

export function vistaDeReelChat(e: ExpedienteDeReelChat) {
  return {
    reelId: e.reelId,
    estado: e.estado,
    referencia: { tipo: e.referencia.tipo, nombre: e.referencia.nombre },
    propuesta: e.propuesta,
    autorizacion: e.autorizacion,
    bloqueo: e.bloqueo,
    entrega: e.entrega && {
      nombre: e.entrega.nombre,
      url: `/api/chat/${encodeURIComponent(e.conversacionId)}/reel/entrega`,
    },
    simulado: true as const,
  };
}
