import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { dirigirToma3D } from '../../aplicacion/productor/direccionDeCamara3D.js';
import type { PilotoHappyWanDeReelChat } from '../../aplicacion/productor/presupuestoReelChat.js';
import { identidadDeArchivo } from '../../aplicacion/reel/prepararGeneracion.js';
import { RAIZ } from '../../config.js';
import type { ExpedienteDeReelChat } from '../../dominio/reel/reelDeChat.js';
import { huella } from '../../dominio/reel/huella.js';
import { ffmpeg } from '../video/ffmpegMontaje.js';

const ejecutar = promisify(execFile);
const render = join(RAIZ, 'recursos', 'guia3d', 'laboratorio', 'render.py');
const barra = 'barra = box(1.2,0.65,0.16) | mat("madera",color=(0.45,0.25,0.13))';
const toma = (fraccion: number, camara: number[], mira: number[], desplazamiento = [0, 0, 0]) => ({
  fraccion, camara, mira, desplazamiento,
});

const colocacion = {
  motivo: 'plato',
  codigo: `${barra}\nplato = cyl(0.13,0.027) | move(0,0,0.1) | mat("ceramica",color=(0.92,0.81,0.56))`,
  pasos: [
    toma(0, [0.86, -1.65, 1.12], [-0.38, 0, 0.13], [-0.38, 0, 0]),
    toma(0.5, [0.72, -1.43, 0.9], [-0.16, 0, 0.13], [-0.16, 0, 0]),
    toma(1, [0.62, -1.25, 0.75], [0, 0, 0.13]),
  ],
  restricciones: {
    camara: 'En 9:16 acompaña el plato a la altura de la barra y termina en un plano más cercano.',
    posicion: 'El plato se mueve de izquierda al centro por la superficie de la barra.',
    continuidad: 'Sigue el mismo lado del eje. Conserva el contacto de la base del plato con la barra durante el desplazamiento.',
    objetos: 'Una barra y un plato. Sin manos ni ingredientes en este boceto de la trayectoria.',
  },
};

const detalle = {
  motivo: 'vaso',
  codigo: `${barra}\nvaso = pipe(0.072,0.064,0.19) | move(0,0,0.18) | mat("azul",color=(0.23,0.62,0.78))\nbase = cyl(0.072,0.018) | move(0,0,0.096) | mat("azul",color=(0.23,0.62,0.78))`,
  pasos: [
    toma(0, [0.98, -1.56, 1.00], [0, 0, 0.16]),
    toma(0.5, [0.55, -1.34, 0.73], [0, 0, 0.17]),
    toma(1, [0.18, -1.13, 0.56], [0, 0, 0.18]),
  ],
  restricciones: {
    camara: 'En 9:16 empieza en tres cuartos. Recorre un arco corto y baja hasta el detalle del vaso.',
    posicion: 'Conserva el vaso en el centro de la barra durante toda la toma.',
    continuidad: 'Desplaza solo la cámara. Mantén el vaso y su base unidos y quietos.',
    objetos: 'Una barra y un vaso azul. Sin vertidos ni utensilios extra.',
  },
};

function planAnterior(e: ExpedienteDeReelChat) {
  // Identifica las primeras guías de entregas que ya existen.
  const accion = /\b(plato|emplat\p{L}*|bandeja)\b/iu.test(e.propuesta.idea) ? colocacion : detalle;
  return { ...accion, duracionS: e.propuesta.duracionS };
}

function planDeGuia(e: ExpedienteDeReelChat) {
  const direccion = dirigirToma3D(e.propuesta.idea);
  const geometria = direccion.motivo === 'plato' ? colocacion : detalle;
  return {
    ...direccion,
    codigo: geometria.codigo,
    duracionS: e.propuesta.duracionS,
    restricciones: { ...direccion.restricciones, objetos: geometria.restricciones.objetos },
  };
}

const huellaEscena = (e: ExpedienteDeReelChat, plan: ReturnType<typeof planDeGuia>, sha256: string) =>
  huella(['laboratorio-3d-v3', e.propuesta.revision, plan, sha256]);

// El nombre de la carpeta viaja con los fotogramas aprobados hasta el render simulado.
function escenaDeFotograma(fotograma: string) {
  const carpeta = dirname(fotograma);
  const sha256 = /-([a-f0-9]{64})$/.exec(basename(carpeta))?.[1];
  return sha256 ? { carpeta, ruta: join(carpeta, 'escena.blend'), sha256 } : undefined;
}

async function coincideEscena(ruta: string, sha256: string): Promise<boolean> {
  try {
    return (await lstat(ruta)).isFile() && (await identidadDeArchivo(ruta)).sha256 === sha256;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

export interface HerramientasGuiaLocal {
  sculta: string;
  blender: string;
}

export function guiaDelLaboratorio(raiz: string, herramientas: HerramientasGuiaLocal): Pick<PilotoHappyWanDeReelChat, 'revisionEscena' | 'prepararGuia' | 'verificarEscena'> {
  return {
    revisionEscena: e => {
      if (e.guia3D?.estado !== 'vigente') return;
      const escena = escenaDeFotograma(e.guia3D.fotogramas[0]!.ruta);
      if (escena) return huellaEscena(e, planDeGuia(e), escena.sha256);
      // Solo las entregas existentes conservan la guía anterior como registro histórico.
      if (e.estado !== 'entregado') return;
      const anterior = huella(['laboratorio-3d-v1', e.propuesta.revision, planAnterior(e)]);
      return e.guia3D.escena === anterior ? anterior : huella(['laboratorio-3d-v2', e.propuesta.revision, planDeGuia(e)]);
    },
    verificarEscena: async guia => {
      const escena = escenaDeFotograma(guia.fotogramas[0]!.ruta);
      if (!escena || guia.fotogramas.some(f => dirname(f.ruta) !== escena.carpeta)) return false;
      return coincideEscena(escena.ruta, escena.sha256);
    },
    prepararGuia: async e => {
      const plan = planDeGuia(e);
      await mkdir(raiz, { recursive: true });
      let carpeta = await mkdtemp(join(raiz, `${e.reelId}-`));
      try {
        await writeFile(join(carpeta, 'escena.sculta'), plan.codigo + '\n');
        await writeFile(join(carpeta, 'secuencia.json'), JSON.stringify(plan));
        await ejecutar(process.execPath, [herramientas.sculta, 'eval', '--strict', '--scene', '--out', 'escena.glb', 'escena.sculta'], {
          cwd: carpeta, env: { PATH: process.env.PATH }, timeout: 15_000,
        });
        await ejecutar(herramientas.blender, ['--background', '--factory-startup', '--disable-autoexec', '--threads', '2', '--python-exit-code', '1', '--python', render, '--', carpeta], {
          cwd: carpeta, env: { PATH: process.env.PATH }, timeout: 90_000,
        });
        const { sha256 } = await identidadDeArchivo(join(carpeta, 'escena.blend'));
        const preparada = `${carpeta}-${sha256}`;
        await rename(carpeta, preparada);
        carpeta = preparada;
        const fotogramas = await Promise.all(['inicio', 'movimiento', 'cierre'].map(async (momento, indice) => {
          const ruta = join(carpeta, `guia-${indice + 1}.png`);
          return { ruta, etiqueta: `${plan.motivo} · ${plan.movimiento} · ${momento}`, sha256: (await identidadDeArchivo(ruta)).sha256 };
        }));
        return { escena: huellaEscena(e, plan, sha256), restricciones: plan.restricciones, fotogramas };
      } catch (error) {
        await rm(carpeta, { recursive: true, force: true });
        throw error;
      }
    },
  };
}

export async function videoDelLaboratorio(fotograma: string, blender: string): Promise<Buffer> {
  const escena = escenaDeFotograma(fotograma);
  if (!escena) throw new Error('El render requiere una escena vinculada a la guía.');
  const salida = await mkdtemp(join(escena.carpeta, 'animacion-'));
  try {
    const copia = join(salida, 'aprobada.blend');
    await copyFile(escena.ruta, copia, constants.COPYFILE_EXCL);
    if (!(await coincideEscena(copia, escena.sha256))) throw new Error('La escena del render no coincide con la guía aprobada.');
    await ejecutar(blender, ['--background', '--disable-autoexec', '--threads', '2', copia, '--render-output', join(salida, 'toma-'), '--render-format', 'PNG', '--render-anim'], {
      cwd: salida, env: { PATH: process.env.PATH }, timeout: 180_000,
    });
    const video = join(salida, 'reel.mp4');
    await ffmpeg([{ ruta: join(salida, 'toma-%04d.png'), tipo: 'imagen', opciones: ['-framerate', '8', '-start_number', '1'] }], [
      '-loglevel', 'error', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video,
    ], { timeoutMs: 30_000 });
    return await readFile(video);
  } finally {
    await rm(salida, { recursive: true, force: true });
  }
}
