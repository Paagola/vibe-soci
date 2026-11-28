import type { ZodType } from 'zod';
import { AgentResult, type AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { FalloDeModelo, type ContextoDeModelo, type ProveedorDeModelos, type ResultadoDeModelo } from '../../puertos/ProveedorDeModelos.js';

type RespuestaSimulada = { tarea?: string; rol?: AgentTask['agentRole']; veces?: number; esperar?: () => Promise<void> } & (
  | { error: string }
  | { salida: unknown; resultado?: Partial<AgentResult> }
);

export class ProveedorModeloSimulado implements ProveedorDeModelos {
  readonly llamadas: { tarea: AgentTask; contexto: ContextoDeModelo }[] = [];
  maxSimultaneas = 0;
  private activas = 0;
  private readonly guion;

  constructor(private readonly modelo: string, respuestas: readonly RespuestaSimulada[]) {
    this.guion = respuestas.map(respuesta => ({ respuesta, pendientes: respuesta.veces ?? 1 }));
  }

  async ejecutar<T>(tarea: AgentTask, contexto: ContextoDeModelo, esquema: ZodType<T>): Promise<ResultadoDeModelo<T>> {
    this.llamadas.push({ tarea, contexto });
    const paso = this.guion.find(({ respuesta, pendientes }) =>
      pendientes > 0 && (!respuesta.tarea || respuesta.tarea === tarea.taskId)
      && (!respuesta.rol || respuesta.rol === tarea.agentRole));
    if (!paso) throw new FalloDeModelo(`No hay respuesta simulada para ${this.modelo} / ${tarea.taskId}.`);

    paso.pendientes--;
    this.activas++;
    this.maxSimultaneas = Math.max(this.maxSimultaneas, this.activas);
    const { respuesta } = paso;
    const usage = { model: this.modelo, requestedModel: this.modelo, inputTokens: 21, outputTokens: 13, usd: 0 };
    try {
      await respuesta.esperar?.();
      if ('error' in respuesta) throw new FalloDeModelo(respuesta.error, { uso: usage, durationMs: 1 });
      const salida = esquema.safeParse(respuesta.salida);
      if (!salida.success) throw new FalloDeModelo(salida.error.message, { uso: usage, artefacto: respuesta.salida, durationMs: 1 });
      const resultado = AgentResult.parse({
        status: 'completed', artifactRefs: [], evidence: [], issues: [], confidence: 1, usage, durationMs: 1,
        ...respuesta.resultado,
      });
      return { ...resultado, salida: salida.data };
    } finally {
      this.activas--;
    }
  }
}
