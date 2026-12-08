/**
 * Fase 9 · Etapas del reel que el Productor de El Pase encadena en la comanda: una interfaz por etapa para inyectar
 * las implementaciones reales (Gemini, Magi, FFmpeg) o las deterministas del modo simulado.
 */
import type { ResultadoDelAnalista } from '../aplicacion/reel/analistaDeReferencias.js';
import type { ResultadoBucle } from '../aplicacion/reel/arbitroDeReparacion.js';
import type { VerificadorDeMaster } from '../aplicacion/reel/montarReel.js';
import type { ProductorGeneracionReel } from '../aplicacion/reel/productorGeneracion.js';
import type { ComandaDeEntrada } from '../dominio/reel/comanda.js';
import type { InspeccionDelMaster } from '../dominio/reel/entrega.js';
import type { CosteDeVideo } from '../dominio/reel/modelosDeVideo.js';
import type { AgentTask } from '../dominio/reel/contratos/agentes.js';
import type { ConceptoDeReel } from '../dominio/reel/contratos/conceptos.js';
import type { AnalisisDeReferencia } from '../dominio/reel/contratos/referencia.js';
import type { LecturaDeReferencia } from '../dominio/reel/lecturaDeReferencia.js';
import type { ContextoRevisionCreativa } from '../dominio/reel/revisionCreativa.js';
import type { PlanDeDireccionReel } from '../dominio/reel/contratos/direccion.js';
import type { TimelineManifest } from '../dominio/reel/contratos/montaje.js';
import type { PaqueteDeMontaje } from '../dominio/reel/contratos/paqueteMontaje.js';
import type { RegistroDeMontaje } from '../dominio/reel/registroMontaje.js';
import type { Contrato } from '../dominio/reel/validadorTecnico.js';
import type { EleccionHumanaDeReel, LoteDeConceptosReel } from './DirectorCreativo.js';
import type { PrivacidadDeModelo } from './ProveedorDeModelos.js';

/** Lo que cada etapa sabe del expediente: identidad, carpeta de trabajo y bitácora (para el presupuesto del router). */
export interface ContextoDeEtapa {
  reelId: string;
  revisionHash: string;
  privacidad: PrivacidadDeModelo;
  /** `<datos>/reels/<reelId>`: cada etapa escribe en su subcarpeta. */
  carpeta: string;
  /** Gasto en modelos ya anotado en la bitácora del expediente. */
  gastoModelosUsd: number;
  reservasModelosUsd?: number;
  /** Anota en la bitácora del expediente (eventos del router: `llamada_modelo`, `escalado_argon_pendiente`…). */
  registrar(evento: { tipo: string }): void;
}

export interface EtapaDeAnalisis {
  /** Analiza la referencia de la comanda (real: `AnalistaDeReferencias`). */
  analizar(entrada: ComandaDeEntrada, contexto: ContextoDeEtapa): Promise<ResultadoDelAnalista>;
  /**
   * Retira la marca de envío de la reserva `reservaId` (la persona la resolvió con `resolver_reserva`), para que el siguiente avance
   * pueda enviar esa parte otra vez bajo el tope. Devuelve si había alguna marca. Sin caché de envíos, no hay nada que retirar.
   */
  liberarEnvio?(reelId: string, reservaId: string): Promise<boolean>;
}

/** Entrada común del Director creativo: la comanda (con los inventarios de cada plato) y el análisis de la referencia. */
export interface EntradaDeDireccion {
  comanda: ComandaDeEntrada;
  analisis: AnalisisDeReferencia;
  lecturaReferencia?: LecturaDeReferencia;
  /** Motivos con los que una persona rechazó lotes anteriores. */
  motivosDeRechazo: readonly string[];
}

export interface EtapaDeDireccion {
  proponerConceptos(entrada: EntradaDeDireccion, contexto: ContextoDeEtapa): Promise<LoteDeConceptosReel>;
  /**
   * Problemas de un concepto ya propuesto frente a la comanda vigente (el mismo cotejo que el Director aplica al
   * proponer y al planificar). Vacío: el concepto se sostiene con el inventario confirmado actual.
   */
  cotejarConcepto(entrada: EntradaDeDireccion, concepto: ConceptoDeReel, contexto: ContextoDeEtapa): Promise<string[]>;
  /** La elección sale de la aprobación de la parada 1, con su vía humana. */
  planificar(entrada: EntradaDeDireccion, lote: LoteDeConceptosReel, eleccion: EleccionHumanaDeReel, contexto: ContextoDeEtapa): Promise<PlanDeDireccionReel>;
}

/** La generación es el Productor de generación de la Fase 6, con sus puertos de foto y vídeo inyectados. */
export type EtapaDeGeneracion = Pick<ProductorGeneracionReel, 'avanzar' | 'aprobar' | 'conciliar' | 'brutosParaMontaje'>;

export interface OpcionesDeMontaje {
  /** Versión del máster (nunca se sobrescribe una existente). */
  version: number;
  /** Carpeta de salida de esta versión. */
  salida: string;
  /** Base de las rutas relativas del paquete. */
  raiz: string;
  /** Carpetas bajo las que debe caer (con realpath) cada archivo de sonido; sin ellas no se comprueba. */
  raicesDeSonido?: readonly string[];
}

export interface EtapaDeMontaje {
  /** Monta el paquete (real: `montarReel`). No genera: su gasto de generación es cero. */
  montar(paquete: PaqueteDeMontaje, opciones: OpcionesDeMontaje, contexto: ContextoDeEtapa): Promise<RegistroDeMontaje>;
}

export interface EntradaDeCritica {
  /** Comanda vigente (inventarios confirmados de los platos para el crítico de fidelidad). */
  comanda: ComandaDeEntrada;
  paquete: PaqueteDeMontaje;
  manifiesto: TimelineManifest;
  registro: RegistroDeMontaje;
  contrato: Contrato;
  analisis: AnalisisDeReferencia;
  plan: PlanDeDireccionReel;
  contextoCreativo?: ContextoRevisionCreativa;
  /**
   * Autorización del Productor para escalar el árbitro a Argon: solo concede el encargo de una petición `gasto` de la
   * cola ya autorizada por una persona, nombrada por el bloqueo y pedida para este máster; una sola vez, y el uso se
   * guarda antes de llamar a Argon. Sin ella, Argon no se llama.
   */
  autorizarArgon(taskId: string, estimadoUsd: number): Promise<boolean>;
  /**
   * Reparación localizada: la etapa aplica las tareas del árbitro al paquete y el Productor monta la versión siguiente
   * del máster con ese paquete (nunca regenera fotogramas ni brutos).
   */
  reparar(paquete: PaqueteDeMontaje, contexto: { ronda: number; tareas: AgentTask[] }): Promise<RegistroDeMontaje>;
}

export interface EtapaDeCritica {
  /** Bucle de crítica (real: `ejecutarBucleDeCritica` con `medir`, `prepararCriticos` y `reparar`). */
  criticar(entrada: EntradaDeCritica, contexto: ContextoDeEtapa): Promise<ResultadoBucle>;
}

/**
 * Lo que `entregarReel` necesita medir y derivar del máster (real: FFmpeg; simulado: dobles deterministas). Las capas de
 * rótulo no se derivan aquí: se copian las que conservó el montaje.
 */
export interface EtapaDeEntrega {
  /** Herramienta que deriva la portada (queda en su procedencia). */
  readonly nombre: string;
  /** Medidas objetivas del máster para el QC de entrega (real: `verificadorFFmpeg`). */
  readonly verificador: Pick<VerificadorDeMaster, 'sondear' | 'medirSonoridad'>;
  /** Formato de píxel, frecuencia del audio, faststart, fps real y tamaño del contenedor (real: ffprobe y los átomos MP4). */
  inspeccionar(master: string): Promise<InspeccionDelMaster>;
  /** Fotograma del máster en `segundo`, en JPEG, en `destino` (real: FFmpeg con argumentos en array). Nunca sobrescribe. */
  extraerPortada(master: string, segundo: number, destino: string): Promise<void>;
}

export interface EtapasDelReel {
  analisis: EtapaDeAnalisis;
  direccion: EtapaDeDireccion;
  generacion: EtapaDeGeneracion;
  montaje: EtapaDeMontaje;
  critica: EtapaDeCritica;
  /** Paquete de entrega tras la parada 4 vigente (`entregarReel`). */
  entrega: EtapaDeEntrega;
  /** Gasto en modelos que se estima en la parada 1 (tarifa y tope del router). */
  modelosUsd: number;
  /** Tarifa, control y duración del modelo de vídeo si no es Magi 2 (el piloto Happy Wan, SOCI-53). */
  costeVideo?: CosteDeVideo;
}
