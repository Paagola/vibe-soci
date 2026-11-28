import sharp from 'sharp';
import { z } from 'zod';
import { CajaPx, Hex } from '../../dominio/reel/contratos/comun.js';
import { EntradaFfprobeAnalizar } from '../video/esquemasHerramientasReel.js';

export const EntradaMedirTexto = z.strictObject({
  rutaImagen: EntradaFfprobeAnalizar.shape.rutaVideo,
  region: CajaPx.refine(caja => caja.ancho * caja.alto <= 1_048_576, 'La región de tinta es demasiado grande.'),
  regionVersal: CajaPx.optional(),
  umbral: z.int().min(0).max(255).default(220),
  color: Hex.default('#FFFFFF'),
});

export const SalidaMedirTexto = z.strictObject({
  cajaDeTinta: CajaPx,
  alturaVersalPx: z.int().positive(),
  lineaDeBase: z.int().nonnegative(),
  xInicio: z.int().nonnegative(),
  color: Hex,
  umbralAlfa: z.int().min(1).max(255),
  mascaraTinta: z.base64().refine(mascara => mascara.length <= 1_398_104),
}).refine(({ cajaDeTinta, mascaraTinta }) => Buffer.from(mascaraTinta, 'base64').length === cajaDeTinta.ancho * cajaDeTinta.alto, {
  path: ['mascaraTinta'], message: 'La máscara debe tener un byte por píxel de la caja de tinta.',
});
export type MedidaDeTinta = z.output<typeof SalidaMedirTexto>;

type Caja = z.output<typeof CajaPx>;

function delimitar(mascara: Uint8Array, ancho: number, region: Caja): Caja {
  let izquierda = region.x + region.ancho;
  let arriba = region.y + region.alto;
  let derecha = -1;
  let abajo = -1;
  for (let y = region.y; y < region.y + region.alto; y++) {
    for (let x = region.x; x < region.x + region.ancho; x++) {
      if (!mascara[y * ancho + x]) continue;
      izquierda = Math.min(izquierda, x);
      derecha = Math.max(derecha, x);
      arriba = Math.min(arriba, y);
      abajo = Math.max(abajo, y);
    }
  }
  if (derecha < izquierda) throw new Error('La región indicada no contiene tinta del color elegido.');
  return { x: izquierda, y: arriba, ancho: derecha - izquierda + 1, alto: abajo - arriba + 1 };
}

function quitarRuido(mascara: Uint8Array, ancho: number, alto: number): Uint8Array {
  const limpia = mascara.slice();
  for (let k = 0; k < mascara.length; k++) {
    if (!mascara[k]) continue;
    const x = k % ancho;
    const y = Math.floor(k / ancho);
    const lo = Math.max(0, x - 1);
    const hi = Math.min(ancho - 1, x + 1);
    let vecinos = 0;
    for (let fila = Math.max(0, y - 1); fila <= Math.min(alto - 1, y + 1); fila++) {
      for (let col = lo; col <= hi; col++) vecinos += mascara[fila * ancho + col]!;
    }
    if (vecinos === 1) limpia[k] = 0;
  }
  return limpia;
}

function estimarVersal(tinta: Uint8Array, ancho: number, caja: Caja): { altura: number; base: number } {
  const columnas = Array.from({ length: caja.ancho }, (_, dx) => {
    for (let y = caja.y; y < caja.y + caja.alto; y++) if (tinta[y * ancho + caja.x + dx]) return true;
    return false;
  });
  const glifos: Caja[] = [];
  for (let inicio = 0; inicio < columnas.length;) {
    if (!columnas[inicio]) {
      inicio++;
      continue;
    }
    let fin = inicio + 1;
    while (columnas[fin]) fin++;
    glifos.push(delimitar(tinta, ancho, { ...caja, x: caja.x + inicio, ancho: fin - inicio }));
    inicio = fin;
  }

  // El borde que comparten más trazos de la línea separa el cuerpo de los descendentes.
  const bases = glifos.map(glifo => glifo.y + glifo.alto).sort((a, b) => a - b);
  const cerca = (base: number) => glifos.filter(glifo => Math.abs(glifo.y + glifo.alto - base) <= 1);
  let base = bases[0]!;
  let mejorApoyo = 0;
  for (const candidata of new Set(bases)) {
    const apoyo = cerca(candidata).reduce((suma, glifo) => suma + glifo.ancho, 0);
    if (apoyo > mejorApoyo) {
      mejorApoyo = apoyo;
      base = candidata;
    }
  }
  const arriba = Math.min(...cerca(base).map(glifo => glifo.y));
  return { altura: base - arriba, base };
}

function alfaEquivalente(fondo: Uint32Array, muestras: number, tolerancia: number): number {
  if (muestras === 0) return 128;
  let acumuladas = 0;
  for (let distancia = tolerancia + 1; distancia < fondo.length; distancia++) {
    acumuladas += fondo[distancia]!;
    if (acumuladas * 2 >= muestras) {
      // En el borde antialias, la distancia al color de tinta es (1 - alfa) por el contraste del fondo.
      return Math.max(1, Math.round(255 * (1 - tolerancia / distancia)));
    }
  }
  return 128;
}

export async function medirTexto(entrada: z.input<typeof EntradaMedirTexto>): Promise<MedidaDeTinta> {
  const { rutaImagen, region, regionVersal, umbral, color } = EntradaMedirTexto.parse(entrada);
  const { x, y, ancho, alto } = region;
  const local = { x: 0, y: 0, ancho, alto };
  const versalLocal = regionVersal && { ...regionVersal, x: regionVersal.x - x, y: regionVersal.y - y };
  if (versalLocal && (versalLocal.x < 0 || versalLocal.y < 0 || versalLocal.x + versalLocal.ancho > ancho
      || versalLocal.y + versalLocal.alto > alto)) throw new Error('La región de versal debe estar dentro de la región de texto.');
  const pixeles = await sharp(rutaImagen).extract({ left: x, top: y, width: ancho, height: alto })
    .toColourspace('srgb').ensureAlpha().raw().toBuffer();
  const rgb = [1, 3, 5].map(inicio => Number.parseInt(color.slice(inicio, inicio + 2), 16));
  const tolerancia = 255 - umbral;
  const fondo = new Uint32Array(256);
  const mascara = new Uint8Array(ancho * alto);
  let muestrasFondo = 0;
  for (let i = 0; i < mascara.length; i++) {
    const k = i * 4;
    if (pixeles[k + 3]! < 128) continue;
    const distancia = Math.max(Math.abs(pixeles[k]! - rgb[0]!), Math.abs(pixeles[k + 1]! - rgb[1]!), Math.abs(pixeles[k + 2]! - rgb[2]!));
    if (distancia <= tolerancia) mascara[i] = 1;
    else {
      fondo[distancia] = fondo[distancia]! + 1;
      muestrasFondo++;
    }
  }
  const tinta = quitarRuido(mascara, ancho, alto);
  const medida = delimitar(tinta, ancho, local);
  const versal = versalLocal ? delimitar(tinta, ancho, versalLocal) : undefined;
  const metricas = versal ? { altura: versal.alto, base: versal.y + versal.alto } : estimarVersal(tinta, ancho, medida);
  const suma = [0, 0, 0];
  let cantidad = 0;
  const recorte = Buffer.alloc(medida.ancho * medida.alto);
  for (let j = 0; j < medida.alto; j++) {
    for (let i = 0; i < medida.ancho; i++) {
      const k = (medida.y + j) * ancho + medida.x + i;
      if (!tinta[k]) continue;
      recorte[j * medida.ancho + i] = 1;
      cantidad++;
      for (let c = 0; c < suma.length; c++) suma[c] = suma[c]! + pixeles[k * 4 + c]!;
    }
  }
  const colorMedio = '#' + suma.map(c => Math.round(c / cantidad).toString(16).padStart(2, '0')).join('').toUpperCase();
  return SalidaMedirTexto.parse({
    cajaDeTinta: { ...medida, x: medida.x + x, y: medida.y + y },
    alturaVersalPx: metricas.altura, lineaDeBase: metricas.base + y,
    xInicio: medida.x + x, color: colorMedio, umbralAlfa: alfaEquivalente(fondo, muestrasFondo, tolerancia),
    mascaraTinta: recorte.toString('base64'),
  });
}
