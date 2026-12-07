import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { VentanaDeVision } from '../../aplicacion/reel/visionNativaReferencia.js';
import type { MedioDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { ejecutarFFmpeg, sondearVideo } from './procesosVideo.js';

const MAX_INLINE = 18_000_000;
const normalizar = (s: number) => Number(s.toFixed(6));

/** Prepara vídeo nativo con el muestreo pedido, limitado al tamaño de una solicitud inline. */
export async function mediosPlanificadorReel(video: string, base: boolean, ventanas: readonly VentanaDeVision[]): Promise<MedioDeModelo[]> {
  const carpeta = await mkdtemp(join(tmpdir(), 'reel-nativo-'));
  try {
    const { duracionVideo } = await sondearVideo(video);
    const clips: { inicio: number; fin: number; fps: number; region?: VentanaDeVision['region'] }[] = [
      ...(base ? [{ inicio: 0, fin: duracionVideo, fps: 4 }] : []),
      ...ventanas.map(v => ({ inicio: v.inicio, fin: v.fin, fps: v.tipo === 'otro' ? 4 : 24, region: v.region })),
    ];
    const medios: MedioDeModelo[] = [];
    let acumulado = 0;
    for (const [i, clip] of clips.entries()) {
      const duracion = normalizar(Math.min(duracionVideo, clip.fin) - clip.inicio);
      if (duracion <= 0) throw new RangeError('El clip no se encuentra dentro del vídeo.');
      const ruta = join(carpeta, `clip-${i}.mp4`);
      const r = clip.region;
      const filtros = [
        ...(r ? [`crop=${r.ancho}:${r.alto}:${r.x}:${r.y}:exact=1`] : []),
        ...(!r ? ["scale='min(720,iw)':-2"] : ['pad=ceil(iw/2)*2:ceil(ih/2)*2']),
        `fps=${clip.fps}`,
      ];
      await ejecutarFFmpeg(video, ['-t', String(duracion), '-map', '0:v:0', '-vf', filtros.join(','),
        '-an', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', '-crf', '24',
        '-maxrate', r ? '1800k' : '900k', '-bufsize', '1800k', '-y', ruta],
      { antesEntrada: ['-ss', String(clip.inicio)] });
      const { duracionVideo: codificada } = await sondearVideo(ruta);
      const data = (await readFile(ruta)).toString('base64');
      acumulado += data.length;
      if (acumulado > MAX_INLINE) throw new RangeError('El vídeo preparado supera el límite inline de planificación.');
      medios.push({
        mimeType: 'video/mp4', data, videoMetadata: {
          fps: clip.fps,
          // Los offsets REST pertenecen al archivo recortado. El anclaje en la referencia viaja en el encargo.
          ...(base && i === 0 ? {} : { startOffset: '0s', endOffset: `${Math.min(duracion, codificada)}s` }),
        }, segundosVideo: codificada,
        ...(r ? { mediaResolution: { level: 'MEDIA_RESOLUTION_HIGH' as const } } : {}),
      });
    }
    return medios;
  } finally {
    await rm(carpeta, { recursive: true, force: true });
  }
}
