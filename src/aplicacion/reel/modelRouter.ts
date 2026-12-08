import { randomUUID } from 'node:crypto';
import type { ZodType } from 'zod';
import type { AgentResult, AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { calcularCosteGemini, MODELOS_GEMINI_REEL, perfilGeminiReel, type PerfilGeminiReel } from '../../dominio/reel/tarifasGemini.js';
import { FalloDeModelo, GeneracionNoAutorizada, type ContextoDeModelo, type ProveedorDeModelos, type ResultadoDeModelo, type RevisionDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { RespuestaDeReferenciaPendiente } from './analistaDeReferencias.js';
import { limiteDeSalida } from './perfilesDeGeneracion.js';
import { PresupuestoDeModelos, PresupuestoDeModeloInsuficiente, redondearUsd } from './presupuestoDeModelos.js';

export { PresupuestoDeModelos, PresupuestoDeModeloInsuficiente, type EventoDeModelo } from './presupuestoDeModelos.js';

type Proveedores = Record<PerfilGeminiReel, ProveedorDeModelos>;
type FabricaDeProveedor = (perfil: PerfilGeminiReel, modelo: string) => ProveedorDeModelos;
type Incidencia = AgentResult['issues'][number];

export interface OpcionesDeEnrutamiento<T = unknown> {
  tipoTarea?: 'sintesis_referencias' | 'eleccion_concepto' | 'direccion_creativa';
  validarSalida?: (salida: T) => void;
  unIntento?: boolean;
  /** Datos mínimos para corregir el artefacto estructurado tras un error de formato o validación. */
  datosDeReparacion?: unknown;
  criticidad?: Incidencia['severity'];
  confianzaAnterior?: number;
  autorizarArgon?: (encargo: AgentTask, problema: Incidencia, estimadoUsd: number) => boolean | Promise<boolean>;
  alPedirEscaladoArgon?: (problema: Incidencia, estimadoUsd: number) => void;
  /**
   * Resultado no completado (con issue) ya obtenido de Neon: no se repite la llamada y se entra directamente en el camino de
   * escalado a Argon, con las mismas reglas (política `maxEscalation: 'argon'`, presupuesto y `autorizarArgon`). Su `salida`
   * se valida con el esquema de la llamada.
   */
  escalarDesde?: AgentResult & { salida: unknown };
}

export interface ConfiguracionModelRouter {
  facturacion: boolean;
  modeloDirector?: string;
  modeloEscalado?: string;
  topeUsdReel?: number;
  ahora?: () => Date;
}

function primerPerfil(tarea: AgentTask, opciones: Pick<OpcionesDeEnrutamiento, 'tipoTarea' | 'criticidad' | 'confianzaAnterior'>): 'hydrogen' | 'neon' {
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
      codigo: intento.error instanceof FalloDeModelo ? intento.error.codigo : undefined,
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

class EscaladoArgonPendiente extends GeneracionNoAutorizada {
  constructor(readonly estimadoUsd: number) {
    super(`El escalado a Argon requiere autorización para USD ${estimadoUsd}.`);
  }
}

function ajustarGeneracion(tarea: AgentTask, revision?: RevisionDeModelo): AgentTask {
  const generacion = tarea.generacion;
  if (!generacion) return tarea;
  if (revision?.codigo === 'max_tokens') {
    const incremento = Math.min(Math.ceil(limiteDeSalida(generacion) / 4), Math.max(0, 65_536 - limiteDeSalida(generacion)));
    return { ...tarea, generacion: { ...generacion, maxOutputTokens: generacion.maxOutputTokens + incremento } };
  }
  if (revision?.codigo === 'timeout' && generacion.timeoutMs < 600_000) {
    return { ...tarea, generacion: { ...generacion, timeoutMs: Math.min(600_000, Math.ceil(generacion.timeoutMs * 1.5)) } };
  }
  return tarea;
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
    opciones: OpcionesDeEnrutamiento<T> = {},
  ): Promise<ResultadoDeModelo<T>> {
    if (contexto.privacidad === 'real_cliente' && !this.config.facturacion) {
      throw new Error('Gemini requiere facturación activa para enviar datos reales de cliente.');
    }
    if (!['real_cliente', 'sintetico', 'anonimizado'].includes(contexto.privacidad)) {
      throw new Error('El contexto de Gemini requiere una clasificación de privacidad válida.');
    }
    const id = { taskId: tarea.taskId, reelId: tarea.reelId, agente: tarea.agentRole };
    const topeTarea = tarea.budget.maxUsd ?? Infinity;
    const medios = [...(contexto.medios ?? []), ...(contexto.archivos ?? [])];
    const imagenes = medios.filter(medio => medio.mimeType.startsWith('image/')).length;
    const video = medios.filter(medio => medio.mimeType.startsWith('video/'));
    const segundosVideo = video.some(medio => medio.segundosVideo === undefined) ? undefined
      : video.reduce((suma, m) => suma + (m.segundosVideo ?? 0), 0);
    let consumido = 0;
    let numero = 0;
    const restante = () => Math.min(presupuesto.restanteUsd, Math.max(0, redondearUsd(topeTarea - consumido)));
    const estimar = (perfil: PerfilGeminiReel, fecha: Date, entrada = 0,
      salida = tarea.generacion ? limiteDeSalida(tarea.generacion) : tarea.budget.maxTokens ?? 0) => this.config.facturacion
      ? calcularCosteGemini(this.modelos[perfil], fecha, { entrada, salida }) : 0;
    const intentar = async (perfil: PerfilGeminiReel, revision?: RevisionDeModelo, fecha = this.ahora(),
      autorizadoUsd?: number): Promise<Intento<T>> => {
      const modelo = this.modelos[perfil];
      const tareaDelIntento = ajustarGeneracion(tarea, revision);
      const ventana = tareaDelIntento.generacion;
      const reparar = opciones.datosDeReparacion !== undefined && revision?.artefacto !== undefined
        && (revision.codigo === 'formato' || revision.codigo === 'validacion');
      const datos = reparar ? opciones.datosDeReparacion : contexto.datos;
      let estimadoUsd = estimar(perfil, fecha, 0, ventana && limiteDeSalida(ventana));
      let tokensEntradaPrevistos = contexto.tokensEntradaEstimados;
      let liquidar = presupuesto.reservar(estimadoUsd, Math.max(0, topeTarea - consumido));
      const reservarGeneracion = async (entrada: number, salida: number) => {
        tokensEntradaPrevistos = entrada;
        let aprobacion = autorizadoUsd;
        for (;;) {
          const fechaCotizacion = this.ahora();
          liquidar(0);
          liquidar = () => {};
          estimadoUsd = estimar(perfil, fechaCotizacion, entrada, salida);
          liquidar = presupuesto.reservar(estimadoUsd, Math.max(0, topeTarea - consumido));
          if (aprobacion === undefined || estimadoUsd <= aprobacion || !revision?.problema) return fechaCotizacion;
          if (!await opciones.autorizarArgon?.(tarea, revision.problema, estimadoUsd)) {
            throw new EscaladoArgonPendiente(estimadoUsd);
          }
          aprobacion = estimadoUsd;
        }
      };
      const intento = ++numero;
      const datosDeIntento = () => ({
        ...id, modelo, intento, estimadoUsd,
        ...(tarea.taskId.startsWith('referencia:') || tarea.taskId.startsWith('director:') ? {
          medios: { imagenes, segundosVideo }, esperado: { entrada: tokensEntradaPrevistos, salida: ventana && limiteDeSalida(ventana) },
        } : {}),
      });
      let reservaId: string | undefined;
      const marcarEnvio = contexto.antesDeGenerar;
      const antesDeGenerar = marcarEnvio && (async () => {
        const nuevaReserva = randomUUID();
        // Orden (SOCI-59): primero la reserva (con flush), después la marca `.enviado`, y solo entonces sale la petición.
        // Una caída entre las dos escrituras deja una reserva abierta SIN marca y sin petición enviada: el gasto queda
        // contado de más (prudente, nunca de menos) y una persona la libera con `resolver_reserva`. Con el orden inverso,
        // una caída dejaba una marca sin reserva: el importe no contaba y no había nada que resolver.
        presupuesto.registrar({ ...datosDeIntento(), tipo: 'reserva_modelo', reservaId: nuevaReserva });
        reservaId = nuevaReserva;
        try {
          await marcarEnvio(nuevaReserva);
        } catch (error) {
          // La marca ya existía (otro proceso envió esta parte): nosotros no hemos enviado nada, así que la reserva se cierra sin cargo.
          if (error instanceof RespuestaDeReferenciaPendiente) {
            presupuesto.registrar({ ...datosDeIntento(), tipo: 'llamada_modelo', reservaId: nuevaReserva, cargoUsd: 0, error: 'envío ya marcado por otra ejecución: esta no envió nada' });
            reservaId = undefined;
          }
          throw error;
        }
      });
      let hecho: Intento<T>;
      try {
        const resultado = await this.proveedor(perfil, modelo).ejecutar(
          tareaDelIntento, { ...contexto, datos, fechaTarifa: fecha, revision, reservarGeneracion, antesDeGenerar }, esquema,
        );
        if (resultado.status === 'completed' && opciones.validarSalida) {
          try {
            opciones.validarSalida(resultado.salida);
          } catch (error) {
            throw new FalloDeModelo(mensaje(error), {
              uso: resultado.usage, artefacto: resultado.salida, durationMs: resultado.durationMs,
            }, 'validacion', error);
          }
        }
        hecho = { resultado };
      } catch (error) {
        if (error instanceof GeneracionNoAutorizada) {
          liquidar(reservaId ? estimadoUsd : 0);
          throw error;
        }
        hecho = { error };
      }
      const resultado = 'resultado' in hecho ? hecho.resultado : undefined;
      const error = 'error' in hecho ? hecho.error : undefined;
      const fallo = error instanceof FalloDeModelo ? error.detalles : undefined;
      const uso = resultado?.usage ?? fallo?.uso;
      if (reservaId && !uso && !fallo?.rechazadoSinGenerar) {
        // El intento sigue abierto en la bitácora hasta conocer el cargo o confirmar el rechazo.
        liquidar(estimadoUsd);
        consumido += estimadoUsd;
        return hecho;
      }
      const cargoUsd = uso?.usd ?? (fallo?.incierto ? estimadoUsd : 0);
      liquidar(cargoUsd);
      consumido += cargoUsd;
      presupuesto.registrar({
        ...datosDeIntento(), tipo: 'llamada_modelo', ...(reservaId ? { reservaId } : {}), cargoUsd, uso,
        durationMs: resultado?.durationMs ?? fallo?.durationMs, estado: resultado?.status,
        error: 'error' in hecho ? mensaje(error) : undefined,
        codigo: error instanceof FalloDeModelo ? error.codigo : undefined,
      });
      return hecho;
    };

    let revision = contexto.revision;
    let anterior: Intento<T>;
    if (opciones.escalarDesde) {
      if (opciones.escalarDesde.status === 'completed' || opciones.escalarDesde.issues.length === 0) {
        throw new Error('escalarDesde requiere un resultado no completado con al menos una issue.');
      }
      anterior = { resultado: { ...opciones.escalarDesde, salida: esquema.parse(opciones.escalarDesde.salida) } };
    } else {
      const esDirector = tarea.agentRole === 'director';
      const preferido = esDirector ? this.director : primerPerfil(tarea, opciones);
      const limiteHydrogen = tarea.modelPolicy.maxEscalation === 'hydrogen';
      let perfil = limiteHydrogen || !this.config.facturacion
        || (preferido === 'neon' && estimar('neon', this.ahora()) > restante()) ? 'hydrogen' : preferido;

      if (perfil === 'hydrogen' && (esDirector || preferido === 'neon' || (opciones.tipoTarea === 'direccion_creativa' && limiteHydrogen))) {
        const motivo = limiteHydrogen ? 'Política del encargo limitada a Hydrogen'
          : preferido === 'hydrogen' ? 'Director Hydrogen configurado'
          : !this.config.facturacion ? 'Neon requiere facturación' : 'Presupuesto insuficiente para Neon';
        presupuesto.registrar({ ...id, tipo: 'modo_economico', modelo: this.modelos.hydrogen, motivo, restanteUsd: restante() });
      }

      try {
        anterior = await intentar(perfil, revision);
      } catch (error) {
        if (perfil !== 'neon' || !(error instanceof PresupuestoDeModeloInsuficiente)) throw error;
        perfil = 'hydrogen';
        presupuesto.registrar({ ...id, tipo: 'modo_economico', modelo: this.modelos.hydrogen,
          motivo: 'Presupuesto insuficiente para Neon con la entrada medida', restanteUsd: restante() });
        anterior = await intentar(perfil, revision);
      }
      if (opciones.unIntento) return devolver(anterior);
      if (perfil === 'hydrogen') {
        if ('resultado' in anterior && anterior.resultado.status === 'completed') return anterior.resultado;
        revision = revisionDe(tarea, anterior, revision);
        anterior = await intentar('hydrogen', revision);
        if ('resultado' in anterior && anterior.resultado.status === 'completed') return anterior.resultado;
        if (esDirector || !this.config.facturacion || limiteHydrogen) return devolver(anterior);
        revision = revisionDe(tarea, anterior, revision);
        anterior = await intentar('neon', revision);
      }
    }

    if ('error' in anterior || anterior.resultado.status === 'completed' || tarea.modelPolicy.maxEscalation !== 'argon') {
      return devolver(anterior);
    }
    const problema = anterior.resultado.issues.find(incidencia => incidencia.severity === 'critical') ?? anterior.resultado.issues[0];
    if (!problema) return anterior.resultado;
    const registrarEscaladoPendiente = (estimadoUsd: number) => {
      presupuesto.registrar({ ...id, tipo: 'escalado_argon_pendiente', modelo: this.modelos.argon, estimadoUsd, problema });
      opciones.alPedirEscaladoArgon?.(problema, estimadoUsd);
    };
    let fecha = this.ahora();
    for (;;) {
      const estimadoUsd = estimar('argon', fecha);
      if (estimadoUsd > restante() || !await opciones.autorizarArgon?.(tarea, problema, estimadoUsd)) {
        registrarEscaladoPendiente(estimadoUsd);
        return anterior.resultado;
      }
      fecha = this.ahora();
      if (estimar('argon', fecha) === estimadoUsd) {
        try {
          return devolver(await intentar('argon', { ...revisionDe(tarea, anterior, revision), problema }, fecha, estimadoUsd));
        } catch (error) {
          if (!(error instanceof EscaladoArgonPendiente || error instanceof PresupuestoDeModeloInsuficiente)) throw error;
          registrarEscaladoPendiente(error.estimadoUsd);
          return anterior.resultado;
        }
      }
    }
  }
}
