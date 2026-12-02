import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { loadImage, createCanvas, Path2D, type Image } from '@napi-rs/canvas';
import { raiz, cache } from './soporte.js';
const ff = promisify(execFile);
const stock = (id: number) => join(raiz, '../fuentes', `mixkit-${id}.mp4`);
const archivos = {
  pasta: [2433, 2.4, 182],
  verde: [3085, 1.3, 124],
  vino: [2448, 4, 125],
  mesa: [12161, 0.5, 146],
} as const;
export type Plano = keyof typeof archivos;
function contornoDetalle(path: string) {
  let number = 0;
  return path.replace(/\d+(?:\.\d+)?/g, (raw) => String(Number(raw) / 4 + (number++ % 2 ? 119.5 : 491.5)));
}
export const stills: Record<string, { id: number; t: number; box: number[]; path: string }> = {
  tomate: {
    id: 2433,
    t: 0.3,
    box: [416, 206, 130, 128],
    path: 'M420 245 C422 226 433 216 445 211 Q460 205 474 210 C492 206 509 213 524 225 Q544 242 540 271 C539 292 526 310 512 321 C501 332 481 334 466 328 Q441 323 431 308 C419 288 415 268 420 245Z',
  },
  hoja: {
    id: 2433,
    t: 0.3,
    box: [502, 125, 181, 182],
    path: contornoDetalle(
      'M49 156 C89 147 133 146 182 139 Q233 128 326 172 C349 145 380 96 400 85 Q451 48 495 34 Q507 29 509 53 L517 110 Q518 135 536 161 C550 190 574 231 583 277 Q601 324 585 361 L574 388 L580 404 Q619 398 653 416 C685 429 700 448 712 475 L742 544 Q750 572 752 600 L744 609 Q757 651 752 705 Q735 716 703 704 C659 691 627 671 572 655 Q545 650 536 638 C508 678 456 707 404 734 Q386 735 371 719 Q344 701 338 668 Q306 677 260 681 Q250 677 249 665 Q241 630 246 583 Q245 546 253 517 Q250 481 263 442 Q237 423 207 403 Q186 396 171 378 C136 341 111 306 91 267 Q67 213 49 156Z',
    ),
  },
  cereza: {
    id: 2433,
    t: 0.3,
    box: [387, 126, 126, 98],
    path: 'M391 166 Q395 152 416 144 Q430 135 453 133 Q470 130 482 130 Q496 129 502 138 Q511 149 507 159 Q501 176 500 190 Q494 202 480 209 L451 208 Q438 210 430 219 Q411 216 399 204 Q391 197 390 187 Q386 178 391 166Z',
  },
  tenedor: {
    id: 2433,
    t: 5,
    box: [465, 0, 124, 251],
    path: 'M549 0 L577 0 Q569 59 566 104 Q563 142 579 175 L574 190 Q565 205 560 231 L552 248 Q542 230 527 225 L505 215 Q493 209 472 201 Q488 178 510 155 Q527 135 532 110 Q542 57 549 0Z',
  },
};
async function specimen() {
  for (const [name, v] of Object.entries(stills)) {
    const { stdout } = await ff(
      'ffmpeg',
      [
        '-v',
        'error',
        '-ss',
        String(v.t),
        '-i',
        stock(v.id),
        '-frames:v',
        '1',
        '-f',
        'image2pipe',
        '-c:v',
        'png',
        'pipe:1',
      ],
      { encoding: 'buffer', maxBuffer: 10e6 },
    );
    const photo = await loadImage(stdout),
      [x, y, w, h] = v.box as [number, number, number, number];
    const c = createCanvas(w * 2, h * 2),
      g = c.getContext('2d');
    g.scale(2, 2);
    g.translate(-x, -y);
    g.clip(new Path2D(v.path));
    g.drawImage(photo, 0, 0, 960, 540);
    await writeFile(join(raiz, 'capas', name + '.png'), c.toBuffer('image/png'));
  }
}
export async function preparar() {
  await mkdir(cache, { recursive: true });
  await specimen();
  for (const [name, [id, ss, frames]] of Object.entries(archivos)) {
    const dir = join(cache, name);
    await mkdir(dir, { recursive: true });
    try {
      await access(join(dir, frames - 1 + '.jpg'));
      continue;
    } catch {}
    await ff('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-threads',
      '2',
      '-ss',
      String(ss),
      '-i',
      stock(id),
      '-an',
      '-vf',
      'fps=30,scale=1536:864:flags=lanczos',
      '-q:v',
      '2',
      '-frames:v',
      String(frames),
      '-threads',
      '2',
      '-start_number',
      '0',
      join(dir, '%d.jpg'),
    ]);
  }
}
let previous = new Map<string, Image>();
export async function plano(name: Plano, f: number) {
  const n = Math.max(0, Math.min(archivos[name][2] - 1, Math.floor(f))),
    key = name + n;
  const hit = previous.get(key);
  if (hit) return hit;
  const image = await loadImage(await readFile(join(cache, name, n + '.jpg')));
  if (previous.size > 6) previous = new Map();
  previous.set(key, image);
  return image;
}
export async function recortes() {
  return {
    tenedor: await loadImage(join(raiz, 'capas/tenedor.png')),
    tomate: await loadImage(join(raiz, 'capas/tomate.png')),
    cereza: await loadImage(join(raiz, 'capas/cereza.png')),
    hoja: await loadImage(join(raiz, 'capas/hoja.png')),
  };
}
export type Recortes = Awaited<ReturnType<typeof recortes>>;
if (process.argv[1]?.endsWith('medios.ts')) await preparar();
