import { z } from 'zod';
import { AgentResult, AgentTask, DecisionDelDirector, PeticionAlProductor, ReferenciaDeSkill } from './contratos/agentes.js';
import { GeneracionDeReel } from './generacion.js';
import { RegistroDeMontaje } from './registroMontaje.js';
import { PrivacidadDeReel, ReelId, Sha256 } from './contratos/comun.js';
import { ComandaDeReel } from './comanda.js';
import { ProduccionDeReel } from './produccionDeComanda.js';

export { ReelId };
export type { PeticionAlProductor } from './contratos/agentes.js';

export function peticionDeGasto(tarea: AgentTask, estimadoUsd: number): Extract<PeticionAlProductor, { tipo: 'gasto' }> {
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
  privacidad: PrivacidadDeReel,
  contenido: z.json(),
  orquestacion: Orquestacion.prefault({}),
  generacion: GeneracionDeReel.optional(),
  montajes: z.array(RegistroDeMontaje).optional(),
  /** Comanda del reel (Fase 9). Opcional: los expedientes anteriores no la tienen. */
  comanda: ComandaDeReel.optional(),
  /** Estado de producción de la comanda (Fase 9): resultados de las etapas e insumos de las huellas. */
  produccion: ProduccionDeReel.optional(),
});
export type ExpedienteDeReel = z.infer<typeof ExpedienteDeReel>;
