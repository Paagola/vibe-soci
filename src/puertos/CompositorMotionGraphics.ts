import type { TypographySpec } from '../dominio/reel/contratos/tipografia.js';

export interface Disponibilidad { readonly disponible: boolean; readonly motivo?: string; readonly version?: string }

/**
 * Representación de un efecto ya resuelto contra el CatalogoDeEfectos. Es lo único que recibe el compositor: nunca el
 * manifiesto ni el expediente, que siguen siendo la fuente de verdad.
 */
export interface RepresentacionDeEfecto {
  readonly effectId: string;
  readonly version: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly frames: number;
  readonly easing: string;
}

export interface PeticionDeTitulo {
  readonly efecto: RepresentacionDeEfecto;
  readonly ancho: number;
  readonly alto: number;
  readonly fps: number;
  readonly spec: TypographySpec;
  /** Ruta absoluta de la fuente del catálogo, para empaquetarla sin CDN. */
  readonly rutaFuente: string;
  readonly x: number;
  readonly lineaDeBase: number;
  readonly directorio: string;
}

export interface PeticionDeTransicion {
  readonly efecto: RepresentacionDeEfecto;
  /** Clip saliente y entrante; la transición usa los últimos y los primeros `efecto.frames` fotogramas. */
  readonly desde: string;
  readonly hasta: string;
  readonly ancho: number;
  readonly alto: number;
  readonly fps: number;
  readonly directorio: string;
}

export interface CapaDeTitulo {
  /** Patrón de una secuencia PNG RGBA (%04d desde 0) con `frames` fotogramas. */
  readonly patron: string;
  readonly frames: number;
}

/** Motion graphics de la lista blanca (HyperFrames u otro motor). Solo efectos del catálogo, con preview y alternativa. */
export interface CompositorMotionGraphics {
  readonly nombre: string;
  disponible(): Promise<Disponibilidad>;
  renderizarTitulo(peticion: PeticionDeTitulo): Promise<CapaDeTitulo>;
  /** Devuelve un MP4 de `efecto.frames` fotogramas con la transición. */
  renderizarTransicion(peticion: PeticionDeTransicion): Promise<{ readonly ruta: string }>;
}
