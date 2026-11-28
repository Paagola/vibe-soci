import { execFile } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PaqueteDeMontaje } from '../../src/dominio/reel/contratos/index.js';

const ejecutar = promisify(execFile);

/**
 * Montaje sintético a 1080 × 1920 y 25 fps con dos bandas de 960 px. Arriba, una caja roja cruza hacia la izquierda
 * sobre un fondo fijo y revela el rótulo; abajo, un detalle y el arrastre invertido entran con xfade y el rótulo
 * queda detrás de la caja. Fuentes 1920 × 1080 como los brutos Magi.
 */
export async function crearMontajeSintetico(): Promise<{ carpeta: string; paquete: PaqueteDeMontaje }> {
  const carpeta = await mkdtemp(join(tmpdir(), 'reel-montaje-'));
  const lavfi = (nombre: string, filtro: string, extra: string[] = []) => ejecutar('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', filtro, ...extra, join(carpeta, nombre),
  ]);
  await lavfi('arrastre.mp4', "color=c=0x203040:s=1920x1080:r=25:d=1.6[bg];color=c=red:s=220x500:r=25:d=1.6[caja];[bg][caja]overlay=x='1700-1500*t':y=300[out0]",
    ['-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p']);
  await lavfi('detalle.mp4', 'color=c=0x2a4a2a:s=1920x1080:r=25:d=1.6', ['-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p']);
  await lavfi('musica.wav', 'sine=frequency=440:sample_rate=48000:duration=1.2,volume=-20dB', ['-c:a', 'pcm_s16le']);

  const archivo = 'montserrat/Montserrat[wght].ttf';
  const tipo = (aparicion: object, salida: object, posicion: object[], cuerpoPx = 120) => ({
    familia: 'Montserrat', archivo, ejes: { wght: 700 }, cuerpoPx, posicionPorBanda: posicion, color: '#FFFFFF', aparicion, salida,
  });
  const posicion = [{ bandaId: 'arriba', x: 150, lineaDeBase: 600 }, { bandaId: 'abajo', x: 150, lineaDeBase: 600 }];
  const mascara = (sentido: 'izquierda' | 'derecha') => ({
    metodo: 'diferencia', fondoVacio: { assetId: 'arrastre', frame: 'ultimo' }, umbral: 26,
    cierre: { radio: 7, pasadas: 2, umbral: 30 }, suavizado: { radio: 3, pasadas: 1 },
    sentidoDeSalida: sentido, deteccion: { filas: { desde: 40, hasta: 900 }, minPixelesPorColumna: 10, umbral: 26 }, suavePx: 28,
  });
  const segmento = (datos: Record<string, unknown>) => ({ shotId: 'sintetico', speed: 1, transitionIn: { id: 'cut', durationFrames: 0 }, approvalRef: 'prueba:aprobado', ...datos });
  const paquete = {
    manifest: {
      timelineId: 'sintetico', format: { width: 1080, height: 1920, fps: 25, durationFrames: 30 },
      segments: [
        segmento({
          segmentId: 'arriba.apertura', sourceAssetId: 'arrastre', sourceInFrame: 0, sourceOutFrame: 20, timelineInFrame: 0, timelineOutFrame: 20, bandaId: 'arriba',
          layers: { fondo: 'arrastre', texto: ['rotulo-arriba'], sujeto: { assetRef: 'arrastre', mascaraRef: 'mate-izquierda' } },
          textoAnclado: [{ layerId: 'rotulo-arriba', texto: 'HHHHHHHH', typographyRef: 'revelado', bandaId: 'arriba', frameIn: 0, frameOut: 20 }],
        }),
        segmento({
          segmentId: 'arriba.detalle', sourceAssetId: 'detalle', sourceInFrame: 0, sourceOutFrame: 10, timelineInFrame: 20, timelineOutFrame: 30, bandaId: 'arriba',
          layers: { fondo: 'detalle', texto: ['rotulo-arriba'], sujeto: null },
          textoAnclado: [{ layerId: 'rotulo-arriba', texto: 'HHHHHHHH', typographyRef: 'fijo', bandaId: 'arriba', frameIn: 20, frameOut: 30 }],
        }),
        segmento({
          segmentId: 'abajo.detalle', sourceAssetId: 'detalle', sourceInFrame: 0, sourceOutFrame: 15, timelineInFrame: 0, timelineOutFrame: 15, bandaId: 'abajo',
          layers: { fondo: 'detalle', texto: [], sujeto: null }, textoAnclado: [],
        }),
        segmento({
          segmentId: 'abajo.cierre', sourceAssetId: 'arrastre', sourceInFrame: 0, sourceOutFrame: 20, timelineInFrame: 10, timelineOutFrame: 30, bandaId: 'abajo', reverse: true,
          transitionIn: { id: 'xfade', durationFrames: 5 },
          layers: { fondo: 'arrastre', texto: ['rotulo-abajo'], sujeto: { assetRef: 'arrastre', mascaraRef: 'mate-derecha' } },
          textoAnclado: [{ layerId: 'rotulo-abajo', texto: 'HHHHHHHH', typographyRef: 'cierre', bandaId: 'abajo', frameIn: 10, frameOut: 30 }],
        }),
      ],
      audioTracks: ['musica'], graphics: ['titulo'], renderProfile: 'master',
    },
    activos: {
      arrastre: { ruta: 'arrastre.mp4', origen: 'magi' },
      detalle: { ruta: 'detalle.mp4', origen: 'magi' },
    },
    bandas: [{ bandaId: 'arriba', y: 0, alto: 960 }, { bandaId: 'abajo', y: 960, alto: 960 }],
    tipografias: {
      revelado: tipo({ tipo: 'al_paso_de', sujeto: 'caja' }, { tipo: 'corte' }, posicion),
      fijo: tipo({ tipo: 'directa' }, { tipo: 'corte' }, posicion),
      cierre: tipo({ tipo: 'directa' }, { tipo: 'fundido', duracionFrames: 5 }, posicion),
      titulo: tipo({ tipo: 'directa' }, { tipo: 'corte' }, [{ bandaId: 'lienzo', x: 300, lineaDeBase: 1000 }], 90),
    },
    mascaras: { 'mate-izquierda': mascara('izquierda'), 'mate-derecha': mascara('derecha') },
    efectos: {
      titulo: {
        effectId: 'titulo-fundido', version: '1.0.0', params: { texto: 'Hola', typographyRef: 'titulo', bandaId: 'lienzo', fundidoEntradaFrames: 5 },
        frameIn: 20, frameOut: 30, easing: 'linear', region: 'lienzo_completo', layerPriority: 1, license: 'Interna; Montserrat OFL-1.1',
        purpose: 'Saludo final de prueba.', fallback: { effectId: 'titulo-fundido', version: '1.0.0' }, previewRef: 'preview/sintetico.mp4',
      },
    },
    audio: {
      musica: {
        trackId: 'musica', ruta: 'musica.wav', tipo: 'musica', procedencia: 'Tono lavfi de la prueba', autor: 'Pruebas',
        licencia: 'Propia', usoComercial: 'si', inicioFrame: 0, gananciaDb: 0,
      },
    },
    sonoridad: { integradoLufs: -15, picoMaxDbtp: -1.5 },
  };
  return { carpeta, paquete: PaqueteDeMontaje.parse(paquete) };
}

/** Un fotograma del vídeo como RGB crudo. */
export async function fotogramaRgb(ruta: string, frame: number): Promise<Buffer> {
  const { stdout } = await ejecutar('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-i', ruta, '-vf', `select=eq(n\\,${frame})`, '-frames:v', '1',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
  ], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

/** Proporción de píxeles casi blancos dentro de un rectángulo del lienzo. */
export function blancos(rgb: Buffer, ancho: number, caja: { x0: number; y0: number; x1: number; y1: number }): number {
  let total = 0;
  let claros = 0;
  for (let y = caja.y0; y < caja.y1; y++) {
    for (let x = caja.x0; x < caja.x1; x++) {
      const i = (y * ancho + x) * 3;
      total++;
      if (rgb[i]! > 200 && rgb[i + 1]! > 200 && rgb[i + 2]! > 200) claros++;
    }
  }
  return claros / total;
}

/** Proporción de píxeles rojos (la caja-sujeto) dentro de un rectángulo. */
export function rojos(rgb: Buffer, ancho: number, caja: { x0: number; y0: number; x1: number; y1: number }): number {
  let total = 0;
  let r = 0;
  for (let y = caja.y0; y < caja.y1; y++) {
    for (let x = caja.x0; x < caja.x1; x++) {
      const i = (y * ancho + x) * 3;
      total++;
      if (rgb[i]! > 180 && rgb[i + 1]! < 80 && rgb[i + 2]! < 80) r++;
    }
  }
  return r / total;
}
