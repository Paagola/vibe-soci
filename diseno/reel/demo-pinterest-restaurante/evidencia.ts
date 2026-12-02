import { join } from 'node:path';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage, type SKRSContext2D } from '@napi-rs/canvas';
import { raiz, temporal, cli } from './medios.js';
import { limites, tramos } from './tramos.js';
const ref = join(raiz, 'referencia/candidatos/rapid-cuts.mp4'),
  pref = join(raiz, 'revision'),
  master = join(raiz, 'nueve-cubiertos.mp4');
async function extraer(ruta: string, nombre: string, ancho: number) {
  const d = join(temporal, nombre);
  await mkdir(d, { recursive: true });
  await cli('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-threads',
    '2',
    '-i',
    ruta,
    '-map',
    '0:v:0',
    '-an',
    '-vf',
    `scale=${ancho}:-2`,
    '-vsync',
    '0',
    '-q:v',
    '3',
    '-threads',
    '2',
    '-start_number',
    '0',
    join(d, '%03d.jpg'),
  ]);
  return d;
}
async function frame(g: SKRSContext2D, dir: string, f: number, x: number, y: number, w: number, h: number) {
  const im = await loadImage(join(dir, String(f).padStart(3, '0') + '.jpg'));
  const s = Math.min(w / im.width, h / im.height);
  const dw = im.width * s,
    dh = im.height * s;
  g.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
function texto(g: SKRSContext2D, t: string, x: number, y: number, px = 15, col = '#fff1db') {
  g.font = `${px}px sans-serif`;
  g.fillStyle = col;
  g.fillText(t, x, y);
}
const etapa = process.argv.includes('--referencia');
await mkdir(pref, { recursive: true });
const framesRef = await extraer(ref, 'reloj-referencia', 430);
const framesMaster = etapa ? '' : await extraer(master, 'reloj-master', 300);
if (!etapa) {
  for (let page = 0; page < 4; page++) {
    const lista = tramos.slice(page * 4, page * 4 + 4),
      l = createCanvas(1250, 58 + lista.length * 231),
      g = l.getContext('2d');
    g.fillStyle = '#24201d';
    g.fillRect(0, 0, l.width, l.height);
    texto(g, 'Osteria Renata  ·  25 fps', 20, 32, 25);
    texto(g, 'Nueve Cubiertos  ·  30 fps', 706, 32, 25);
    for (const [fila, t] of lista.entries()) {
      const y = 58 + fila * 231;
      texto(g, t.titulo, 16, y + 18, 18);
      const fr = [t.inicio, Math.floor((t.inicio + t.fin - 1) / 2), t.fin - 1];
      for (const [j, n] of fr.entries()) {
        const m = j === 2 ? Math.ceil(t.fin * 1.5) - 1 : Math.ceil(n * 1.5);
        await frame(g, framesRef, n, 7 + j * 213, y + 28, 208, 161);
        await frame(g, framesMaster, m, 685 + j * 183, y + 28, 172, 174);
        texto(g, `f${n}  ·  ${(n / 25).toFixed(2)} s`, 12 + j * 213, y + 214, 14);
        texto(g, `f${m}  ·  ${(m / 30).toFixed(2)} s`, 718 + j * 183, y + 214, 14);
      }
    }
    await writeFile(join(pref, `comparativa-${page + 1}.jpg`), l.toBuffer('image/jpeg', 89));
  }
}
for (let page = 0; page < 3; page++) {
  const grupo = limites.slice(page * 7, page * 7 + 7),
    l = createCanvas(etapa ? 660 : 1070, 48 + grupo.length * 125),
    g = l.getContext('2d');
  g.fillStyle = '#24201d';
  g.fillRect(0, 0, l.width, l.height);
  texto(
    g,
    etapa
      ? 'Referencia · anterior / cambio / posterior'
      : 'Referencia: anterior, cambio, posterior     |     Máster: anterior, cambio, posterior',
    12,
    28,
    18,
  );
  for (const [i, n] of grupo.entries()) {
    const y = 50 + i * 125;
    texto(g, `f${n}`, 9, y + 60, 14);
    for (let j = -1; j < 2; j++) {
      await frame(g, framesRef, n + j, 70 + (j + 1) * 159, y, 152, 119);
      if (!etapa) await frame(g, framesMaster, Math.ceil(n * 1.5) + j, 605 + (j + 1) * 135, y, 113, 119);
    }
  }
  await writeFile(
    join(pref, `${etapa ? 'cortes-referencia' : 'empalmes'}-${page + 1}.jpg`),
    l.toBuffer('image/jpeg', 90),
  );
}
if (!etapa) {
  const l = createCanvas(5 * 201, 3 * 355),
    g = l.getContext('2d');
  for (const [i, n] of [0, 20, 50, 80, 105, 143, 169, 180, 200, 232, 290, 327, 350, 380, 452].entries())
    await frame(g, framesMaster, n, (i % 5) * 201, Math.floor(i / 5) * 355, 200, 354);
  await writeFile(join(raiz, 'contacto-final.jpg'), l.toBuffer('image/jpeg', 88));
  await cli('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-ss',
    '13',
    '-i',
    master,
    '-frames:v',
    '1',
    '-q:v',
    '2',
    join(raiz, 'poster.jpg'),
  ]);
  const { stdout } = await cli('ffprobe', [
    '-v',
    'error',
    '-count_frames',
    '-show_entries',
    'stream=codec_name,codec_type,width,height,r_frame_rate,duration,nb_read_frames,sample_rate,channels:format=duration',
    '-of',
    'json',
    master,
  ]);
  const { stderr: lb } = await cli('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-i',
    master,
    '-vn',
    '-af',
    'loudnorm=I=-15:LRA=6:TP=-1.65:print_format=json',
    '-f',
    'null',
    '-',
  ]);
  const loud = JSON.parse(lb.slice(lb.lastIndexOf('{'), lb.lastIndexOf('}') + 1));
  const { stderr: bk } = await cli('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-i',
    master,
    '-an',
    '-vf',
    'blackdetect=d=0.03:pic_th=0.98:pix_th=0.04',
    '-f',
    'null',
    '-',
  ]);
  const blacks = bk.match(/black_start:[^\n]*/g) ?? [];
  const mediciones = {
    probe: JSON.parse(stdout),
    loudness: loud,
    intervalosNegros: blacks,
    sha256: createHash('sha256')
      .update(await readFile(master))
      .digest('hex'),
  };
  await writeFile(join(pref, 'mediciones.json'), JSON.stringify(mediciones, null, 2) + '\n');
}
