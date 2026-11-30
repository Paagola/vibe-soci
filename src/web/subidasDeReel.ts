/**
 * Fase 9 · interfaz · tarea 3 · Subidas del formulario «Nuevo reel»: el vídeo de referencia (MP4, decenas de MB), las
 * fotos de los platos y la pista de audio. A diferencia de `/api/subidas` (fotos de posts, ≤ 11 MB en memoria y
 * borradas al usarse), aquí el cuerpo se escribe en disco a trozos, sin pasar por la memoria ni por JSON, y el archivo
 * se queda: la comanda lo cita por ruta (`referencia.ruta`, `platos[].foto`, `mezcla.audio.ruta`).
 *
 * Cada subida es `<carpeta>/<uuid>.<ext>`, con `<carpeta>` = `<datos del modo>/subidas-reel/`: dentro de las raíces de
 * las que el análisis real acepta una referencia local y de las que `/fuente` sirve insumos citados.
 * El vídeo se sondea con ffprobe al llegar: solo MP4 (lo que exige la adquisición de la referencia) y su duración, que
 * el formulario propone como «duración declarada».
 */
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { sondearVideo } from '../adaptadores/video/procesosVideo.js';
import { ErrorHttp } from './errores.js';

export type ClaseDeSubidaDeReel = 'video' | 'foto' | 'audio';

const EXTENSIONES: Record<ClaseDeSubidaDeReel, readonly string[]> = {
  video: ['.mp4'],
  foto: ['.jpg', '.jpeg', '.png', '.webp'],
  audio: ['.mp3', '.m4a', '.aac', '.wav'],
};

/** Límites por clase. El del vídeo es el de la adquisición de la referencia (`descargarReferencia.ts`, 256 MiB). */
export const LIMITE_DE_SUBIDA_DE_REEL: Record<ClaseDeSubidaDeReel, number> = {
  video: 256 * 1024 * 1024,
  foto: 10 * 1024 * 1024,
  audio: 50 * 1024 * 1024,
};

export interface SubidaDeReel {
  id: string;
  nombre: string;
  clase: ClaseDeSubidaDeReel;
  bytes: number;
  /** Ruta absoluta en el servidor: es la que se pone en la comanda. */
  ruta: string;
  /** Solo vídeo: duración del contenedor en segundos (ffprobe), redondeada a milésimas. */
  duracionS?: number;
}

export function claseDeSubidaDeReel(nombre: string): ClaseDeSubidaDeReel | undefined {
  const ext = extname(nombre).toLowerCase();
  return (Object.keys(EXTENSIONES) as ClaseDeSubidaDeReel[]).find((c) => EXTENSIONES[c].includes(ext));
}

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

/**
 * Escribe el flujo en la carpeta (a un temporal que solo se renombra al terminar bien). `longitud` es la cabecera
 * Content-Length: si ya supera el límite se rechaza sin leer nada (413).
 */
export async function guardarSubidaDeReel(carpeta: string, nombre: string, flujo: Readable, longitud?: number): Promise<SubidaDeReel> {
  const clase = claseDeSubidaDeReel(nombre);
  if (!clase) {
    throw new ErrorHttp(400, 'SUBIDA_NO_VALIDA', `${nombre}: la referencia va en MP4; las fotos, en JPG, PNG o WEBP; el audio, en MP3, M4A, AAC o WAV.`);
  }
  const limite = LIMITE_DE_SUBIDA_DE_REEL[clase];
  if (longitud !== undefined && longitud > limite) {
    throw new ErrorHttp(413, 'SUBIDA_DEMASIADO_GRANDE', `${nombre} pesa más de ${mb(limite)}.`);
  }
  await mkdir(carpeta, { recursive: true });
  const id = `${randomUUID()}${extname(nombre).toLowerCase()}`;
  const ruta = join(carpeta, id);
  const temporal = join(carpeta, `.${id}.parcial`);
  let bytes = 0;
  const contador = new Transform({
    transform(trozo: Buffer, _codificacion, listo) {
      bytes += trozo.length;
      if (bytes > limite) listo(new ErrorHttp(413, 'SUBIDA_DEMASIADO_GRANDE', `${nombre} pesa más de ${mb(limite)}.`));
      else listo(null, trozo);
    },
  });
  try {
    await pipeline(flujo, contador, createWriteStream(temporal, { flags: 'wx' }));
    if (bytes === 0) throw new ErrorHttp(400, 'SUBIDA_NO_VALIDA', `${nombre} está vacío.`);
    let duracionS: number | undefined;
    if (clase === 'video') {
      const sonda = await sondearVideo(temporal).catch(() => undefined);
      if (!sonda?.esMp4) throw new ErrorHttp(400, 'SUBIDA_NO_VALIDA', `${nombre} no es un MP4 válido (exporta el vídeo a MP4 H.264 antes de subirlo).`);
      duracionS = Math.round(sonda.metadata.duracionSegundos * 1000) / 1000;
    }
    await rename(temporal, ruta);
    return { id, nombre, clase, bytes, ruta, ...(duracionS !== undefined ? { duracionS } : {}) };
  } catch (error) {
    await rm(temporal, { force: true });
    throw error;
  }
}
