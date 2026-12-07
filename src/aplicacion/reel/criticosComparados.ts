/**
 * Fase 8, tarea 6 · Los dos críticos Hydrogen del reel (fidelidad y editorial/social), con contextos aislados.
 *
 * Cada crítico puntúa por tramo (de la referencia) y banda (del máster) con la rúbrica de posts (`Critica` de
 * `src/dominio/arte/rubrica.ts`, sobre el fotograma del máster en ese tramo/banda, con la dimensión `referencia`) y añade
 * cuatro ejes temporales en la misma escala 0–4. La conversión a `CriticaComparada` es determinista y separa dos ejes:
 *
 * - calidad (0–10) = 0,7 · nota(rúbrica sin `referencia`)/10 + 0,3 · media(ritmo, aparicionDeCapas, continuidadDeLuz)·10/4.
 *   El 70/30 respeta que la rúbrica de oficio es la base (seis dimensiones de posts) y lo temporal la corrige.
 * - parecido (0–10) = 0,4 · referencia·10/4 + 0,3 · parecidoPorTramo·10/4 + 0,3 · compararFichas(ref, máster)·10.
 *   Si falta la ficha del máster o la de la referencia, ese término no cuenta (los pesos restantes se renormalizan a 4/7 y
 *   3/7) y se anota en `anotaciones` del desglose y en el motivo del informe. Los dos críticos piden `fichaMaster` (el
 *   editorial también tiene la hoja comparada), así que el término cuenta igual en ambos cuando la devuelven.
 *
 * El editorial hace dos lecturas (`LecturasEditoriales`): en silencio, solo con la hoja del preview, y con sonido, sumando
 * el audio medido; cada incidencia suya dice a cuál pertenece. Las incidencias del modelo deben caer en `esperados`.
 *
 * Después, nota final = min(modelo, techo de evidencia) (`aplicarTechos(…, techosDeEvidencia(…))`), y se añaden las
 * incidencias de evidencia y las de desviaciones no anotadas (`marcarDesviacionesNoAnotadas`).
 *
 * Aislamiento: cada pasada construye su contexto solo desde su propia entrada; no hay estado compartido entre ellas y el
 * informe de una nunca entra en la otra. Los datos se copian en profundidad (`structuredClone`) y los medios se codifican a
 * base64 al construir el contexto, así que mutar después las entradas no altera lo enviado. Llamadas a modelo solo por `ModelRouter.ejecutar`, perfil Hydrogen.
 */
import { z } from 'zod';
import type { SalidaHojaComparada } from '../../adaptadores/video/hojaComparada.js';
import { Critica, DIMENSION_REFERENCIA, DIMENSIONES, nota, Puntuacion as NivelDeRubrica } from '../../dominio/arte/rubrica.js';
import { Inventario } from '../../dominio/brief.js';
import { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { VisualReviewReport } from '../../dominio/reel/contratos/revision.js';
import {
  aIssueDeRevision, CriticaComparada, Desviacion, Incidencia, marcarDesviacionesNoAnotadas, PlanAnotado, type Puntuacion, UMBRAL,
} from '../../dominio/reel/criticaComparada.js';
import { aplicarTechos, claveDeTecho, distanciaDePaletas, EvidenciaComparada, techosDeEvidencia } from '../../dominio/reel/evidenciaComparada.js';
import { ObservacionesCreativas, type ContextoRevisionCreativa, type FotogramaMostrado } from '../../dominio/reel/revisionCreativa.js';
import { FichaReferencia } from '../../dominio/referencia.js';
import { FalloDeModelo, type MedioDeModelo, type PrivacidadDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { type ModelRouter, PresupuestoDeModeloInsuficiente, type PresupuestoDeModelos } from './modelRouter.js';
import { PERFILES_DE_GENERACION } from './perfilesDeGeneracion.js';

// ---------------------------------------------------------------------------------------------------------------------
// Esquema de salida del modelo

const Id = z.string().min(1);

const EjesDeOficio = z.strictObject({
  ritmo: NivelDeRubrica.describe('Claridad y cadencia de cortes y cambios visuales en este reel (cada 2–4 s, gancho ≤ 3 s).'),
  aparicionDeCapas: NivelDeRubrica.describe('Cuándo y cómo entran y salen fondo, texto y sujeto, y su orden de capas.'),
  continuidadDeLuz: NivelDeRubrica.describe('La luz y la paleta se sostienen dentro del tramo y casan con el tramo vecino.'),
});
export const EjesTemporales = EjesDeOficio.extend({
  parecidoPorTramo: NivelDeRubrica.describe('Este tramo/banda se reconoce como el mismo momento de la referencia.'),
});
export type EjesTemporales = z.infer<typeof EjesTemporales>;

export const CeldaDeCritica = z.strictObject({
  tramo: Id.describe('Id del tramo de la referencia.'),
  banda: Id.describe('Id de la banda del máster.'),
  critica: Critica,
  temporales: EjesTemporales,
  fichaMaster: FichaReferencia.optional().describe('Ficha del fotograma del máster en este tramo/banda, como la de la referencia.'),
});
export type CeldaDeCritica = z.infer<typeof CeldaDeCritica>;

/** Las dos lecturas del crítico editorial: en silencio (solo la hoja del preview) y con sonido (más el audio medido). */
export const LecturasEditoriales = z.strictObject({
  enSilencio: z.string().min(8).max(400).describe('Lo que se entiende viendo solo la hoja del preview a 360 px, sin sonido.'),
  conSonido: z.string().min(8).max(400).describe('Lo que cambia al sumar el audio (LUFS, dBTP, silencios).'),
  /** A qué lectura pertenece cada incidencia, en el mismo orden que `incidencias`. */
  porIncidencia: z.array(z.enum(['en_silencio', 'con_sonido', 'ambas'])),
});
export type LecturasEditoriales = z.infer<typeof LecturasEditoriales>;

const BaseDeRespuesta = z.strictObject({
  porTramo: z.array(CeldaDeCritica).min(1),
  incidencias: z.array(Incidencia),
  lecturas: LecturasEditoriales.optional().describe('Obligatorio en el crítico editorial.'),
});
const RespuestaDeOficio = BaseDeRespuesta.extend({
  porTramo: z.array(CeldaDeCritica.extend({ temporales: EjesDeOficio })).min(1),
  observaciones: ObservacionesCreativas,
});
type RespuestaDeOficio = z.infer<typeof RespuestaDeOficio>;

function comprobarRespuesta(
  { porTramo, incidencias, lecturas }: Pick<RespuestaDeOficio, 'porTramo' | 'incidencias' | 'lecturas'>,
  ctx: z.RefinementCtx, comparativa: boolean,
) {
  if (lecturas && lecturas.porIncidencia.length !== incidencias.length) {
    ctx.addIssue({ code: 'custom', path: ['lecturas', 'porIncidencia'], message: 'Una lectura por incidencia, en el mismo orden.' });
  }
  const vistas = new Set<string>();
  for (const [i, c] of porTramo.entries()) {
    const k = claveDeTecho(c.tramo, c.banda);
    if (vistas.has(k)) ctx.addIssue({ code: 'custom', path: ['porTramo', i], message: 'Solo una crítica por tramo y banda.' });
    vistas.add(k);
    if (comparativa && !c.critica.puntuaciones.referencia) {
      ctx.addIssue({ code: 'custom', path: ['porTramo', i, 'critica', 'puntuaciones', 'referencia'], message: 'Falta la dimensión referencia.' });
    }
  }
  for (const [i, inc] of incidencias.entries()) {
    try {
      aIssueDeRevision(inc, 'comprobacion');
    } catch (error) {
      ctx.addIssue({ code: 'custom', path: ['incidencias', i], message: (error as Error).message });
    }
  }
}

export const RespuestaCriticoReel = BaseDeRespuesta.superRefine((r, ctx) => comprobarRespuesta(r, ctx, true));
export type RespuestaCriticoReel = z.infer<typeof RespuestaCriticoReel>;

/** La del editorial exige sus dos lecturas. */
export const RespuestaCriticoEditorial = RespuestaCriticoReel.superRefine(({ lecturas }, ctx) => {
  if (!lecturas) ctx.addIssue({ code: 'custom', path: ['lecturas'], message: 'El crítico editorial debe dar las lecturas en silencio y con sonido.' });
});
const RespuestaCreativa = RespuestaDeOficio.superRefine((r, ctx) => comprobarRespuesta(r, ctx, false));
const RespuestaCreativaEditorial = RespuestaCreativa.superRefine(({ lecturas }, ctx) => {
  if (!lecturas) ctx.addIssue({ code: 'custom', path: ['lecturas'], message: 'El crítico editorial debe dar las lecturas en silencio y con sonido.' });
});

// ---------------------------------------------------------------------------------------------------------------------
// Conversión determinista

const redondear = (n: number) => Math.round(n * 100) / 100;
const sobreDiez = (nivel: number) => (nivel * 10) / 4;
const PESOS_FICHA = { familia: 0.3, capas: 0.25, roles: 0.2, paleta: 0.25 } as const;
/** Distancia OKLab de paletas a la que la similitud de paleta es 0 (el doble del umbral de luz `UMBRAL_LUZ.paleta`, 0,07). */
const DISTANCIA_PALETA_NULA = 0.14;

const jaccard = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>) => {
  const union = new Set([...a, ...b]);
  return union.size === 0 ? 1 : [...a].filter(x => b.has(x)).length / union.size;
};
const palabras = (capas: readonly string[]) => new Set(capas.flatMap(c =>
  c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4)));

/**
 * Parecido estructural de dos fichas (0–1), sobre los campos comparables de `FichaReferencia`:
 * familia (0,3, igualdad) · capas (0,25: mitad proporción de número de capas, mitad Jaccard de palabras ≥ 4 letras) ·
 * roles tipográficos (0,2, Jaccard de roles) · paleta (0,25: 1 − distancia OKLab media simétrica / 0,14, acotado a 0–1).
 * Otros campos (retícula, foto, lectura) son texto libre sin medida comparable y no cuentan.
 */
export function compararFichas(ref: FichaReferencia, master: FichaReferencia): number {
  const familia = ref.familia === master.familia ? 1 : 0;
  const [nr, nm] = [ref.capas.length, master.capas.length];
  const capas = 0.5 * (Math.min(nr, nm) / Math.max(nr, nm)) + 0.5 * jaccard(palabras(ref.capas), palabras(master.capas));
  const roles = jaccard(new Set(ref.tipografia.map(t => t.rol)), new Set(master.tipografia.map(t => t.rol)));
  const conPeso = (f: FichaReferencia) => f.paleta.map(c => ({ hex: c.hex, peso: 1 }));
  const paleta = Math.max(0, 1 - distanciaDePaletas(conPeso(ref), conPeso(master)) / DISTANCIA_PALETA_NULA);
  return redondear(PESOS_FICHA.familia * familia + PESOS_FICHA.capas * capas + PESOS_FICHA.roles * roles + PESOS_FICHA.paleta * paleta);
}

/** Lo justo del análisis de referencia para comparar fichas (`AnalisisDeReferencia` encaja). */
export interface FichasDeReferencia {
  tramos: ReadonlyArray<{ id: string; porBanda: ReadonlyArray<{ bandaId: string; ficha: FichaReferencia }> }>;
}
/** Banda de la referencia emparejada con (tramo, banda del máster). Por defecto, la misma id. */
export type BandaDeReferencia = (tramo: string, bandaMaster: string) => string | undefined;

export interface DesgloseDePuntuacion extends Puntuacion {
  oficio: number;
  temporal: number;
  referencia: number;
  parecidoPorTramo: number;
  /** compararFichas × 10, o null si no se pudo comparar. */
  fichas: number | null;
  anotaciones: string[];
}

export function desglosarPuntuaciones(
  respuesta: RespuestaCriticoReel, analisisReferencia?: FichasDeReferencia, bandaReferencia: BandaDeReferencia = (_t, b) => b,
): DesgloseDePuntuacion[] {
  return respuesta.porTramo.map(({ tramo, banda, critica, temporales, fichaMaster }) => {
    const { referencia: dimRef, ...oficioSolo } = critica.puntuaciones;
    const oficio = nota(oficioSolo) / 10;
    const temporal = sobreDiez((temporales.ritmo.nivel + temporales.aparicionDeCapas.nivel + temporales.continuidadDeLuz.nivel) / 3);
    const calidad = redondear(0.7 * oficio + 0.3 * temporal);

    const anotaciones: string[] = [];
    const referencia = sobreDiez(dimRef?.nivel ?? 0);
    if (!dimRef) anotaciones.push('Sin dimensión referencia en la rúbrica: cuenta como 0.');
    const parecidoPorTramo = sobreDiez(temporales.parecidoPorTramo.nivel);
    let fichaRef: FichaReferencia | undefined;
    if (!analisisReferencia) anotaciones.push('Fichas sin comparar: falta el análisis de referencia.');
    else {
      const idRef = bandaReferencia(tramo, banda);
      fichaRef = analisisReferencia.tramos.find(t => t.id === tramo)?.porBanda.find(b => b.bandaId === idRef)?.ficha;
      if (!fichaRef) anotaciones.push(`Fichas sin comparar: la referencia no tiene ficha de ${tramo}/${idRef ?? '¿?'}.`);
    }
    if (!fichaMaster) anotaciones.push('Fichas sin comparar: el crítico no devolvió fichaMaster.');
    const fichas = fichaRef && fichaMaster ? redondear(compararFichas(fichaRef, fichaMaster) * 10) : null;
    const parecido = redondear(fichas === null
      ? (0.4 * referencia + 0.3 * parecidoPorTramo) / 0.7
      : 0.4 * referencia + 0.3 * parecidoPorTramo + 0.3 * fichas);
    return { tramo, banda, calidad, parecido, oficio, temporal, referencia, parecidoPorTramo, fichas, anotaciones };
  });
}

function criticaDeOficio(respuesta: RespuestaDeOficio, critico: CriticaComparada['critico']): CriticaComparada {
  const puntuaciones = respuesta.porTramo.map(({ tramo, banda, critica, temporales }) => {
    const { referencia: _referencia, ...oficio } = critica.puntuaciones;
    const temporal = sobreDiez((temporales.ritmo.nivel + temporales.aparicionDeCapas.nivel + temporales.continuidadDeLuz.nivel) / 3);
    return { tramo, banda, calidad: redondear(0.7 * nota(oficio) / 10 + 0.3 * temporal), parecido: 0 };
  });
  return CriticaComparada.parse({ critico, puntuaciones, incidencias: respuesta.incidencias });
}

/** Respuesta del modelo → `CriticaComparada` (sin techos). Las incidencias del modelo quedan con origen `critico`. */
export function aCriticaComparada(
  respuesta: RespuestaCriticoReel, critico: CriticaComparada['critico'], analisisReferencia?: FichasDeReferencia,
  bandaReferencia?: BandaDeReferencia,
): CriticaComparada {
  const r = RespuestaCriticoReel.parse(respuesta);
  return CriticaComparada.parse({
    critico,
    puntuaciones: desglosarPuntuaciones(r, analisisReferencia, bandaReferencia)
      .map(({ tramo, banda, calidad, parecido }) => ({ tramo, banda, calidad, parecido })),
    incidencias: r.incidencias.map(i => ({ ...i, origen: 'critico' as const })),
  });
}

/** Emparejamiento banda del máster → banda de la referencia que fija la evidencia medida (por orden). */
export function emparejamientoDeEvidencia(evidencia: EvidenciaComparada): BandaDeReferencia {
  return (tramo, banda) => evidencia.tramos.find(e => e.tramo === tramo && e.banda === banda)?.bandaReferencia;
}

/** Resumen de la evidencia determinista que ve el crítico de fidelidad (medidas, no techos). */
export function resumirEvidencia(evidencia: EvidenciaComparada) {
  return {
    esperados: evidencia.esperados,
    tramos: evidencia.tramos.map(e => ({
      tramo: e.tramo, banda: e.banda, tramoMaster: e.tramoMaster, bandaReferencia: e.bandaReferencia, segmentId: e.segmentId,
      tiempoMaster: e.tiempo.master, fotogramas: e.fotogramas, equivalente: e.equivalente,
      videoReal: e.master?.videoReal.esVideoReal ?? null, rigidez: e.master?.movimiento.rigidez ?? null,
      duplicadoDe: e.master?.movimiento.duplicadoDe ?? null,
      puntuacionMovimiento: e.puntuacionMovimiento, puntuacionTrayectoria: e.puntuacionTrayectoria, luz: e.luz,
    })),
    rotulos: evidencia.rotulos.map(r => ({
      texto: r.texto, banda: r.banda, tramos: r.tramos, errorAnchoPct: r.tipografia.errorAnchoPct, conforme: r.tipografia.conforme,
      capas: r.capas.map(c => ({ tramo: c.tramo, rotuloDelante: c.rotuloDelante, referenciaDelante: c.referenciaDelante })),
    })),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pasadas

export interface DependenciasCriticos {
  router: ModelRouter;
  presupuesto: PresupuestoDeModelos;
}

type Bytes = Uint8Array;

interface EntradaComun {
  reelId: string;
  revisionHash: string;
  privacidad: PrivacidadDeModelo;
  /** Id del máster criticado (`VisualReviewReport.assetId`). */
  assetId: string;
  plan: PlanAnotado;
  desviaciones: Desviacion[];
  hojaComparada: { png: Bytes; indice: z.infer<typeof SalidaHojaComparada>['celdas'] };
  evidencia: EvidenciaComparada;
  analisisReferencia?: FichasDeReferencia;
  contextoCreativo?: ContextoRevisionCreativa;
  maxOutputTokens?: number;
}

export interface EntradaCriticoFidelidad extends EntradaComun {
  inventario: Inventario;
  fotogramasMaster: { fotograma: number; png: Bytes }[];
}

export interface EntradaCriticoEditorial extends EntradaComun {
  /** Hoja de fotogramas del preview a 360 px (`generarPreviewMovil`). */
  previewHoja: Bytes;
  audio: { lufs: number; dbtp: number; silencios?: { inicioS: number; finS: number }[] };
}

export interface ResultadoCritico {
  critica: CriticaComparada;
  informe: VisualReviewReport;
  desglose: DesgloseDePuntuacion[];
  observaciones?: ObservacionesCreativas;
  fotogramasMostrados?: readonly FotogramaMostrado[];
  /** Solo en el editorial: lectura en silencio, con sonido y a cuál pertenece cada incidencia del modelo. */
  lecturas?: LecturasEditoriales;
}

const png = (bytes: Bytes): MedioDeModelo => ({ mimeType: 'image/png', data: Buffer.from(bytes).toString('base64') });
const comoId = (s: string) => s.replace(/[^a-zA-Z0-9_.:/-]/g, '-').replace(/^[^a-zA-Z0-9]+/, '') || 'x';

const RUBRICA = {
  escala: '0 roto · 1 genérico · 2 previsible · 3 decidido · 4 de agencia (enteros).',
  dimensiones: { ...Object.fromEntries(Object.entries(DIMENSIONES).map(([d, v]) => [d, v.describe])), referencia: DIMENSION_REFERENCIA.describe },
  temporales: Object.fromEntries(Object.entries(EjesTemporales.shape).map(([d, v]) => [d, v.description])),
};

const OBJETIVOS = {
  fidelidad: 'Crítico de fidelidad: compara el máster con la referencia en la hoja lado a lado. Una crítica de la rúbrica por tramo de la '
    + 'referencia y banda del máster (las de evidencia.esperados), con la dimensión referencia y los ejes temporales; fichaMaster si '
    + 'puedes. Cada incidencia con tiempo, fotogramas, responsable y reparación, en un tramo y banda de evidencia.esperados. Una '
    + 'desviación no anotada en el plan es mayor.',
  editorial: 'Crítico editorial/social: juzga el reel en móvil (preview a 360 px), con sonido y en silencio: gancho ≤ 3 s, cambio visual '
    + 'cada 2–4 s, cierre de 3 s, zonas seguras (150 px arriba, 380 abajo, 120 a la derecha). Una crítica por tramo y banda '
    + '(las de esperados), con la dimensión referencia y los ejes temporales; fichaMaster del fotograma del máster en la hoja comparada si '
    + 'puedes. Haz dos lecturas y devuélvelas en lecturas: enSilencio (solo la hoja del preview) y conSonido (sumando datos.audio); '
    + 'lecturas.porIncidencia dice a cuál pertenece cada incidencia. Cada incidencia con tiempo, fotogramas, responsable y reparación, '
    + 'en un tramo y banda de esperados. No inventes métricas.',
} as const;

/** El crítico devolvió un resultado no completado: el bucle lo convierte en parada humana con este motivo. */
export class CriticoNoCompletado extends Error {
  constructor(readonly critico: CriticaComparada['critico'], readonly detalle: string, opciones?: { cause: unknown }) {
    super(`El crítico de ${critico} no completó: ${detalle}`, opciones);
    this.name = 'CriticoNoCompletado';
  }
}

async function pasada(
  deps: DependenciasCriticos, critico: CriticaComparada['critico'], entrada: EntradaComun, datos: Record<string, unknown>, medios: MedioDeModelo[],
): Promise<ResultadoCritico> {
  const evidencia = EvidenciaComparada.parse(entrada.evidencia);
  const plan = PlanAnotado.parse(entrada.plan);
  const desviaciones = z.array(Desviacion).parse(entrada.desviaciones);
  const rol = critico === 'fidelidad' ? 'visual_fidelity' : 'editorial_social';
  const creativo = entrada.contextoCreativo;
  const objetivo = creativo ? 'Evalúa el oficio del propio máster en cada celda indicada. Califica el ritmo, capas, luz y legibilidad '
    + 'según lo que necesita la pieza. Usa la hoja lado a lado para los rasgos elegidos y para localizar cambios efectivos. '
    + 'En observaciones.rasgos usa solo IDs elegidos e indica la evidencia; gancho y emoción requieren una observación concreta. '
    + 'En observaciones.cambios describe referencia, propuesta visible y aporte a la idea/fotografía/edición. '
    + 'Ubica el cambio con tramo, banda si aplica y evidencia.fotograma (uno de los fotogramas mostrados de esa celda de la hoja comparada). '
    + 'En evidencia.observacion concreta qué se ve en ese fotograma que verifica el aporte; omite evidencia si no se puede comprobar. '
    + 'Indica indiceDeclarado para los cambios presentes en el concepto. Señala una incidencia solo si empeora la pieza. '
    + (critico === 'editorial' ? 'Juzga el preview a 360 px, gancho ≤ 3 s, cierre de 3 s, zonas seguras (150 px arriba, 380 abajo, 120 a la derecha) y explica las lecturas en silencio y con sonido.' : '')
    : OBJETIVOS[critico];
  const taskId = `critica-${critico}`;
  const tarea = AgentTask.parse({
    taskId, reelId: entrada.reelId, revisionHash: entrada.revisionHash, agentRole: rol, objective: objetivo,
    inputs: [comoId(entrada.assetId)], allowedTools: [], allowedEffects: [], outputSchema: creativo ? 'RespuestaCreativa' : 'RespuestaCriticoReel',
    modelPolicy: { preferred: 'hydrogen', maxEscalation: 'hydrogen' },
    budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
    generacion: { ...PERFILES_DE_GENERACION.planos, ...(entrada.maxOutputTokens ? { maxOutputTokens: entrada.maxOutputTokens } : {}) },
  });
  const rejilla = creativo ? [...evidencia.tramos.map(e => ({ tramo: e.tramo, banda: e.banda })), ...(evidencia.sobrantes ?? [])] : evidencia.esperados;
  const esperados = new Set(rejilla.map(e => claveDeTecho(e.tramo, e.banda)));
  const elegidos = new Set(creativo?.lectura?.conservarIds);
  const rasgos = [...(creativo?.lectura?.mecanismos ?? []), ...(creativo?.lectura?.recursos ?? [])].filter(r => elegidos.has(r.id));
  const rubrica = creativo ? {
    escala: RUBRICA.escala,
    dimensiones: Object.fromEntries(Object.entries(DIMENSIONES).map(([d, v]) => [d, v.describe])),
    temporales: Object.fromEntries(Object.entries(EjesDeOficio.shape).map(([d, v]) => [d, v.description])),
  } : RUBRICA;
  const esquema = creativo ? (critico === 'editorial' ? RespuestaCreativaEditorial : RespuestaCreativa)
    : (critico === 'editorial' ? RespuestaCriticoEditorial : RespuestaCriticoReel);
  const fotogramasMostrados = creativo ? entrada.hojaComparada.indice.flatMap(c =>
    c.fotogramaMaster === undefined ? [] : [{ tramo: c.tramoId, banda: c.bandaId, fotograma: c.fotogramaMaster }]) : [];
  const resultado = await deps.router.ejecutar<RespuestaCriticoReel | RespuestaDeOficio>(
    tarea, { privacidad: entrada.privacidad, datos: {
      rubrica: structuredClone(rubrica), ...datos, esperados: rejilla,
      ...(creativo ? {
        rasgosElegidos: rasgos, cambiosDeclarados: creativo.concepto,
        fotogramasMostrados: fotogramasMostrados.map(c => ({ ...c, tiempoS: c.fotograma / evidencia.master.fps })),
      } : {}),
    }, medios }, esquema, deps.presupuesto, {
      validarSalida: (salida) => {
        const claves = salida.porTramo.map(c => claveDeTecho(c.tramo, c.banda));
        const faltan = [...esperados].filter(k => !claves.includes(k));
        const sobran = claves.filter(k => !esperados.has(k));
        if (faltan.length || sobran.length) {
          const leer = (k: string) => k.replace('\u0000', '/');
          throw new Error(`La crítica debe cubrir exactamente evidencia.esperados: faltan [${faltan.map(leer).join(', ')}], sobran [${sobran.map(leer).join(', ')}].`);
        }
        const ajenas = salida.incidencias.filter(i => !esperados.has(claveDeTecho(i.tramo, i.banda)));
        if (ajenas.length) {
          throw new Error(`Incidencias fuera de evidencia.esperados: [${ajenas.map(i => `${i.tramo}/${i.banda}`).join(', ')}].`);
        }
        if ('observaciones' in salida) {
          for (const rasgo of salida.observaciones.rasgos) {
            if (!elegidos.has(rasgo.id)) throw new Error(`Rasgo sin elegir: ${rasgo.id}.`);
          }
          for (const cambio of salida.observaciones.cambios) {
            if (cambio.indiceDeclarado !== undefined && cambio.indiceDeclarado >= (creativo?.concepto?.cambia?.length ?? 0)) {
              throw new Error(`Índice de cambio ajeno al concepto: ${cambio.indiceDeclarado}.`);
            }
            if (cambio.tramo && !rejilla.some(c => c.tramo === cambio.tramo && (!cambio.banda || c.banda === cambio.banda))) {
              throw new Error(`Cambio fuera del corte: ${cambio.tramo}/${cambio.banda ?? ''}.`);
            }
          }
        }
      },
    });
  if (resultado.status !== 'completed') throw new CriticoNoCompletado(critico, resultado.issues[0]?.description ?? resultado.status);
  if (creativo) {
    const respuesta = RespuestaCreativa.parse(resultado.salida);
    const critica = criticaDeOficio(respuesta, critico);
    return {
      critica, desglose: [], observaciones: respuesta.observaciones, fotogramasMostrados,
      informe: informeDe(critica, [], undefined, entrada, resultado.usage.model, rol),
      ...(critico === 'editorial' && respuesta.lecturas ? { lecturas: respuesta.lecturas } : {}),
    };
  }
  const respuesta = RespuestaCriticoReel.parse(resultado.salida);

  const bandaReferencia = emparejamientoDeEvidencia(evidencia);
  const desglose = desglosarPuntuaciones(respuesta, entrada.analisisReferencia, bandaReferencia);
  const base = aCriticaComparada(respuesta, critico, entrada.analisisReferencia, bandaReferencia);
  const conDesviaciones = { ...base, incidencias: [...base.incidencias, ...marcarDesviacionesNoAnotadas(desviaciones, plan)] };
  const techos = techosDeEvidencia(evidencia, plan);
  const critica = CriticaComparada.parse(aplicarTechos(conDesviaciones, techos));
  return {
    critica, desglose, informe: informeDe(critica, desglose, techos, entrada, resultado.usage.model, rol),
    ...(critico === 'editorial' && respuesta.lecturas ? { lecturas: respuesta.lecturas } : {}),
  };
}

function informeDe(
  critica: CriticaComparada, desglose: DesgloseDePuntuacion[], techos: ReturnType<typeof techosDeEvidencia> | undefined, entrada: EntradaComun,
  modelo: string, rol: 'visual_fidelity' | 'editorial_social',
): VisualReviewReport {
  const techoDe = (t: string, b: string) => techos?.techos.find(x => claveDeTecho(x.tramo, x.banda) === claveDeTecho(t, b));
  const sinVerificar = techos && critica.puntuaciones.some(p => {
    const t = techoDe(p.tramo, p.banda);
    return !t || t.motivos.some(m => m.startsWith('UNVERIFIED'));
  });
  const aprobado = critica.puntuaciones.every(p => p.calidad >= UMBRAL && (!techos || p.parecido >= UMBRAL))
    && !critica.incidencias.some(i => i.gravedad === 'mayor');
  const fotogramas = (t: string, b: string) => entrada.evidencia.tramos.find(e => e.tramo === t && e.banda === b)?.fotogramas ?? [];
  return VisualReviewReport.parse({
    reviewId: comoId(`revision-${critica.critico}:${entrada.reelId}:${entrada.revisionHash.replace(/^sha256:/, '').slice(0, 12)}`),
    assetId: comoId(entrada.assetId),
    reviewerRole: rol,
    model: comoId(modelo),
    verdict: sinVerificar ? 'blocked' : aprobado ? 'passes' : 'needs_correction',
    // Nota del informe: la peor celda en su peor eje (una sola celda floja impide el pase).
    score: Math.min(...critica.puntuaciones.map(p => techos ? Math.min(p.calidad, p.parecido) : p.calidad)),
    issues: critica.incidencias.map((i, n) => aIssueDeRevision(i, `${critica.critico}-${n + 1}`)),
    ...(!techos ? { criterio: 'oficio' } : {}),
    parecidoConReferencia: techos ? critica.puntuaciones.map(p => {
      const d = desglose.find(x => x.tramo === p.tramo && x.banda === p.banda);
      const techo = techoDe(p.tramo, p.banda);
      const motivo = [
        d ? `Modelo: referencia ${d.referencia}/10, parecido del tramo ${d.parecidoPorTramo}/10, fichas ${d.fichas ?? 'sin comparar'}.` : '',
        ...(d?.anotaciones ?? []),
        ...(techo?.motivos ?? []),
        `Parecido final ${p.parecido}/10.`,
      ].filter(Boolean).join(' ');
      return {
        tramoId: comoId(p.tramo), bandaId: comoId(p.banda), score: p.parecido, motivo,
        evidenceRefs: [comoId(`hoja-comparada:${p.tramo}/${p.banda}`), ...fotogramas(p.tramo, p.banda).map(f => `master:f${f}`)],
      };
    }) : [],
  });
}

/** Crítico de fidelidad: inventario confirmado, plan y desviaciones, índice de la hoja y evidencia resumida; hoja y fotogramas clave. */
export async function criticarFidelidad(deps: DependenciasCriticos, entrada: EntradaCriticoFidelidad): Promise<ResultadoCritico> {
  const inventario = Inventario.parse(entrada.inventario);
  if (inventario.estado !== 'CONFIRMADO') throw new Error('El crítico de fidelidad requiere un inventario confirmado por el usuario.');
  const evidencia = EvidenciaComparada.parse(entrada.evidencia);
  const mediciones = entrada.contextoCreativo
    ? evidencia.tramos.map(e => ({ tramo: e.tramo, banda: e.banda, tiempo: e.tiempo.master, fotogramas: e.fotogramas, master: e.master }))
    : resumirEvidencia(evidencia);
  const datos = {
    inventario: structuredClone(inventario),
    ...(!entrada.contextoCreativo ? { plan: structuredClone(entrada.plan), desviaciones: structuredClone(entrada.desviaciones) } : {}),
    indiceHoja: structuredClone(entrada.hojaComparada.indice),
    evidencia: structuredClone(mediciones),
  };
  const medios = [png(entrada.hojaComparada.png), ...entrada.fotogramasMaster.map(f => png(f.png))];
  return pasada(deps, 'fidelidad', entrada, datos, medios);
}

/** Crítico editorial/social: plan y desviaciones, índice de la hoja y audio; hoja del preview a 360 px y hoja comparada. Sin inventario. */
export async function criticarEditorial(deps: DependenciasCriticos, entrada: EntradaCriticoEditorial): Promise<ResultadoCritico> {
  const { lufs, dbtp, silencios } = entrada.audio;
  const datos = {
    ...(!entrada.contextoCreativo ? { plan: structuredClone(entrada.plan), desviaciones: structuredClone(entrada.desviaciones) } : {}),
    indiceHoja: structuredClone(entrada.hojaComparada.indice),
    esperados: structuredClone(entrada.evidencia.esperados),
    audio: { lufs, dbtp, ...(silencios ? { silencios: structuredClone(silencios) } : {}) },
  };
  return pasada(deps, 'editorial', entrada, datos, [png(entrada.previewHoja), png(entrada.hojaComparada.png)]);
}

/** Las dos pasadas en paralelo, cada una desde su propia entrada: ningún resultado de una entra en la otra. */
export async function criticarPorSeparado(
  deps: DependenciasCriticos, entradas: { fidelidad: EntradaCriticoFidelidad; editorial: EntradaCriticoEditorial },
): Promise<{ fidelidad: ResultadoCritico; editorial: ResultadoCritico }> {
  // Un fallo del modelo o del presupuesto en una pasada se etiqueta con su crítico (`CriticoNoCompletado`, con la causa).
  const etiquetar = (critico: CriticaComparada['critico']) => (error: unknown): never => {
    if (error instanceof FalloDeModelo || error instanceof PresupuestoDeModeloInsuficiente) {
      throw new CriticoNoCompletado(critico, error.message, { cause: error });
    }
    throw error;
  };
  const [fidelidad, editorial] = await Promise.all([
    criticarFidelidad(deps, entradas.fidelidad).catch(etiquetar('fidelidad')),
    criticarEditorial(deps, entradas.editorial).catch(etiquetar('editorial')),
  ]);
  return { fidelidad, editorial };
}
