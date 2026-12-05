/**
 * Árbitro Neon de reparación y bucle de crítica (Fase 8, tarea 7).
 *
 * `arbitrar`: Neon (`agentRole: 'arbiter'`, vía `ModelRouter`) lee los dos informes de crítica, los fallos del validador
 * técnico y la referencia al máster, y propone reparaciones por incidencia. Cada propuesta pasa por `incidenciaATarea` +
 * `validarAlcance`; la que no los supera se sustituye por la tarea determinista de su incidencia y queda registrada. Las
 * incidencias mayores o del validador que el árbitro no cubre reciben también su tarea determinista. Argon solo entra si
 * el router escala con `autorizarArgon`; sin autorización, el resultado de Neon vuelve con `escaladoPendiente` y una
 * `peticionEscalado` de gasto (estimado del router) para el Productor.
 *
 * `ejecutarBucleDeCritica`: hasta `MAX_RONDAS` rondas de medir → validar → criticar → pase → decidir; tras la última sin
 * pase, parada humana `revision_creativa` con el corte de esa ronda, las incidencias acumuladas (sin repetir) y las
 * desviaciones aceptadas por anotación. Un crítico que no completa también para el bucle, con su motivo. Un escalado a
 * Argon pendiente sin tareas que ejecutar para con la petición `gasto` del arbitraje en lugar de `revision_creativa`.
 */
import { z } from 'zod';
import { AgentTask, PeticionAlProductor, RolDeAgente } from '../../dominio/reel/contratos/agentes.js';
import { Id } from '../../dominio/reel/contratos/comun.js';
import { TimelineManifest } from '../../dominio/reel/contratos/montaje.js';
import {
  aIssueDeRevision, criterioDePase, decidirBucle, deduplicarIncidencias, type DesviacionAceptada, desviacionesAceptadasDe, Incidencia, type RondaBucle,
} from '../../dominio/reel/criticaComparada.js';
import type { EvidenciaComparada } from '../../dominio/reel/evidenciaComparada.js';
import { evaluarRevisionCreativa, type ContextoRevisionCreativa, type RevisionCreativa } from '../../dominio/reel/revisionCreativa.js';
import { peticionDeGasto } from '../../dominio/reel/expediente.js';
import {
  type BaseDeTarea, incidenciaATarea, incidenciasDelValidador, ReparacionNoLocalizada, type TramoDeReferencia, validarAlcance,
} from '../../dominio/reel/reparacionLocalizada.js';
import { perfilGeminiReel } from '../../dominio/reel/tarifasGemini.js';
import { type Contrato, type Fallo, type Medidas, validarMaster } from '../../dominio/reel/validadorTecnico.js';
import { FalloDeModelo, type PrivacidadDeModelo } from '../../puertos/ProveedorDeModelos.js';
import {
  criticarPorSeparado, CriticoNoCompletado, type EntradaCriticoEditorial, type EntradaCriticoFidelidad, type ResultadoCritico,
} from './criticosComparados.js';
import { type ModelRouter, type OpcionesDeEnrutamiento, PresupuestoDeModeloInsuficiente, type PresupuestoDeModelos } from './modelRouter.js';
import { PERFILES_DE_GENERACION } from './perfilesDeGeneracion.js';

export const SalidaArbitro = z.strictObject({
  reparaciones: z.array(z.strictObject({
    incidenciaIndice: z.int().nonnegative(),
    segmentId: z.string().min(1),
    capa: Incidencia.shape.capa,
    agentRole: RolDeAgente,
    objective: z.string().trim().min(1),
  })),
  problemaSinResolver: z.string().trim().min(1).optional(),
});
export type SalidaArbitro = z.infer<typeof SalidaArbitro>;

export interface DependenciasArbitro {
  router: ModelRouter;
  presupuesto: PresupuestoDeModelos;
  /** Autorización del Productor para escalar a Argon. Sin ella, Argon nunca se llama y queda la petición de gasto. */
  autorizarArgon?: OpcionesDeEnrutamiento['autorizarArgon'];
}

export interface EntradaArbitraje {
  reelId: string;
  revisionHash: string;
  privacidad: PrivacidadDeModelo;
  criticas: { fidelidad: ResultadoCritico; editorial: ResultadoCritico };
  validacion: { valido: boolean; fallos: Fallo[] };
  manifiesto: TimelineManifest;
  rutaMaster: string;
  ronda: number;
  /** Tramo de la referencia + banda del máster → segmentId (por defecto, `<banda>.<tramo>` o el tiempo). */
  segmentoDe?: BaseDeTarea['segmentoDe'];
  /** Inverso: tramo del máster + banda → tramo de la referencia, para nombrar las incidencias del validador. */
  tramoDeReferencia?: TramoDeReferencia;
}

export interface ResultadoArbitraje {
  tareas: AgentTask[];
  /** Índices de las incidencias que cubre cada tarea (una tarea por segmento, capa y rol). */
  incidenciasPorTarea: Record<string, number[]>;
  /** Incidencias de los dos críticos y, tras ellas, las derivadas del validador técnico (los índices del árbitro). */
  incidencias: Incidencia[];
  /** Propuestas del árbitro rechazadas por `validarAlcance` (o inválidas) y sustituidas por la tarea determinista. */
  sustituciones: { incidenciaIndice: number; motivo: string; propuesta: SalidaArbitro['reparaciones'][number] }[];
  /** Lo que no recibe tarea: fallos de exportación globales, incidencias no localizables y menores que el árbitro descarta. */
  sinTarea: { incidenciaIndice?: number; regla?: Fallo['regla']; motivo: string }[];
  /** Modelo que respondió; null si el árbitro falló y solo hay tareas deterministas. */
  modelo: string | null;
  escalado: boolean;
  escaladoPendiente: boolean;
  /**
   * Con `escaladoPendiente` y el estimado del router: petición `gasto` al Productor para escalar el árbitro a Argon
   * (`taskId` = el del arbitraje, que `autorizarArgon` recibe como encargo al reanudar).
   */
  peticionEscalado?: Extract<PeticionAlProductor, { tipo: 'gasto' }>;
  problemaSinResolver?: string;
  errorDelArbitro?: string;
}

const OBJETIVO_ARBITRO = 'Árbitro de reparación: lee los dos informes de crítica (fidelidad y editorial), las incidencias numeradas, '
  + 'los fallos del validador técnico y la referencia al máster. Para cada incidencia que deba repararse propone una reparación '
  + 'acotada a UN segmento del montaje (segmentId de datos.segmentos) y, si procede, a una capa (fondo, texto, sujeto, audio), con '
  + 'el rol responsable y un objetivo concreto que cite tiempo y fotogramas. Prohibido pedir regenerar o rehacer el reel o el vídeo '
  + 'entero. Si queda un problema que no se resuelve con reparaciones localizadas, descríbelo en problemaSinResolver y devuelve '
  + 'status needs_correction con una issue que lo explique.';

const comoId = (s: string): string => s.replace(/[^a-zA-Z0-9_.:/-]/g, '-').replace(/^[^a-zA-Z0-9]+/, '') || 'x';
const mensaje = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function arbitrar(deps: DependenciasArbitro, entrada: EntradaArbitraje): Promise<ResultadoArbitraje> {
  const manifiesto = TimelineManifest.parse(entrada.manifiesto);
  const { fidelidad, editorial } = entrada.criticas;
  const delValidador = incidenciasDelValidador(entrada.validacion.fallos, manifiesto, entrada.tramoDeReferencia);
  const deCriticos = [...fidelidad.critica.incidencias, ...editorial.critica.incidencias];
  const incidencias = z.array(Incidencia).parse([...deCriticos, ...delValidador.incidencias.map(i => i.incidencia)]);
  const prefijo = `reparacion-r${entrada.ronda}`;
  const baseDe = (indice: number, reparacion?: string): BaseDeTarea => ({
    reelId: entrada.reelId, revisionHash: entrada.revisionHash, prefijo, indice,
    ...(entrada.segmentoDe ? { segmentoDe: entrada.segmentoDe } : {}),
    layerId: indice >= deCriticos.length ? delValidador.incidencias[indice - deCriticos.length]?.layerId : undefined,
    ...(reparacion !== undefined ? { reparacion } : {}),
  });

  const tareas: AgentTask[] = [];
  const incidenciasPorTarea: Record<string, number[]> = {};
  const cubiertas = new Set<number>();
  const sustituciones: ResultadoArbitraje['sustituciones'] = [];
  const sinTarea: ResultadoArbitraje['sinTarea'] = delValidador.globales.map(f => ({
    regla: f.regla, motivo: `Fallo de exportación o no localizable (${f.detalle}): lo corrige el Productor en el render, sin tarea de agente.`,
  }));
  // Una tarea por (segmento y capa = inputs, rol): las incidencias que coinciden fusionan sus objetivos.
  const claveDe = (t: AgentTask) => JSON.stringify([t.agentRole, t.inputs]);
  const anadir = (tarea: AgentTask, indice: number) => {
    cubiertas.add(indice);
    const n = tareas.findIndex(t => claveDe(t) === claveDe(tarea));
    if (n >= 0) {
      const previa = tareas[n]!;
      const fusion = previa.objective.includes(tarea.objective)
        ? previa : AgentTask.parse({ ...previa, objective: `${previa.objective} | ${tarea.objective}` });
      try {
        validarAlcance(fusion, manifiesto);
        tareas[n] = fusion;
        incidenciasPorTarea[previa.taskId]!.push(indice);
        return;
      } catch (error) {
        if (!(error instanceof ReparacionNoLocalizada)) throw error;
      }
    }
    if (tareas.some(t => t.taskId === tarea.taskId)) return;
    tareas.push(tarea);
    incidenciasPorTarea[tarea.taskId] = [indice];
  };
  const localizada = (incidencia: Incidencia, base: BaseDeTarea): AgentTask => {
    const tarea = incidenciaATarea(incidencia, manifiesto, base);
    validarAlcance(tarea, manifiesto);
    return tarea;
  };
  const determinista = (indice: number) => {
    if (cubiertas.has(indice)) return;
    try {
      anadir(localizada(incidencias[indice]!, baseDe(indice)), indice);
    } catch (error) {
      if (!(error instanceof ReparacionNoLocalizada)) throw error;
      cubiertas.add(indice);
      sinTarea.push({ incidenciaIndice: indice, motivo: error.message });
    }
  };

  // Neon arbitra; el router decide el escalado a Argon (solo con autorización y presupuesto).
  const tarea = AgentTask.parse({
    taskId: `arbitraje-r${entrada.ronda}`, reelId: entrada.reelId, revisionHash: entrada.revisionHash, agentRole: 'arbiter',
    objective: OBJETIVO_ARBITRO,
    inputs: [comoId(fidelidad.informe.reviewId), comoId(editorial.informe.reviewId), comoId(manifiesto.timelineId)],
    allowedTools: [], allowedEffects: [], outputSchema: 'SalidaArbitro',
    modelPolicy: { preferred: 'neon', maxEscalation: 'argon' },
    budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
    generacion: PERFILES_DE_GENERACION.decision,
  });
  const datos = {
    ronda: entrada.ronda,
    master: { ruta: entrada.rutaMaster },
    informes: { fidelidad: structuredClone(fidelidad.informe), editorial: structuredClone(editorial.informe) },
    ...(editorial.lecturas ? { lecturasEditoriales: structuredClone(editorial.lecturas) } : {}),
    incidencias: incidencias.map((incidencia, indice) => ({ indice, ...structuredClone(incidencia) })),
    fallosDelValidador: structuredClone(entrada.validacion.fallos),
    segmentos: manifiesto.segments.map(s => ({
      segmentId: s.segmentId, bandaId: s.bandaId, timelineInFrame: s.timelineInFrame, timelineOutFrame: s.timelineOutFrame,
      layers: structuredClone(s.layers), rotulos: s.textoAnclado.map(t => t.layerId),
    })),
    pistasDeAudio: [...manifiesto.audioTracks],
  };

  let salida: SalidaArbitro = { reparaciones: [] };
  let modelo: string | null = null;
  let errorDelArbitro: string | undefined;
  const contexto = { privacidad: entrada.privacidad, datos };
  // Sin autorizador se deniega siempre: el router registra el escalado pendiente con su estimado y lo comunica aquí.
  let estimadoEscalado: number | undefined;
  const opciones: OpcionesDeEnrutamiento<SalidaArbitro> = {
    autorizarArgon: deps.autorizarArgon ?? (() => false),
    alPedirEscaladoArgon: (_problema, estimadoUsd) => { estimadoEscalado = estimadoUsd; },
  };
  const recuperable = (error: unknown) => error instanceof FalloDeModelo || error instanceof PresupuestoDeModeloInsuficiente;
  try {
    const resultado = await deps.router.ejecutar(tarea, contexto, SalidaArbitro, deps.presupuesto, opciones);
    salida = SalidaArbitro.parse(resultado.salida);
    modelo = resultado.usage.model;
    // El router solo escala resultados no completados. Si Neon declara el problema pero responde `completed`, se sintetiza
    // de forma explícita su resultado no completado y se entra en el camino de escalado del router (`escalarDesde`), con la
    // misma política, presupuesto y `autorizarArgon(encargo, problema, estimado)`. Sin autorizador se deniega: no hay
    // segunda llamada a ningún modelo, solo el estimado del escalado pendiente.
    const problema = salida.problemaSinResolver;
    if (problema !== undefined && resultado.status === 'completed' && perfilGeminiReel(modelo) !== 'argon') {
      const noCompletado = {
        ...resultado, status: 'needs_correction' as const,
        issues: [{ issueId: 'problema-sin-resolver', severity: 'critical' as const, description: problema }, ...resultado.issues],
      };
      try {
        const escalado = await deps.router.ejecutar(tarea, contexto, SalidaArbitro, deps.presupuesto, { ...opciones, escalarDesde: noCompletado });
        salida = SalidaArbitro.parse(escalado.salida);
        modelo = escalado.usage.model;
      } catch (error) {
        if (!recuperable(error)) throw error;
        errorDelArbitro = `Escalado a Argon fallido; se conserva la propuesta de Neon: ${mensaje(error)}`;
      }
    }
  } catch (error) {
    if (!recuperable(error)) throw error;
    errorDelArbitro = mensaje(error);
  }
  const fallbackTotal = modelo === null;

  for (const propuesta of salida.reparaciones) {
    const indice = propuesta.incidenciaIndice;
    const incidencia = incidencias[indice];
    const sustituir = (motivo: string) => {
      sustituciones.push({ incidenciaIndice: indice, motivo, propuesta });
      if (incidencia) determinista(indice);
    };
    if (!incidencia) { sustituir(`Índice ${indice} fuera de las ${incidencias.length} incidencias.`); continue; }
    if (!manifiesto.segments.some(s => s.segmentId === propuesta.segmentId)) {
      sustituir(`El segmento ${propuesta.segmentId} no existe en ${manifiesto.timelineId}.`);
      continue;
    }
    const propia: Incidencia = {
      ...incidencia, segmentId: propuesta.segmentId, responsable: propuesta.agentRole,
      ...(propuesta.capa !== undefined ? { capa: propuesta.capa } : {}),
    };
    try {
      anadir(localizada(propia, baseDe(indice, propuesta.objective)), indice);
    } catch (error) {
      if (!(error instanceof ReparacionNoLocalizada)) throw error;
      sustituir(error.message);
    }
  }

  // Lo que el árbitro no cubre: las mayores y las del validador reciben su tarea determinista; las menores quedan anotadas.
  incidencias.forEach((incidencia, indice) => {
    if (cubiertas.has(indice)) return;
    if (incidencia.gravedad === 'mayor' || incidencia.origen === 'validador' || fallbackTotal) determinista(indice);
    else sinTarea.push({ incidenciaIndice: indice, motivo: 'Incidencia menor que el árbitro no incluyó en las reparaciones.' });
  });

  const escalado = modelo !== null && perfilGeminiReel(modelo) === 'argon';
  const escaladoPendiente = salida.problemaSinResolver !== undefined && !escalado;
  const peticionEscalado: ResultadoArbitraje['peticionEscalado'] = escaladoPendiente && estimadoEscalado !== undefined ? {
    ...peticionDeGasto(tarea, estimadoEscalado),
    objetivo: `Autorizar el escalado del árbitro de reparación a Argon (ronda ${entrada.ronda}, máster ${entrada.rutaMaster}): `
      + `problema sin resolver con reparaciones localizadas: ${salida.problemaSinResolver}`,
  } : undefined;
  if (peticionEscalado) PeticionAlProductor.parse(peticionEscalado);
  return {
    tareas, incidenciasPorTarea, incidencias, sustituciones, sinTarea, modelo, escalado, escaladoPendiente,
    ...(peticionEscalado ? { peticionEscalado } : {}),
    ...(salida.problemaSinResolver !== undefined ? { problemaSinResolver: salida.problemaSinResolver } : {}),
    ...(errorDelArbitro !== undefined ? { errorDelArbitro } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Bucle de crítica

export interface DependenciasBucle extends DependenciasArbitro {
  /** Mediciones técnicas del corte (p. ej., `medirMaster`). */
  medir: (rutaMaster: string, ronda: number) => Promise<Medidas>;
  /** Entradas de los dos críticos para ese corte (hoja comparada, preview, evidencia…). */
  prepararCriticos: (rutaMaster: string, ronda: number, medidas: Medidas) =>
    Promise<{ fidelidad: EntradaCriticoFidelidad; editorial: EntradaCriticoEditorial }>;
  /**
   * Ejecuta las tareas localizadas (puede no haber ninguna) y resuelve los fallos globales de `sinTarea` (exportación).
   * Devuelve la ruta del nuevo corte; el mismo corte sin tareas significa que no hay reparación posible. `null`
   * significa que no hay forma de aplicar las tareas: el bucle para sin volver a criticar el mismo corte.
   */
  reparar: (tareas: AgentTask[], contexto: {
    ronda: number; rutaMaster: string; sinTarea: ResultadoArbitraje['sinTarea']; arbitraje: ResultadoArbitraje;
  }) => Promise<string | null>;
}

export interface EntradaBucle {
  reelId: string;
  revisionHash: string;
  privacidad: PrivacidadDeModelo;
  /** Corte de la ronda 1. */
  rutaMaster: string;
  manifiesto: TimelineManifest;
  contrato: Contrato;
  contextoCreativo?: ContextoRevisionCreativa;
  /** Por defecto, el emparejamiento de la evidencia comparada de cada ronda. */
  segmentoDe?: BaseDeTarea['segmentoDe'];
}

interface ResultadoBucleComun {
  ronda: number;
  corte: string;
  rondas: RondaBucle[];
  arbitrajes: ResultadoArbitraje[];
  /** Desviaciones que el corte final supera por anotación del plan: decisiones que el humano tiene que ver. */
  desviacionesAceptadas: DesviacionAceptada[];
  /** Informes de los dos críticos y validación técnica de la última ronda medida (la parada 4 los enseña). */
  criticas?: { fidelidad: ResultadoCritico; editorial: ResultadoCritico };
  validacion?: { valido: boolean; fallos: Fallo[] };
  revisionCreativa?: RevisionCreativa;
}
export type ResultadoBucle =
  | (ResultadoBucleComun & { estado: 'aprobado' })
  | (ResultadoBucleComun & { estado: 'parada_humana'; peticion: PeticionAlProductor; incidencias: Incidencia[]; motivo: string });

const emparejamiento = (evidencia: EvidenciaComparada): NonNullable<BaseDeTarea['segmentoDe']> => (tramo, banda) => {
  const e = evidencia.tramos.find(t => t.tramo === tramo && t.banda === banda);
  return e ? e.segmentId ?? `${e.banda}.${e.tramoMaster}` : undefined;
};
/** Inverso del emparejamiento: tramo del máster + banda → tramo de la referencia. */
const emparejamientoInverso = (evidencia: EvidenciaComparada): TramoDeReferencia => (tramoMaster, banda) =>
  evidencia.tramos.find(t => t.tramoMaster === tramoMaster && t.banda === banda)?.tramo;

/** `PeticionAlProductor.artefactoRef` exige un Id: una ruta absoluta se cita como `file:<ruta>`, saneada si hace falta. */
function referenciaDeCorte(corte: string): string {
  for (const candidato of [corte, `file:${corte}`]) {
    if (Id.safeParse(candidato).success) return candidato;
  }
  return `file:${corte.replace(/[^a-zA-Z0-9_.:/-]/g, '-')}`;
}

function incidenciasCreativas(revision: RevisionCreativa, evidencia: EvidenciaComparada): Incidencia[] {
  const inicial = evidencia.tramos[0];
  if (!inicial) return [];
  const incidencia = (c: typeof inicial, reparacion: string, responsable: Incidencia['responsable']): Incidencia => ({
    tramo: c.tramo, banda: c.banda, fotogramas: c.fotogramas,
    tiempo: `${c.tiempo.master.tIn.toFixed(2)}-${c.tiempo.master.tOut.toFixed(2)}`,
    ...(c.segmentId ? { segmentId: c.segmentId } : {}),
    responsable, reparacion, gravedad: 'mayor', origen: 'critico',
  });
  const cambios = revision.cambios.filter(c => c.evaluacion === 'empeora').map(cambio => {
    const celda = evidencia.tramos.find(c => c.tramo === cambio.tramo && (!cambio.banda || c.banda === cambio.banda)) ?? inicial;
    return incidencia(celda, `Revisar el cambio «${cambio.propuesta}»: ${cambio.valor}`, cambio.eje === 'idea' ? 'director' : 'editor');
  });
  if (revision.similitud.estado === 'supera_el_limite') {
    cambios.push(incidencia(inicial, `Límite de similitud superado. ${revision.similitud.evidencia.join(' ')} Rediseñar los planos del corte.`, 'director'));
  }
  return cambios;
}

export async function ejecutarBucleDeCritica(deps: DependenciasBucle, entrada: EntradaBucle): Promise<ResultadoBucle> {
  const manifiesto = TimelineManifest.parse(entrada.manifiesto);
  const rondas: RondaBucle[] = [];
  const arbitrajes: ResultadoArbitraje[] = [];
  const parada = (
    ronda: number, corte: string, acumuladas: Incidencia[], motivo: string, desviacionesAceptadas: DesviacionAceptada[],
    peticion?: PeticionAlProductor,
  ): ResultadoBucle => {
    const incidencias = deduplicarIncidencias(acumuladas);
    const aceptadas = desviacionesAceptadas.length === 0 ? 'Desviaciones aceptadas en el corte: ninguna.'
      : `Desviaciones aceptadas en el corte (${desviacionesAceptadas.length}): `
        + desviacionesAceptadas.map(d => `${d.tramo}/${d.banda} anula [${d.anula.join(', ')}]: ${d.motivo}`).join(' | ');
    return {
      estado: 'parada_humana', ronda, corte, rondas, arbitrajes, incidencias, motivo, desviacionesAceptadas, ...ultima,
      peticion: peticion ?? PeticionAlProductor.parse({
        tipo: 'revision_creativa', artefactoRef: referenciaDeCorte(corte),
        objetivo: `Revisión creativa del corte ${corte}: ${motivo} ${incidencias.length} incidencia(s) acumulada(s) en ${rondas.length} ronda(s). `
          + `Último criterio: ${rondas.at(-1)?.criterio.motivos.join(' ') || 'sin motivos.'} ${aceptadas}`,
      }),
    };
  };

  let corte = entrada.rutaMaster;
  let ultima: Pick<ResultadoBucleComun, 'criticas' | 'validacion' | 'revisionCreativa'> = {};
  for (let ronda = 1; ; ronda++) {
    const medidas = await deps.medir(corte, ronda);
    const validacion = validarMaster(medidas, entrada.contrato);
    ultima = { validacion };
    const entradas = await deps.prepararCriticos(corte, ronda, medidas);
    const contextoCreativo = entrada.contextoCreativo;
    const evidencia = entradas.fidelidad.evidencia;
    const copiaExacta = contextoCreativo?.shaReferencia === entradas.fidelidad.revisionHash;
    const desviacionesAceptadas = contextoCreativo ? [] : desviacionesAceptadasDe(entradas.fidelidad.plan, entradas.editorial.plan);
    if (contextoCreativo) ultima.revisionCreativa = evaluarRevisionCreativa(evidencia, contextoCreativo, undefined, copiaExacta);
    let criticas: Awaited<ReturnType<typeof criticarPorSeparado>>;
    try {
      criticas = await criticarPorSeparado(deps, contextoCreativo ? {
        fidelidad: { ...entradas.fidelidad, contextoCreativo }, editorial: { ...entradas.editorial, contextoCreativo },
      } : entradas);
    } catch (error) {
      // Un crítico que no completa (resultado no completado, fallo del modelo o presupuesto agotado) no es un pase ni un
      // suspenso: el bucle se detiene y lo decide el humano.
      if (!(error instanceof CriticoNoCompletado)) throw error;
      const motivo = /[.!?]$/.test(error.message) ? error.message : `${error.message}.`;
      return parada(ronda, corte, [
        ...rondas.flatMap(r => r.incidencias),
        ...(ultima.revisionCreativa ? incidenciasCreativas(ultima.revisionCreativa, evidencia) : []),
      ], motivo, desviacionesAceptadas);
    }
    const revision = contextoCreativo ? evaluarRevisionCreativa(evidencia, contextoCreativo, {
      rasgos: [...(criticas.fidelidad.observaciones?.rasgos ?? []), ...(criticas.editorial.observaciones?.rasgos ?? [])],
      cambios: criticas.editorial.observaciones?.cambios ?? [],
    }, copiaExacta) : undefined;
    if (revision) {
      const adicionales = incidenciasCreativas(revision, evidencia);
      const fidelidad = criticas.fidelidad;
      fidelidad.critica.incidencias.push(...adicionales);
      fidelidad.informe.issues.push(...adicionales.map((i, n) => aIssueDeRevision(i, `creativa-${n + 1}`)));
      if (adicionales.length) fidelidad.informe.verdict = 'needs_correction';
      if (revision.fidelidad.rasgos.some(r => r.estado !== 'conservado')) fidelidad.informe.verdict = 'needs_correction';
    }
    ultima = { criticas, validacion, ...(revision ? { revisionCreativa: revision } : {}) };
    const criterio = criterioDePase([criticas.fidelidad.critica, criticas.editorial.critica], validacion, revision);
    const tramoDeReferencia = emparejamientoInverso(evidencia);
    const incidencias = [
      ...criticas.fidelidad.critica.incidencias, ...criticas.editorial.critica.incidencias,
      ...incidenciasDelValidador(validacion.fallos, manifiesto, tramoDeReferencia).incidencias.map(i => i.incidencia),
    ];
    rondas.push({ ronda, criterio, incidencias, corte, desviacionesAceptadas });
    if (revision?.similitud.estado === 'supera_el_limite') {
      return parada(ronda, corte, rondas.flatMap(r => r.incidencias), 'El corte supera el límite de similitud.', desviacionesAceptadas);
    }
    const decision = decidirBucle(rondas);
    if (decision.accion === 'aprobado') return { estado: 'aprobado', ronda, corte, rondas, arbitrajes, desviacionesAceptadas, ...ultima };
    if (decision.accion === 'parada_humana') {
      const { corte: ultimo, incidencias: acumuladas, desviacionesAceptadas: aceptadas } = decision.parada!;
      return parada(ronda, ultimo, acumuladas, `${ronda} rondas sin pase.`, aceptadas);
    }
    const arbitraje = await arbitrar(deps, {
      reelId: entrada.reelId, revisionHash: entrada.revisionHash, privacidad: entrada.privacidad, criticas, validacion, manifiesto,
      rutaMaster: corte, ronda, segmentoDe: entrada.segmentoDe ?? emparejamiento(entradas.fidelidad.evidencia), tramoDeReferencia,
    });
    arbitrajes.push(arbitraje);
    // Escalado a Argon pendiente de autorización y nada localizado que reparar: lo decide el humano (petición de gasto).
    // Con autorización, el Productor reanuda el bucle con `autorizarArgon` que concede el encargo `peticion.taskId`.
    if (arbitraje.peticionEscalado && arbitraje.tareas.length === 0) {
      return parada(ronda, corte, rondas.flatMap(r => r.incidencias),
        `escalado del árbitro a Argon pendiente de autorización (${arbitraje.peticionEscalado.estimadoUsd.toFixed(4)} USD estimados): `
          + `${arbitraje.problemaSinResolver}`,
        desviacionesAceptadas, arbitraje.peticionEscalado);
    }
    const nuevo = await deps.reparar(arbitraje.tareas, { ronda, rutaMaster: corte, sinTarea: arbitraje.sinTarea, arbitraje });
    if (nuevo === null) {
      return parada(ronda, corte, rondas.flatMap(r => r.incidencias),
        `reparación automática no disponible: ${arbitraje.tareas.length} tarea(s) localizada(s) sin aplicador; lo decide la persona.`, desviacionesAceptadas);
    }
    // Sin tareas y con el mismo corte, otra ronda mediría exactamente lo mismo.
    if (arbitraje.tareas.length === 0 && nuevo === corte) {
      return parada(ronda, corte, rondas.flatMap(r => r.incidencias), 'sin reparación posible: mismo corte.', desviacionesAceptadas);
    }
    corte = nuevo;
  }
}
