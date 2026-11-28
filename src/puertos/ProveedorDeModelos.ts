import type { ZodType } from 'zod';
import type { AgentResult, AgentTask } from '../dominio/reel/contratos/agentes.js';

export type PrivacidadDeModelo = 'sintetico' | 'anonimizado' | 'real_cliente';

export interface MedioDeModelo {
  mimeType: string;
  data: string;
}

export interface RevisionDeModelo {
  error: string;
  codigo?: CodigoDeFalloDeModelo;
  artefacto?: unknown;
  referencias: AgentResult['artifactRefs'];
  evidencias: AgentResult['evidence'];
  problema?: AgentResult['issues'][number];
}

export interface ContextoDeModelo {
  privacidad: PrivacidadDeModelo;
  datos: unknown;
  medios?: readonly MedioDeModelo[];
  revision?: RevisionDeModelo;
  fechaTarifa?: Date;
  /** Reserva la solicitud medida y devuelve la fecha de la tarifa aprobada. */
  reservarGeneracion?: (entrada: number, salida: number) => Promise<Date>;
}

export type ResultadoDeModelo<T> = AgentResult & { salida: T };

export interface ProveedorDeModelos {
  ejecutar<T>(tarea: AgentTask, contexto: ContextoDeModelo, esquema: ZodType<T>): Promise<ResultadoDeModelo<T>>;
}

/** Rechazo previo al envío de generateContent. */
export class GeneracionNoAutorizada extends Error {}

export type CodigoDeFalloDeModelo = 'max_tokens' | 'timeout' | 'formato' | 'validacion' | 'proveedor';

export class FalloDeModelo extends Error {
  constructor(mensaje: string, readonly detalles?: {
    uso?: AgentResult['usage'];
    artefacto?: unknown;
    incierto?: boolean;
    durationMs?: number;
  }, readonly codigo: CodigoDeFalloDeModelo = 'proveedor', causa?: unknown) {
    super(mensaje, { cause: causa });
    this.name = 'FalloDeModelo';
  }
}
