import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { raiz, temporal, cli } from './medios.js';
import { z } from 'zod';
const sr = 48000,
  segundos = 453 / 30,
  largo = sr * segundos,
  BPM = 126,
  pulso = 60 / BPM,
  tau = Math.PI * 2;
const L = new Float32Array(largo),
  R = new Float32Array(largo);
let seed = 21005931;
const ruido = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
function voz(instante: number, duracion: number, pan: number, forma: (t: number) => number) {
  const desde = Math.round(instante * sr),
    n = Math.min(Math.ceil(duracion * sr), largo - desde),
    izq = Math.cos(((pan + 1) * Math.PI) / 4),
    der = Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < n; i++) {
    const v = forma(i / sr);
    L[desde + i]! += v * izq;
    R[desde + i]! += v * der;
  }
}
function golpe(u: number, fuerte: number) {
  voz(
    u,
    0.31,
    0,
    (t) =>
      fuerte *
      (0.64 * Math.sin(tau * (49 * t + 1.15 * (1 - Math.exp(-45 * t)))) * Math.exp(-16 * t) +
        0.07 * ruido() * Math.exp(-370 * t)),
  );
}
function aro(u: number, pan: number, vol: number) {
  let lp = 0;
  voz(u, 0.17, pan, (t) => {
    const r = ruido();
    lp += 0.14 * (r - lp);
    return (
      vol *
      ((r - lp) * Math.exp(-55 * t) * 0.38 +
        Math.sin(tau * 1130 * t) * Math.exp(-80 * t) * 0.65 +
        Math.sin(tau * 1920 * t) * Math.exp(-99 * t) * 0.2)
    );
  });
}
function shaker(u: number, vol: number, pan: number) {
  let anterior = 0;
  voz(u, 0.115, pan, (t) => {
    const v = ruido(),
      dif = v - anterior;
    anterior = v;
    return vol * dif * (1 - Math.exp(-350 * t)) * Math.exp(-44 * t);
  });
}
function bajo(u: number, nota: number, n: number, vol: number) {
  const f = hz(nota);
  voz(u, n + 0.14, -0.035, (t) => {
    const fase = tau * f * t,
      env = (1 - Math.exp(-110 * t)) * Math.exp(-3.1 * t) * Math.exp(-Math.max(0, t - n) * 39);
    return (
      vol *
      env *
      (Math.sin(fase + 0.3 * Math.exp(-20 * t) * Math.sin(2 * fase)) +
        0.25 * Math.sin(fase * 2) * Math.exp(-8 * t) +
        0.13 * Math.sin(fase * 3))
    );
  });
}
function cuerda(u: number, nota: number, vol: number, pan: number) {
  const f = hz(nota);
  voz(u, 0.61, pan, (t) => {
    const a = tau * f * t;
    return (
      vol *
      (1 - Math.exp(-385 * t)) *
      Math.exp(-8.1 * t) *
      (Math.sin(a) +
        0.38 * Math.sin(2 * a + 0.21) +
        0.23 * Math.sin(3 * a) * Math.exp(-8 * t) +
        0.18 * Math.sin(4 * a) * Math.exp(-17 * t))
    );
  });
}
function metal(u: number, vol: number, pan: number) {
  voz(
    u,
    0.65,
    pan,
    (t) =>
      vol *
      (Math.sin(tau * 1250 * t) + 0.5 * Math.sin(tau * 1887 * t) + 0.25 * Math.sin(tau * 3040 * t)) *
      0.65 *
      Math.exp(-12 * t),
  );
}
const raices = [38, 43, 36, 41, 38, 43, 36, 41],
  acordes = [
    [65, 69, 72, 76],
    [65, 69, 71, 76],
    [64, 67, 71, 74],
    [64, 67, 69, 72],
  ];
for (let bar = 0; bar < 8; bar++) {
  const t = bar * 4 * pulso,
    raizNota = raices[bar]!,
    notas = acordes[bar % 4]!;
  for (let beat = 0; beat < 4; beat++) {
    const u = t + beat * pulso;
    if (u >= segundos - 0.33) continue;
    golpe(u, beat % 2 ? 0.54 : 0.73);
    if (beat % 2) aro(u + 0.008, 0.12, 0.43);
    shaker(u + pulso * 0.5, 0.1, beat % 2 ? 0.46 : -0.38);
    if (bar > 0) shaker(u + pulso * 0.76, 0.043, -0.27);
  }
  for (const [delta, sub, n, vol] of [
    [0, 0, 0.62, 0.48],
    [0.77, 12, 0.18, 0.27],
    [1.51, 7, 0.35, 0.34],
    [2.25, 0, 0.48, 0.39],
    [3.52, 10, 0.26, 0.29],
  ]) {
    const u = t + delta! * pulso;
    if (u < segundos - 0.3) bajo(u, raizNota + sub!, n! * pulso, vol!);
  }
  for (const [indice, beat] of [0.5, 1.76, 2.52, 3.54].entries()) {
    const u = t + beat * pulso;
    if (u >= segundos - 0.4) continue;
    notas.forEach((v, i) =>
      cuerda(
        u + i * 0.009,
        v + (indice === 3 && i === 3 ? 2 : 0),
        i === 3 ? 0.093 : 0.068,
        i % 2 ? -0.43 : 0.38,
      ),
    );
  }
}
for (const f of [0, 26, 47, 51, 56, 66, 71, 80, 87, 132, 171, 192, 210, 228, 275, 318, 332, 345, 369]) {
  const acento = [132, 192, 318, 369].includes(f);
  aro(f / 30, ((f % 13) - 6) / 12, acento ? 0.41 : 0.25);
  if (acento) metal(f / 30, f === 369 ? 0.17 : 0.09, 0.32);
}
// Primeras reflexiones cortas a cada lado. La cola se cierra antes del último fotograma.
const buffer = Buffer.alloc(44 + largo * 4);
buffer.write('RIFF');
buffer.writeUInt32LE(buffer.length - 8, 4);
buffer.write('WAVEfmt ', 8);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(2, 22);
buffer.writeUInt32LE(sr, 24);
buffer.writeUInt32LE(sr * 4, 28);
buffer.writeUInt16LE(4, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(largo * 4, 40);
for (let i = 0; i < largo; i++) {
  const fin = Math.min(1, (largo - 1 - i) / (0.22 * sr));
  const l = L[i]! + (i > 6001 ? R[i - 6001]! * 0.12 : 0),
    r = R[i]! + (i > 4501 ? L[i - 4501]! * 0.115 : 0);
  buffer.writeInt16LE(Math.round(29600 * Math.tanh(l) * fin), 44 + i * 4);
  buffer.writeInt16LE(Math.round(29600 * Math.tanh(r) * fin), 46 + i * 4);
}
const wav = join(temporal, 'partitura.wav');
await writeFile(wav, buffer);
const filtro = 'loudnorm=I=-15:TP=-1.65:LRA=6';
const { stderr } = await cli('ffmpeg', [
  '-hide_banner',
  '-nostats',
  '-i',
  wav,
  '-af',
  filtro + ':print_format=json',
  '-f',
  'null',
  '-',
]);
const obj = JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1));
const m = z
  .object({
    input_i: z.string(),
    input_tp: z.string(),
    input_lra: z.string(),
    input_thresh: z.string(),
    target_offset: z.string(),
  })
  .parse(obj);
const normalizar = `${filtro}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
await cli('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  wav,
  '-af',
  normalizar,
  '-ar',
  '48000',
  '-c:a',
  'aac',
  '-b:a',
  '256k',
  join(temporal, 'partitura.m4a'),
]);
if (process.argv.includes('--mezclar'))
  await cli('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    join(temporal, 'mudo.mp4'),
    '-i',
    join(temporal, 'partitura.m4a'),
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-c',
    'copy',
    '-metadata',
    'title=Nueve Cubiertos',
    '-metadata',
    'comment=Fresh green basil leaves (54986224214), AS Photography. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . Recorte, corrección tonal y animación. https://commons.wikimedia.org/wiki/File:Fresh_green_basil_leaves_(54986224214).jpg . Conchiglie: Popo le Chien, CC0. Vídeos: Mixkit Stock Video Free License. Música original.',
    '-movflags',
    '+faststart',
    join(raiz, 'nueve-cubiertos.mp4'),
  ]);
