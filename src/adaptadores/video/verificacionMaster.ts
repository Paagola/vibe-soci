import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { VerificadorDeMaster } from '../../aplicacion/reel/montarReel.js';
import { medirTexto } from '../imagen/medirTexto.js';
import { fotogramasCrudos } from './ffmpegMontaje.js';
import { medirSonoridad } from './herramientasReel.js';
import { sondearMaster } from './MontadorFFmpeg.js';

type Region = { x: number; y: number; ancho: number; alto: number };
const recorte = (region: Region) => `format=rgb24,crop=${region.ancho}:${region.alto}:${region.x}:${region.y}:exact=1`;
const seleccion = (frames: readonly number[]) => `select='${frames.map(f => `eq(n\\,${f})`).join('+')}'`;

/** Medidas objetivas del máster con FFprobe/FFmpeg y las métricas de tinta del estudio de posts (medirTexto). */
export const verificadorFFmpeg: VerificadorDeMaster = {
  sondear: sondearMaster,
  async medirSonoridad(ruta) {
    const { lufsIntegrados, picoRealDbtp } = await medirSonoridad({ rutaVideo: ruta });
    return { integradoLufs: lufsIntegrados, picoDbtp: picoRealDbtp };
  },
  async muestrear(ruta, frames, region) {
    const datos = await fotogramasCrudos({ ruta }, `${seleccion(frames)},${recorte(region)}`, 'rgb24', ['-fps_mode', 'passthrough']);
    const tamano = region.ancho * region.alto * 3;
    return frames.map((_, i) => new Uint8Array(datos.subarray(i * tamano, (i + 1) * tamano)));
  },
  async recortar(ruta, frame, region, destino) {
    const [rgb] = await this.muestrear(ruta, [frame], region);
    await sharp(Buffer.from(rgb!), { raw: { width: region.ancho, height: region.alto, channels: 3 } }).png().toFile(destino);
    return destino;
  },
  async medirTinta(rutaPng, region, color) {
    const { cajaDeTinta } = await medirTexto({ rutaImagen: rutaPng, region, umbral: 200, color });
    return cajaDeTinta;
  },
};

/** PNG ampliado ×2 para el OCR (Apple Vision lee mejor la letra de 30–45 px a doble tamaño). */
export async function ampliarParaOcr(rutaPng: string, destino: string): Promise<Buffer> {
  const png = await sharp(rutaPng).resize({ width: (await sharp(rutaPng).metadata()).width! * 2, kernel: 'lanczos3' }).png().toBuffer();
  await writeFile(destino, png);
  return png;
}
