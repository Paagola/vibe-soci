import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import sharp from 'sharp';
import { type Ctx, canvas, raiz, smooth, mix, N, tau, strokeArc } from './soporte.js';
import { recortes, plano } from './medios.js';
import { portada, grain } from './estudio.js';
import { eleccion } from './escenas/cartas.js';
import { giro, vino, mesa, firma } from './escenas/planos.js';
const cut = await recortes();
type Gesto = 'iris' | 'vertido' | 'nivel' | 'flor';
async function revelar(g: Ctx, progreso: number, gesto: Gesto, escena: () => Promise<void>) {
  const p = smooth(progreso);
  if (p <= 0) return;
  if (p >= 1) {
    await escena();
    return;
  }
  g.save();
  g.beginPath();
  let edge: () => void = () => {};
  if (gesto === 'iris') {
    const r = mix(3, 875, p);
    g.ellipse(327, 469, r, r * (0.87 + 0.13 * p), -0.25, 0, tau);
    edge = () => {
      strokeArc(g, 327, 469, r + 3, r * (0.87 + 0.13 * p) + 3, -2, -2 + tau * 0.87, '#ffb18abe', 2.2, -0.25);
    };
  } else if (gesto === 'vertido' || gesto === 'nivel') {
    const y = 1100 - 1390 * p,
      tilt = gesto === 'vertido' ? 240 : -75;
    g.moveTo(-2, 970);
    g.lineTo(-2, y + tilt);
    g.bezierCurveTo(140, y + tilt - 104, 372, y + 97, 542, y - tilt);
    g.lineTo(542, 970);
    g.closePath();
    edge = () => {
      g.beginPath();
      g.moveTo(-2, y + tilt);
      g.bezierCurveTo(140, y + tilt - 104, 372, y + 97, 542, y - tilt);
      g.lineWidth = 4 * Math.sin(Math.PI * p);
      g.strokeStyle = gesto === 'vertido' ? '#99263f' : '#ebbbb3';
      g.stroke();
    };
  } else {
    const r = mix(1, 930, p);
    for (let i = 0; i <= 200; i++) {
      const a = (i * tau) / 200,
        v = r * (0.84 + 0.16 * Math.cos(6 * a - p * 0.9));
      const x = 270 + v * Math.cos(a),
        y = 410 + v * Math.sin(a);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
  }
  g.clip();
  await escena();
  g.restore();
  edge();
}
export async function cuadro(f: number, scale = 2) {
  const { c, g } = canvas(540, 960, scale);
  const intro = async () => portada(g, f, cut, process.argv.includes('--v1'));
  const macro = async () => giro(g, f - 78, await plano('pasta', (f - 78) * 1.12));
  const cartas = async () =>
    eleccion(g, f - 164, await plano('pasta', 96 + (f - 164) * 0.48), await plano('verde', (f - 164) * 0.73));
  const copa = async () => vino(g, f - 309, await plano('vino', (f - 309) * 1.03));
  const people = async () => mesa(g, f - 412, await plano('mesa', (f - 412) * 1.12));
  const end = async () => firma(g, f - 505, cut);
  if (f < 98) {
    await intro();
    if (f >= 78) await revelar(g, (f - 78) / 19, 'iris', macro);
  } else if (f < 164) {
    await macro();
  } else if (f < 329) {
    await cartas();
    if (f >= 309) await revelar(g, (f - 309) / 19, 'vertido', copa);
  } else if (f < 431) {
    await copa();
    if (f >= 412) await revelar(g, (f - 412) / 18, 'nivel', people);
  } else if (f < 525) {
    await people();
    if (f >= 505) await revelar(g, (f - 505) / 19, 'flor', end);
  } else await end();
  grain(g, f, 0.4);
  return c;
}
const muestras = [43, 123, 233, 290, 369, 470, 565];
if (process.argv.includes('--muestras')) {
  const tiles = [];
  for (const f of muestras) {
    const name = 'f-' + String(f).padStart(3, '0') + '.jpg';
    const c = await cuadro(f);
    const buf = await c.encode('jpeg', 94);
    await writeFile(join(raiz, 'muestras', name), buf);
    tiles.push({
      input: await sharp(buf).resize(216, 384).png().toBuffer(),
      left: (tiles.length % 4) * 222,
      top: Math.floor(tiles.length / 4) * 390,
    });
  }
  await sharp({ create: { width: 882, height: 774, channels: 3, background: '#292f27' } })
    .composite(tiles)
    .jpeg({ quality: 92 })
    .toFile(join(raiz, 'muestras', 'estilo.jpg'));
} else if (process.argv.includes('--prueba-movimiento')) {
  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'mjpeg',
      '-framerate',
      '30',
      '-i',
      'pipe:0',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '19',
      '-threads',
      '2',
      '-pix_fmt',
      'yuv420p',
      join(raiz, 'muestras', 'movimiento.mp4'),
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const done = once(ff, 'close');
  for (let f = 57; f < 250; f++) {
    const c = await cuadro(f, 1);
    if (!ff.stdin.write(await c.encode('jpeg', 94))) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  const [code] = await done;
  if (code) throw Error('FFmpeg ' + code);
} else if (process.argv.includes('--pelicula')) {
  const ff = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-y',
      '-loglevel',
      'error',
      '-f',
      'mjpeg',
      '-framerate',
      '30',
      '-i',
      'pipe:0',
      '-i',
      join(raiz, 'capas', 'musica.wav'),
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-frames:v',
      String(N),
      '-t',
      '20',
      '-af',
      'loudnorm=I=-15:TP=-1.9:LRA=8',
      '-c:a',
      'aac',
      '-b:a',
      '216k',
      '-ar',
      '48000',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '17',
      '-threads',
      '3',
      '-pix_fmt',
      'yuv420p',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709',
      '-movflags',
      '+faststart',
      join(raiz, process.argv.includes('--v1') ? 'reel-v1.mp4' : 'todo-al-centro.mp4'),
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] },
  );
  let err = '';
  ff.stderr.on('data', (d) => (err += d));
  ff.stdin.on('error', () => {});
  const done = new Promise<void>((ok, fail) => {
    ff.on('error', fail);
    ff.on('close', (code) => (code === 0 ? ok() : fail(Error(err))));
  });
  for (let f = 0; f < N; f++) {
    const c = await cuadro(f);
    const b = await c.encode('jpeg', 96);
    if (!ff.stdin.write(b)) await once(ff.stdin, 'drain');
    if (!(f % 60)) console.log(f, '/', N);
  }
  ff.stdin.end();
  await done;
  console.log('Terminado, 600 fotogramas.');
}
