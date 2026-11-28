import type { ZodType } from 'zod';
import type { AgentResult, AgentTask } from '../dominio/reel/contratos/agentes.js';

export type PrivacidadDeModelo = 'sintetico' | 'anonimizado' | 'real_cliente';

export interface MedioDeModelo {
  mimeType: string;
  data: string;
}

export interface RevisionDeModelo {
  error: string;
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
}

export type ResultadoDeModelo<T> = AgentResult & { salida: T };

export interface ProveedorDeModelos {
  ejecutar<T>(tarea: AgentTask, contexto: ContextoDeModelo, esquema: ZodType<T>): Promise<ResultadoDeModelo<T>>;
}

export class FalloDeModelo extends Error {
  constructor(mensaje: string, readonly detalles?: {
    uso?: AgentResult['usage'];
    artefacto?: unknown;
    incierto?: boolean;
    durationMs?: number;
  }) {
    super(mensaje);
    this.name = 'FalloDeModelo';
  }
}
