import { z } from 'zod';
import { Sha256 } from './contratos/comun.js';
import { ErrorDeComanda } from './comanda.js';
import { huella } from './huella.js';

export const ImporteReelChat = z.number().nonnegative().refine(usd =>
  Number.isSafeInteger(Math.round(usd * 1e9)) && Math.round(usd * 1e9) / 1e9 === usd,
);
const AutorizacionPreparacion = z.strictObject({ revision: Sha256, maximoUsd: ImporteReelChat });
const PresupuestoEtapa = z.strictObject({
  revision: Sha256, estimadoUsd: ImporteReelChat.optional(), maximoUsd: ImporteReelChat.optional(),
  reservadoUsd: ImporteReelChat, cargoUsd: ImporteReelChat.optional(),
  estado: z.enum(['cotizando', 'por_autorizar', 'reservado', 'en_curso', 'liquidado', 'liberado', 'incierto']),
  partidas: z.array(z.strictObject({ id: z.string(), concepto: z.string(), estimadoUsd: ImporteReelChat })),
});
export type PresupuestoEtapa = z.infer<typeof PresupuestoEtapa>;
const BloqueoPresupuesto = z.strictObject({
  etapa: z.enum(['preparacion', 'video']), motivo: z.enum(['saldo', 'tope', 'incertidumbre']),
  solicitadoUsd: ImporteReelChat.optional(), disponibleUsd: ImporteReelChat.optional(), topeUsd: ImporteReelChat.optional(),
});
const Consentimiento = AutorizacionPreparacion.extend({
  persona: z.literal('usuario-local'), via: z.literal('web'), fecha: z.iso.datetime(),
});

export const PropuestaDeReelChat = z.strictObject({
  revision: Sha256,
  idea: z.string().trim().min(1).max(400).optional(),
  autorizacionPreparacion: AutorizacionPreparacion.optional(),
});

export const AutorizacionDeReelChat = z.strictObject({
  revision: Sha256,
  importeUsd: z.number().positive(),
});

const RestriccionDeEscena = z.string().trim().min(1).max(1000);
export const MaterialDeGuia3D = z.strictObject({
  escena: z.string().trim().min(1).max(160),
  restricciones: z.strictObject({
    camara: RestriccionDeEscena, posicion: RestriccionDeEscena,
    continuidad: RestriccionDeEscena, objetos: RestriccionDeEscena,
  }),
  fotogramas: z.array(z.strictObject({ ruta: z.string().min(1), etiqueta: z.string().min(1), sha256: Sha256 })).min(1).max(3),
});
export type MaterialDeGuia3D = z.infer<typeof MaterialDeGuia3D>;

const Guia3DDeReelChat = z.discriminatedUnion('estado', [
  MaterialDeGuia3D.extend({
    estado: z.literal('vigente'), revision: Sha256, revisionPropuesta: Sha256, revisionVideo: Sha256.optional(),
  }),
  z.strictObject({ estado: z.enum(['ausente', 'fallida', 'obsoleta']), motivo: z.string() }),
]);

export const GuiaLocalDeReelChat = z.strictObject({
  local: z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  revision: Sha256,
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
  piloto: z.literal('happy-wan').optional(),
  identidadPiloto: Sha256.optional(),
  guia3D: Guia3DDeReelChat.optional(),
  guiaLocal: GuiaLocalDeReelChat.optional(),
  automatica: z.literal(true).optional(),
  propuesta: z.strictObject({ idea: z.string(), duracionS: z.int(), revision: Sha256 }),
  estado: z.enum(['propuesta', 'por_autorizar', 'generando', 'entregado', 'bloqueado']),
  autorizacion: AutorizacionDeReelChat.optional(),
  importeAutorizadoUsd: z.number().positive().optional(),
  presupuesto: z.strictObject({ preparacion: PresupuestoEtapa, video: PresupuestoEtapa.optional() }).optional(),
  consentimientoPreparacion: Consentimiento.optional(),
  consentimientoVideo: Consentimiento.optional(),
  trabajoVideo: z.strictObject({ requestId: z.string(), urlEstado: z.string() }).optional(),
  entrega: z.strictObject({ nombre: z.literal('reel.mp4'), sha256: Sha256 }).optional(),
  bloqueo: z.strictObject({
    codigo: z.string(), mensaje: z.string(), reintentable: z.boolean(), presupuesto: BloqueoPresupuesto.optional(),
  }).optional(),
});
export type ExpedienteDeReelChat = z.infer<typeof ExpedienteDeReelChat>;

export class ErrorDePresupuestoReelChat extends Error {
  constructor(
    readonly codigo: 'REVISION_OBSOLETA' | 'AUTORIZACION_INSUFICIENTE' | 'TOPE_INSUFICIENTE' | 'SALDO_INSUFICIENTE' | 'ENVIO_INCIERTO' | 'GUIA_3D_NO_DISPONIBLE' | 'GUIA_3D_OBSOLETA' | 'HISTORIAL_NO_CONCILIADO',
    readonly reel: ExpedienteDeReelChat,
    mensaje: string,
  ) { super(mensaje); }
}

export function revisionDePropuesta(reel: Pick<ExpedienteDeReelChat, 'reelId' | 'conversacionId' | 'referencia' | 'guiaLocal'>, idea: string, segundos: number): string {
  return huella(['propuesta-reel-chat', reel.conversacionId, reel.reelId, reel.referencia.sha256, idea, segundos, ...(reel.guiaLocal ? [reel.guiaLocal] : [])]);
}

export function exigirRevisionDeReelChat(revision: string, vigente: string): void {
  if (revision !== vigente) throw new ErrorDeComanda('REVISION_OBSOLETA', 'La propuesta o el importe han cambiado. Consulta la versión vigente.');
}

export function vistaDeReelChat(e: ExpedienteDeReelChat) {
  const incierto = e.presupuesto?.preparacion.estado === 'incierto' || e.presupuesto?.video?.estado === 'incierto';
  const sinIntento = e.presupuesto?.preparacion.estado === 'reservado' || e.presupuesto?.video?.estado === 'reservado'
    || Boolean(e.consentimientoPreparacion && !e.presupuesto?.video && (e.presupuesto?.preparacion.estado === 'liquidado'
      || (e.consentimientoPreparacion.maximoUsd === 0 && e.presupuesto?.preparacion.estado === 'en_curso')))
    || Boolean(e.consentimientoVideo && e.presupuesto?.video?.estado === 'por_autorizar');
  const activo = e.estado !== 'entregado' && (!e.bloqueo || e.bloqueo.reintentable);
  const guia = e.guia3D;
  return {
    reelId: e.reelId,
    estado: e.estado,
    referencia: { tipo: e.referencia.tipo, nombre: e.referencia.nombre },
    propuesta: e.propuesta,
    autorizacion: e.autorizacion,
    bloqueo: e.bloqueo,
    presupuesto: e.presupuesto,
    reanudacion: e.presupuesto && (incierto
      ? { permitida: false, motivo: 'requiere_conciliacion' as const }
      : { permitida: activo && (sinIntento || Boolean(e.trabajoVideo)),
        ...(activo && (e.trabajoVideo ? { motivo: 'ya_enviado' as const } : sinIntento ? { motivo: 'sin_intento' as const } : {})) }),
    entrega: e.entrega && {
      nombre: e.entrega.nombre,
      url: `/api/chat/${encodeURIComponent(e.conversacionId)}/reel/entrega`,
    },
    piloto: e.piloto,
    local: e.guiaLocal?.local,
    ...(e.automatica && { automatica: true }),
    guia3D: guia?.estado === 'vigente'
      ? { estado: guia.estado, revisionPropuesta: guia.revisionPropuesta, revisionVideo: guia.revisionVideo,
          restricciones: guia.restricciones, referencias: guia.fotogramas.map(({ etiqueta, sha256 }) => ({ etiqueta, sha256 })) }
      : guia,
    simulado: e.piloto === undefined,
  };
}
