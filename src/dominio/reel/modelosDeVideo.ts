/**
 * Modelos de vídeo del Productor. Magi 2 es el valor por defecto (una petición sin `modelo`); Happy Wan es el piloto
 * SOCI-53 (decisión de Víctor, 07/12/2026). Sus límites y su tarifa por resolución son datos del dominio.
 */
export const MODELOS_DE_VIDEO = ['magi-2', 'happy-wan'] as const;
export type ModeloDeVideo = (typeof MODELOS_DE_VIDEO)[number];
export const RESOLUCIONES_DE_VIDEO = ['480p', '720p', '1080p'] as const;
export type ResolucionDeVideo = (typeof RESOLUCIONES_DE_VIDEO)[number];

/** Duración y resolución válidas por modelo: Magi 2, de 4 a 30 s y solo 1080p; Happy Wan, de 2 a 45 s y las tres. */
export const LIMITES_DE_VIDEO = {
  'magi-2': { minS: 4, maxS: 30, resoluciones: ['1080p'] },
  'happy-wan': { minS: 2, maxS: 45, resoluciones: RESOLUCIONES_DE_VIDEO },
} as const satisfies Record<ModeloDeVideo, { minS: number; maxS: number; resoluciones: readonly string[] }>;

/** Id del modelo en la API de Higgsfield. */
export const MODELO_HAPPY_WAN = 'alibaba/happy-wan/reference-to-video';

/** Happy Wan (ficha de 07/12/2026): USD por segundo de (entrada de vídeo + salida) según la resolución. */
export const TARIFA_HAPPY_WAN_USD_POR_SEGUNDO: Record<ResolucionDeVideo, number> = { '480p': 0.05, '720p': 0.10, '1080p': 0.20 };

/** Lo que el Productor necesita del modelo para estimar y partir los planos: tarifa, control y duración válida. */
export interface CosteDeVideo {
  modelo: ModeloDeVideo;
  usdPorSegundo: number;
  /** Segundos del clip de control antes de la tanda. */
  controlS: number;
  minS: number;
  maxS: number;
  resolucion: ResolucionDeVideo;
}

/** Happy Wan a 720p: 0,10 USD/s, control de 3 s, planos de 2 a 45 s (piloto SOCI-53). */
export const COSTE_HAPPY_WAN_720P: CosteDeVideo = {
  modelo: 'happy-wan', usdPorSegundo: TARIFA_HAPPY_WAN_USD_POR_SEGUNDO['720p'], controlS: 3, minS: LIMITES_DE_VIDEO['happy-wan'].minS,
  maxS: LIMITES_DE_VIDEO['happy-wan'].maxS, resolucion: '720p',
};
