import { z } from 'zod';
import { GeneracionNoAutorizada, type CodigoDeFalloDeModelo } from '../../puertos/ProveedorDeModelos.js';
import type { AgentResult, AgentTask } from '../../dominio/reel/contratos/agentes.js';

type Identidad = { taskId: string; reelId: string; agente: AgentTask['agentRole'] };

const Numero = z.number().nonnegative();
const DatosDeCotizacion = z.object({
  estimadoUsd: Numero,
  medios: z.object({ imagenes: Numero, segundosVideo: Numero.optional() }).optional(),
  esperado: z.object({ entrada: Numero.optional(), salida: Numero.optional() }).optional(),
});
const ReservaDeModelo = DatosDeCotizacion.extend({
  tipo: z.literal('reserva_modelo'), reservaId: z.string(), taskId: z.string(),
  agente: z.string().optional(), modelo: z.string().optional(), intento: Numero.optional(), fecha: z.string().optional(),
});
const LiquidacionDeModelo = z.object({
  tipo: z.literal('llamada_modelo'), reservaId: z.string(), cargoUsd: Numero.optional(), fecha: z.string().optional(),
  /** Presente cuando una persona resolvió la reserva (`resolver_reserva`). */
  conciliacion: z.object({
    resultado: z.enum(['cobrada', 'no_cobrada']), persona: z.string(), via: z.string(), fecha: z.string(), importeUsd: Numero,
  }).optional(),
});
export type ReservaDeModeloAbierta = z.infer<typeof ReservaDeModelo>;

/** Una reserva de gasto de la bitácora y su estado: abierta (sin cargo conocido) o liquidada (con cargo, por el proveedor o por una persona). */
export interface ReservaDeBitacora {
  reservaId: string; taskId: string; estimadoUsd: number; fecha?: string;
  estado: 'abierta' | 'liquidada';
  /** Solo liquidadas: lo cargado. */
  cargoUsd?: number;
  /** Solo las resueltas por una persona: quién, cuándo, cómo y por cuánto. */
  decision?: { resultado: 'cobrada' | 'no_cobrada'; persona: string; via: string; fecha: string; importeUsd: number };
}

export function reservasDeLaBitacora(eventos: readonly unknown[]): ReservaDeBitacora[] {
  const reservas = new Map<string, ReservaDeBitacora>();
  for (const evento of eventos) {
    if (typeof evento !== 'object' || evento === null || !('tipo' in evento)) continue;
    if (evento.tipo === 'reserva_modelo') {
      const r = ReservaDeModelo.parse(evento);
      reservas.set(r.reservaId, { reservaId: r.reservaId, taskId: r.taskId, estimadoUsd: r.estimadoUsd, ...(r.fecha ? { fecha: r.fecha } : {}), estado: 'abierta' });
    } else if (evento.tipo === 'llamada_modelo' && 'reservaId' in evento) {
      const l = LiquidacionDeModelo.parse(evento);
      const previa = reservas.get(l.reservaId);
      if (previa) reservas.set(l.reservaId, { ...previa, estado: 'liquidada', cargoUsd: l.cargoUsd ?? 0, ...(l.conciliacion ? { decision: l.conciliacion } : {}) });
    }
  }
  return [...reservas.values()];
}

export function reservasAbiertasDeModelo(eventos: readonly unknown[]): z.infer<typeof ReservaDeModelo>[] {
  const pendientes = new Map<string, z.infer<typeof ReservaDeModelo>>();
  for (const evento of eventos) {
    if (typeof evento !== 'object' || evento === null || !('tipo' in evento)) continue;
    if (evento.tipo === 'reserva_modelo') {
      const reserva = ReservaDeModelo.parse(evento);
      pendientes.set(reserva.reservaId, reserva);
    } else if (evento.tipo === 'llamada_modelo' && 'reservaId' in evento) {
      pendientes.delete(LiquidacionDeModelo.parse(evento).reservaId);
    }
  }
  return [...pendientes.values()];
}

type IntentoCotizado = z.infer<typeof DatosDeCotizacion> & { modelo: string; intento: number };

export type EventoDeModelo = Identidad & (
  | { tipo: 'modo_economico'; modelo: string; motivo: string; restanteUsd: number }
  | (IntentoCotizado & { tipo: 'reserva_modelo'; reservaId: string })
  | (IntentoCotizado & { tipo: 'llamada_modelo'; reservaId?: string; cargoUsd: number; uso?: AgentResult['usage'];
      durationMs?: number; estado?: AgentResult['status']; error?: string; codigo?: CodigoDeFalloDeModelo })
  | { tipo: 'escalado_argon_pendiente'; modelo: string; estimadoUsd: number; problema: AgentResult['issues'][number] }
);

export class PresupuestoDeModeloInsuficiente extends GeneracionNoAutorizada {
  constructor(readonly estimadoUsd: number, readonly restanteUsd: number) {
    super(`El modelo requiere USD ${estimadoUsd} y quedan USD ${restanteUsd} para el encargo.`);
    this.name = 'PresupuestoDeModeloInsuficiente';
  }
}

// Las tarifas por token tienen resolución de nanodólares.
const NANOS_POR_USD = 1_000_000_000;
const aNanos = (usd: number) => Math.round(usd * NANOS_POR_USD);
export const redondearUsd = (usd: number) => aNanos(usd) / NANOS_POR_USD;

export class PresupuestoDeModelos {
  private reservado = 0;
  private gastado: number;
  private readonly tope: number;

  constructor(
    topeUsd: number,
    gastadoUsd = 0,
    readonly registrar: (evento: EventoDeModelo) => void = () => {},
  ) {
    this.tope = aNanos(topeUsd);
    this.gastado = aNanos(gastadoUsd);
  }

  get restanteUsd(): number {
    return Math.max(0, this.tope - this.gastado - this.reservado) / NANOS_POR_USD;
  }

  reservar(estimadoUsd: number, topeTarea: number): (cargoUsd: number) => void {
    const estimado = aNanos(estimadoUsd);
    const disponible = Math.max(0, Math.min(this.tope - this.gastado - this.reservado, aNanos(topeTarea)));
    if (estimado > disponible) throw new PresupuestoDeModeloInsuficiente(estimadoUsd, disponible / NANOS_POR_USD);
    this.reservado += estimado;
    return cargoUsd => {
      this.reservado -= estimado;
      this.gastado += aNanos(cargoUsd);
    };
  }
}
