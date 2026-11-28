import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/**
 * Llamadas a FFmpeg del montaje: siempre execFile con argumentos (nunca una shell) y listas blancas de protocolo y
 * formato por entrada, como en procesosVideo.ts. Cada entrada declara su tipo para abrir solo el demuxer que toca.
 */

const ejecutar = promisify(execFile);
const FORMATOS = {
  medio: 'mov,matroska,webm,avi,mpegts,mpeg,mpegvideo,flv,ogg,mp3,aac,wav,flac,aiff,asf,mxf',
  imagen: 'image2,png_pipe',
} as const;

export interface Entrada { readonly ruta: string; readonly tipo?: keyof typeof FORMATOS; readonly opciones?: readonly string[] }

export function argumentosDeEntrada({ ruta, tipo = 'medio', opciones = [] }: Entrada): string[] {
  return ['-protocol_whitelist', 'file', '-format_whitelist', FORMATOS[tipo], ...opciones, '-i', ruta];
}

export async function ffmpeg(entradas: readonly Entrada[], salida: readonly string[], opciones: { cwd?: string; timeoutMs?: number } = {}) {
  return ejecutar('ffmpeg', [
    '-hide_banner', '-nostdin', '-y', ...entradas.flatMap(argumentosDeEntrada), ...salida,
  ], { cwd: opciones.cwd, timeout: opciones.timeoutMs ?? 600_000, maxBuffer: 64 * 1024 * 1024 });
}

/** Decodifica fotogramas crudos a memoria (gray o rgb24), con filtros previos opcionales. */
export async function fotogramasCrudos(entrada: Entrada, filtros: string, pixFmt: 'gray' | 'rgb24', extra: readonly string[] = []): Promise<Buffer> {
  const { stdout } = await ejecutar('ffmpeg', [
    '-hide_banner', '-nostdin', '-loglevel', 'error', ...argumentosDeEntrada(entrada),
    '-vf', filtros, '-an', ...extra, '-f', 'rawvideo', '-pix_fmt', pixFmt, '-',
  ], { encoding: 'buffer', timeout: 600_000, maxBuffer: 1024 * 1024 * 1024 });
  return stdout;
}

/** Bloque JSON que loudnorm imprime en stderr. */
export function bloqueLoudnorm(stderr: string): Record<string, string> {
  const bloques = [...stderr.matchAll(/\{\s*"input_i"[\s\S]*?\}/g)];
  const ultimo = bloques.at(-1)?.[0];
  if (!ultimo) throw new Error('FFmpeg no devolvió las medidas de loudnorm.');
  return JSON.parse(ultimo) as Record<string, string>;
}

export const numeroFinito = (valor: string | undefined): number | null => {
  if (valor === undefined || /^[+-]?inf$/i.test(valor)) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
};
