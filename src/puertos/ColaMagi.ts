export interface TurnoMagi {
  cuentaId: string;
  reelId: string;
  clave: string;
}

export interface ColaMagi {
  /** Reserva el único turno de la cuenta o recupera el turno de esta misma generación. */
  reservar(turno: TurnoMagi): Promise<boolean>;
  /** Solo el propietario puede liberar el turno, una vez confirmado y guardado el estado terminal. */
  liberar(turno: TurnoMagi): Promise<void>;
}
