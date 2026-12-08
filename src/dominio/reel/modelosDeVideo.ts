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
  /** Fase A del piloto: un único plano de vídeo de `fase.frames` a `fase.fps`, sin multitoma. */
  fase?: FaseDelPiloto;
}

/** Fase A (garantizada): 1 plano de vídeo de 75 fotogramas a 25 fps = 3 s. */
export interface FaseDelPiloto { nombre: 'A'; videos: 1; frames: 75; fps: 25; }
export const FASE_A_DEL_PILOTO: FaseDelPiloto = { nombre: 'A', videos: 1, frames: 75, fps: 25 };

/** Duración del reel de la fase A: la misma que exige el control de entrega. */
export const DURACION_REEL_FASE_A = { minS: 12, maxS: 15 } as const;

/** Por qué un plan no cumple la fase A (vacío = cumple). Se aplica antes de reservar gasto y al Director como corrección. */
export function motivosDeFaseA(
  planos: readonly { contrato: { medio: string; duration: { targetFrames: number; fps: number } } }[], gruposDeVideo: number,
): string[] {
  const f = FASE_A_DEL_PILOTO;
  const videos = planos.filter(p => p.contrato.medio === 'video');
  const motivos: string[] = [];
  if (videos.length !== f.videos) motivos.push(`La fase A del piloto Happy Wan exige exactamente ${f.videos} plano de vídeo y el plan trae ${videos.length}.`);
  for (const v of videos) {
    const { targetFrames, fps } = v.contrato.duration;
    if (targetFrames !== f.frames || fps !== f.fps) {
      motivos.push(`La fase A exige el plano de vídeo de ${f.frames} fotogramas a ${f.fps} fps y el plan trae ${targetFrames} a ${fps}.`);
    }
  }
  // El reel de la fase A es completo: 1 clip de Happy Wan y fotos hasta 12–15 s (el control de entrega no tiene excepción).
  const totalS = planos.reduce((suma, p) => suma + p.contrato.duration.targetFrames / p.contrato.duration.fps, 0);
  if (totalS < DURACION_REEL_FASE_A.minS - 1e-9 || totalS > DURACION_REEL_FASE_A.maxS + 1e-9) {
    motivos.push(`El reel de la fase A debe durar ${DURACION_REEL_FASE_A.minS}–${DURACION_REEL_FASE_A.maxS} s (el clip de 3 s más fotos, sin más segundos de Happy Wan) y el plan suma ${Number(totalS.toFixed(2))} s.`);
  }
  if (gruposDeVideo !== videos.length) motivos.push('La fase A no admite multitoma: cada plano de vídeo se genera por separado.');
  return motivos;
}

/** Happy Wan a 720p: 0,10 USD/s, control de 3 s, planos de 2 a 45 s (piloto SOCI-53). */
export const COSTE_HAPPY_WAN_720P: CosteDeVideo = {
  modelo: 'happy-wan', usdPorSegundo: TARIFA_HAPPY_WAN_USD_POR_SEGUNDO['720p'], controlS: 3, minS: LIMITES_DE_VIDEO['happy-wan'].minS,
  maxS: LIMITES_DE_VIDEO['happy-wan'].maxS, resolucion: '720p',
};

/** Fase A: el mismo coste, con el plano de vídeo fijado en 3 s (75 fotogramas a 25 fps). */
export const COSTE_HAPPY_WAN_720P_FASE_A: CosteDeVideo = { ...COSTE_HAPPY_WAN_720P, minS: 3, maxS: 3, fase: FASE_A_DEL_PILOTO };
