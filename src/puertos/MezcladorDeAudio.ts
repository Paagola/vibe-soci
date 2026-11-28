import type { PistaDeAudio } from '../dominio/reel/contratos/paqueteMontaje.js';

export interface Silencio { readonly inicioSegundos: number; readonly finSegundos: number | null }

export interface PistaRegistrada {
  readonly trackId: string;
  readonly tipo: PistaDeAudio['tipo'];
  readonly procedencia: string;
  readonly autor: string;
  readonly licencia: string;
  readonly usoComercial: 'si';
  readonly inicioFrame: number;
  readonly gananciaDb: number;
}

export interface InformeDeMezcla {
  readonly ruta: string;
  readonly integradoLufs: number;
  readonly picoDbtp: number;
  readonly lraLu: number | null;
  readonly duracionSegundos: number;
  readonly frecuencia: number;
  readonly normalizacion: 'lineal' | 'dinamica';
  readonly silencios: readonly Silencio[];
  readonly pistas: readonly PistaRegistrada[];
}

export interface PeticionDeMezcla {
  /** Pistas con su ruta ya resuelta en disco. */
  readonly pistas: readonly PistaDeAudio[];
  readonly fps: number;
  readonly durationFrames: number;
  readonly objetivo: { readonly integradoLufs: number; readonly picoMaxDbtp: number };
  readonly destino: string;
}

/** Mezcla, normaliza (loudnorm en dos pasadas) y registra procedencia y licencia de cada pista. */
export interface MezcladorDeAudio {
  mezclar(peticion: PeticionDeMezcla): Promise<InformeDeMezcla>;
  detectarSilencios(ruta: string, umbralDb?: number, minimoSegundos?: number): Promise<Silencio[]>;
}
