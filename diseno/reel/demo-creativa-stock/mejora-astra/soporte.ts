import { createCanvas, type SKRSContext2D, type Image, type Canvas, Path2D } from '@napi-rs/canvas';
import { MotorTexto } from '../../../../src/adaptadores/compositor/MotorTexto.js';
import { CatalogoTipografico } from '../../../../src/adaptadores/compositor/tipografias.js';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
export const raiz = fileURLToPath(new URL('.', import.meta.url));
export const cache = join(tmpdir(), 'mesa-del-olmo-astra-media-v1');
export const W = 540,
  H = 960,
  N = 600;
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
export const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
export const spring = (n: number) => (n < 0 ? 0 : 1 - Math.exp(-7 * Math.min(n, 2)) * Math.cos(8 * Math.min(n, 2)));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
export const tau = Math.PI * 2;
export type Ctx = SKRSContext2D;
export type Pic = Image | Canvas;
export const ivory = '#fff4d8',
  ink = '#24271b',
  lime = '#ddeb93',
  ruby = '#9d1928';
export function canvas(w = W, h = H, scale = 2) {
  const c = createCanvas(w * scale, h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  return { c, g };
}
const motor = new MotorTexto(
  new CatalogoTipografico(fileURLToPath(new URL('../../../../recursos/tipografias/', import.meta.url))),
);
export const fonts = {
  display: 'archivo',
  serif: 'instrument-serif-italica',
  roman: 'instrument-serif',
  sans: 'work-sans',
  mono: 'ibm-plex-mono',
};
const types = new Map<string, { w: number; glyphs: Path2D[] }>();
function run(text: string, font: string) {
  const k = font + '|' + text;
  if (!types.has(k)) {
    const style = {
      fuente: font,
      ejes: {
        wght: font === fonts.display ? 900 : font === fonts.sans ? 570 : 400,
        wdth: font === fonts.display ? 86 : 100,
      },
      tracking: font === fonts.display ? -0.05 : font === fonts.mono ? 0.045 : 0,
    };
    const gs = motor.glifos(style, text, 100, 0, 0);
    types.set(k, {
      w: motor.medir(style, text, 100).ancho,
      glyphs: gs.filter((g) => g.d).map((g) => new Path2D(g.d)),
    });
  }
  return types.get(k)!;
}
export function label(
  g: Ctx,
  text: string,
  x: number,
  y: number,
  width: number,
  color = ivory,
  font = fonts.display,
  time = 999,
  align: 'left' | 'center' = 'left',
  height = 1,
) {
  const { w, glyphs } = run(text, font);
  const scale = width / Math.max(1, w);
  g.save();
  g.translate(align === 'center' ? x - width / 2 : x, y);
  g.scale(scale, scale * height);
  g.fillStyle = color;
  for (let i = 0; i < glyphs.length; i++) {
    const u = time - i * 1.25;
    if (u < 0) continue;
    const displace = (1 - spring(u / 13)) * 65,
      alpha = ease((u + 2) / 8);
    g.save();
    g.scale(1, 1 + Math.max(0, 1 - u / 8) * 0.16);
    g.translate(0, displace);
    if (u < 9) g.filter = 'blur(' + (Math.max(0, 1 - u / 9) * 3).toFixed(2) + 'px)';
    if (u < 9) {
      g.globalAlpha *= alpha * 0.12;
      g.translate(0, 7);
      g.fill(glyphs[i]!);
      g.translate(0, -7);
      g.globalAlpha = alpha;
    }
    g.fill(glyphs[i]!);
    g.restore();
  }
  g.restore();
}
export function line(g: Ctx, points: number[][], color: string, lw = 1) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!)));
  g.lineWidth = lw;
  g.strokeStyle = color;
  g.stroke();
}
export function ellipse(
  g: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lw = 1,
) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, tau);
  g.fillStyle = fill as typeof g.fillStyle;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.stroke();
  }
}
export function circle(g: Ctx, x: number, y: number, r: number, col: string) {
  ellipse(g, x, y, r, r, col);
}
export function cover(g: Ctx, pic: Pic, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5) {
  const r = Math.max(w / pic.width, h / pic.height),
    sw = w / r,
    sh = h / r;
  g.drawImage(pic, (pic.width - sw) * fx, (pic.height - sh) * fy, sw, sh, x, y, w, h);
}
export function rose(g: Ctx, x: number, y: number, r: number, col: string, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  for (let i = 0; i <= 200; i++) {
    const a = (i * tau) / 200,
      v = r * (0.7 + 0.3 * Math.cos(6 * a));
    i ? g.lineTo(v * Math.cos(a), v * Math.sin(a)) : g.moveTo(v * Math.cos(a), v * Math.sin(a));
  }
  g.closePath();
  g.fillStyle = col;
  g.fill();
  g.restore();
}
export function signature(g: Ctx, col = ivory) {
  rose(g, 46, 74, 10, col);
  label(g, 'MESA DEL OLMO', 64, 79, 128, col, fonts.sans);
}
export function rad(g: Ctx, x: number, y: number, r: number, cs: [number, string][], ry = r) {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / r);
  const gd = g.createRadialGradient(0, 0, 0, 0, 0, r);
  cs.forEach(([s, c]) => gd.addColorStop(s, c));
  g.fillStyle = gd;
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}
export function strokeArc(
  g: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  a: number,
  b: number,
  c: string,
  width: number,
  rotation = 0,
) {
  if (b <= a) return;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rotation, a, b);
  g.lineWidth = width;
  g.strokeStyle = c;
  g.stroke();
}
export function rng(seed: number) {
  let n = seed;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
