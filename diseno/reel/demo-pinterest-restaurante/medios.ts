import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { loadImage } from '@napi-rs/canvas';

export const raiz = fileURLToPath(new URL('.', import.meta.url));
export const temporal = join(raiz, 'node_modules/.cache/nueve-cubiertos');
export const cli = promisify(execFile);
const manifiesto = z.array(
  z.object({ id: z.number().int(), urlResuelta: z.url(), sha256: z.string().length(64) }),
);
const nuevos = manifiesto.parse(JSON.parse(await readFile(join(raiz, 'fuentes/nuevas.json'), 'utf8')));
// El tiempo de entrada de cada fragmento se expresa en segundos de su original.
export const cortesStock = {
  mesa: [12166, 1.3, 154],
  bol: [4672, 3.8, 137],
  harina: [1669, 0.8, 137],
  rojo: [3804, 0.65, 140],
  pan: [3082, 1.4, 140],
  verde: [3085, 1.4, 140],
  copa: [2448, 4.7, 140],
  pasta: [2433, 2.1, 140],
  chef: [2430, 0.4, 140],
  cuchillo: [2439, 1.4, 150],
  calle: [2597, 2.2, 165],
  cafe: [4982, 2.2, 50],
  macro: [2436, 1.2, 140],
} as const;
export type Toma = keyof typeof cortesStock;
export async function preparar() {
  await mkdir(temporal, { recursive: true });
  for (const [nombre, [id, segundo, frames]] of Object.entries(cortesStock)) {
    const ficha = nuevos.find((x) => x.id === id);
    const origen = ficha
      ? join(temporal, `mixkit-${id}.mp4`)
      : join(raiz, '../demo-creativa-stock/fuentes', `mixkit-${id}.mp4`);
    if (ficha) {
      let valido = false;
      try {
        valido =
          createHash('sha256')
            .update(await readFile(origen))
            .digest('hex') === ficha.sha256;
      } catch {}
      if (!valido) {
        const respuesta = await fetch(ficha.urlResuelta);
        if (!respuesta.ok) throw Error('Descarga ' + id + ': ' + respuesta.status);
        const bytes = Buffer.from(await respuesta.arrayBuffer());
        if (createHash('sha256').update(bytes).digest('hex') !== ficha.sha256)
          throw Error('Hash distinto de la ficha ' + id);
        await writeFile(origen + '.part', bytes);
        await rename(origen + '.part', origen);
      }
    }
    const dir = join(temporal, nombre === 'mesa' ? 'mesa-vertical' : nombre);
    await mkdir(dir, { recursive: true });
    try {
      await access(join(dir, `${frames - 1}.jpg`));
      continue;
    } catch {}
    await cli('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-threads',
      '2',
      '-ss',
      String(segundo),
      '-i',
      origen,
      '-an',
      '-vf',
      `fps=30,scale=${nombre === 'mesa' ? '864:-2' : '1536:-2'}:flags=lanczos`,
      '-q:v',
      '3',
      '-threads',
      '2',
      '-frames:v',
      String(frames),
      '-start_number',
      '0',
      join(dir, '%d.jpg'),
    ]);
  }
}
export function imagen(toma: Toma, frame: number) {
  const indice = Math.max(0, Math.min(cortesStock[toma][2] - 1, Math.floor(frame)));
  return loadImage(join(temporal, toma === 'mesa' ? 'mesa-vertical' : toma, `${indice}.jpg`));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await preparar();
