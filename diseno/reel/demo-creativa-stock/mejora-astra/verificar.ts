import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { raiz, N } from './soporte.js';
const ejecutar = promisify(execFile);
const carpeta = join(raiz, 'verificacion'),
  maestro = join(raiz, 'todo-al-centro.mp4');
const meta = z.object({
  streams: z.array(
    z.object({
      codec_type: z.string(),
      codec_name: z.string(),
      duration: z.coerce.number(),
      width: z.number().optional(),
      height: z.number().optional(),
      r_frame_rate: z.string().optional(),
      nb_read_frames: z.coerce.number().optional(),
      channels: z.number().optional(),
    }),
  ),
});
await mkdir(carpeta, { recursive: true });
const [probe, negros, sonido] = await Promise.all([
  ejecutar('ffprobe', [
    '-v',
    'error',
    '-count_frames',
    '-show_entries',
    'stream=codec_type,codec_name,duration,width,height,r_frame_rate,nb_read_frames,channels',
    '-of',
    'json',
    maestro,
  ]),
  ejecutar('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-i',
    maestro,
    '-an',
    '-vf',
    'blackdetect=d=0.03:pic_th=0.98:pix_th=0.04',
    '-f',
    'null',
    '-',
  ]),
  ejecutar('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-i',
    maestro,
    '-vn',
    '-af',
    'loudnorm=I=-15:TP=-1.9:LRA=8:print_format=json',
    '-f',
    'null',
    '-',
  ]),
]);
const streams = meta.parse(JSON.parse(probe.stdout)).streams;
const video = streams.find((s) => s.codec_type === 'video'),
  audio = streams.find((s) => s.codec_type === 'audio');
const lectura = z
  .object({ input_i: z.coerce.number(), input_tp: z.coerce.number(), input_lra: z.coerce.number() })
  .parse(JSON.parse(sonido.stderr.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0] ?? 'null'));
const zonasNegras = negros.stderr.split('\n').filter((l) => l.includes('black_start:'));
const correcto =
  video?.width === 1080 &&
  video.height === 1920 &&
  video.r_frame_rate === '30/1' &&
  video.nb_read_frames === N &&
  video.duration === 20 &&
  audio?.channels === 2 &&
  audio.duration === 20 &&
  zonasNegras.length === 0 &&
  lectura.input_i >= -16 &&
  lectura.input_i <= -14 &&
  lectura.input_tp <= -1;
const medidas = {
  correcto,
  streams,
  LUFS: lectura.input_i,
  dBTP: lectura.input_tp,
  LRA: lectura.input_lra,
  zonasNegras,
  criterioNegro: '98 % del cuadro por debajo del umbral 0,04 durante al menos 0,03 s',
  sha256: createHash('sha256')
    .update(await readFile(maestro))
    .digest('hex'),
};
await writeFile(join(carpeta, 'medidas.json'), JSON.stringify(medidas, null, 2) + '\n');
const frames = [
  0, 12, 43, 78, 87, 98, 123, 155, 164, 175, 190, 224, 266, 296, 319, 350, 380, 421, 451, 481, 513, 525, 555, 599,
];
const sel =
  'select=' +
  frames.map((f) => 'eq(n\\,' + f + ')').join('+') +
  ',scale=177:315,tile=6x4:padding=4:margin=4:color=0x1e211c';
await ejecutar('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-threads',
  '2',
  '-i',
  maestro,
  '-an',
  '-vf',
  sel,
  '-frames:v',
  '1',
  '-q:v',
  '2',
  join(raiz, 'contacto-final.jpg'),
]);
const poster = await ejecutar(
  'ffmpeg',
  ['-v', 'error', '-ss', '1.4', '-i', maestro, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1'],
  { encoding: 'buffer', maxBuffer: 6e6 },
);
await sharp(poster.stdout).jpeg({ quality: 91 }).toFile(join(raiz, 'poster.jpg'));
console.log(JSON.stringify(medidas));
if (!correcto) process.exitCode = 1;
