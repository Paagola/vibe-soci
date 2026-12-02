import { createCanvas, loadImage, Path2D, type SKRSContext2D, type Image } from '@napi-rs/canvas';
import { join } from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { CatalogoTipografico } from '../../../src/adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../../../src/adaptadores/compositor/MotorTexto.js';
import { estadoDeGlifo, ParametrosGlifo } from '../../../src/dominio/reel/movimientoDeMesa.js';
import { imagen, raiz, type Toma } from './medios.js';
import { crearTitulos } from './titulos-v2.js';

export const total = 453,
  fps = 30;
const W = 540,
  H = 960,
  C = W / 3,
  R = H / 3;
const limitar = (x: number) => Math.max(0, Math.min(1, x));
const suave = (x: number) => {
  const a = limitar(x);
  return a * a * (3 - 2 * a);
};
type Ctx = SKRSContext2D;
const basil = await loadImage(
  await sharp(join(raiz, 'fuentes/albahaca.jpg'))
    .modulate({ saturation: 0.84, brightness: 0.96 })
    .png()
    .toBuffer(),
);
const conchas = await loadImage(join(raiz, 'fuentes/conchas.jpg'));
const motor = new MotorTexto(
  new CatalogoTipografico(fileURLToPath(new URL('../../../recursos/tipografias/', import.meta.url))),
);
const titulosV2=crearTitulos(motor);
const resorte = ParametrosGlifo.parse({
  desfaseFrames: 0.85,
  entradaFrames: 15,
  desplazamientoPx: 13,
  blurPx: 0,
});
function letras(texto: string, fuente: string, tracking: number) {
  const estilo = { fuente, tracking, ejes: { wght: fuente === 'jost' ? 560 : 500 } };
  return {
    ancho: motor.medir(estilo, texto, 100).ancho,
    trazos: motor
      .glifos(estilo, texto, 100, 0, 0)
      .filter((s) => s.d)
      .map((s) => new Path2D(s.d)),
  };
}
const cabecera = letras('TRATTORIA', 'jost', 0.22),
  nueve = letras('Nueve', 'bodoni-moda-italica', -0.045),
  cubiertos = letras('Cubiertos', 'bodoni-moda', -0.055);
function rotulo(g: Ctx, r: ReturnType<typeof letras>, y: number, ancho: number, desde: number) {
  const escala = ancho / r.ancho;
  g.save();
  g.translate((W - ancho) / 2, y);
  g.scale(escala, escala);
  g.fillStyle = '#fff4d6';
  r.trazos.forEach((s, i) => {
    const p = estadoDeGlifo(desde, i, resorte);
    g.save();
    g.globalAlpha = p.opacidad;
    g.translate(0, p.desplazamientoPx);
    g.fill(s);
    g.restore();
  });
  g.restore();
}
function cubrir(g: Ctx, im: Image, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5, z = 1) {
  const s = Math.max(w / im.width, h / im.height) * z,
    sw = w / s,
    sh = h / s;
  g.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h);
}
function recortar(g: Ctx, x: number, y: number, w: number, h: number, fn: () => void) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  fn();
  g.restore();
}
// Celda, acción, punto de interés horizontal, escala fotográfica, instante de entrada en la referencia.
const ventanas: [number, Toma, number, number, number][] = [
  [5, 'pasta', 0.55, 1.02, 17],
  [1, 'harina', 0.5, 1.09, 31],
  [7, 'copa', 0.41, 1.02, 34],
  [0, 'bol', 0.55, 1.04, 37],
  [6, 'verde', 0.45, 1.01, 44],
  [3, 'chef', 0.51, 1.06, 47],
  [8, 'pan', 0.4, 1.01, 53],
  [2, 'rojo', 0.4, 1, 58],
];
async function cuadrilla(g: Ctx, ref: number) {
  const entrada = suave((ref - 12) / 23),
    x = C * entrada,
    w = W - 2 * x,
    h = 430 - (430 - R) * entrada;
  const principal = await imagen('mesa', ref * 1.12 + 9);
  // El centro del plato conserva el eje central durante el retroceso hasta la celda cinco.
  cubrir(g, principal, x, (H - h) / 2, w, h, 0.52, 0.97, 1.015);
  await Promise.all(
    ventanas
      .filter((v) => v[4] <= ref)
      .map(async ([n, toma, fx, z, inicio]) => {
        const im =
          n === 5 && ref >= 69
            ? await imagen('macro', (ref - 69) * 1.24)
            : await imagen(toma, (ref - inicio) * 1.12);
        const x = (n % 3) * C,
          y = Math.floor(n / 3) * R;
        const apertura = suave((ref - inicio + 2) / (n === 5 ? 2.2 : 3.1));
        recortar(g, x + C * (1 - apertura), y, C * apertura, R, () => cubrir(g, im, x, y, C, R, fx, 0.5, z));
      }),
  );
}
async function cuadrillaASangre(g:Ctx,ref:number,f:number){
  const retroceso=suave((f-31)/56),factor=1-retroceso*(2/3);
  const tomas=await Promise.all(ventanas.map(async([n,toma,fx,z,inicio])=>{
    const im=n===5&&ref>=69?await imagen('macro',(ref-69)*1.24):await imagen(toma,Math.max(0,ref-inicio)*1.12);
    const x=(n%3)*C,y=Math.floor(n/3)*R;
    return {n,inicio,x,y,pintar:()=>cubrir(g,im,x,y,C,R,fx,.5,z)};
  }));
  // Cuando retrocede el cenital, las ocho celdas que quedan detrás ya contienen película.
  if(f>31)for(const toma of tomas)toma.pintar();
  const principal=await imagen('mesa',ref*1.12+9);
  g.save();g.translate(W*(1-factor)/2,H*(1-factor)/2);g.scale(factor,factor);
  g.drawImage(principal,0,0,W,H);titulosV2.apertura(g,principal,f);g.restore();
  for(const toma of tomas){const entrada=Math.max(40,toma.inicio*1.5);if(f<entrada)continue;
    const p=suave((f-entrada+1)/5);recortar(g,toma.x+C*(1-p),toma.y,C*p,R,toma.pintar);
  }
}
function rejilla(g: Ctx, alpha: number) {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = '#211c16';
  g.lineWidth = 1.35;
  g.beginPath();
  for (let i = 1; i < 3; i++) {
    g.moveTo(i * C, 0);
    g.lineTo(i * C, H);
    g.moveTo(0, i * R);
    g.lineTo(W, i * R);
  }
  g.stroke();
  g.restore();
}
function foto(g: Ctx, im: Image, t: number, zoom: number, fy = 0.46) {
  cubrir(g, im, 0, 0, W, H, 0.5 + 0.045 * Math.sin(t * 0.015), fy, zoom);
}
async function texturas(g: Ctx, ref: number) {
  if (ref < 88) return;
  if (ref < 114) {
    const ge = suave((ref - 88) / 16);
    const y = -H + H * ge;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H + y);
    g.clip();
    g.translate(0, y);
    foto(g, basil!, ref, 1.08);
    g.restore();
  } else if (ref < 128) {
    foto(g, await imagen('cafe', (ref - 114) * 1.5), ref, 1.03);
  } else {
    foto(g, conchas!, ref, 1.02 + 0.00011 * (ref - 128), 0.47);
  }
}
async function banda(g: Ctx, ref: number) {
  if (ref < 140) return;
  const im = await imagen('cuchillo', (ref - 140) * 1.26 + 5);
  for (const [col, entrada] of [
    [2, 140],
    [1, 152],
    [0, 183],
  ] as const) {
    if (ref < entrada) continue;
    const x = col * C,
      progreso = suave((ref - entrada + 1) / 2.8);
    recortar(g, x + C * (1 - progreso), R, C * progreso, R, () => cubrir(g, im, 0, R, W, R, 0.6, 0.52, 1.1));
  }
}
async function terraza(g: Ctx, ref: number) {
  if (ref < 212) return;
  const im = await imagen('calle', (ref - 212) * 1.25);
  for (const [col, entrada] of [
    [0, 212],
    [1, 221],
    [2, 230],
  ] as const) {
    if (ref < entrada) continue;
    const x = col * C,
      p = suave((ref - entrada + 1) / 5);
    recortar(g, x, 0, C * p, H, () => cubrir(g, im, 0, 0, W, H, 0.52, 0.52, 1.04));
  }
}
function identidad(g: Ctx, f: number) {
  const a = suave((f - 349) / 23);
  if (!a) return;
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#1c130a0d');
  grd.addColorStop(0.31, '#1c130a22');
  grd.addColorStop(0.54, '#1510069c');
  grd.addColorStop(0.76, '#1a120c6b');
  grd.addColorStop(1, '#130d074a');
  g.save();
  g.globalAlpha = a;
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  g.restore();
  rotulo(g, cabecera, 412, 105, f - 353);
  rotulo(g, nueve, 491, 212, f - 355);
  rotulo(g, cubiertos, 560, 335, f - 359);
}
export async function dibujar(f: number, escala = 2, version: 1|2 = 1) {
  const lienzo = createCanvas(W * escala, H * escala),
    g = lienzo.getContext('2d');
  g.scale(escala, escala);
  g.fillStyle = '#201813';
  g.fillRect(0, 0, W, H);
  const ref = f / 1.5;
  if(ref<105){if(version===2)await cuadrillaASangre(g,ref,f);else await cuadrilla(g,ref);}
  if (ref < 234) await texturas(g, ref);
  if (ref < 234) await banda(g, ref);
  await terraza(g, ref);
  g.fillStyle = '#3d1a0a13';
  g.fillRect(0, 0, W, H);
  rejilla(g, ref < 234 ? 0.85 * suave((ref - 13) / 20) : 0.85 * (1 - suave((ref - 234) / 16)));
  if(version===2){titulosV2.arcos(g,f);titulosV2.interferencia(g,f);}
  identidad(g, f);
  return lienzo;
}
