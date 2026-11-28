import type { ZodType } from 'zod';
import type { AgentResult, AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { calcularCosteGemini, MODELOS_GEMINI_REEL, perfilGeminiReel, type PerfilGeminiReel } from '../../dominio/reel/tarifasGemini.js';
import { FalloDeModelo, type ContextoDeModelo, type ProveedorDeModelos, type ResultadoDeModelo, type RevisionDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { PresupuestoDeModelos, redondearUsd } from './presupuestoDeModelos.js';

export { PresupuestoDeModelos, PresupuestoDeModeloInsuficiente, type EventoDeModelo } from './presupuestoDeModelos.js';

type Proveedores = Record<PerfilGeminiReel, ProveedorDeModelos>;
type FabricaDeProveedor = (perfil: PerfilGeminiReel, modelo: string) => ProveedorDeModelos;
type Incidencia = AgentResult['issues'][number];

export interface OpcionesDeEnrutamiento {
  tipoTarea?: 'sintesis_referencias' | 'eleccion_concepto';
  criticidad?: Incidencia['severity'];
  confianzaAnterior?: number;
  autorizarArgon?: (encargo: AgentTask, problema: Incidencia, estimadoUsd: number) => boolean | Promise<boolean>;
  alPedirEscaladoArgon?: (problema: Incidencia, estimadoUsd: number) => void;
}

export interface ConfiguracionModelRouter {
  facturacion: boolean;
  modeloDirector?: string;
  modeloEscalado?: string;
  topeUsdReel?: number;
  ahora?: () => Date;
}

function primerPerfil(tarea: AgentTask, opciones: OpcionesDeEnrutamiento): 'hydrogen' | 'neon' {
  const { agentRole: rol, modelPolicy } = tarea;
  if (rol === 'arbiter') return 'neon';
  if (rol === 'reference_analyst' && opciones.tipoTarea === 'sintesis_referencias') return 'neon';
  if (rol === 'strategist' && opciones.tipoTarea === 'eleccion_concepto') return 'neon';
  const esPlanoComplejo = (rol === 'motion_director' || rol === 'motion_designer')
    && (opciones.criticidad === 'critical' || (opciones.confianzaAnterior ?? 1) < 0.5);
  return esPlanoComplejo && modelPolicy.preferred === 'neon' ? 'neon' : 'hydrogen';
}

function mensaje(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type Intento<T> = { resultado: ResultadoDeModelo<T> } | { error: unknown };

function revisionDe<T>(tarea: AgentTask, intento: Intento<T>, anterior?: RevisionDeModelo): RevisionDeModelo {
  if ('error' in intento) {
    return {
      error: mensaje(intento.error),
      artefacto: (intento.error instanceof FalloDeModelo ? intento.error.detalles?.artefacto : undefined) ?? anterior?.artefacto,
      referencias: anterior?.referencias.length ? anterior.referencias : tarea.inputs,
      evidencias: anterior?.evidencias ?? [],
    };
  }
  const resultado = intento.resultado;
  return {
    error: resultado.issues.map(incidencia => incidencia.description).join('\n') || resultado.status,
    artefacto: resultado.salida,
    referencias: resultado.artifactRefs.length ? resultado.artifactRefs : anterior?.referencias ?? tarea.inputs,
    evidencias: resultado.evidence.length ? resultado.evidence : anterior?.evidencias ?? [],
  };
}

function devolver<T>(intento: Intento<T>): ResultadoDeModelo<T> {
  if ('error' in intento) throw intento.error;
  return intento.resultado;
}

export class ModelRouter {
  private readonly director: 'hydrogen' | 'neon';
  private readonly modelos: Record<PerfilGeminiReel, string>;
  private readonly ahora: () => Date;
  private readonly proveedor: FabricaDeProveedor;

  constructor(proveedores: Proveedores | FabricaDeProveedor, private readonly config: ConfiguracionModelRouter) {
    this.proveedor = typeof proveedores === 'function' ? proveedores : perfil => proveedores[perfil];
    const director = config.modeloDirector ?? MODELOS_GEMINI_REEL.neon;
    const escalado = config.modeloEscalado ?? MODELOS_GEMINI_REEL.argon;
    const perfil = perfilGeminiReel(director);
    if (perfil !== 'hydrogen' && perfil !== 'neon') throw new RangeError('El modelo Director debe ser Hydrogen o Neon.');
    if (perfilGeminiReel(escalado) !== 'argon') throw new RangeError('El modelo de escalado excepcional debe ser Argon.');
    this.director = perfil;
    this.modelos = { ...MODELOS_GEMINI_REEL, [perfil]: director, argon: escalado };
    this.ahora = config.ahora ?? (() => new Date());
  }

  crearPresupuesto(gastadoUsd: number, registrar: PresupuestoDeModelos['registrar']): PresupuestoDeModelos {
    return new PresupuestoDeModelos(this.config.topeUsdReel ?? 0, gastadoUsd, registrar);
  }

  async ejecutar<T>(
    tarea: AgentTask, contexto: ContextoDeModelo, esquema: ZodType<T>, presupuesto: PresupuestoDeModelos,
    opciones: OpcionesDeEnrutamiento = {},
  ): Promise<ResultadoDeModelo<T>> {
    if (contexto.privacidad === 'real_cliente' && !this.config.facturacion) {
      throw new Error('Gemini requiere facturación activa para enviar datos reales de cliente.');
    }
    if (!['real_cliente', 'sintetico', 'anonimizado'].includes(contexto.privacidad)) {
      throw new Error('El contexto de Gemini requiere una clasificación de privacidad válida.');
    }
    const id = { taskId: tarea.taskId, reelId: tarea.reelId, agente: tarea.agentRole };
    const topeTarea = tarea.budget.maxUsd ?? Infinity;
    let consumido = 0;
    let numero = 0;
    const restante = () => Math.min(presupuesto.restanteUsd, Math.max(0, redondearUsd(topeTarea - consumido)));
    const estimar = (perfil: PerfilGeminiReel, fecha: Date) => this.config.facturacion
      ? calcularCosteGemini(this.modelos[perfil], fecha, { entrada: 0, salida: tarea.budget.maxTokens })
      : 0;
    const intentar = async (perfil: PerfilGeminiReel, revision?: RevisionDeModelo, fecha = this.ahora()): Promise<Intento<T>> => {
      const modelo = this.modelos[perfil];
      const estimadoUsd = estimar(perfil, fecha);
      const liquidar = presupuesto.reservar(estimadoUsd, Math.max(0, topeTarea - consumido));
      const intento = ++numero;
      let hecho: Intento<T>;
      try {
        hecho = { resultado: await this.proveedor(perfil, modelo).ejecutar(tarea, { ...contexto, fechaTarifa: fecha, revision }, esquema) };
      } catch (error) {
        hecho = { error };
      }
      const resultado = 'resultado' in hecho ? hecho.resultado : undefined;
      const error = 'error' in hecho ? hecho.error : undefined;
      const fallo = error instanceof FalloDeModelo ? error.detalles : undefined;
      const uso = resultado?.usage ?? fallo?.uso;
      const cargoUsd = uso?.usd ?? (fallo?.incierto ? estimadoUsd : 0);
      liquidar(cargoUsd);
      consumido += cargoUsd;
      presupuesto.registrar({
        ...id, tipo: 'llamada_modelo', modelo, intento, estimadoUsd, cargoUsd, uso,
        durationMs: resultado?.durationMs ?? fallo?.durationMs, estado: resultado?.status,
        error: 'error' in hecho ? mensaje(error) : undefined,
      });
      return hecho;
    };

    const esDirector = tarea.agentRole === 'director';
    const preferido = esDirector ? this.director : primerPerfil(tarea, opciones);
    const limiteHydrogen = tarea.modelPolicy.maxEscalation === 'hydrogen';
    const perfil = limiteHydrogen || !this.config.facturacion
      || (preferido === 'neon' && estimar('neon', this.ahora()) > restante()) ? 'hydrogen' : preferido;

    if (perfil === 'hydrogen' && (esDirector || preferido === 'neon')) {
      const motivo = preferido === 'hydrogen' ? 'Director Hydrogen configurado'
        : limiteHydrogen ? 'Política del encargo limitada a Hydrogen'
        : !this.config.facturacion ? 'Neon requiere facturación' : 'Presupuesto insuficiente para Neon';
      presupuesto.registrar({ ...id, tipo: 'modo_economico', modelo: this.modelos.hydrogen, motivo, restanteUsd: restante() });
    }

    let revision = contexto.revision;
    let anterior = await intentar(perfil, revision);
    if (perfil === 'hydrogen') {
      if ('resultado' in anterior && anterior.resultado.status === 'completed') return anterior.resultado;
      revision = revisionDe(tarea, anterior, revision);
      anterior = await intentar('hydrogen', revision);
      if ('resultado' in anterior && anterior.resultado.status === 'completed') return anterior.resultado;
      if (esDirector || !this.config.facturacion || limiteHydrogen) return devolver(anterior);
      revision = revisionDe(tarea, anterior, revision);
      anterior = await intentar('neon', revision);
    }

    if ('error' in anterior || anterior.resultado.status === 'completed' || tarea.modelPolicy.maxEscalation !== 'argon') {
      return devolver(anterior);
    }
    const problema = anterior.resultado.issues.find(incidencia => incidencia.severity === 'critical') ?? anterior.resultado.issues[0];
    if (!problema) return anterior.resultado;
    let fecha = this.ahora();
    for (;;) {
      const estimadoUsd = estimar('argon', fecha);
      if (estimadoUsd > restante() || !await opciones.autorizarArgon?.(tarea, problema, estimadoUsd)) {
        presupuesto.registrar({ ...id, tipo: 'escalado_argon_pendiente', modelo: this.modelos.argon, estimadoUsd, problema });
        opciones.alPedirEscaladoArgon?.(problema, estimadoUsd);
        return anterior.resultado;
      }
      fecha = this.ahora();
      if (estimar('argon', fecha) === estimadoUsd) {
        return devolver(await intentar('argon', { ...revisionDe(tarea, anterior, revision), problema }, fecha));
      }
    }
  }
}
