import { execFile } from 'node:child_process';
import { access, copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import type {
  CapaDeTitulo, CompositorMotionGraphics, Disponibilidad, PeticionDeTitulo, PeticionDeTransicion,
} from '../../puertos/CompositorMotionGraphics.js';
import { detectarBinario } from './binarios.js';
import { ffmpeg } from './ffmpegMontaje.js';

/**
 * HyperFrames (hyperframes@32ec0b9, Apache-2.0) para los efectos del catálogo con motor `hyperframes`. Recibe solo
 * representaciones resueltas (RepresentacionDeEfecto); escribe una composición HTML determinista con GSAP local y la
 * fuente del catálogo, la renderiza con `hyperframes render` y la devuelve como secuencia PNG RGBA.
 * En esta máquina HyperFrames no está instalado: el adaptador responde «no disponible» y el montador aplica la
 * alternativa FFmpeg. El comando de render y la salida con alfa quedan por verificar al instalarlo.
 */

const ejecutar = promisify(execFile);
const escapar = (valor: string) => valor.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);

/** Composición HTML del título «subida» con GSAP: todo es función del tiempo de la línea, sin red ni azar. */
export function composicionDeTitulo(peticion: PeticionDeTitulo): string {
  const { efecto, ancho, alto, fps, spec, x, lineaDeBase } = peticion;
  const params = efecto.params as { texto: string; desplazamientoPx: number; entradaFrames: number };
  const peso = spec.peso ?? spec.ejes?.wght ?? 400;
  const sombra = spec.sombra
    ? `filter: drop-shadow(${spec.sombra.x}px ${spec.sombra.y}px ${spec.sombra.difusionPx}px rgba(0,0,0,${spec.sombra.opacidad}));` : '';
  return `<!doctype html>
<html><head><meta charset="utf-8"><script src="gsap.min.js"></script>
<style>
@font-face { font-family: "${escapar(spec.familia)}"; src: url("fuente${spec.archivo.slice(spec.archivo.lastIndexOf('.'))}"); }
html, body { margin: 0; background: transparent; }
#root { position: relative; width: ${ancho}px; height: ${alto}px; overflow: hidden; }
svg { position: absolute; inset: 0; ${sombra} }
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${(efecto.frames / fps).toFixed(3)}" data-width="${ancho}" data-height="${alto}" data-fps="${fps}">
  <svg class="clip" data-start="0" data-duration="${(efecto.frames / fps).toFixed(3)}" data-track-index="0" width="${ancho}" height="${alto}">
    <text id="titulo" x="${x}" y="${lineaDeBase}" fill="${escapar(spec.color)}" font-family="${escapar(spec.familia)}" font-weight="${peso}" font-size="${spec.cuerpoPx}">${escapar(params.texto)}</text>
  </svg>
</div>
<script>
const tl = gsap.timeline({ paused: true });
tl.fromTo('#titulo', { opacity: 0, y: ${params.desplazamientoPx} }, { opacity: 1, y: 0, duration: ${(params.entradaFrames / fps).toFixed(3)}, ease: 'power2.out' }, 0);
window.__timelines = window.__timelines || {};
window.__timelines.main = tl;
</script>
</body></html>
`;
}

export interface OpcionesHyperFrames { readonly raiz: string; readonly carpetas?: string[] }

export class CompositorHyperFrames implements CompositorMotionGraphics {
  readonly nombre = 'hyperframes';

  constructor(private readonly opciones: OpcionesHyperFrames) {}

  get #gsap() { return join(this.opciones.raiz, 'node_modules', 'gsap', 'dist', 'gsap.min.js'); }

  async disponible(): Promise<Disponibilidad & { ruta?: string }> {
    const carpetas = [...(this.opciones.carpetas ?? (process.env.PATH ?? '').split(delimiter)), join(this.opciones.raiz, 'node_modules', '.bin')];
    const binario = await detectarBinario('hyperframes', carpetas);
    if (!binario.disponible) return binario;
    const gsap = await access(this.#gsap).then(() => true, () => false);
    return gsap ? binario : { disponible: false, motivo: 'GSAP no está instalado en node_modules: la composición no puede cargarlo sin CDN.' };
  }

  async renderizarTitulo(peticion: PeticionDeTitulo): Promise<CapaDeTitulo> {
    const disponibilidad = await this.disponible();
    if (!disponibilidad.disponible || !disponibilidad.ruta) throw new Error(disponibilidad.motivo ?? 'HyperFrames no disponible.');
    const { directorio, efecto } = peticion;
    await mkdir(directorio, { recursive: true });
    await writeFile(join(directorio, 'index.html'), composicionDeTitulo(peticion));
    await copyFile(this.#gsap, join(directorio, 'gsap.min.js'));
    await copyFile(peticion.rutaFuente, join(directorio, `fuente${peticion.spec.archivo.slice(peticion.spec.archivo.lastIndexOf('.'))}`));
    const antes = new Set(await readdir(directorio));
    await ejecutar(disponibilidad.ruta, ['render'], { cwd: directorio, timeout: 600_000, maxBuffer: 16 * 1024 * 1024 });
    const video = (await readdir(directorio, { recursive: true }))
      .map(String).find(nombre => !antes.has(nombre) && /\.(mov|webm|mp4)$/i.test(nombre));
    if (!video) throw new Error('HyperFrames no dejó ningún vídeo en la composición.');
    const { stdout } = await ejecutar('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=pix_fmt', '-of', 'csv=p=0', join(directorio, video)]);
    if (!/a/.test(stdout.replace('yuv', ''))) throw new Error(`HyperFrames entregó vídeo sin canal alfa (${stdout.trim()}).`);
    await ffmpeg([{ ruta: join(directorio, video) }], ['-loglevel', 'error', '-vf', 'format=rgba', '-frames:v', String(efecto.frames), '-start_number', '0', join(directorio, 't%04d.png')]);
    const frames = (await readdir(directorio)).filter(nombre => /^t\d{4}\.png$/.test(nombre)).length;
    return { patron: join(directorio, 't%04d.png'), frames };
  }

  async renderizarTransicion(_peticion: PeticionDeTransicion): Promise<{ ruta: string }> {
    // efectos-candidatos.json cataloga el shader (nombre, licencia, parámetros), pero el GLSL no está empaquetado.
    throw new Error('El shader GL de la transición no está empaquetado en el repositorio.');
  }
}
