import sharp from 'sharp';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const [, , entrada = 'proyecciones', salida = 'bocetos'] = process.argv;

function pintarTriangulo(triangulo, pieza, lienzo) {
  const { ancho, alto, profundidad, silueta, color } = lienzo;
  const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = triangulo
    .slice(0, 3)
    .map(i => pieza.puntos[i]);
  const [luzA, luzB, luzC] = triangulo.slice(3);
  const denominador = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(denominador) < 0.00001) return;
  const izquierda = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const derecha = Math.min(ancho - 1, Math.ceil(Math.max(ax, bx, cx)));
  const arriba = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const abajo = Math.min(alto - 1, Math.ceil(Math.max(ay, by, cy)));
  for (let y = arriba; y <= abajo; y++) {
    for (let x = izquierda; x <= derecha; x++) {
      const rx = x + 0.5 - cx;
      const ry = y + 0.5 - cy;
      const a = ((by - cy) * rx + (cx - bx) * ry) / denominador;
      const b = ((cy - ay) * rx + (ax - cx) * ry) / denominador;
      const c = 1 - a - b;
      if (a < 0 || b < 0 || c < 0) continue;
      const z = a * az + b * bz + c * cz;
      const i = y * ancho + x;
      if (z >= profundidad[i]) continue;
      profundidad[i] = z;
      silueta[i] = pieza.id;
      const intensidad = 0.75 + 0.28 * (a * luzA + b * luzB + c * luzC);
      for (let canal = 0; canal < 3; canal++) color[i * 4 + canal] = pieza.tinta[canal] * intensidad;
      color[i * 4 + 3] = 255;
    }
  }
}

function contornos(lienzo) {
  const { ancho, alto, profundidad, silueta, color } = lienzo;
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const i = y * ancho + x;
      if (!silueta[i]) continue;
      const vecinos = [i - 1, i + 1, i - ancho, i + ancho];
      const exterior = vecinos.some(j => !silueta[j]);
      const junta = vecinos.some(j => silueta[j] !== silueta[i]);
      const borde = vecinos.some(j => profundidad[j] - profundidad[i] > 0.08);
      const tinte = exterior ? 0.72 : borde ? 0.78 : junta ? 0.90 : 1;
      for (let canal = 0; canal < 3; canal++) color[i * 4 + canal] *= tinte;
    }
  }
}

function pintarFondo(ancho, alto) {
  const color = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    const t = y / alto;
    const r = Math.round(245 - t * 14);
    const g = Math.round(241 - t * 14);
    const b = Math.round(234 - t * 16);
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      color[i] = r;
      color[i + 1] = g;
      color[i + 2] = b;
      color[i + 3] = 255;
    }
  }
  return color;
}

async function rasterizarArchivo(rutaJson, rutaPng) {
  const plano = JSON.parse(await readFile(rutaJson, 'utf8'));
  const { ancho, alto, piezas } = plano;
  const lienzo = {
    ancho,
    alto,
    profundidad: new Float32Array(ancho * alto).fill(Infinity),
    silueta: new Uint32Array(ancho * alto),
    color: pintarFondo(ancho, alto),
  };
  function pintarPieza(pieza, indice, capa) {
    const tinta = pieza.color.map(c => Math.round(Math.pow(c, 1 / 2.2) * 255));
    const ficha = { ...pieza, id: indice + 1, tinta };
    for (const triangulo of pieza.triangulos) pintarTriangulo(triangulo, ficha, capa);
  }
  piezas.forEach((pieza, indice) => {
    if (pieza.opacidad === undefined) pintarPieza(pieza, indice, lienzo);
  });
  contornos(lienzo);
  const cristal = {
    ...lienzo,
    profundidad: lienzo.profundidad.slice(),
    silueta: new Uint32Array(ancho * alto),
    color: new Uint8ClampedArray(lienzo.color.length),
  };
  piezas.forEach((pieza, indice) => {
    if (pieza.opacidad !== undefined) pintarPieza(pieza, indice, cristal);
  });
  for (let pixel = 0; pixel < cristal.silueta.length; pixel++) {
    const id = cristal.silueta[pixel];
    if (!id) continue;
    const opacidad = piezas[id - 1].opacidad;
    const borde = pixel % ancho > 0 && cristal.silueta[pixel - 1] !== id;
    const mezcla = borde ? Math.max(0.65, opacidad) : opacidad;
    for (let canal = 0; canal < 3; canal++) {
      const i = pixel * 4 + canal;
      lienzo.color[i] = lienzo.color[i] * (1 - mezcla) + cristal.color[i] * mezcla;
    }
  }
  await sharp(Buffer.from(lienzo.color), { raw: { width: ancho, height: alto, channels: 4 } })
    .removeAlpha()
    .png({ compressionLevel: 6 })
    .toFile(rutaPng);
}

async function main() {
  await mkdir(salida, { recursive: true });
  const archivos = (await readdir(entrada)).filter(f => f.endsWith('.json')).sort();
  for (const archivo of archivos) {
    const base = archivo.replace(/\.json$/, '');
    await rasterizarArchivo(join(entrada, archivo), join(salida, `${base}.png`));
  }
  console.log(`Rasterizados ${archivos.length} bocetos en ${salida}`);
}

main();
