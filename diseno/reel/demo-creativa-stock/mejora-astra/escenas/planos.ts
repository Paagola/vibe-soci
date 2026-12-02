import { createCanvas } from '@napi-rs/canvas';
import {
  type Ctx,
  type Pic,
  clamp,
  ease,
  smooth,
  fonts,
  label,
  ivory,
  cover,
  signature,
  rad,
  rose,
  tau,
  strokeArc,
  line,
} from '../soporte.js';
import { stage, food } from '../estudio.js';
import { type Recortes } from '../medios.js';
function wash(g: Ctx, stops: [number, string][], h = 960) {
  const grad = g.createLinearGradient(0, 0, 0, h);
  for (const [p, c] of stops) grad.addColorStop(p, c);
  g.fillStyle = grad;
  g.fillRect(0, 0, 540, h);
}
export function giro(g: Ctx, f: number, im: Pic) {
  const p = smooth(f / 75);
  cover(g, im, -10 * p, -15 * p, 540 + 20 * p, 960 + 24 * p, 0.495 + 0.065 * p, 0.48);
  g.save();
  g.globalAlpha = 1 - smooth((f - 68) / 16);
  wash(g, [
    [0, '#2b1d0f9f'],
    [0.19, '#34211228'],
    [0.48, '#34211200'],
    [0.72, '#38211328'],
    [1, '#25160fde'],
  ]);
  signature(g);
  const ac = ease((f - 6) / 21),
    phase = (f - 8) / 42;
  g.save();
  g.globalAlpha = ac * (1 - smooth((f - 64) / 14));
  strokeArc(
    g,
    268 + 12 * p,
    452 - 22 * p,
    121,
    74,
    -2.14,
    -2.14 + tau * 0.84 * ease(phase),
    '#fff2bbbf',
    1.25,
    -0.2,
  );
  if (phase > 0 && phase < 1) {
    const a = -2.14 + tau * 0.84 * ease(phase);
    rose(g, 268 + 12 * p + Math.cos(a) * 119, 448 - 22 * p + Math.sin(a) * 71, 4, '#fff2bb', a);
  }
  g.restore();
  label(g, 'Una', 39, 657, 152, ivory, fonts.serif, f + 4);
  label(g, 'vuelta.', 29, 792, 404, ivory, fonts.display, f - 3, 'left', 1.13);
  g.restore();
}
function matte(im: Pic) {
  const c = createCanvas(768, 432),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0, 768, 432);
  const a = g.getImageData(0, 0, c.width, c.height),
    v = a.data;
  for (let i = 0; i < v.length; i += 4) {
    const r = v[i]!,
      b = v[i + 2]!,
      gr = v[i + 1]!;
    // Un píxel claro neutro deja pasar el titular. Líquido, borde y reflejos
    // de las copas conservan alfa proporcional a densidad y saturación.
    const l = (r * 0.24 + gr * 0.57 + b * 0.19) / 255,
      chrom = (Math.max(r, gr, b) - Math.min(r, gr, b)) / 255;
    v[i + 3] = 255 * Math.max(smooth((0.9 - l) / 0.47), smooth((chrom - 0.1) / 0.32));
  }
  g.putImageData(a, 0, 0);
  return c;
}
export function vino(g: Ctx, f: number, im: Pic) {
  const p = smooth(f / 95),
    fx = 0.21 + 0.08 * p;
  g.fillStyle = '#f0c8bf';
  g.fillRect(0, 0, 540, 960);
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 0.48;
  cover(g, im, 0, 0, 540, 960, fx);
  g.restore();
  label(g, 'Y una', 36, 298, 204, '#5e2636', fonts.serif, f + 2);
  label(g, 'copa.', 30, 446, 466, '#932e48', fonts.display, f - 4, 'left', 1.12);
  cover(g, matte(im), 0, 0, 540, 960, fx);
  g.save();
  g.translate(329, 0);
  signature(g, '#512632');
  g.restore();
  const u = ease((f - 14) / 27);
  g.save();
  g.globalAlpha = Math.sin(Math.PI * clamp((f - 13) / 65)) * 0.65;
  strokeArc(g, 167, 738, 98, 28, 0.15, 0.15 + tau * 0.42 * u, '#f4dbbb', 1.55);
  strokeArc(g, 167, 738, 110, 33, 0.26, 0.26 + tau * 0.28 * u, '#f4dbbb', 0.65);
  g.restore();
}
export function mesa(g: Ctx, f: number, im: Pic) {
  const a = smooth(f / 100);
  cover(g, im, 0, 0, 540, 960, 0.59 - 0.07 * a, 0.5);
  wash(g, [
    [0, '#170f14a6'],
    [0.21, '#2e172822'],
    [0.45, '#221b1d00'],
    [0.63, '#321a2112'],
    [1, '#31101ddd'],
  ]);
  signature(g);
  label(g, '¿Con', 35, 656, 199, ivory, fonts.serif, f + 7);
  label(g, 'quién?', 29, 790, 416, ivory, fonts.display, f - 4, 'left', 1.13);
}
export function firma(g: Ctx, f: number, cut: Recortes) {
  stage(g, f + 50);
  const p = ease(f / 26),
    a = 0.5 + Math.sin(f * 0.035) * 0.12;
  rad(
    g,
    271,
    411,
    173,
    [
      [0, '#ed613947'],
      [1, '#ef4e2e00'],
    ],
    170,
  );
  for (let i = 0; i < 3; i++) {
    strokeArc(
      g,
      269,
      368,
      106 + i * 7,
      101 + i * 5,
      -1.7,
      -1.7 + tau * ease((f + 4 - i * 5) / 21) * 0.79,
      '#e99872' + ['bd', '58', '37'][i],
      i === 0 ? 1.1 : 0.7,
      -0.2,
    );
  }
  food(g, cut.hoja, 246 + 5 * Math.sin(f * 0.06), 342 + 10 * (1 - p), 111, -0.97 + a);
  food(g, cut.tomate, 290, 397 + 22 * (1 - p), 121, 0.1 + a, true);
  label(g, 'Mesa', 269, 566, 286, ivory, fonts.display, f - 1, 'center');
  label(g, 'del Olmo', 268, 649, 264, ivory, fonts.serif, f - 5, 'center');
  const c = ease((f - 10) / 20);
  g.save();
  g.globalAlpha = c;
  line(
    g,
    [
      [192, 709],
      [347, 709],
    ],
    '#f6c6a9',
    0.7,
  );
  label(g, 'Pásale el plan.', 269, 759, 163, ivory, fonts.sans, 999, 'center');
  g.restore();
}
