import { extname } from 'node:path';
import { z } from 'zod';

export const MAX_FOTOGRAMAS = 160;

const RutaLocal = z.string().min(1).max(4096).refine(
  (ruta) => !/^(?:-|[a-z][a-z0-9+.-]*:|[\\/]{2})/i.test(ruta) && !/[\u0000-\u001f\u007f]/.test(ruta),
  'Indica una ruta local',
);
const RutaPng = RutaLocal.refine((ruta) => extname(ruta).toLowerCase() === '.png', 'La salida debe ser PNG');
const RutaMp4 = RutaLocal.refine((ruta) => extname(ruta).toLowerCase() === '.mp4', 'La salida debe ser MP4');
const Segundos = z.number().nonnegative().max(3600);
const Dimension = z.int().positive().max(16384);
const Fps = z.number().positive().max(1000);
const Puntuacion = z.number().min(0).max(1);
const Fotograma = z.strictObject({ tiempoSegundos: Segundos, rutaImagen: RutaLocal });

export const EntradaFfprobeAnalizar = z.strictObject({ rutaVideo: RutaLocal });
export const SalidaFfprobeAnalizar = z.strictObject({
  duracionSegundos: Segundos.positive(),
  ancho: Dimension,
  alto: Dimension,
  fps: Fps,
  codecVideo: z.string().min(1).max(60),
  codecAudio: z.string().min(1).max(60).nullable(),
});

const videoYDirectorio = { rutaVideo: RutaLocal, directorioSalida: RutaLocal };
export const EntradaExtraerFotogramas = z.union([
  z.strictObject({ ...videoYDirectorio, tiemposSegundos: z.array(Segundos).min(1).max(MAX_FOTOGRAMAS) }),
  z.strictObject({
    ...videoYDirectorio,
    fps: z.number().min(0.1).max(30),
    desfaseSegundos: Segundos.optional(),
    cantidadMaxima: z.int().min(1).max(MAX_FOTOGRAMAS).optional(),
  }),
]);
export const SalidaExtraerFotogramas = z.strictObject({
  fotogramas: z.array(Fotograma).min(1).max(MAX_FOTOGRAMAS),
});

export const EntradaHojaDeFotogramas = z.strictObject({
  fotogramas: z.array(Fotograma).min(1).max(MAX_FOTOGRAMAS),
  rutaSalida: RutaPng,
  columnas: z.int().min(1).max(16).optional(),
  anchoCelda: z.int().min(80).max(480).optional(),
  altoCelda: z.int().min(64).max(820).optional(),
});
export const SalidaHojaDeFotogramas = z.strictObject({
  rutaSalida: RutaPng,
  ancho: Dimension,
  alto: Dimension,
  cantidad: z.int().min(1).max(MAX_FOTOGRAMAS),
});

export const EntradaDetectarCortes = z.strictObject({
  rutaVideo: RutaLocal,
  umbral: Puntuacion.optional(),
  region: z.strictObject({
    x: z.int().min(0).max(16383), y: z.int().min(0).max(16383), ancho: Dimension.min(2), alto: Dimension.min(2),
  }).optional(),
});
export const SalidaDetectarCortes = z.strictObject({
  cortes: z.array(z.strictObject({ tiempoSegundos: Segundos, puntuacion: Puntuacion })).max(10_000),
});

export const EntradaMedirSonoridad = EntradaFfprobeAnalizar;
export const SalidaMedirSonoridad = z.strictObject({
  lufsIntegrados: z.number().nullable(),
  picoRealDbtp: z.number().nullable(),
  rangoSonoridadLu: z.number().nonnegative().nullable(),
  umbralLufs: z.number().nullable(),
});

export const UrlReferencia = z.url({ protocol: /^https?$/ }).max(2048).refine((valor) => {
  const url = new URL(valor);
  return !url.username && !url.password;
}, 'El enlace no debe llevar credenciales');
export const EntradaDescargarReferencia = z.strictObject({
  url: UrlReferencia,
  rutaSalida: RutaMp4,
  duracionDeclaradaSegundos: Segundos.positive().optional(),
});
export const SalidaDescargarReferencia = SalidaFfprobeAnalizar.extend({ rutaSalida: RutaMp4 });
