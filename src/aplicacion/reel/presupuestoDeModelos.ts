import { GeneracionNoAutorizada, type CodigoDeFalloDeModelo } from '../../puertos/ProveedorDeModelos.js';
import type { AgentResult, AgentTask } from '../../dominio/reel/contratos/agentes.js';

type Identidad = { taskId: string; reelId: string; agente: AgentTask['agentRole'] };

export type EventoDeModelo = Identidad & (
  | { tipo: 'modo_economico'; modelo: string; motivo: string; restanteUsd: number }
  | { tipo: 'llamada_modelo'; modelo: string; intento: number; estimadoUsd: number; cargoUsd: number;
      uso?: AgentResult['usage'];
      medios?: { imagenes: number; segundosVideo?: number }; esperado?: { entrada?: number; salida?: number }; durationMs?: number; estado?: AgentResult['status']; error?: string; codigo?: CodigoDeFalloDeModelo }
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
