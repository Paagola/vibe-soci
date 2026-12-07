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
});
const LiquidacionDeModelo = z.object({ tipo: z.literal('llamada_modelo'), reservaId: z.string() });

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
