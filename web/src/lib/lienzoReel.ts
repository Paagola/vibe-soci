/**
 * El lienzo del reel, sin DOM: qué nodos hay, en qué estado está cada uno según la vista del Productor, dónde se dibujan,
 * cómo se unen y qué agentes se ven encima. Todo sale de la vista que manda el servidor (`VistaDeReelWeb`); aquí no se
 * inventa ningún estado. Sin importaciones (salvo tipos, que se borran) para que las pruebas (`tsx --test`) lo carguen tal cual.
 */
import type { ConformidadWeb, EncargoWeb, GastoPorPlanoWeb } from './encargoReel.js';

// ------------------------------------------------------------------ La vista que llega del servidor (lo que se usa)

export type ParadaDeReel = 'concepto' | 'fotogramas' | 'control_tanda' | 'master';
export type PasoDeReel =
  | 'analisis' | 'direccion' | 'parada_concepto' | 'generacion' | 'parada_fotogramas' | 'parada_control_tanda'
  | 'montaje' | 'critica' | 'parada_master' | 'entrega' | 'entregado' | 'bloqueado';
export type EstadoDeParadaWeb = 'sin_mostrar' | 'pendiente' | 'aprobada' | 'caducada';

export interface ElementoDeInventario { nombre: string; estado?: string; recuento?: number; origen?: string }
export interface InventarioDePlato { platoId: string; nombre: string; estado: string; elementos: ElementoDeInventario[] }
export interface ConceptoDeReel {
  id: string; titular: string; gancho: string; mecanismo: string; prueba?: string;
  fuenteInventario?: string[]; escaletaResumida?: string[];
  conserva?: string[]; cambia?: string[]; porQueCambia?: string;
}
export interface EvidenciaDeLectura { tramoId: string; tIn: number; tOut: number; bandaId?: string }
export interface RasgoDeLectura { id: string; descripcion: string; evidencia: EvidenciaDeLectura[] }
export interface LecturaReferenciaWeb {
  huella: string;
  confirmada: boolean;
  editable: boolean;
  lectura: {
    fichas: { tramoId: string; bandaId: string; ficha: { titulo: string; porQueFunciona: string } }[];
    gustoManager?: string;
    mecanismos: (RasgoDeLectura & { tipo: 'gancho' | 'revelado' | 'ritmo' | 'contraste' | 'emocion' })[];
    recursos: RasgoDeLectura[];
    conservarIds: string[];
    descartes: { id: string; descripcion: string; motivo: string }[];
  };
}
type AccionDeLectura = 'confirmar_lectura' | 'editar_lectura';
export interface DecisionDeLectura {
  tipo: AccionDeLectura;
  revision: string;
  conservarIds: string[];
  gustoManager?: string;
}
export interface EstimacionDeGastoWeb {
  fotogramas?: number; geminiUsd?: number; higgsfieldControlUsd?: number; higgsfieldTandaUsd?: number;
  higgsfieldUsd?: number; totalUsd: number;
  /** SOCI-56 (contrato con Backend, opcional): planos sobre los que se calcula y motivo si no varía con los platos. */
  planos?: number | GastoPorPlanoWeb[]; nota?: string;
  /** SOCI-58 · modelo de vídeo con el que se calcula (solo con encargo por planos). */
  modelo?: string;
  /** SOCI-60 · `'maximo'` (sin encargo): cota superior fija por la referencia, no una estimación; ausente en servidores anteriores. */
  tipo?: 'maximo' | 'estimado';
}
export interface MetricasDePlanificacionWeb {
  llamadas?: number;
  imagenes?: number;
  segundosVideo?: number;
  tokensEntrada?: number;
  tokensSalida?: number;
  duracionMs?: number;
}
export interface PlanificacionDelReelWeb {
  /** Cuando todavía no se han evaluado las dudas, el servidor omite este campo. */
  dudas?: { tramoId: string; tIn: number; tOut: number; motivo: string }[];
  fases: {
    fase: 'referencia' | 'detalle' | 'direccion';
    previsto?: MetricasDePlanificacionWeb;
    registrado?: MetricasDePlanificacionWeb;
    estimadoUsd?: number;
  }[];
}
export interface IncidenciaDeCritica {
  issueId: string; severity: 'minor' | 'major' | 'critical'; description: string;
  timecodeIn?: number; timecodeOut?: number; suggestedRepair?: string;
}
export interface InformeDeCritica {
  reviewerRole: 'visual_fidelity' | 'editorial_social'; verdict: 'passes' | 'needs_correction' | 'blocked'; score: number;
  issues: IncidenciaDeCritica[];
}
export interface PeticionWeb {
  id: string; origen: 'orquestacion' | 'generacion' | 'critica'; huella: string;
  estado: 'pendiente' | 'autorizada' | 'denegada' | 'respondida' | 'caducada';
  peticion: { tipo: 'gasto' | 'revision_creativa' | 'aclaracion'; objetivo: string; estimadoUsd?: number; pregunta?: string; artefactoRef?: string };
  /** Solo en la petición de conciliación vigente: qué se concilia (decide qué resoluciones admite). */
  conciliacion?: { objeto: 'video' | 'foto' };
}
export interface InformesDeCriticos { fidelidad?: InformeDeCritica; editorial?: InformeDeCritica }
export interface RevisionCreativaWeb {
  fidelidad: {
    rasgos: readonly { id: string; nombre: string; estado: 'conservado' | 'no_conservado' | 'sin_evidencia'; evidencia: string }[];
  };
  cambios: readonly {
    eje: 'idea' | 'fotografia' | 'edicion'; referencia: string; propuesta: string; valor: string;
    evaluacion: 'mejora' | 'neutro' | 'empeora'; tramo?: string; banda?: string;
    verificacion?: { estado: 'pendiente' } | { estado: 'verificada'; fotograma: number; tiempoS: number; observacion: string };
  }[];
  similitud: { estado: 'dentro_del_limite' | 'supera_el_limite' | 'sin_evidencia'; evidencia: readonly string[] };
}
/** Lo ya decidido que proyecta el servidor (`src/web/decididoDeReel.ts`). */
export interface DecididoWeb {
  concepto?: { conceptoId?: string; conceptos: ConceptoDeReel[]; persona: string; fecha: string };
  inventarios: InventarioDePlato[];
  gastoAprobado?: EstimacionDeGastoWeb;
  master?: {
    version?: number; informes: InformesDeCriticos; desviacionesAceptadas: unknown[];
    validador?: { valido: boolean; fallos: unknown[] }; revisionCreativa?: RevisionCreativaWeb;
  };
}
export interface AgenteDelReel { rol: string; accion: string; desde: string; zona?: string }

/** SOCI-64 · reservas de gasto de Gemini (contrato SOCI-59): una por llamada de pago; abierta hasta que se liquida. */
export interface ReservaDeGeminiWeb {
  reservaId: string; taskId: string; estimadoUsd: number; fecha: string; estado: 'abierta' | 'liquidada'; cargoUsd?: number;
  /** Lo que continuar volverá a pedir de esta reserva (abierta o resuelta por una persona y aún sin repetir). */
  repetirUsd?: number;
  decision?: { resultado: 'cobrada' | 'no_cobrada'; persona: string; via: string; fecha: string; importeUsd?: number };
}
export interface ReservasDeGeminiWeb { abiertasUsd: number; liquidadasUsd: number; detalle: ReservaDeGeminiWeb[]; /** Suma de `repetirUsd`; ausente si no hay nada pendiente de repetir. */ repetirUsd?: number }
/** SOCI-60 · criterios que no pasan en el control previo a aprobar el máster (FAIL primero). */
export interface CriterioDelBloqueoWeb { criterio: string; estado: 'FAIL' | 'UNVERIFIED'; medido: number | string | boolean | null; esperado: string; detalle: string }
export interface ControlDelBloqueoWeb { motivo: string; detalle: string; criterios: CriterioDelBloqueoWeb[] }

export interface VistaDeReelWeb {
  reelId: string;
  paso: PasoDeReel;
  paradaPendiente?: { parada: ParadaDeReel; huella: string; contenido: unknown };
  paradas: Record<ParadaDeReel, {
    estado: EstadoDeParadaWeb; huellaVigente: string; huellaMostrada?: string;
    aprobacion?: { persona: string; via: string; fecha: string; conceptoId?: string };
    rechazos: { persona: string; motivo: string; fecha: string }[];
  }>;
  lecturaReferencia?: LecturaReferenciaWeb;
  planificacion?: PlanificacionDelReelWeb;
  peticiones: PeticionWeb[];
  bloqueo?: { motivo: string; peticionId?: string; parada?: ParadaDeReel; reanudarEn?: PasoDeReel; reintentable?: true; fecha: string; rotulosSinAnclar?: RotuloSinAnclarWeb[];
    /** SOCI-64 · reservas de gasto abiertas que bloquean la comanda tras una caída (SOCI-59). */
    reservaIds?: string[];
    /** Lo que continuar volverá a pedir al resolver las reservas del bloqueo (hasta ese importe). */
    repetirUsd?: number;
    /** SOCI-60 · motivo estructurado cuando lo causa el control de entrega (el texto del motivo se mantiene como respaldo). */
    control?: ControlDelBloqueoWeb };
  cambiosPendientes: unknown[];
  gasto: {
    gemini: { imagenesUsd: number; modelosUsd: number; totalUsd: number; comprometidoUsd?: number; reservas?: ReservasDeGeminiWeb };
    higgsfield: { magiUsd: number; totalUsd: number };
    totalUsd: number;
    estimado?: EstimacionDeGastoWeb;
  };
  /** SOCI-58 · eco del encargo por planos y su conformidad con el plan; ausentes sin encargo. */
  encargo?: EncargoWeb;
  conformidad?: ConformidadWeb;
  agentes: AgenteDelReel[];
  master?: { ruta: string; version: number; obsoleto?: { motivo: string } };
  mezcla: { rotulos: RotuloDeMezclaWeb[]; audio?: { pistaId: string; licencia?: string; usoComercial?: string } | null; efectos?: unknown[] };
  trabajo: { avanzando: boolean; desde?: string; error?: { code: string; message: string; fecha: string } };
  /** Puede faltar en servidores anteriores a la ronda 1 de la tarea 2. */
  decidido?: DecididoWeb;
  medios: {
    referencia?: string;
    platos: { platoId: string; nombre: string; foto?: string }[];
    analisis: { tramoId: string; t: number; url: string }[];
    fotogramas: { planoId: string; url: string; original?: string }[];
    videos: { planoId: string; clase: 'control' | 'tanda'; estado: string; url: string; /** SOCI-61 · modelo y duración reales del clip, si la vista los trae. */ modelo?: string; duracionS?: number }[];
    master?: { version: number; url: string; preview?: string; corteLimpio?: string; obsoleto: boolean };
    capas: { ref: string; texto: string; url: string }[];
    portada?: string;
    entrega?: { version: number; manifiesto: string; archivos: { tipo: string; ruta: string; url: string }[]; /** SOCI-56 (contrato con Backend, opcional): entradas del manifiesto. */ totalEntradas?: number };
    porRuta: Record<string, string>;
  };
}

// ------------------------------------------------------------------ Los nodos

export type NodoId = 'referencia' | 'analisis' | 'concepto' | 'fotogramas' | 'control' | 'montaje' | 'critica' | 'master' | 'entrega';
export type EstadoDeNodo = 'pendiente' | 'en_curso' | 'esperando' | 'aprobado' | 'caducado' | 'bloqueado';

export const NODOS: readonly { id: NodoId; titulo: string; parada?: ParadaDeReel; numeroDeParada?: number; ancho: number }[] = [
  { id: 'referencia', titulo: 'Referencia', ancho: 230 },
  { id: 'analisis', titulo: 'Análisis', ancho: 310 },
  { id: 'concepto', titulo: 'Concepto', parada: 'concepto', numeroDeParada: 1, ancho: 400 },
  { id: 'fotogramas', titulo: 'Fotogramas', parada: 'fotogramas', numeroDeParada: 2, ancho: 380 },
  { id: 'control', titulo: 'Control y tanda', parada: 'control_tanda', numeroDeParada: 3, ancho: 300 },
  { id: 'montaje', titulo: 'Montaje', ancho: 430 },
  { id: 'critica', titulo: 'Crítica', ancho: 300 },
  { id: 'master', titulo: 'Máster', parada: 'master', numeroDeParada: 4, ancho: 300 },
  { id: 'entrega', titulo: 'Entrega', ancho: 270 },
];
const ORDEN = NODOS.map((n) => n.id);

export const ETIQUETA_DE_ESTADO: Record<EstadoDeNodo, string> = {
  pendiente: 'En cola', en_curso: 'En curso', esperando: 'Tu decisión', aprobado: 'Hecho', caducado: 'Caducado', bloqueado: 'Bloqueado',
};

export const ETIQUETA_DE_PASO: Record<PasoDeReel, string> = {
  analisis: 'Análisis de la referencia', direccion: 'Dirección creativa', parada_concepto: 'Parada 1 · concepto',
  generacion: 'Generando', parada_fotogramas: 'Parada 2 · fotogramas', parada_control_tanda: 'Parada 3 · control y tanda',
  montaje: 'Montaje', critica: 'Crítica', parada_master: 'Parada 4 · máster', entrega: 'Preparando la entrega',
  entregado: 'Entregado', bloqueado: 'Bloqueado',
};

/** Qué botón ofrece el lienzo para seguir sin parada pendiente (o ninguno si no toca). */
function accionSinReservas(v: VistaDeReelWeb): 'Empezar' | 'Continuar' | 'Reintentar' | undefined {
  if (v.trabajo.avanzando || v.paradaPendiente || v.paso === 'entregado') return undefined;
  if (v.paso === 'bloqueado' || v.bloqueo) return v.bloqueo?.reintentable ? 'Reintentar' : undefined;
  if (v.trabajo.error) return 'Reintentar';
  return v.paso === 'analisis' && !v.medios.analisis.length ? 'Empezar' : 'Continuar';
}

/**
 * SOCI-64 · Con una reserva de gasto abierta no se ofrece seguir: reenviar crearía otra reserva sin resolver la anterior
 * (posible cobro doble). Hay que declararla primero («Cobrada» / «No cobrada»).
 */
export const accionDeAvance = (v: VistaDeReelWeb): 'Empezar' | 'Continuar' | 'Reintentar' | undefined =>
  reservasAbiertasDe(v).length ? undefined : accionSinReservas(v);

/** La acción que se ofrecería si no hubiera reservas abiertas: el lienzo la muestra apagada con el motivo. */
export const accionRetenidaPorReserva = (v: VistaDeReelWeb): 'Empezar' | 'Continuar' | 'Reintentar' | undefined =>
  reservasAbiertasDe(v).length ? accionSinReservas(v) : undefined;

const PASO_A_NODO: Record<Exclude<PasoDeReel, 'generacion' | 'bloqueado'>, NodoId> = {
  analisis: 'analisis', direccion: 'concepto', parada_concepto: 'concepto', parada_fotogramas: 'fotogramas',
  parada_control_tanda: 'control', montaje: 'montaje', critica: 'critica', parada_master: 'master', entrega: 'entrega', entregado: 'entrega',
};

/** El nodo de un paso: la generación es de los fotogramas hasta que se aprueban y después del control y la tanda. */
export function nodoDelPaso(paso: PasoDeReel, v: Pick<VistaDeReelWeb, 'paradas' | 'bloqueo'>): NodoId {
  if (paso === 'generacion') return v.paradas.fotogramas.estado === 'aprobada' ? 'control' : 'fotogramas';
  if (paso === 'bloqueado') {
    const b = v.bloqueo;
    if (b?.parada) return NODOS.find((n) => n.parada === b.parada)!.id;
    if (b?.reanudarEn && b.reanudarEn !== 'bloqueado') return nodoDelPaso(b.reanudarEn, v);
    // Sin pista: el primer nodo con parada que no está aprobada.
    return NODOS.find((n) => n.parada && v.paradas[n.parada].estado !== 'aprobada')?.id ?? 'entrega';
  }
  return PASO_A_NODO[paso];
}

/** El nodo en el que está la comanda ahora (al que sigue la cámara). */
export function nodoActivo(v: VistaDeReelWeb): NodoId {
  if (v.paradaPendiente) return NODOS.find((n) => n.parada === v.paradaPendiente!.parada)!.id;
  // Un bloqueo (p. ej. tras rechazar fotogramas) puede llegar sin que el paso sea aún `bloqueado`.
  return nodoDelPaso(v.bloqueo ? 'bloqueado' : v.paso, v);
}

/** El estado visual de cada nodo, sacado del paso, de las paradas y del trabajo en curso. */
export function estadosDeNodos(v: VistaDeReelWeb): Record<NodoId, EstadoDeNodo> {
  const activo = nodoActivo(v);
  const iActivo = ORDEN.indexOf(activo);
  const entregado = v.paso === 'entregado';
  const atascado = v.paso === 'bloqueado' || Boolean(v.bloqueo) || (!v.trabajo.avanzando && Boolean(v.trabajo.error));
  const r = {} as Record<NodoId, EstadoDeNodo>;
  for (const [i, n] of NODOS.entries()) {
    let e: EstadoDeNodo = entregado || i < iActivo ? 'aprobado' : i === iActivo ? (v.trabajo.avanzando ? 'en_curso' : 'pendiente') : 'pendiente';
    if (n.parada && !entregado) {
      const p = v.paradas[n.parada].estado;
      if (p === 'pendiente' && v.paradaPendiente?.parada === n.parada) e = 'esperando';
      else if (p === 'caducada') e = 'caducado';
      else if (p === 'aprobada' && e !== 'en_curso') e = 'aprobado';
    }
    if (i === iActivo && atascado && e !== 'esperando') e = 'bloqueado';
    r[n.id] = e;
  }
  // La referencia se analiza a la vez que el análisis: comparte su estado mientras dura.
  if (activo === 'analisis') r.referencia = r.analisis;
  return r;
}

// ------------------------------------------------------------------ Dónde va cada nodo y cómo se unen

export interface Posicion { x: number; y: number; ancho: number }
/** Altura del ancla de las curvas, desde arriba del nodo (a la altura del título y la cabecera del medio). */
export const ANCLA_Y = 64;
const HUECO = 150;
const ONDA = [0, 150, -30, 170, -10, 160, -40, 150, 10];

/** Los nodos en una fila ondulada, de izquierda a derecha, como un recorrido. */
export function disposicion(): Record<NodoId, Posicion> {
  const r = {} as Record<NodoId, Posicion>;
  let x = 0;
  for (const [i, n] of NODOS.entries()) {
    r[n.id] = { x, y: ONDA[i] ?? 0, ancho: n.ancho };
    x += n.ancho + HUECO;
  }
  return r;
}

/** Tamaño del mundo (para el contenedor de los nodos). */
export function limitesDelMundo(p: Record<NodoId, Posicion>): { ancho: number; alto: number } {
  const ultimo = p[NODOS[NODOS.length - 1]!.id];
  return { ancho: ultimo.x + ultimo.ancho, alto: Math.max(...Object.values(p).map((q) => q.y)) + 900 };
}

/** La curva de un nodo al siguiente: sale por la derecha a la altura del ancla y entra por la izquierda. */
export function curva(a: Posicion, b: Posicion): { d: string; desde: { x: number; y: number }; hasta: { x: number; y: number } } {
  const desde = { x: a.x + a.ancho + 10, y: a.y + ANCLA_Y };
  const hasta = { x: b.x - 10, y: b.y + ANCLA_Y };
  const tiro = Math.max(40, (hasta.x - desde.x) * 0.55);
  return { d: `M ${desde.x} ${desde.y} C ${desde.x + tiro} ${desde.y}, ${hasta.x - tiro} ${hasta.y}, ${hasta.x} ${hasta.y}`, desde, hasta };
}

export type EstadoDeConexion = 'hecha' | 'activa' | 'pendiente';
/** Una conexión se dibuja cuando se llega al nodo de destino y queda firme cuando ese nodo está hecho. */
export function estadoDeConexion(destino: EstadoDeNodo): EstadoDeConexion {
  return destino === 'pendiente' ? 'pendiente' : destino === 'aprobado' ? 'hecha' : 'activa';
}

// ------------------------------------------------------------------ Los agentes sobre el lienzo

const ZONA_A_NODO: Record<string, NodoId> = { analisis: 'analisis', direccion: 'concepto', montaje: 'montaje', critica: 'critica', entrega: 'entrega' };
const ROL_A_NODO: Record<string, NodoId> = {
  reference_analyst: 'analisis', strategist: 'concepto', director: 'concepto', editor: 'montaje', visual_fidelity: 'critica', editorial_social: 'critica',
};

/** Sobre qué nodo trabaja un agente: por la zona que manda el Productor, o por su oficio. */
export function nodoDelAgente(a: Pick<AgenteDelReel, 'rol' | 'zona'>, v: Pick<VistaDeReelWeb, 'paradas' | 'bloqueo'>): NodoId {
  if (a.zona === 'generacion' || a.rol === 'image_operator') return nodoDelPaso('generacion', v);
  return (a.zona && ZONA_A_NODO[a.zona]) || ROL_A_NODO[a.rol] || 'concepto';
}

export interface EventoDeAgente extends AgenteDelReel { estado: 'en_curso' | 'terminado' }
export interface AgenteEnElLienzo extends AgenteDelReel { id: string; hasta?: number }

/** Cuánto se queda un cursor después de terminar, para que cada paso se vea aunque la etapa sea instantánea. */
export const PERMANENCIA_MS = 2600;

/** Aplica un evento `agente` del SSE: entra o se actualiza; al terminar se queda un rato y luego se va. */
export function aplicarEventoDeAgente(lista: AgenteEnElLienzo[], ev: EventoDeAgente, ahora: number): AgenteEnElLienzo[] {
  const id = ev.rol;
  const resto = lista.filter((a) => a.id !== id && (a.hasta === undefined || a.hasta > ahora));
  const previo = lista.find((a) => a.id === id);
  if (ev.estado === 'terminado') {
    if (!previo || previo.desde !== ev.desde) return resto;
    return [...resto, { ...previo, hasta: ahora + PERMANENCIA_MS }];
  }
  const { estado: _estado, ...datos } = ev;
  return [...resto, { ...datos, id }];
}

/** Los agentes que se ven ahora: los del SSE vigentes y, si no hay evento de ese oficio, los que trae la instantánea. */
export function agentesVisibles(lista: AgenteEnElLienzo[], instantanea: AgenteDelReel[], ahora: number): AgenteEnElLienzo[] {
  const vigentes = lista.filter((a) => a.hasta === undefined || a.hasta > ahora);
  const ids = new Set(vigentes.map((a) => a.id));
  return [...vigentes, ...instantanea.filter((a) => !ids.has(a.rol)).map((a) => ({ ...a, id: a.rol }))];
}

// ------------------------------------------------------------------ Lo que se lee de cada parada

/** El contenido de la parada pendiente, si es la que se pide. */
export function contenidoDe(v: VistaDeReelWeb, parada: ParadaDeReel): Record<string, unknown> | undefined {
  return v.paradaPendiente?.parada === parada ? (v.paradaPendiente.contenido as Record<string, unknown>) : undefined;
}

export function accionDeLectura(v: VistaDeReelWeb): AccionDeLectura | undefined {
  const lectura = v.lecturaReferencia;
  if (!lectura?.editable || v.trabajo.avanzando) return undefined;
  if (lectura.confirmada) return 'editar_lectura';
  return contenidoDe(v, 'concepto')?.fase === 'lectura' ? 'confirmar_lectura' : undefined;
}

export function decisionDeLectura(tipo: AccionDeLectura, revision: string, conservarIds: string[], nota: string): DecisionDeLectura {
  const gustoManager = nota.trim();
  return { tipo, revision, conservarIds, ...(gustoManager ? { gustoManager } : {}) };
}

/** Los conceptos del abanico: los de la parada pendiente o, ya aprobada, los del lote decidido. */
export function conceptosDe(v: VistaDeReelWeb): ConceptoDeReel[] {
  if (v.lecturaReferencia && !v.lecturaReferencia.confirmada) return [];
  const pendientes = (contenidoDe(v, 'concepto')?.lote as { conceptos?: ConceptoDeReel[] } | undefined)?.conceptos;
  if (v.lecturaReferencia && v.paradas.concepto.estado !== 'aprobada') return pendientes ?? [];
  return pendientes ?? v.decidido?.concepto?.conceptos ?? [];
}

/** Los inventarios por plato: los que se muestran en la parada 1 o los ya confirmados. */
export function inventariosDe(v: VistaDeReelWeb): InventarioDePlato[] {
  const pendientes = contenidoDe(v, 'concepto')?.inventarios as InventarioDePlato[] | undefined;
  return pendientes ?? v.decidido?.inventarios ?? [];
}

/** El gasto estimado: el de la parada 1 pendiente, el aprobado o el que trae la vista. */
export function gastoEstimadoDe(v: VistaDeReelWeb): EstimacionDeGastoWeb | undefined {
  return (contenidoDe(v, 'concepto')?.gastoEstimado as EstimacionDeGastoWeb | undefined) ?? v.decidido?.gastoAprobado ?? v.gasto.estimado;
}

/** Los informes de los críticos: los de la parada 4 pendiente o los del máster aprobado. */
export function informesDe(v: VistaDeReelWeb): InformesDeCriticos {
  return (contenidoDe(v, 'master')?.informes as InformesDeCriticos | undefined) ?? v.decidido?.master?.informes ?? {};
}

/** Lo que muestra el nodo Máster: el contenido de la parada 4 pendiente o el del máster aprobado. */
export function revisionDelMaster(v: VistaDeReelWeb): { desviacionesAceptadas?: unknown[]; validador?: { valido: boolean; fallos: unknown[] }; motivo?: string } | undefined {
  return (contenidoDe(v, 'master') as ReturnType<typeof revisionDelMaster>) ?? v.decidido?.master;
}

/** Solo se compara el corte ofrecido ahora o el máster cuya aprobación sigue vigente. */
export function revisionCreativaDe(v: VistaDeReelWeb): RevisionCreativaWeb | undefined {
  if (v.paradaPendiente?.parada === 'master') {
    return contenidoDe(v, 'master')?.revisionCreativa as RevisionCreativaWeb | undefined;
  }
  return v.paradas.master.estado === 'aprobada' ? v.decidido?.master?.revisionCreativa : undefined;
}

export function restriccionesDeAprobacionDelMaster(v: VistaDeReelWeb) {
  const revision = v.paradaPendiente?.parada === 'master' ? revisionCreativaDe(v) : undefined;
  return {
    porSimilitud: revision?.similitud.estado === 'supera_el_limite',
    porCambiosSinVerificar: revision?.cambios.some(c => c.verificacion?.estado === 'pendiente') ?? false,
  };
}

/** Los fotogramas de análisis agrupados por tramo (filas) en el orden en que llegan (bandas). */
export function tramosDelAnalisis(v: Pick<VistaDeReelWeb, 'medios'>): { tramoId: string; desde: number; cuadros: { t: number; url: string }[] }[] {
  const r: { tramoId: string; desde: number; cuadros: { t: number; url: string }[] }[] = [];
  for (const c of v.medios.analisis) {
    let tramo = r.find((x) => x.tramoId === c.tramoId);
    if (!tramo) r.push((tramo = { tramoId: c.tramoId, desde: c.t, cuadros: [] }));
    tramo.desde = Math.min(tramo.desde, c.t);
    tramo.cuadros.push({ t: c.t, url: c.url });
  }
  return r;
}

export const formatoUsd = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;

// ------------------------------------------------------------------ Conciliación (peticiones de generación)

export type ResolucionDeConciliacion = 'trabajo' | 'sinTrabajo' | 'regenerarFotograma';
export type EleccionDeConciliacion =
  | { tipo: 'trabajo'; requestId: string; urlEstado: string }
  | { tipo: 'sinTrabajo' }
  | { tipo: 'regenerarFotograma' };

/** Qué resoluciones admite una petición: un envío Magi perdido, su trabajo remoto o que no existe; un fotograma perdido,
 * regenerarlo (nuevo cargo). Una petición que no es de conciliación, ninguna. */
export function resolucionesDeConciliacion(p: PeticionWeb): ResolucionDeConciliacion[] {
  if (p.conciliacion?.objeto === 'video') return ['trabajo', 'sinTrabajo'];
  if (p.conciliacion?.objeto === 'foto') return ['regenerarFotograma'];
  return [];
}

/** El cuerpo de `resolver_peticion` para conciliar: la conciliación es una aclaración, así que lleva respuesta además
 * de la resolución. Lanza si la petición no la admite o faltan datos válidos del trabajo. */
export function decisionDeConciliacion(p: PeticionWeb, e: EleccionDeConciliacion): {
  tipo: 'resolver_peticion'; peticionId: string; revision: string; respuesta: string;
  conciliacion: { trabajo: { requestId: string; urlEstado: string } } | { sinTrabajo: true } | { regenerarFotograma: true };
} {
  if (!resolucionesDeConciliacion(p).includes(e.tipo)) throw new Error('Esta petición no se concilia así.');
  const base = { tipo: 'resolver_peticion' as const, peticionId: p.id, revision: p.huella };
  if (e.tipo === 'sinTrabajo') return { ...base, respuesta: 'No existe ningún trabajo con esa clave en el proveedor.', conciliacion: { sinTrabajo: true } };
  if (e.tipo === 'regenerarFotograma') return { ...base, respuesta: 'Autorizo regenerar el fotograma (nuevo cargo).', conciliacion: { regenerarFotograma: true } };
  const requestId = e.requestId.trim();
  const urlEstado = e.urlEstado.trim();
  if (!requestId) throw new Error('Falta el request_id del trabajo.');
  let url: URL;
  try {
    url = new URL(urlEstado);
  } catch {
    throw new Error('La URL de estado no es válida.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('La URL de estado tiene que ser http(s).');
  return { ...base, respuesta: `Trabajo encontrado en el proveedor: ${requestId}.`, conciliacion: { trabajo: { requestId, urlEstado } } };
}

/** SOCI-56 · Texto del paquete: el recuento debe coincidir con lo que el manifiesto contiene. `archivos` lista solo los medios. */
export function textoDelPaquete(e: { version: number; archivos: unknown[]; totalEntradas?: number }): string {
  // SOCI-60: con `totalEntradas` (las del manifiesto) es la cifra del paquete; «N medios» solo si el servidor no la trae.
  if (e.totalEntradas !== undefined) return `Paquete v${e.version} · ${e.totalEntradas} ${e.totalEntradas === 1 ? 'entrada' : 'entradas'}`;
  return `Paquete v${e.version} · ${e.archivos.length} ${e.archivos.length === 1 ? 'medio' : 'medios'}`;
}

/** SOCI-60 · «Hasta X USD» cuando el servidor lo declara cota máxima; si no llega `tipo`, el rótulo de siempre. */
export const esMaximoPrevisto = (e: Pick<EstimacionDeGastoWeb, 'tipo'> | undefined): boolean => e?.tipo === 'maximo';

/** SOCI-56 · Pie del estimado: sobre cuántos planos se calcula o por qué no varía con los platos. */
export function notaDelEstimado(e: EstimacionDeGastoWeb | undefined): string | undefined {
  if (!e) return undefined;
  // `planos` es un número (SOCI-56) o, con encargo por planos (SOCI-58), la lista de planos estimados.
  const n = Array.isArray(e.planos) ? e.planos.length : e.planos;
  const base = n !== undefined ? `Para ${n} ${n === 1 ? 'plano' : 'planos'}.` : undefined;
  return [base, e.nota].filter(Boolean).join(' ') || undefined;
}

// ------------------------------------------------------------------ SOCI-55 · Control de entrega antes de aprobar el máster

export interface PlanoPosibleWeb { planoId: string; tramoId: string; bandaId?: string; ocupadoPor?: string[] }
/** Rótulo completo de la mezcla tal como lo expone el servidor: «Situar» lo sustituye entero, así que hay que reenviarlo todo. */
export interface RotuloDeMezclaWeb {
  rotuloId: string; texto: string; caja?: unknown; frameIn?: number; frameOut?: number; typographyRef?: string; planoId?: string;
}
export interface RotuloSinAnclarWeb { rotuloId: string; motivo: string; planosPosibles: PlanoPosibleWeb[] }

/** SOCI-57 · Rótulos que el montaje no pudo anclar (vacío si el bloqueo es de otro tipo). */
export const rotulosSinAnclarDe = (v: Pick<VistaDeReelWeb, 'bloqueo'>): RotuloSinAnclarWeb[] => v.bloqueo?.rotulosSinAnclar ?? [];

/** Etiqueta de un plano en la lista: tramo y banda, y por qué no está disponible si ya lo ocupa otro rótulo. */
export function etiquetaDePlano(p: PlanoPosibleWeb): string {
  const base = `${p.planoId} · ${p.tramoId}${p.bandaId ? ` · banda ${p.bandaId}` : ''}`;
  return p.ocupadoPor?.length ? `${base} (no disponible: lo ocupa ${p.ocupadoPor.join(', ')})` : base;
}

export interface CriterioDeEntregaWeb { criterio: string; estado: 'pasa' | 'FAIL' | 'UNVERIFIED'; medido: number | string | null; esperado: string; detalle?: string }

/** Estado que ven a la vez la barra y el aviso: con un bloqueo nunca se dice «Preparando la entrega» ni «Parada 4». */
export function etiquetaDeEstado(v: Pick<VistaDeReelWeb, 'paso' | 'bloqueo'>): string {
  return v.paso === 'bloqueado' || v.bloqueo ? 'Bloqueado' : ETIQUETA_DE_PASO[v.paso];
}

/** Resultado del control de entrega que el servidor adjunta a la parada 4 (todos los criterios, ya superados). */
export function controlDeEntregaDe(v: VistaDeReelWeb): CriterioDeEntregaWeb[] | undefined {
  const c = (contenidoDe(v, 'master')?.controlDeEntrega ?? (v.decidido?.master as { controlDeEntrega?: unknown } | undefined)?.controlDeEntrega) as unknown;
  return Array.isArray(c) ? (c as CriterioDeEntregaWeb[]) : undefined;
}

const PREFIJO_DEL_CONTROL = 'El máster no pasa el control de entrega antes de aprobarlo: ';

const CRITERIOS_DE_DURACION = ['duracion', 'duracion_plan'];
const TEXTO_DE_ESTADO = { FAIL: 'falla', UNVERIFIED: 'sin medir' } as const;

/**
 * Los motivos del bloqueo del control previo, uno por criterio. Con `bloqueo.control` (SOCI-60) salen de sus criterios
 * estructurados; el texto con prefijo solo es respaldo para servidores anteriores (cada motivo empieza por «QC de entrega · »).
 */
export function motivosDelControl(bloqueo: VistaDeReelWeb['bloqueo']): string[] | undefined {
  const criterios = bloqueo?.control?.criterios;
  if (criterios?.length) {
    return criterios.map((c) => `${c.criterio}: ${TEXTO_DE_ESTADO[c.estado]} (medido ${c.medido === null ? '—' : String(c.medido)}; esperado ${c.esperado})${c.detalle ? ` — ${c.detalle}` : ''}`);
  }
  if (!bloqueo?.motivo.startsWith(PREFIJO_DEL_CONTROL)) return undefined;
  return bloqueo.motivo.slice(PREFIJO_DEL_CONTROL.length).split(/\s·\s(?=QC de entrega ·)/).map((m) => m.trim()).filter(Boolean);
}

/** Los criterios en FAIL del bloqueo: estructurados si el servidor los trae; si no, leídos del texto («QC de entrega · duracion: FAIL …»). */
export function criteriosEnFallo(bloqueo: VistaDeReelWeb['bloqueo']): string[] {
  if (bloqueo?.control?.criterios) return bloqueo.control.criterios.filter((c) => c.estado === 'FAIL').map((c) => c.criterio);
  return (motivosDelControl(bloqueo) ?? []).flatMap((m) => /^(?:QC de entrega · )?([\w-]+): FAIL/.exec(m)?.[1] ?? []);
}

/**
 * Qué se puede hacer tras el control de entrega. La duración del máster sale de los planos: ni el audio ni los rótulos la
 * cambian, así que un FAIL de duración se explica en vez de ofrecer una acción que no lo arregla. `mezcla` sigue siendo
 * la salida para el resto de criterios (p. ej. sonoridad), siempre con bloqueo de la parada del máster.
 */
export function salidaDelControl(bloqueo: VistaDeReelWeb['bloqueo']): { mezcla: boolean; porDuracion: boolean } {
  const fallos = criteriosEnFallo(bloqueo);
  const deDuracion = fallos.filter((c) => CRITERIOS_DE_DURACION.includes(c));
  const otros = fallos.length - deDuracion.length;
  return { mezcla: bloqueo?.parada === 'master' && (fallos.length === 0 || otros > 0), porDuracion: deDuracion.length > 0 };
}

/** Tras un FAIL (bloqueo con `parada: 'master'`) la salida es `cambiar_mezcla`, salvo que solo falle la duración; una medición pendiente se reintenta con «Reintentar». */
export const puedeCambiarLaMezcla = (v: Pick<VistaDeReelWeb, 'bloqueo'>): boolean => salidaDelControl(v.bloqueo).mezcla;

/** El plano elegido solo vale si sigue entre los libres de ese rótulo (al refrescar puede pasar a estar ocupado). */
export const planoElegidoLibre = (r: RotuloSinAnclarWeb, planoId: string): string =>
  r.planosPosibles.find((p) => p.planoId === planoId && !p.ocupadoPor?.length)?.planoId
  ?? r.planosPosibles.find((p) => !p.ocupadoPor?.length)?.planoId ?? '';

/** Cuerpo de «Situar»: el rótulo actual de la mezcla completo (frames, caja, tipografía) más el plano; nunca uno reducido. */
export function cuerpoDeSituar(r: RotuloSinAnclarWeb, actual: RotuloDeMezclaWeb | undefined, planoId: string): { tipo: 'rotulo'; rotulo: RotuloDeMezclaWeb } {
  return { tipo: 'rotulo', rotulo: { ...(actual ?? { rotuloId: r.rotuloId, texto: r.rotuloId }), planoId } };
}

// ------------------------------------------------------------------ SOCI-61 · Foco y anuncio de los rótulos sin anclar

export type ControlDeRotulo = 'plano' | 'situar' | 'quitar';

/**
 * Selectores, por orden, donde poner el foco tras decidir sobre un rótulo: el mismo control del mismo rótulo si sigue
 * habilitado; si no, sus otros controles; si el rótulo ya no está, el mismo control del siguiente rótulo; y al final
 * cualquier control de la sección. Si no queda ninguno, el llamante usa el máster. Cada control lleva `data-foco="control:rotuloId"`.
 */
export function candidatosDeFoco(usado: { control: ControlDeRotulo; rotuloId: string }): string[] {
  const otros = (['situar', 'plano', 'quitar'] as const).filter((c) => c !== usado.control);
  return [
    `[data-foco="${usado.control}:${usado.rotuloId}"]`,
    ...otros.map((c) => `[data-foco="${c}:${usado.rotuloId}"]`),
    `[data-foco^="${usado.control}:"]`,
    ...otros.map((c) => `[data-foco^="${c}:"]`),
  ];
}

/** El aviso de la decisión ya se anuncia (role=alert) en la sección de rótulos sin anclar: el aviso flotante no debe anunciarlo otra vez. */
export const avisoEnSeccionDeRotulos = (v: Pick<VistaDeReelWeb, 'bloqueo'> | undefined): boolean => Boolean(v && rotulosSinAnclarDe(v).length);

/**
 * SOCI-61 · rótulo del clip de control. Con vídeo real, modelo y duración son los de ese vídeo (un registro sin modelo es
 * Magi 2, como en el servidor); el modelo de la estimación solo es respaldo cuando aún no hay vídeo.
 */
export function etiquetaDeControl(
  video: { modelo?: string; duracionS?: number } | undefined,
  modeloDelGasto?: string,
  nombres: Record<string, string> = {},
): { largo: string; corto: string } {
  const modelo = video ? (video.modelo ?? 'magi-2') : modeloDelGasto;
  const nombre = modelo ? (nombres[modelo] ?? modelo) : undefined;
  const dur = video?.duracionS && video.duracionS > 0 ? `${video.duracionS} s` : undefined;
  const largo = ['Clip de control', dur && `de ${dur}`, nombre && `· ${nombre}`].filter(Boolean).join(' ');
  const corto = ['Control', dur, video && nombre && `· ${nombre}`].filter(Boolean).join(' ');
  return { largo, corto };
}

// ------------------------------------------------------------------ SOCI-64 · resolver una reserva de gasto abierta

/** Importes de reservas sin recortar: el servidor cuenta en nanodólares (9 decimales), así que lo que se ve se puede escribir y vale. */
export const formatoUsdFino = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 9 })} USD`;

export const reservasDe = (v: Pick<VistaDeReelWeb, 'gasto'>): ReservaDeGeminiWeb[] => v.gasto.gemini.reservas?.detalle ?? [];
export const reservasAbiertasDe = (v: Pick<VistaDeReelWeb, 'gasto'>): ReservaDeGeminiWeb[] => reservasDe(v).filter((r) => r.estado === 'abierta');

/** Lo que continuar volverá a pedir en total: la suma de lo pendiente (`reservas.repetirUsd`); el del bloqueo solo si falta, porque se vacía al resolver. */
export const repetirUsdDe = (v: Pick<VistaDeReelWeb, 'bloqueo' | 'gasto'>): number | undefined => v.gasto.gemini.reservas?.repetirUsd ?? v.bloqueo?.repetirUsd;

/** Con trabajo en marcha una reserva abierta es una llamada normal en vuelo, no una caída: no se ofrece resolverla. */
export const reservasPorResolverDe = (v: Pick<VistaDeReelWeb, 'gasto' | 'trabajo'>): ReservaDeGeminiWeb[] => (v.trabajo.avanzando ? [] : reservasAbiertasDe(v));

/** El aviso del reel lo anuncia la sección que lo repite (rótulos o reserva), no el lienzo: así se oye una sola vez. */
export const avisoEnSeccion = (v: Pick<VistaDeReelWeb, 'bloqueo' | 'gasto' | 'trabajo'> | undefined): boolean =>
  Boolean(v && (rotulosSinAnclarDe(v).length || reservasPorResolverDe(v).length));

/** Importe opcional de «Cobrada»: vacío = lo reservado; si no, un número > 0 y ≤ lo reservado (coma o punto decimal). */
export function importeDeCobro(texto: string, reservadoUsd: number): { importeUsd?: number; error?: string } {
  const t = texto.trim().replace(',', '.');
  if (!t) return {};
  if (!/^\d+(\.\d+)?$/.test(t)) return { error: 'Escribe un importe en USD, por ejemplo 0,02.' };
  const n = Number(t);
  if (!(n > 0)) return { error: 'El importe debe ser mayor que 0.' };
  // El servidor redondea a nanodólares: un importe que se queda en 0 se liquidaría «cobrada» sin cobrar nada.
  if (Math.round(n * 1e9) < 1) return { error: 'El importe es demasiado pequeño: el mínimo es 0,000000001 USD.' };
  if (n > reservadoUsd + 1e-9) return { error: `El importe no puede superar lo reservado (${formatoUsdFino(reservadoUsd)}).` };
  return { importeUsd: n };
}

export function decisionDeReserva(resultado: 'cobrada' | 'no_cobrada', reservaId: string, importeUsd?: number): Record<string, unknown> & { tipo: 'resolver_reserva' } {
  return { tipo: 'resolver_reserva', resultado, reservaId, ...(resultado === 'cobrada' && importeUsd !== undefined ? { importeUsd } : {}) };
}

// ------------------------------------------------------------------ Resumen de la lista de reels

const ETIQUETA_PARADA: Record<string, string> = {
  concepto: 'Parada 1 · concepto', fotogramas: 'Parada 2 · fotogramas',
  control_tanda: 'Parada 3 · control y tanda', master: 'Parada 4 · máster',
};

/** Estado de un reel en la lista: un bloqueo (SOCI-60, `bloqueo` solo si lo hay) manda sobre «En curso». */
export function estadoDeResumen(r: { paso: string; avanzando: boolean; paradaPendiente: { parada: string } | null; bloqueo?: unknown }): string {
  if (r.paradaPendiente) return `Tu decisión · ${ETIQUETA_PARADA[r.paradaPendiente.parada] ?? r.paradaPendiente.parada}`;
  if (r.bloqueo || r.paso === 'bloqueado') return 'Bloqueado';
  if (r.avanzando) return 'En curso';
  if (r.paso === 'entregado') return 'Entregado';
  return ETIQUETA_DE_PASO[r.paso as PasoDeReel] ?? r.paso;
}
