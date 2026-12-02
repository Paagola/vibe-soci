import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type {
  CapaDeTitulo, CompositorMotionGraphics, Disponibilidad, PeticionDeTitulo, PeticionDeTransicion, RepresentacionDeEfecto,
} from '../../puertos/CompositorMotionGraphics.js';
import { ffmpeg } from '../video/ffmpegMontaje.js';
import type { RenderizadorDeRotulos } from '../video/rotulosRGBA.js';

/**
 * Doble determinista del compositor de motion graphics para pruebas y modo simulado. Emula el título GSAP «subida»
 * (ease-out cuadrático) con MotorTexto + Sharp y las transiciones con xfade. Registra lo que recibe para comprobar que
 * solo le llegan representaciones del manifiesto.
 */
export class CompositorMotionGraphicsSimulado implements CompositorMotionGraphics {
  readonly nombre = 'simulado';
  readonly llamadas: { tipo: 'titulo' | 'transicion'; efecto: RepresentacionDeEfecto; claves: string[] }[] = [];

  constructor(private readonly rotulos: RenderizadorDeRotulos, private readonly estado: Disponibilidad = { disponible: true, version: 'simulado' }) {}

  async disponible(): Promise<Disponibilidad> {
    return this.estado;
  }

  async renderizarTitulo(peticion: PeticionDeTitulo): Promise<CapaDeTitulo> {
    this.llamadas.push({ tipo: 'titulo', efecto: peticion.efecto, claves: Object.keys(peticion).sort() });
    const { efecto, ancho, alto, spec, x, lineaDeBase, directorio } = peticion;
    const params = efecto.params as { texto: string; desplazamientoPx: number; entradaFrames: number };
    await mkdir(directorio, { recursive: true });
    for (let k = 0; k < efecto.frames; k++) {
      const t = Math.min(1, k / params.entradaFrames);
      const avance = 1 - (1 - t) ** 2;
      const capa = await this.rotulos.capa({ spec, texto: params.texto, x, lineaDeBase: Math.round(lineaDeBase + params.desplazamientoPx * (1 - avance)), ancho, alto });
      const rgba = Buffer.from(capa.rgba);
      for (let i = 3; i < rgba.length; i += 4) rgba[i] = Math.round(rgba[i]! * avance);
      await sharp(rgba, { raw: { width: ancho, height: alto, channels: 4 } }).png({ compressionLevel: 1 }).toFile(join(directorio, `t${String(k).padStart(4, '0')}.png`));
    }
    return { patron: join(directorio, 't%04d.png'), frames: efecto.frames };
  }

  async renderizarTransicion(peticion: PeticionDeTransicion): Promise<{ ruta: string }> {
    this.llamadas.push({ tipo: 'transicion', efecto: peticion.efecto, claves: Object.keys(peticion).sort() });
    const { efecto, desde, hasta, fps, directorio } = peticion;
    await mkdir(directorio, { recursive: true });
    const ruta = join(directorio, 'transicion.mp4');
    const d = (efecto.frames / fps).toFixed(6);
    await ffmpeg([{ ruta: desde, opciones: ['-sseof', `-${d}`] }, { ruta: hasta }], [
      '-loglevel', 'error', '-filter_complex',
      `[0:v]setpts=PTS-STARTPTS,fps=${fps}[a];[1:v]trim=end_frame=${efecto.frames},setpts=PTS-STARTPTS,fps=${fps}[b];[a][b]xfade=transition=wipeleft:duration=${d}:offset=0,format=yuv420p[v]`,
      '-map', '[v]', '-frames:v', String(efecto.frames), '-c:v', 'libx264', '-crf', '12', '-preset', 'veryfast', ruta,
    ]);
    return { ruta };
  }
}
