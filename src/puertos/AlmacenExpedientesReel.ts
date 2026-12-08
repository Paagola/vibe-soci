import type { z } from 'zod';
import type { LlamadaDeModeloRegistrada } from '../dominio/reel/entrega.js';
import type { ExpedienteDeReel } from '../dominio/reel/expediente.js';
import type { ReservaDeBitacora } from '../aplicacion/reel/presupuestoDeModelos.js';

/** Otra sesión de escritura tiene el expediente (un solo escritor). Detectable por tipo o por `codigo`. */
export class ExpedienteOcupado extends Error {
  readonly codigo = 'TRABAJO_EN_CURSO' as const;
  /** `ayuda` (opcional): qué archivo retirar y qué comprobar antes, cuando no se puede saber con seguridad si el cerrojo es de un proceso vivo. */
  constructor(readonly reelId: string, ayuda?: string) {
    super(`El expediente de ${reelId} tiene una sesión de escritura abierta.${ayuda ? ` ${ayuda}` : ''}`);
    this.name = 'ExpedienteOcupado';
  }
}

export interface SesionDeExpedienteReel {
  leer(): Promise<ExpedienteDeReel>;
  guardar(expediente: ExpedienteDeReel): Promise<void>;
  gastoRegistradoUsd(): Promise<number>;
  /** Importe comprometido por intentos sin liquidar. Reduce el presupuesto hasta conocer el cargo. */
  reservasDeModeloUsd?(): Promise<number>;
  /** Todas las reservas de gasto de la bitácora con su estado (abierta o liquidada, y quién la resolvió si fue una persona). */
  reservasDeModelo?(): Promise<ReservaDeBitacora[]>;
  /** Llamadas a modelos (`llamada_modelo`) anotadas en la bitácora, con agente, encargo, modelo y cargo: suman `gastoRegistradoUsd`. */
  llamadasDeModelo(): Promise<LlamadaDeModeloRegistrada[]>;
  registrar(evento: { tipo: string }): void;
}

export interface AlmacenExpedientesReel {
  leer(reelId: string): Promise<ExpedienteDeReel>;
  eventosDePlanificacion?(reelId: string): Promise<unknown[]>;
  guardar(expediente: z.input<typeof ExpedienteDeReel>): Promise<void>;
  conExpediente<T>(reelId: string, ejecutar: (sesion: SesionDeExpedienteReel) => Promise<T>): Promise<T>;
}
