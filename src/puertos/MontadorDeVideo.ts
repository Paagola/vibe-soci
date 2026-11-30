import type { PlanDeMontaje } from '../dominio/reel/planDeMontaje.js';
import type { MotorDeEfecto } from '../dominio/reel/catalogoDeEfectos.js';

export interface CorteLimpio {
  readonly ruta: string;
  readonly sha256: string;
  readonly plan: PlanDeMontaje;
  /** Clip limpio de cada segmento (trim, reverse, velocidad y encuadre de banda), por segmentId. */
  readonly segmentos: ReadonlyMap<string, string>;
  readonly trabajo: string;
  readonly raiz: string;
}

export interface EfectoAplicado {
  readonly ref: string;
  readonly solicitado: { readonly effectId: string; readonly version: string; readonly motor: MotorDeEfecto };
  readonly aplicado: { readonly effectId: string; readonly version: string; readonly motor: MotorDeEfecto };
  readonly motivo?: string;
}

export interface RotuloCompuesto {
  readonly ref: string;
  readonly texto: string;
  readonly color: string;
  /** Región del lienzo que contiene la tinta con margen, y alfa de la tinta (sin sombra) dentro de ella. */
  readonly region: { readonly x: number; readonly y: number; readonly ancho: number; readonly alto: number };
  readonly mascaraTinta: Uint8Array;
  /** Fotogramas [desde, hasta) del montaje en que el rótulo está entero y sin fundidos; null si nunca lo está. */
  readonly legible: { readonly desde: number; readonly hasta: number } | null;
  /**
   * La capa RGBA (PNG) que se compuso. Si lo compuesto es una secuencia (título de HyperFrames), el fotograma `fotograma`
   * de la secuencia en que el título ya ha entrado. El montaje la conserva para el paquete de entrega.
   */
  readonly capa?: { readonly png: Buffer; readonly fotograma?: number };
}

export interface CapaExportada {
  readonly segmentId: string;
  readonly bandaId: string;
  readonly fondo: string;
  readonly mate?: string;
}

export interface Composicion {
  readonly ruta: string;
  readonly sha256: string;
  readonly perfil: 'master' | 'preview';
  readonly efectos: readonly EfectoAplicado[];
  readonly rotulos: readonly RotuloCompuesto[];
  readonly capas: readonly CapaExportada[];
}

export interface OpcionesDeCorte {
  readonly destino: string;
  /** Carpeta de trabajo para intermedios (debe existir y estar vacía o ser propia del montaje). */
  readonly trabajo: string;
  /** Base para resolver las rutas relativas de los activos. */
  readonly raiz: string;
  readonly audio?: string;
}

export interface OpcionesDeComposicion {
  readonly destino: string;
  readonly perfil: 'master' | 'preview';
  readonly audio?: string;
}

/**
 * Deriva vídeos del TimelineManifest (vía PlanDeMontaje). Primero entrega siempre un corte limpio sin efectos; la
 * composición por capas solo puede partir de ese corte.
 */
export interface MontadorDeVideo {
  readonly nombre: string;
  corteLimpio(plan: PlanDeMontaje, opciones: OpcionesDeCorte): Promise<CorteLimpio>;
  componer(corte: CorteLimpio, opciones: OpcionesDeComposicion): Promise<Composicion>;
  previsualizar(ruta: string, destino: string): Promise<{ ruta: string; sha256: string }>;
}
