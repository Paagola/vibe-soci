import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { raiz, rng, tau, clamp } from './soporte.js';
const sr = 48000,
  seconds = 20,
  n = sr * seconds,
  beat = 0.5;
const left = new Float32Array(n),
  right = new Float32Array(n),
  sendL = new Float32Array(n),
  sendR = new Float32Array(n);
const rand = rng(6923);
type Voz = (t: number, i: number) => number;
function hit(time: number, dur: number, pan: number, room: number, fn: Voz) {
  const a = Math.round(time * sr),
    end = Math.min(n, a + Math.ceil(dur * sr)),
    l = Math.sqrt((1 - pan) * 0.5),
    r = Math.sqrt((1 + pan) * 0.5);
  for (let i = Math.max(0, a); i < end; i++) {
    const v = fn((i - a) / sr, i - a);
    left[i]! += v * l;
    right[i]! += v * r;
    sendL[i]! += v * l * room;
    sendR[i]! += v * r * room;
  }
}
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function kick(t: number, level = 1) {
  hit(t, 0.43, 0, 0.025, (s) => {
    const a = tau * (47 * s + 1.43 * (1 - Math.exp(-41 * s)));
    return level * (0.68 * Math.sin(a) * Math.exp(-13 * s) + 0.1 * Math.exp(-235 * s) * (rand() * 2 - 1));
  });
}
function clap(t: number, gain = 1) {
  let lp = 0;
  hit(t, 0.27, 0.11, 0.24, (s) => {
    const z = rand() * 2 - 1;
    lp += 0.32 * (z - lp);
    const env =
      [0, 0.011, 0.025].reduce((a, d) => a + (s >= d ? 0.55 * Math.exp(-(s - d) * 113) : 0), 0) +
      0.36 * Math.exp(-s * 19);
    return (
      gain *
      (0.21 * (z - lp) * env + 0.09 * Math.sin(tau * (185 * s + 0.4 * (1 - Math.exp(-40 * s)))) * Math.exp(-29 * s))
    );
  });
}
function hat(t: number, open: boolean, pan: number, level: number) {
  let old = 0;
  hit(t, open ? 0.28 : 0.12, pan, 0.13, (s) => {
    const noise = rand() * 2 - 1,
      h = noise - old * 0.88;
    old = noise;
    return (
      level *
      (h * 0.09 + 0.012 * Math.sin(tau * 7693 * s) * Math.sin(tau * 5241 * s)) *
      Math.exp(-s * (open ? 20 : 70)) *
      clamp(s * 1800)
    );
  });
}
function bass(t: number, note: number, dur: number, level: number) {
  const h = hz(note);
  hit(t, dur + 0.13, 0, 0.035, (s) => {
    const env = clamp(s / 0.011) * Math.exp(-s * 3.2) * Math.exp(-Math.max(0, s - dur) * 38);
    return (
      level *
      env *
      (0.3 * Math.sin(tau * h * s) +
        0.13 * Math.sin(tau * h * 2 * s + 1.2 * Math.exp(-s * 17) * Math.sin(tau * h * s)) +
        0.04 * Math.sin(tau * h * 3 * s))
    );
  });
}
function key(t: number, note: number, dur: number, pan: number, level: number) {
  const h = hz(note);
  hit(t, dur + 0.65, pan, 0.31, (s) => {
    const env = clamp(s / 0.009) * Math.exp(-s * 2.9) * Math.exp(-Math.max(0, s - dur) * 6.5);
    const bell = Math.sin(tau * h * s + 2.1 * Math.exp(-s * 12) * Math.sin(tau * h * 2.008 * s));
    return (
      level *
      env *
      (0.16 * bell +
        0.07 * Math.sin(tau * (h * 1.003) * s) +
        0.03 * Math.sin(tau * (h * 3.002) * s) * Math.exp(-8 * s))
    );
  });
}
function vidrio(t: number, h: number, level: number, pan: number) {
  hit(
    t,
    1.35,
    pan,
    0.38,
    (s) =>
      level *
      clamp(s * 600) *
      (0.23 * Math.sin(tau * h * s) * Math.exp(-7 * s) +
        0.16 * Math.sin(tau * 2.71 * h * s + 0.3) * Math.exp(-14 * s) +
        0.055 * Math.sin(tau * 5.13 * h * s) * Math.exp(-21 * s)),
  );
}
function sweep(t: number, dur: number, pan: number, level: number) {
  let lo = 0,
    slow = 0;
  hit(t, dur, pan, 0.15, (s) => {
    const p = s / dur,
      z = rand() * 2 - 1;
    lo += (0.04 + 0.48 * p) * (z - lo);
    slow += 0.035 * (lo - slow);
    return (lo - slow) * Math.sin(Math.PI * p) ** 1.4 * level;
  });
}
const chords = [
  [62, 65, 69, 72, 76],
  [67, 71, 74, 77],
  [65, 69, 72, 76],
  [64, 67, 71, 74],
  [62, 65, 69, 72, 76],
];
const roots = [38, 43, 41, 40, 38];
const attacks = [0, 1.5, 2.75, 3.5];
for (let bar = 0; bar < 10; bar++) {
  const at = bar * 4 * beat,
    ci = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4][bar]!,
    ch = chords[ci]!,
    root = roots[ci]!;
  const last = bar === 9,
    quiet = bar === 0 || bar === 7 || last;
  for (let b = 0; b < 4; b++) {
    const t = at + b * beat;
    if (!last || b === 0) {
      if (b === 0 || (!quiet && b === 2) || ((bar === 3 || bar === 5) && b === 3)) kick(t, b === 0 ? 0.85 : 0.69);
      if (b % 2 === 1 && !last) clap(t + 0.012, quiet ? 0.53 : 0.91);
      if (!quiet) hat(t + 0.265, b === 3, b % 2 ? 0.54 : -0.36, 0.8);
      if (!quiet || b < 2) hat(t + 0.015, false, b % 2 ? -0.4 : 0.27, 0.39);
      if ((bar === 3 || bar === 5 || bar === 6) && b % 2 === 0) hat(t + 0.395, false, 0.48, 0.41);
    }
  }
  if (!last) {
    for (const [i, b] of attacks.entries()) {
      if (quiet && i % 2) continue;
      bass(at + b * beat, [root, root + 12, root + 7, root + 10][i]!, i === 0 ? 0.33 : 0.15, 0.79);
    }
  } else bass(at, root, 0.8, 0.68);
  for (const offset of last ? [0] : quiet ? [0.5, 2.5] : [0.5, 2.5, 3.75]) {
    ch.forEach((note, i) =>
      key(
        at + offset * beat + i * 0.009,
        note,
        last ? 0.82 : 0.13,
        [-0.5, -0.29, 0.1, 0.31, 0.52][i]!,
        (quiet ? 0.52 : 0.6) * (i < 3 ? 1 : 0.8),
      ),
    );
  }
}
// Golpes de acción en los fotogramas de montaje. El tintineo y el vertido son síntesis, sin grabaciones.
for (const [frame, note, vol, pan] of [
  [0, 84, 0.72, -0.16],
  [8, 91, 0.44, 0.3],
  [39, 76, 0.36, 0.25],
  [80, 83, 0.48, -0.4],
  [94, 86, 0.5, 0.3],
  [121, 79, 0.34, -0.1],
  [167, 77, 0.53, -0.42],
  [185, 84, 0.6, 0.43],
  [206, 89, 0.35, 0.08],
  [245, 81, 0.32, -0.4],
  [310, 76, 0.64, 0.34],
  [327, 83, 0.55, -0.24],
  [367, 86, 0.46, 0.39],
  [411, 79, 0.5, 0.21],
  [429, 84, 0.43, -0.1],
  [471, 77, 0.38, -0.3],
  [508, 86, 0.64, -0.25],
  [523, 89, 0.42, 0.3],
  [542, 81, 0.45, 0.2],
  [557, 86, 0.46, -0.2],
]) {
  vidrio(frame! / 30, hz(note!), vol!, pan!);
}
for (const [f, d, pan, level] of [
  [73, 0.48, -0.32, 0.37],
  [157, 0.52, 0.45, 0.39],
  [180, 0.27, -0.28, 0.27],
  [303, 0.58, 0.2, 0.39],
  [405, 0.52, -0.2, 0.33],
  [498, 0.52, 0.2, 0.35],
])
  sweep(f! / 30, d!, pan!, level!);
const taps = [
  [0.089, 0.13],
  [0.151, 0.12],
  [0.223, 0.1],
  [0.311, 0.078],
  [0.437, 0.055],
  [0.587, 0.034],
  [0.787, 0.021],
];
const wav = Buffer.alloc(44 + n * 4);
wav.write('RIFF', 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(sr, 24);
wav.writeUInt32LE(sr * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) {
  let l = left[i]!,
    r = right[i]!;
  taps.forEach(([s, v], j) => {
    const k = i - Math.round(s! * sr);
    if (k >= 0) {
      l += (j % 2 ? sendR[k]! : sendL[k]!) * v!;
      r += (j % 2 ? sendL[k]! : sendR[k]!) * v!;
    }
  });
  const fade = clamp((n - i) / (sr * 0.4)) * clamp(i / 65);
  wav.writeInt16LE(Math.round(31200 * Math.tanh(l * 1.45) * fade), 44 + i * 4);
  wav.writeInt16LE(Math.round(31200 * Math.tanh(r * 1.45) * fade), 46 + i * 4);
}
await writeFile(join(raiz, 'capas/musica.wav'), wav);
