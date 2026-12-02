import {
  type Ctx,
  type Pic,
  canvas,
  spring,
  smooth,
  mix,
  fonts,
  label,
  ivory,
  ink,
  ruby,
  cover,
  signature,
  rad,
  rose,
} from '../soporte.js';
const cw = 250,
  ch = 321;
function carta(pic: Pic, kind: 'Pasta' | 'Verduras', f: number) {
  const { c, g } = canvas(cw, ch, 2);
  const green = kind === 'Verduras';
  g.beginPath();
  g.roundRect(2, 2, cw - 4, ch - 4, 15);
  g.clip();
  g.fillStyle = green ? '#273f2a' : '#ffe6b0';
  g.fillRect(0, 0, cw, ch);
  g.save();
  g.beginPath();
  g.roundRect(11, 11, cw - 22, 235, [8, 8, 66, 8]);
  g.clip();
  cover(g, pic, 11, 11, cw - 22, 235, green ? 0.52 : 0.47, 0.5);
  const gloss = g.createLinearGradient(-cw + f * 7, 0, -cw + f * 7 + 181, 118);
  gloss.addColorStop(0, '#ffffff00');
  gloss.addColorStop(0.52, '#ffffff25');
  gloss.addColorStop(1, '#ffffff00');
  g.fillStyle = gloss;
  g.fillRect(8, 8, cw - 16, 246);
  g.restore();
  const col = green ? ivory : ruby;
  label(g, kind, 14, 299, green ? 188 : 143, col, fonts.display);
  rose(g, 218, 285, 12, col, green ? 1 : 0.4);
  g.strokeStyle = green ? '#acc6a3' : '#fff4d8';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(2, 2, cw - 4, ch - 4, 15);
  g.stroke();
  return c;
}
interface Pose {
  x: number;
  y: number;
  s: number;
  roll: number;
  yaw: number;
  pitch: number;
  depth: number;
}
function projected(p: Pose, u: number, v: number) {
  const x = (u - 0.5) * cw * p.s,
    y = (v - 0.5) * ch * p.s;
  const xx = x * Math.cos(p.yaw),
    z1 = -x * Math.sin(p.yaw);
  const yy = y * Math.cos(p.pitch) - z1 * Math.sin(p.pitch),
    z = z1 * Math.cos(p.pitch) + y * Math.sin(p.pitch) + p.depth;
  const k = 830 / (830 - z),
    ca = Math.cos(p.roll),
    sa = Math.sin(p.roll);
  return { x: p.x + k * (xx * ca - yy * sa), y: p.y + k * (xx * sa + yy * ca) };
}
function viajera(g: Ctx, cover: Pic, p: Pose) {
  const pts = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map(([u, v]) => projected(p, u!, v!));
  g.save();
  g.translate(5, 15 + Math.max(0, p.depth / 16));
  g.beginPath();
  pts.forEach((v, i) => (i ? g.lineTo(v.x, v.y) : g.moveTo(v.x, v.y)));
  g.closePath();
  g.filter = 'blur(11px)';
  g.globalAlpha = 0.24;
  g.fillStyle = '#283815';
  g.fill();
  g.restore();
  // Cada columna toma sus dos aristas de la proyección central. Los extremos de
  // la carta y su tamaño aparente cambian con la distancia de cada vértice.
  const strips = 45;
  for (let j = 0; j < strips; j++) {
    const u = j / strips,
      v = (j + 1) / strips;
    const a = projected(p, u, 0),
      b = projected(p, v, 0),
      d = projected(p, u, 1);
    g.save();
    g.transform(
      (b.x - a.x) / (cover.width / strips),
      (b.y - a.y) / (cover.width / strips),
      (d.x - a.x) / cover.height,
      (d.y - a.y) / cover.height,
      a.x,
      a.y,
    );
    const sw = cover.width / strips;
    g.drawImage(
      cover,
      u * cover.width,
      0,
      Math.min(sw + 0.85, cover.width - u * cover.width),
      cover.height,
      0,
      0,
      sw + 0.85,
      cover.height,
    );
    g.restore();
  }
}
export function eleccion(g: Ctx, f: number, pasta: Pic, verde: Pic) {
  const grad = g.createLinearGradient(0, 0, 430, 950);
  grad.addColorStop(0, '#d7e5aa');
  grad.addColorStop(0.55, '#c7d68f');
  grad.addColorStop(1, '#a8bd7c');
  g.fillStyle = grad;
  g.fillRect(0, 0, 540, 960);
  rad(
    g,
    78,
    420,
    420,
    [
      [0, '#fff9c56b'],
      [1, '#f3f5b600'],
    ],
    580,
  );
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    g.moveTo(-50, 644 + i * 4);
    g.bezierCurveTo(215, 420 - i * 1.5, 343, 877 - i * 3, 596, 634 + i * 4);
    g.lineWidth = 0.85;
    g.strokeStyle = '#7d995865';
    g.stroke();
  }
  signature(g, ink);
  label(g, '¿Qué te', 39, 189, 172, ink, fonts.serif, f + 13);
  label(g, 'apetece?', 34, 270, 391, ink, fonts.display, f + 5);
  const t = f / 30,
    b = spring((f - 16) / 30),
    swap = smooth((f - 71) / 30);
  const zoom = smooth(Math.max(0, f) / 32),
    drift = Math.sin(t * 1.6);
  const p1: Pose = {
    x: mix(175, 172, zoom) - 22 * swap + drift * 4,
    y: mix(611, 470, zoom) - 34 * swap + drift * 6,
    s: mix(4.06, 1.04, zoom) - 0.11 * swap,
    roll: mix(0, -0.19, zoom) + 0.02 * drift,
    yaw: mix(0, 0.23, zoom) + 0.13 * swap,
    pitch: -0.12 * zoom,
    depth: 25 - 34 * swap,
  };
  const pastaCard = carta(pasta, 'Pasta', f + 2),
    verdeCard = carta(verde, 'Verduras', f - 22);
  const p2: Pose = {
    x: mix(620, 362, b) + 8 * swap,
    y: mix(800, 664, b) - 25 * swap,
    s: 0.94 + 0.085 * swap,
    roll: 0.13 + 0.03 * Math.cos(t),
    yaw: -1.03 * (1 - b) - 0.21 + 0.22 * swap,
    pitch: 0.16,
    depth: 17 + 33 * swap,
  };
  const verdeEntra = () => {
    if (f <= 8 || b <= 0.01) return;
    if (f < 41) {
      g.save();
      g.globalAlpha = 0.13 * (1 - smooth((f - 24) / 17));
      g.filter = 'blur(3px)';
      viajera(g, verdeCard, {
        ...p2,
        x: p2.x + 17 * (1 - b),
        y: p2.y + 9 * (1 - b),
        roll: p2.roll + 0.04 * (1 - b),
      });
      g.restore();
    }
    viajera(g, verdeCard, p2);
  };
  if (swap <= 0.22) verdeEntra();
  viajera(g, pastaCard, p1);
  if (swap > 0.22) verdeEntra();
}
