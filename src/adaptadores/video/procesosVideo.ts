import { execFile } from 'node:child_process';
import { lstat, mkdtemp, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { SalidaFfprobeAnalizar } from './esquemasHerramientasReel.js';

const ejecutar = promisify(execFile);
// Los demuxers que abren listas de entradas quedan fuera de las herramientas locales.
const entradaLocal = [
  '-protocol_whitelist', 'file', '-format_whitelist',
  'mov,matroska,webm,avi,mpegts,mpeg,mpegvideo,flv,ogg,mp3,aac,wav,flac,aiff,asf,mxf',
];

export function ejecutarFFmpeg(ruta: string, salida: string[], opciones: { antesEntrada?: string[]; cwd?: string; signal?: AbortSignal } = {}) {
  const proceso = ejecutar('ffmpeg', [
    '-hide_banner', '-nostdin', '-xerror', ...entradaLocal, ...(opciones.antesEntrada ?? []), '-i', ruta, ...salida,
  ], {
    timeout: 120_000, maxBuffer: 8 * 1024 * 1024, cwd: opciones.cwd, signal: opciones.signal,
    ...(opciones.signal && { killSignal: 'SIGKILL' }),
  });
  if (!opciones.signal) return proceso;
  const cierre = new Promise<void>(resolve => proceso.child.once('close', resolve));
  return proceso.catch(async error => {
    // execFile puede rechazar al abortar antes de que el hijo deje de escribir en su destino.
    await cierre;
    throw error;
  });
}

/** Ejecuta `tarea` sobre cada elemento con como máximo `limite` en vuelo; conserva el orden y deja de lanzar tras el primer error. */
export async function ejecutarConLimite<T, R>(
  elementos: readonly T[], limite: number, tarea: (elemento: T, indice: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limite) || limite < 1) throw new Error('El límite de concurrencia debe ser un entero positivo');
  const resultados = new Array<R>(elementos.length);
  let siguiente = 0;
  let fallado = false;
  const trabajador = async () => {
    while (!fallado && siguiente < elementos.length) {
      const indice = siguiente++;
      try {
        resultados[indice] = await tarea(elementos[indice]!, indice);
      } catch (error) {
        fallado = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, elementos.length) }, trabajador));
  return resultados;
}

const Pista = z.object({
  index: z.int().nonnegative(), codec_type: z.string().optional(), codec_name: z.string().optional(),
  width: z.int().optional(), height: z.int().optional(), avg_frame_rate: z.string().optional(),
  r_frame_rate: z.string().optional(), duration: z.string().optional(), start_time: z.string().optional(),
  disposition: z.object({ attached_pic: z.int().optional() }).optional(),
});
const InfoVideo = z.object({
  streams: z.array(Pista),
  format: z.object({
    duration: z.string().optional(), start_time: z.string().optional(), format_name: z.string(),
    tags: z.object({ major_brand: z.string().optional() }).optional(),
  }),
});

export async function rutaDeFichero(ruta: string): Promise<string> {
  const absoluta = resolve(ruta);
  if (!(await stat(absoluta)).isFile()) throw new Error('La ruta de entrada debe ser un archivo');
  return absoluta;
}

function tasa(valor: string | undefined): number | undefined {
  const partes = /^(\d+)\/(\d+)$/.exec(valor ?? '');
  if (!partes || Number(partes[2]) === 0 || Number(partes[1]) === 0) return undefined;
  return Number(partes[1]) / Number(partes[2]);
}

async function ejecutarFFprobe(argumentos: string[], signal?: AbortSignal) {
  const proceso = ejecutar('ffprobe', argumentos, { maxBuffer: 2 * 1024 * 1024, signal });
  const { child } = proceso;
  let escalada: NodeJS.Timeout | undefined;
  // El timeout de execFile cierra las tuberías y puede perder datos de un proceso que ya terminó.
  const plazo = setTimeout(() => {
    if (!child.kill('SIGTERM')) return;
    escalada = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 1_000).unref();
  }, 30_000).unref();
  try {
    return await proceso;
  } finally {
    clearTimeout(plazo);
    clearTimeout(escalada);
  }
}

export async function sondearVideo(ruta: string, signal?: AbortSignal) {
  const archivo = await rutaDeFichero(ruta);
  const argumentos = [
    '-v', 'error', ...entradaLocal,
    '-show_entries', 'format=duration,start_time,format_name:format_tags=major_brand:stream=index,codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,duration,start_time:stream_disposition=attached_pic',
    '-of', 'json', '-i', archivo,
  ];
  let { stdout, stderr } = await ejecutarFFprobe(argumentos, signal);
  const reintento = !stdout.trim() && !stderr.trim();
  if (reintento) ({ stdout, stderr } = await ejecutarFFprobe(argumentos, signal));

  const diagnostico = () => {
    const errores = stderr.trim();
    const detalle = errores.length > 1024 ? `${errores.slice(0, 1024)}…` : errores;
    return `código 0, sin señal, stdout ${Buffer.byteLength(stdout)} bytes, ${detalle ? `stderr: ${detalle}` : 'stderr vacío'}`;
  };
  if (!stdout.trim()) {
    throw new Error(`FFprobe devolvió una salida vacía tras ${reintento ? '2 intentos' : 'un intento'} (${diagnostico()}).`);
  }
  let json: unknown;
  try {
    json = JSON.parse(stdout);
  } catch (causa) {
    throw new Error(`FFprobe devolvió JSON inválido (${diagnostico()}).`, { cause: causa });
  }
  const info = InfoVideo.parse(json);
  const video = info.streams.find((pista) => pista.codec_type === 'video' && pista.disposition?.attached_pic !== 1);
  if (!video) throw new Error('El archivo no contiene una pista de vídeo');
  const audio = info.streams.find((pista) => pista.codec_type === 'audio');
  const inicioContenedor = Number(info.format.start_time ?? 0);
  const inicioPista = Number(video.start_time ?? inicioContenedor);
  const inicioVideo = Math.max(0, inicioPista - inicioContenedor);
  const duracionVideo = Number(video.duration);
  const duracionContenedor = Number(info.format.duration);
  const metadata = SalidaFfprobeAnalizar.parse({
    duracionSegundos: duracionContenedor > 0 ? duracionContenedor : duracionVideo,
    ancho: video.width, alto: video.height,
    fps: tasa(video.avg_frame_rate) ?? tasa(video.r_frame_rate),
    codecVideo: video.codec_name, codecAudio: audio?.codec_name ?? null,
  });
  return {
    archivo, metadata, indiceVideo: video.index, indiceAudio: audio?.index,
    inicioVideo, duracionVideo: duracionVideo > 0 ? duracionVideo : metadata.duracionSegundos - inicioVideo,
    esMp4: info.format.format_name.split(',').includes('mp4')
      && Boolean(info.format.tags?.major_brand?.trim())
      && !/^(?:qt|3g)/i.test(info.format.tags?.major_brand?.trim() ?? ''),
  };
}

export async function prepararDestino(ruta: string): Promise<{ destino: string; temporal: string }> {
  const destino = resolve(ruta);
  const existente = await lstat(destino).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (existente) throw Object.assign(new Error(`El destino ya existe: ${ruta}`), { code: 'EEXIST' });
  const temporal = await mkdtemp(join(dirname(destino), '.reel-'));
  return { destino, temporal };
}

export function limpiarTemporal(temporal: string): Promise<void> {
  return rm(temporal, { recursive: true, force: true });
}
