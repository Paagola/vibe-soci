import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validarTransicion } from '../../../src/dominio/reel/catalogoDeEfectos.js';
import { dibujar, total } from './imagen.js';
import { cli, raiz, temporal } from './medios.js';

const args=process.argv.slice(2);
const version=args.includes('--v2')?2:1;
const prefijo=version===2?'v2-':'';
async function codificar(archivo: string, inicio: number, fin: number, escala: number) {
  const final = escala === 2,
    ancho = 540 * escala,
    alto = 960 * escala;
  const ff = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${ancho}x${alto}`,
      '-r',
      '30',
      '-i',
      'pipe:0',
      '-an',
      '-vf',
      'scale=out_color_matrix=bt709:out_range=tv',
      '-c:v',
      'libx264',
      '-preset',
      final ? 'fast' : 'ultrafast',
      '-crf',
      final ? '17' : '21',
      '-threads',
      '4',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-movflags',
      '+faststart',
      archivo,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const done = once(ff, 'close');
  for (let f = inicio; f < fin; f++) {
    const c = await dibujar(f, escala, version);
    if (!ff.stdin.write(c.data())) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  const [code] = await done;
  if (code !== 0) throw Error('FFmpeg terminó ' + code);
}

if (args.includes('--render')) {
  // Los cortes de textura que afectan al lienzo completo se montan por concatenación nativa.
  const cortes = validarTransicion({ id: 'cut', version: '1.0.0', durationFrames: 0 });
  if (cortes.motor !== 'ffmpeg') throw Error('El montaje de las tres bobinas requiere el corte nativo.');
  const limites = [0, 171, 192, total],
    lista: string[] = [];
  for (let i = 0; i < limites.length - 1; i++) {
    const nombre = `${prefijo}bobina-${i}.mp4`;
    await codificar(join(temporal, nombre), limites[i]!, limites[i + 1]!, 2);
    lista.push(`file '${nombre}'`);
  }
  const indice = join(temporal, prefijo+'bobinas.ffconcat');
  await writeFile(indice, 'ffconcat version 1.0\n' + lista.join('\n') + '\n');
  await cli('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '1',
    '-i',
    indice,
    '-map',
    '0:v',
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    join(temporal, prefijo+'mudo.mp4'),
  ]);
  if(version===2)await cli('ffmpeg',['-v','error','-y','-i',join(temporal,prefijo+'mudo.mp4'),'-i',join(raiz,'nueve-cubiertos.mp4'),'-map','0:v','-map','1:a','-map_metadata','1','-c','copy','-metadata','title=Nueve Cubiertos · v2','-movflags','+faststart',join(raiz,'nueve-cubiertos-v2.mp4')]);
} else if (args.includes('--prueba')) {
  const mudo = join(temporal, prefijo+'prueba-muda.mp4');
  await codificar(mudo, 0, total, 1);
  await cli('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    mudo,
    '-i',
    join(temporal, 'partitura.m4a'),
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    join(raiz,version===2?'muestras-v2':'muestras',version===2?'movimiento.mp4':'prueba-corregida.mp4'),
  ]);
} else {
  await mkdir(join(raiz, 'muestras'), { recursive: true });
  for (const f of [0, 20, 66, 103, 149, 179, 202, 248, 327, 353, 388, 452]) {
    const c = await dibujar(f, 1);
    await writeFile(join(raiz, 'muestras', `fotograma-${f}.jpg`), c.toBuffer('image/jpeg', 90));
  }
}
