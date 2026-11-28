import { z } from 'zod';
import { EnteroPositivo, Id, Texto } from '../../dominio/reel/contratos/comun.js';
import { ObjetivoDeSonoridad, PistaDeAudio } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { EntradaFfprobeAnalizar } from './esquemasHerramientasReel.js';
import { detectarSilencios, MezcladorFFmpeg } from './MezcladorFFmpeg.js';

/** Herramientas registradas del montaje (Fase 7) con firma Zod de entrada y salida. */

const RutaLocal = EntradaFfprobeAnalizar.shape.rutaVideo;
const Silencio = z.strictObject({ inicioSegundos: z.number().nonnegative(), finSegundos: z.number().nullable() });

export const EntradaDetectarSilencios = z.strictObject({
  rutaVideo: RutaLocal,
  umbralDb: z.number().min(-90).max(0).default(-50),
  minimoSegundos: z.number().min(0.05).max(60).default(0.5),
});
export const SalidaDetectarSilencios = z.strictObject({ silencios: z.array(Silencio) });

export async function detectarSilenciosHerramienta(entrada: z.input<typeof EntradaDetectarSilencios>) {
  const { rutaVideo, umbralDb, minimoSegundos } = EntradaDetectarSilencios.parse(entrada);
  return SalidaDetectarSilencios.parse({ silencios: await detectarSilencios(rutaVideo, umbralDb, minimoSegundos) });
}

export const EntradaMezclar = z.strictObject({
  pistas: z.array(PistaDeAudio.and(z.object({ ruta: RutaLocal }))).min(1),
  fps: z.number().positive().max(120),
  durationFrames: EnteroPositivo,
  objetivo: ObjetivoDeSonoridad,
  rutaSalida: RutaLocal.refine(ruta => ruta.toLowerCase().endsWith('.wav'), 'La mezcla se guarda en WAV'),
});
export const SalidaMezclar = z.strictObject({
  ruta: Texto, integradoLufs: z.number(), picoDbtp: z.number(), lraLu: z.number().nullable(), duracionSegundos: z.number().positive(),
  frecuencia: z.literal(48_000), normalizacion: z.enum(['lineal', 'dinamica']), silencios: z.array(Silencio),
  pistas: z.array(z.strictObject({
    trackId: Id, tipo: Texto, procedencia: Texto, autor: Texto, licencia: Texto, usoComercial: z.literal('si'),
    inicioFrame: z.int().nonnegative(), gananciaDb: z.number(),
  })),
});

export async function mezclarHerramienta(entrada: z.input<typeof EntradaMezclar>) {
  const { pistas, fps, durationFrames, objetivo, rutaSalida } = EntradaMezclar.parse(entrada);
  return SalidaMezclar.parse(await new MezcladorFFmpeg().mezclar({ pistas, fps, durationFrames, objetivo, destino: rutaSalida }));
}
