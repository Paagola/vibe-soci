import { z } from 'zod';
import { AgentResult, AgentTask, DecisionDelDirector, ReferenciaDeSkill } from './contratos/agentes.js';
import { Sha256 } from './contratos/comun.js';

export const ReelId = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/);
const PeticionAlProductor = DecisionDelDirector.shape.peticionesAlProductor.element;
export type PeticionAlProductor = z.infer<typeof PeticionAlProductor>;

export function peticionDeGasto(tarea: AgentTask, estimadoUsd: number): PeticionAlProductor {
  return { tipo: 'gasto', taskId: tarea.taskId, objetivo: tarea.objective, estimadoUsd };
}

const RegistroEncargo = z.object({
  tarea: AgentTask,
  ronda: z.string(),
  skills: z.array(ReferenciaDeSkill).optional(),
  estado: z.enum(['ejecutado', 'rechazado', 'peticion_productor', 'fallido']),
  resultado: AgentResult.extend({ salida: z.json() }).optional(),
  motivo: z.string().optional(),
  peticion: PeticionAlProductor.optional(),
});
export type RegistroEncargo = z.infer<typeof RegistroEncargo>;

const Orquestacion = z.object({
  estado: DecisionDelDirector.shape.siguientePaso.default('continuar'),
  rondaActiva: z.boolean().default(false),
  decisiones: z.array(z.object({
    taskId: z.string(), decision: DecisionDelDirector, resultado: AgentResult,
    skills: z.array(ReferenciaDeSkill).optional(),
  })).default([]),
  encargos: z.array(RegistroEncargo).default([]),
  peticionesAlProductor: z.array(PeticionAlProductor).default([]),
  motivo: z.string().optional(),
});

export const ExpedienteDeReel = z.object({
  reelId: ReelId,
  revisionHash: Sha256,
  privacidad: z.enum(['sintetico', 'anonimizado', 'real_cliente']),
  contenido: z.json(),
  orquestacion: Orquestacion.prefault({}),
});
export type ExpedienteDeReel = z.infer<typeof ExpedienteDeReel>;
