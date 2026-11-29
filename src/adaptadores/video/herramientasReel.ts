import { link, mkdtemp, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { z } from 'zod';
import {
  EntradaDetectarCortes, EntradaExtraerFotogramas, EntradaFfprobeAnalizar, EntradaHojaDeFotogramas,
  EntradaMedirSonoridad, MAX_FOTOGRAMAS, SalidaDetectarCortes, SalidaExtraerFotogramas,
  SalidaHojaDeFotogramas, SalidaMedirSonoridad,
} from './esquemasHerramientasReel.js';
import { ejecutarConLimite, ejecutarFFmpeg, limpiarTemporal, prepararDestino, rutaDeFichero, sondearVideo } from './procesosVideo.js';

export {
  EntradaDescargarReferencia, EntradaDetectarCortes, EntradaExtraerFotogramas, EntradaFfprobeAnalizar,
  EntradaHojaDeFotogramas, EntradaMedirSonoridad, SalidaDescargarReferencia, SalidaDetectarCortes,
  SalidaExtraerFotogramas, SalidaFfprobeAnalizar, SalidaHojaDeFotogramas, SalidaMedirSonoridad,
} from './esquemasHerramientasReel.js';
export { descargarReferencia } from './descargarReferencia.js';

export async function ffprobeAnalizar(entrada: z.input<typeof EntradaFfprobeAnalizar>) {
  const { rutaVideo } = EntradaFfprobeAnalizar.parse(entrada);
  return (await sondearVideo(rutaVideo)).metadata;
}

/** FFmpeg simultáneos al extraer fotogramas sueltos (cada uno ya usa varios hilos). */
const CONCURRENCIA_FOTOGRAMAS = 4;

export async function extraerFotogramas(entrada: z.input<typeof EntradaExtraerFotogramas>) {
  const solicitud = EntradaExtraerFotogramas.parse(entrada);
  const video = await sondearVideo(solicitud.rutaVideo);
  const fps = 'fps' in solicitud ? solicitud.fps : undefined;
  const desfase = 'fps' in solicitud ? solicitud.desfaseSegundos ?? 0 : 0;
  if (desfase >= video.duracionVideo) throw new Error('El desfase es igual o mayor que la duración de vídeo');
  const disponibles = fps === undefined ? 0 : Math.ceil((video.duracionVideo - desfase) * fps - 1e-9);
  const cantidad = 'fps' in solicitud ? Math.min(disponibles, solicitud.cantidadMaxima ?? disponibles) : 0;
  if (cantidad > MAX_FOTOGRAMAS) throw new Error(`La cadencia supera el límite de ${MAX_FOTOGRAMAS} fotogramas`);
  const tiempos = 'tiemposSegundos' in solicitud ? solicitud.tiemposSegundos
    : Array.from({ length: Math.max(1, cantidad) }, (_, indice) => Number((video.inicioVideo + desfase + indice / solicitud.fps).toFixed(6)));
  const finVideo = video.inicioVideo + video.duracionVideo;
  if (tiempos.some(tiempo => tiempo < video.inicioVideo || tiempo >= finVideo)) {
    throw new Error('Hay tiempos fuera de la pista de vídeo');
  }

  const cwd = await mkdtemp(join(resolve(solicitud.directorioSalida), 'fotogramas-'));
  const salida = ['-loglevel', 'error', '-map', `0:${video.indiceVideo}`, '-an', '-c:v', 'png'];
  const fotogramas = tiempos.map((tiempoSegundos, indice) => ({
    tiempoSegundos, nombre: `fotograma-${String(indice + 1).padStart(3, '0')}.png`,
  }));
  try {
    if (fps !== undefined) {
      await ejecutarFFmpeg(video.archivo, [
        ...salida, '-vf', `setpts=PTS-STARTPTS-${desfase.toFixed(6)}/TB,fps=${fps}:start_time=0:round=up:eof_action=pass`,
        '-frames:v', String(tiempos.length), 'fotograma-%03d.png',
      ], { cwd, antesEntrada: ['-noautorotate'] });
    } else {
      // Cada FFmpeg escribe su propio nombre en el mismo cwd: es seguro lanzarlos con un pool pequeño.
      await ejecutarConLimite(fotogramas, CONCURRENCIA_FOTOGRAMAS, async ({ tiempoSegundos, nombre }) => {
        const tiempo = tiempoSegundos.toFixed(6);
        const limite = (tiempoSegundos + 0.05).toFixed(6);
        // Conserva el último fotograma presentado en el instante, también si el tiempo cae después del último PTS.
        await ejecutarFFmpeg(video.archivo, [
          ...salida, '-vf', `trim=end=${limite},select='lte(t,${tiempo})'`, '-fps_mode', 'passthrough', '-update', '1', nombre,
        ], {
          cwd, antesEntrada: ['-noautorotate', '-copyts', '-start_at_zero', '-noaccurate_seek', '-ss', tiempo],
        });
      });
    }
    const recibidos = fotogramas.map(({ tiempoSegundos, nombre }) => ({ tiempoSegundos, rutaImagen: join(cwd, nombre) }));
    await Promise.all(recibidos.map(async ({ rutaImagen }) => {
      if (!(await stat(rutaImagen)).size) throw new Error('FFmpeg entregó un fotograma vacío');
    }));
    return SalidaExtraerFotogramas.parse({ fotogramas: recibidos });
  } catch (error) {
    await limpiarTemporal(cwd);
    throw error;
  }
}

export async function hojaDeFotogramas(entrada: z.input<typeof EntradaHojaDeFotogramas>) {
  const { fotogramas, rutaSalida, columnas = 4, anchoCelda = 180, altoCelda = 256 } = EntradaHojaDeFotogramas.parse(entrada);
  const cantidad = fotogramas.length;
  const columnasUsadas = Math.min(columnas, cantidad);
  const ancho = columnasUsadas * anchoCelda;
  const alto = Math.ceil(cantidad / columnasUsadas) * altoCelda;
  if (ancho * alto > 24_000_000) throw new Error('La hoja supera 24 megapíxeles');
  const resultado = SalidaHojaDeFotogramas.parse({ rutaSalida, ancho, alto, cantidad });
  const altoImagen = altoCelda - 22;
  const capas: OverlayOptions[] = [];
  for (const [indice, { rutaImagen, tiempoSegundos }] of fotogramas.entries()) {
    const left = (indice % columnasUsadas) * anchoCelda;
    const top = Math.floor(indice / columnasUsadas) * altoCelda;
    const imagen = await sharp(await rutaDeFichero(rutaImagen), { limitInputPixels: 24_000_000 })
      .resize(anchoCelda, altoImagen, { fit: 'contain', background: '#000000' }).png().toBuffer();
    const rotulo = await sharp({ text: {
      text: `<span foreground="#ffffff">${tiempoSegundos.toFixed(3)} s</span>`, font: 'sans 10', rgba: true,
    } }).png().toBuffer();
    capas.push({ input: imagen, left, top }, { input: rotulo, left: left + 6, top: top + altoImagen + 4 });
  }
  const { destino, temporal } = await prepararDestino(rutaSalida);
  try {
    const archivo = join(temporal, 'hoja.png');
    await sharp({ create: { width: ancho, height: alto, channels: 3, background: '#151c24' } })
      .composite(capas).png().toFile(archivo);
    await link(archivo, destino);
    return resultado;
  } finally {
    await limpiarTemporal(temporal);
  }
}

export async function detectarCortes(entrada: z.input<typeof EntradaDetectarCortes>) {
  const { rutaVideo, umbral = 0.28, region } = EntradaDetectarCortes.parse(entrada);
  const video = await sondearVideo(rutaVideo);
  if (region && (region.x + region.ancho > video.metadata.ancho || region.y + region.alto > video.metadata.alto)) {
    throw new Error('La región excede los límites del vídeo');
  }
  const filtros = [`select='gt(scene,${umbral.toFixed(9)})'`, 'metadata=mode=print:key=lavfi.scene_score:file=-'];
  if (region) filtros.unshift(`crop=${region.ancho}:${region.alto}:${region.x}:${region.y}:exact=1`);
  const { stdout } = await ejecutarFFmpeg(video.archivo, [
    '-loglevel', 'error', '-map', `0:${video.indiceVideo}`, '-an', '-vf', filtros.join(','), '-f', 'null', '-',
  ], { antesEntrada: ['-noautorotate'] });
  const cortes = [...stdout.matchAll(/\bpts_time:(\S+)\s+lavfi\.scene_score=(\S+)/g)]
    .map((corte) => ({ tiempoSegundos: Number(corte[1]), puntuacion: Number(corte[2]) }));
  return SalidaDetectarCortes.parse({ cortes });
}

const MedidasFFmpeg = z.object({
  input_i: z.string(), input_tp: z.string(), input_lra: z.string(), input_thresh: z.string(),
});

function medidaFinita(valor: string): number | null {
  if (/^[+-]?inf$/i.test(valor)) return null;
  return Number(valor);
}

export async function medirSonoridad(entrada: z.input<typeof EntradaMedirSonoridad>) {
  const { rutaVideo } = EntradaMedirSonoridad.parse(entrada);
  const video = await sondearVideo(rutaVideo);
  if (video.indiceAudio === undefined) throw new Error('El archivo no contiene una pista de audio');
  const { stderr } = await ejecutarFFmpeg(video.archivo, [
    '-loglevel', 'info', '-map', `0:${video.indiceAudio}`, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-',
  ]);
  const bloque = /\{\s*"input_i"\s*:[^}]+\}/.exec(stderr)?.[0];
  if (!bloque) throw new Error('FFmpeg no devolvió las medidas de sonoridad');
  const medida = MedidasFFmpeg.parse(JSON.parse(bloque));
  return SalidaMedirSonoridad.parse({
    lufsIntegrados: medidaFinita(medida.input_i), picoRealDbtp: medidaFinita(medida.input_tp),
    rangoSonoridadLu: medidaFinita(medida.input_lra), umbralLufs: medidaFinita(medida.input_thresh),
  });
}
