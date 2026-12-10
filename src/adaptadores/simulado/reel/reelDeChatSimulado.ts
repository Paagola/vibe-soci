import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { ProductorReelDeChat, type ReferenciaParaReelChat } from '../../../aplicacion/productor/reelDeChat.js';
import { GeneradorVideoMagiSimulado } from './GeneradorVideoMagiSimulado.js';
import { crearMediosDeDemostracion } from './mediosDeDemostracion.js';

export const ENLACE_DE_REEL_CHAT = 'https://referencias.society.test/bruma.mp4';

/** Un vídeo sintético de prueba que se puede usar como adjunto o resolver por el enlace conocido. */
export async function referenciaDeReelChatSimulada(carpeta: string): Promise<ReferenciaParaReelChat> {
  await mkdir(carpeta, { recursive: true });
  const imagen = join(carpeta, 'bruma.png');
  const fondo = { width: 90, height: 160, channels: 3 as const, background: '#426369' };
  const centro = await sharp({ create: { width: 32, height: 52, channels: 3, background: '#e8a66e' } }).png().toBuffer();
  await sharp({ create: fondo }).composite([{ input: centro, top: 72, left: 29 }]).png().toFile(imagen);
  const ruta = join(carpeta, 'bruma.mp4');
  const duracionS = 6;
  const medios = crearMediosDeDemostracion(join(carpeta, 'referencia-cache'));
  await writeFile(ruta, await medios.clip(imagen, duracionS));
  return { tipo: 'enlace', nombre: 'bruma.mp4', ruta, duracionS };
}

export function crearProductorReelDeChatSimulado(carpetaDatosSimulado: string): ProductorReelDeChat {
  const raiz = join(carpetaDatosSimulado, 'reel-chat');
  return new ProductorReelDeChat(raiz, new GeneradorVideoMagiSimulado({
    carpetaTrabajos: join(raiz, 'envios'),
    bruto: ({ fotogramas: [fotograma], duracion }) =>
      crearMediosDeDemostracion(join(dirname(fotograma!.ruta), 'clip-cache')).clip(fotograma!.ruta, duracion),
  }));
}
