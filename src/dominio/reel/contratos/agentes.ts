import { z } from 'zod';
import { EnteroNoNegativo, Id, Proporcion, PuntuacionSobreDiez, Sha256, Texto } from './comun.js';

import { RolDeAgente } from '../roles.js';
export { RolDeAgente } from '../roles.js';

export const ReferenciaDeSkill = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  version: Texto,
  sha256: Sha256,
});
export type ReferenciaDeSkill = z.infer<typeof ReferenciaDeSkill>;

export const VentanaDeGeneracion = z.strictObject({
  maxOutputTokens: z.int().positive(),
  margenThinkingTokens: EnteroNoNegativo,
  nivelThinking: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  timeoutMs: z.int().positive(),
});
export type VentanaDeGeneracion = z.infer<typeof VentanaDeGeneracion>;

const PerfilModelo = z.enum(['hydrogen', 'neon', 'argon']);

export const AgentTask = z.strictObject({
  taskId: Id,
  reelId: Id,
  // La propuesta admite el prefijo; el Productor guarda la huella en hexadecimal.
  revisionHash: z.string().transform(huella => huella.replace(/^sha256:/, '')).pipe(Sha256),
  agentRole: RolDeAgente,
  objective: Texto,
  inputs: z.array(Id),
  allowedTools: z.array(Id),
  allowedEffects: z.array(Id),
  outputSchema: Id,
  modelPolicy: z.strictObject({
    preferred: PerfilModelo,
    maxEscalation: PerfilModelo.optional(),
  }),
  budget: z.strictObject({
    maxTokens: EnteroNoNegativo.optional().describe('Límite total para encargos anteriores. Usa generacion para encargos nuevos.'),
    maxToolCalls: EnteroNoNegativo,
    maxRenderSeconds: z.number().nonnegative(),
    maxUsd: z.number().nonnegative().optional(),
  }),
  generacion: VentanaDeGeneracion.optional(),
  deadlineClass: Id.optional(),
}).refine(tarea => tarea.generacion !== undefined || tarea.budget.maxTokens !== undefined, {
  path: ['generacion'], message: 'El encargo requiere una ventana de generación o un límite total anterior.',
});
export type AgentTask = z.infer<typeof AgentTask>;

export const IncidenciaDeAgente = z.strictObject({
  issueId: Id,
  severity: z.enum(['minor', 'major', 'critical']),
  description: Texto,
});

export const AgentResult = z.strictObject({
  status: z.enum(['completed', 'needs_correction', 'failed', 'blocked']),
  artifactRefs: z.array(Id),
  evidence: z.array(z.strictObject({ artifactRef: Id, note: Texto })),
  issues: z.array(IncidenciaDeAgente),
  confidence: Proporcion,
  usage: z.strictObject({
    model: Id,
    requestedModel: Id.optional(),
    inputTokens: EnteroNoNegativo,
    outputTokens: EnteroNoNegativo,
    usd: z.number().nonnegative(),
  }),
  durationMs: EnteroNoNegativo,
});
export type AgentResult = z.infer<typeof AgentResult>;

const DatosDePeticion = z.strictObject({
  objetivo: Texto,
  taskId: Id.optional(),
});

export const PeticionAlProductor = z.discriminatedUnion('tipo', [
  DatosDePeticion.extend({ tipo: z.literal('gasto'), estimadoUsd: z.number().nonnegative() }),
  DatosDePeticion.extend({ tipo: z.literal('revision_creativa'), artefactoRef: Id }),
  DatosDePeticion.extend({ tipo: z.literal('aclaracion'), pregunta: Texto }),
]);
export type PeticionAlProductor = z.infer<typeof PeticionAlProductor>;

export const DecisionDelDirector = z.strictObject({
  encargos: z.array(AgentTask),
  peticionesAlProductor: z.array(PeticionAlProductor),
  siguientePaso: z.enum(['continuar', 'parada_humana', 'entrega', 'bloqueado']),
  motivo: Texto.max(320),
  veredicto: z.strictObject({
    valoracion: z.enum(['conforme', 'requiere_reparacion', 'bloqueado']),
    nota: PuntuacionSobreDiez.optional(),
  }).optional(),
});
export type DecisionDelDirector = z.infer<typeof DecisionDelDirector>;
