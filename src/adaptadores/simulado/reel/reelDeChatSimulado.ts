import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { ProductorReelDeChat, type ReferenciaParaReelChat } from '../../../aplicacion/productor/reelDeChat.js';
import type { EtapasDeReelChat, PilotoHappyWanDeReelChat } from '../../../aplicacion/productor/presupuestoReelChat.js';
import { RegistroDePilotoVideoFicheros } from '../../ficheros/RegistroDePilotoVideoFicheros.js';
import { guiaDelLaboratorio, videoDelLaboratorio, type HerramientasGuiaLocal } from '../../guia3d/laboratorio.js';
import { estimarHappyWan, TOPE_PILOTO_HAPPY_WAN_USD } from '../../higgsfield/GeneradorVideoHappyWan.js';
import { GeneradorVideoMagiSimulado, type OpcionesMagiSimulado } from './GeneradorVideoMagiSimulado.js';
import { crearMediosDeDemostracion } from './mediosDeDemostracion.js';

export const ENLACE_DE_REEL_CHAT = 'https://referencias.society.test/bruma.mp4';

export function pilotoDelLaboratorio(carpetaDatos: string, herramientas: HerramientasGuiaLocal): PilotoHappyWanDeReelChat {
  const raiz = join(carpetaDatos, 'reel-chat', 'laboratorio-3d');
  const video = new GeneradorVideoMagiSimulado({
    cuentaId: 'happy-wan:laboratorio-3d',
    carpetaTrabajos: join(raiz, 'trabajos'),
    tarifa: estimarHappyWan,
    bruto: ({ fotogramas: [primero] }) => videoDelLaboratorio(primero!.ruta, herramientas.blender),
  });
  return {
    video,
    registro: new RegistroDePilotoVideoFicheros(join(raiz, 'gasto-simulado.json')),
    saldo: () => TOPE_PILOTO_HAPPY_WAN_USD,
    topeUsd: TOPE_PILOTO_HAPPY_WAN_USD,
    estimarPreparacion: () => 0,
    preparar: async () => 0,
    enviarReservado: async (peticion, clave, antesDelPost) => {
      await antesDelPost();
      return video.enviar(peticion, clave);
    },
    ...guiaDelLaboratorio(join(raiz, 'guias'), herramientas),
  };
}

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

export function crearProductorReelDeChatSimulado(
  carpetaDatosSimulado: string,
  o: Partial<Omit<EtapasDeReelChat, 'video'>> & { piloto?: PilotoHappyWanDeReelChat; doble?: Pick<OpcionesMagiSimulado, 'perderEnvio' | 'perderConsulta' | 'alEnviar' | 'tarifa'> } = {},
): ProductorReelDeChat {
  const raiz = join(carpetaDatosSimulado, 'reel-chat');
  const bruto: NonNullable<OpcionesMagiSimulado['bruto']> = ({ fotogramas: [fotograma], duracion }) =>
    crearMediosDeDemostracion(join(dirname(fotograma!.ruta), 'clip-cache')).clip(fotograma!.ruta, duracion);
  const anterior = new GeneradorVideoMagiSimulado({ carpetaTrabajos: join(raiz, 'envios'), bruto });
  const video = new GeneradorVideoMagiSimulado({
    carpetaTrabajos: join(raiz, 'envios-happy-wan'), cuentaId: 'happy-wan:simulado',
    bruto, tarifa: estimarHappyWan, ...o.doble,
  });
  return new ProductorReelDeChat(raiz, anterior, {
    video,
    registro: o.registro ?? new RegistroDePilotoVideoFicheros(join(raiz, 'gasto', 'happy-wan-simulado.json')),
    saldo: o.saldo ?? (() => undefined),
    estimarPreparacion: o.estimarPreparacion ?? (() => 0),
    preparar: o.preparar ?? (async () => 0),
    topeUsd: o.topeUsd ?? TOPE_PILOTO_HAPPY_WAN_USD,
  }, o.piloto);
}
