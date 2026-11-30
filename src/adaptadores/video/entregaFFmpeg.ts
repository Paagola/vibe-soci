import { execFile } from 'node:child_process';
import { open, stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { z } from 'zod';
import type { InspeccionDelMaster } from '../../dominio/reel/entrega.js';
import type { EtapaDeEntrega } from '../../puertos/EtapasDelReel.js';
import { ejecutarFFmpeg } from './procesosVideo.js';
import { verificadorFFmpeg } from './verificacionMaster.js';

const ejecutar = promisify(execFile);

const SalidaFfprobe = z.object({
  streams: z.array(z.object({
    codec_type: z.string().optional(), pix_fmt: z.string().optional(), sample_rate: z.string().optional(), r_frame_rate: z.string().optional(),
  })),
});

const fraccion = (valor?: string) => {
  const [n, d] = (valor ?? '').split('/').map(Number);
  return n && d ? n / d : null;
};

/**
 * Orden de los átomos de primer nivel de un MP4: `true` si `moov` va antes que `mdat` (faststart), `false` si va después,
 * `null` si no aparece alguno de los dos. Solo lee las cabeceras (8 o 16 bytes por átomo).
 */
export async function moovAntesQueMdat(ruta: string): Promise<boolean | null> {
  const archivo = await open(ruta, 'r');
  try {
    const { size } = await archivo.stat();
    const cabecera = Buffer.alloc(16);
    for (let posicion = 0; posicion + 8 <= size;) {
      const { bytesRead } = await archivo.read(cabecera, 0, 16, posicion);
      if (bytesRead < 8) return null;
      const tipo = cabecera.toString('latin1', 4, 8);
      if (tipo === 'moov') return true;
      if (tipo === 'mdat') return false;
      let largo = cabecera.readUInt32BE(0);
      if (largo === 1 && bytesRead >= 16) largo = Number(cabecera.readBigUInt64BE(8));
      else if (largo === 0) return null; // el átomo llega hasta el final
      if (largo < 8) return null;
      posicion += largo;
    }
    return null;
  } finally {
    await archivo.close();
  }
}

/**
 * Etapa de entrega real: medidas del máster con `verificadorFFmpeg`, inspección del contenedor con ffprobe y los átomos
 * MP4, y portada con FFmpeg (argumentos en array, `-n`: nunca sobrescribe).
 */
export function crearEntregaFFmpeg(): EtapaDeEntrega {
  return {
    nombre: 'ffmpeg',
    verificador: verificadorFFmpeg,
    async inspeccionar(master): Promise<InspeccionDelMaster> {
      const { stdout } = await ejecutar('ffprobe', [
        '-v', 'error', '-protocol_whitelist', 'file', '-show_entries', 'stream=codec_type,pix_fmt,sample_rate,r_frame_rate', '-of', 'json', master,
      ], { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
      const { streams } = SalidaFfprobe.parse(JSON.parse(stdout));
      const video = streams.find(s => s.codec_type === 'video');
      const audio = streams.find(s => s.codec_type === 'audio');
      return {
        pixFmt: video?.pix_fmt ?? null, frecuenciaAudioHz: audio?.sample_rate ? Number(audio.sample_rate) : null,
        faststart: await moovAntesQueMdat(master), fpsReal: fraccion(video?.r_frame_rate), bytes: (await stat(master)).size,
      };
    },
    async extraerPortada(master, segundo, destino) {
      await ejecutarFFmpeg(master, ['-loglevel', 'error', '-frames:v', '1', '-q:v', '2', '-n', destino], { antesEntrada: ['-ss', String(segundo)] });
    },
  };
}
