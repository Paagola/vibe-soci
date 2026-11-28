import type { z } from 'zod';
import type { ExpedienteDeReel } from '../dominio/reel/expediente.js';

export interface SesionDeExpedienteReel {
  leer(): Promise<ExpedienteDeReel>;
  guardar(expediente: ExpedienteDeReel): Promise<void>;
  gastoRegistradoUsd(): Promise<number>;
  registrar(evento: { tipo: string }): void;
}

export interface AlmacenExpedientesReel {
  leer(reelId: string): Promise<ExpedienteDeReel>;
  guardar(expediente: z.input<typeof ExpedienteDeReel>): Promise<void>;
  conExpediente<T>(reelId: string, ejecutar: (sesion: SesionDeExpedienteReel) => Promise<T>): Promise<T>;
}
