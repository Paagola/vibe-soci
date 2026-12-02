import { createCanvas } from '@napi-rs/canvas';
import {
  type Ctx,
  type Pic,
  ivory,
  fonts,
  label,
  signature,
  spring,
  smooth,
  rad,
  ellipse,
  strokeArc,
  rng,
  tau,
  line,
} from './soporte.js';
import { type Recortes } from './medios.js';
const noise = createCanvas(128, 128),
  ng = noise.getContext('2d'),
  pixels = ng.createImageData(128, 128),
  random = rng(1826);
for (let i = 0; i < pixels.data.length; i += 4) {
  const v = random() < 0.5 ? 255 : 0;
  pixels.data.set([v, v, v, Math.round(random() * 17)], i);
}
ng.putImageData(pixels, 0, 0);
export function grain(g: Ctx, f: number, alpha = 0.6) {
  g.save();
  g.globalAlpha = alpha;
  g.translate((f % 4) * -11, -(f % 5) * 7);
  g.fillStyle = g.createPattern(noise, 'repeat')!;
  g.fillRect(0, 0, 650, 1100);
  g.restore();
}
const seed = rng(911),
  specks = Array.from({ length: 51 }, () => ({ a: seed() * tau, r: seed(), s: seed(), v: seed() }));
export function stage(g: Ctx, f: number) {
  const bg = g.createLinearGradient(0, 0, 75, 960);
  for (const [v, c] of [
    [0, '#370b1c'],
    [0.28, '#891925'],
    [0.56, '#b52e25'],
    [0.85, '#611527'],
    [1, '#340b20'],
  ] as const)
    bg.addColorStop(v, c);
  g.fillStyle = bg;
  g.fillRect(0, 0, 540, 960);
  rad(
    g,
    347 + f * 0.08,
    480,
    450,
    [
      [0, '#f751254f'],
      [0.55, '#e3411b24'],
      [1, '#cd221000'],
    ],
    380,
  );
  rad(
    g,
    108,
    39,
    350,
    [
      [0, '#b24a3b2a'],
      [1, '#781b2800'],
    ],
    530,
  );
}
export function food(g: Ctx, img: Pic, x: number, y: number, width: number, ang: number, shade = false) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  const h = (width * img.height) / img.width;
  if (shade) {
    g.shadowColor = '#21060493';
    g.shadowBlur = 22;
    g.shadowOffsetX = 4;
    g.shadowOffsetY = 12;
  }
  g.drawImage(img, -width / 2, -h / 2, width, h);
  g.restore();
}
function orbita(g: Ctx, x: number, y: number, f: number) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.11);
  rad(
    g,
    4,
    36,
    223,
    [
      [0, '#21091384'],
      [0.46, '#240a1544'],
      [1, '#340b1300'],
    ],
    32,
  );
  rad(
    g,
    0,
    0,
    226,
    [
      [0, '#ffb16914'],
      [0.7, '#f7805628'],
      [1, '#ee765500'],
    ],
    57,
  );
  for (let i = 0; i < 5; i++) {
    const a = f * 0.008 + i * 0.63;
    strokeArc(
      g,
      0,
      0,
      198 + i * 6,
      39 + i * 2.7,
      a,
      a + tau * (0.55 + i * 0.042),
      ['#f7bd916d', '#ffb18d93', '#ffb084cc', '#ffe2a68c', '#d781596a'][i]!,
      i === 2 ? 1.6 : 0.8,
    );
  }
  g.restore();
}
export function portada(g: Ctx, f: number, cut: Recortes, tenedorDelante = false) {
  stage(g, f);
  const t = f / 30,
    p = spring(f / 22),
    exit = smooth((f - 77) / 18);
  signature(g);
  const dy = 35 * (1 - p) - exit * 80;
  const drift = Math.sin(t * 1.3);
  const cubierto = () => food(g, cut.tenedor, 438 + drift * 4, 221 + drift * 8, 243, 0.46 + 0.022 * Math.sin(t));
  if (!tenedorDelante) {
    g.save();
    g.translate(0, 85 * (1 - p) + exit * 45);
    cubierto();
    g.restore();
  }
  g.save();
  g.translate(0, dy);
  label(g, 'Todo al', 39, 280, 214, ivory, fonts.serif, f + 8);
  label(g, 'centro.', 28, 417, 483, ivory, fonts.display, f + 5, 'left', 1.26);
  g.restore();
  g.save();
  g.translate(0, 85 * (1 - p) + exit * 45);
  const angle = -0.12 + Math.sin(t) * 0.05;
  orbita(g, 267, 652 + drift * 4, f);
  for (const [i, d] of specks.entries()) {
    const a = d.a + t * (d.s - 0.5) * 0.24,
      rx = 90 + d.r * 143;
    const x = 268 + Math.cos(a) * rx,
      y = 529 + Math.sin(a) * (67 + d.v * 78) + drift * 4;
    if (i < 30 || Math.sin(a) > 0) {
      g.save();
      g.translate(x, y);
      g.rotate(a + t * 0.3);
      ellipse(g, 0, 0, 0.7 + d.s * 1.5, 0.4 + d.s * 0.85, i % 4 ? '#d5a176' : '#713922');
      g.restore();
    }
  }
  food(g, cut.cereza, 139 - drift * 5, 552 + drift * 12, 129, angle - 0.28, true);
  if (tenedorDelante) cubierto();
  food(g, cut.hoja, 283 + drift * 10, 515 + 5 * Math.sin(t * 1.9), 200, -0.55 + t * 0.12, true);
  food(g, cut.tomate, 327 + drift * 8, 472 + drift * 12, 209, angle + t * 0.1, true);
  food(g, cut.hoja, 128 - drift * 7, 600 + drift * 5, 64, 2.1 + t * 0.3);
  g.restore();
  const reveal = smooth((f - 20) / 13);
  g.save();
  g.globalAlpha = reveal;
  line(
    g,
    [
      [37, 804],
      [83, 804],
    ],
    '#e6af91',
    0.8,
  );
  label(g, 'Para compartir', 96, 812, 136, ivory, fonts.serif);
  g.restore();
}
