/**
 * Fase 9 · interfaz · Medios de demostración para el modo simulado del servidor (no para las pruebas del Productor,
 * que siguen con bytes deterministas): clips MP4 reales a partir de los fotogramas simulados, el máster encadenado y su
 * portada. Así el lienzo de la web enseña vídeo de verdad sin gastar.
 * FFmpeg local, siempre con argumentos en array (sin shell). Los clips se cachean por huella de la imagen y la duración
 * en la carpeta de datos simulada: se generan una vez. Salida pequeña (540 × 960, 25 fps, H.264 ultrafast, sin audio).
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const ejecutar = promisify(execFile);
const ANCHO = 540;
const ALTO = 960;
const FPS = 25;
const SALIDA = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an'];

export interface MediosDeDemostracion {
  /** Un clip vertical de `segundos` con un acercamiento lento sobre la imagen (el fotograma del plano). */
  clip(imagen: string, segundos: number): Promise<Buffer>;
  /**
   * Encadena los clips en `salida` (que no debe existir). Con `segundos`, cada clip se recorta (o se alarga con su último
   * cuadro) a esa duración, de modo que el máster dura lo que dice el plan.
   */
  master(clips: ReadonlyArray<string | { ruta: string; segundos: number }>, salida: string): Promise<void>;
  /** Un cuadro del máster como JPEG en `destino` (que no debe existir). */
  portada(master: string, segundo: number, destino: string): Promise<void>;
}

const ffmpeg = (args: string[]) => ejecutar('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', ...args], { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
const existe = (ruta: string) => access(ruta).then(() => true, () => false);

async function noExiste(ruta: string): Promise<void> {
  if (await existe(ruta)) throw new Error(`Medios de demostración: ${ruta} ya existe; no se sobrescribe.`);
}

export function crearMediosDeDemostracion(carpetaCache: string): MediosDeDemostracion {
  return {
    async clip(imagen, segundos) {
      const huella = createHash('sha256').update(await readFile(imagen)).update(`|${segundos}|${ANCHO}x${ALTO}`).digest('hex').slice(0, 24);
      const ruta = join(carpetaCache, `clip-${huella}.mp4`);
      if (!(await existe(ruta))) {
        await mkdir(carpetaCache, { recursive: true });
        const temporal = `${ruta}.${process.pid}.tmp.mp4`;
        const cuadros = Math.round(segundos * FPS);
        await ffmpeg([
          '-loop', '1', '-framerate', String(FPS), '-t', String(segundos), '-i', imagen,
          '-vf', `scale=${ANCHO * 2}:${ALTO * 2}:force_original_aspect_ratio=increase,crop=${ANCHO * 2}:${ALTO * 2},`
            + `zoompan=z='min(1+0.12*on/${cuadros},1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${ANCHO}x${ALTO}:fps=${FPS}`,
          '-frames:v', String(cuadros), ...SALIDA, '-y', temporal,
        ]);
        await rename(temporal, ruta).catch(async (e) => {
          await rm(temporal, { force: true });
          throw e;
        });
      }
      return readFile(ruta);
    },

    async master(clips, salida) {
      await noExiste(salida);
      if (!clips.length) throw new Error('Medios de demostración: un máster necesita al menos un clip.');
      const items: Array<{ ruta: string; segundos?: number }> = clips.map((c) => (typeof c === 'string' ? { ruta: c } : c));
      const entradas = items.flatMap((c) => ['-i', c.ruta]);
      const ajuste = (c: { segundos?: number }) => (c.segundos === undefined ? ''
        : `tpad=stop_mode=clone:stop_duration=${c.segundos},trim=end_frame=${Math.round(c.segundos * FPS)},setpts=PTS-STARTPTS,`);
      const filtro = `${items.map((c, i) => `[${i}:v]scale=${ANCHO}:${ALTO},setsar=1,fps=${FPS},${ajuste(c)}format=yuv420p[v${i}]`).join(';')};`
        + `${items.map((_, i) => `[v${i}]`).join('')}concat=n=${items.length}:v=1:a=0[v]`;
      await ffmpeg([...entradas, '-filter_complex', filtro, '-map', '[v]', ...SALIDA, '-n', salida]);
    },

    async portada(master, segundo, destino) {
      await noExiste(destino);
      await ffmpeg(['-ss', String(segundo), '-i', master, '-frames:v', '1', '-q:v', '3', '-n', destino]);
    },
  };
}
