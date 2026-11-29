/**
 * Mediciones técnicas de un máster MP4 renderizado: produce las `Medidas` que consume `validarMaster`.
 * FFmpeg/FFprobe solo a través de `verificadorFFmpeg` y `ejecutarFFmpeg`; OCR por el puerto `LectorDeTexto`.
 */
import { join } from 'node:path';
import { z } from 'zod';
import type { LectorDeTexto } from '../../puertos/LectorDeTexto.js';
import type { PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { BANDA_LIENZO } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { type Caja, type Medidas, zonaSeguraPara } from '../../dominio/reel/validadorTecnico.js';
import { coincideLectura } from '../../dominio/tipografia/verificacion.js';
import { ejecutarFFmpeg } from './procesosVideo.js';
import { ampliarParaOcr, verificadorFFmpeg } from './verificacionMaster.js';

const MUESTREO_CADA_FRAMES = 3;
const UMBRAL_SALTO_PX = 2;
const TOLERANCIA_COLOR = 30;
/** Muestras seguidas con el color para que un píxel cuente como tinta en la caja. */
const RACHA_MINIMA = 3;
const MARGEN_SOLAPE = 0.005;
const MARGEN_PERFIL = 0.002;
/** Un desplazamiento solo se confirma si la tinta desplazada casi coincide: unas astillas sueltas tras una oclusión no son movimiento. */
const SOLAPE_MINIMO_CONFIRMACION = 0.8;
const MIN_PIXELES_COMPARABLES = 150;
/** Umbral de deriva acumulada respecto a la referencia (px): una deriva lenta nunca supera el umbral entre muestras. */
const UMBRAL_DERIVA_PX = 3;
const MIN_PIXELES_TINTA = 8;

export const RotuloAMedir = z.strictObject({
  id: z.string().min(1),
  texto: z.string().min(1),
  frameIn: z.int().nonnegative(),
  frameOut: z.int().positive(),
  /** Zona de búsqueda en píxeles del máster. */
  region: z.strictObject({ x: z.int().nonnegative(), y: z.int().nonnegative(), ancho: z.int().positive(), alto: z.int().positive() }),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  /**
   * Motivo si el rótulo declara movimiento: el desplazamiento medido no cuenta como salto sin motivo. `TypographySpec` no tiene
   * campo de movimiento, así que es un parámetro explícito del llamante y `rotulosDesdePaquete` no lo rellena.
   */
  desplazamientoDeclarado: z.string().min(1).optional(),
  /** Revelado progresivo al paso del sujeto: el ancho creciente no es movimiento. */
  alPasoDe: z.boolean().default(false),
  /** Fotogramas de fundido de entrada/salida: la opacidad cambia, no la posición; no entran en la estabilidad. */
  fundidoEntradaFrames: z.int().nonnegative().default(0),
  fundidoSalidaFrames: z.int().nonnegative().default(0),
});
export type RotuloAMedir = z.output<typeof RotuloAMedir>;

export function rotulosDesdePaquete(paquete: PaqueteDeMontaje): RotuloAMedir[] {
  const { width, height } = paquete.manifest.format;
  const salida: RotuloAMedir[] = [];
  for (const segmento of paquete.manifest.segments) {
    for (const t of segmento.textoAnclado) {
      const spec = paquete.tipografias[t.typographyRef]!;
      const bandaId = segmento.bandaId ?? BANDA_LIENZO;
      const pos = spec.posicionPorBanda.find(p => p.bandaId === bandaId)!;
      const yBanda = paquete.bandas.find(b => b.bandaId === bandaId)?.y ?? 0;
      const base = yBanda + pos.lineaDeBase;
      const x = Math.max(0, pos.x - 20);
      const y = Math.max(0, Math.round(base - spec.cuerpoPx * 1.2));
      const alto = Math.min(height - y, Math.round(spec.cuerpoPx * 2));
      salida.push(RotuloAMedir.parse({
        id: segmento.textoAnclado.length === 1 ? segmento.segmentId : `${segmento.segmentId}/${t.layerId}`,
        texto: t.texto, frameIn: t.frameIn, frameOut: t.frameOut,
        region: { x, y, ancho: width - x, alto }, color: spec.color,
        alPasoDe: spec.aparicion.tipo === 'al_paso_de',
        fundidoEntradaFrames: spec.aparicion.tipo === 'fundido' ? spec.aparicion.duracionFrames : 0,
        fundidoSalidaFrames: spec.salida.tipo === 'fundido' ? spec.salida.duracionFrames : 0,
      }));
    }
  }
  return salida;
}

export interface EntradaMedirMaster {
  rutaMaster: string;
  rotulos: readonly RotuloAMedir[];
  fundidosDeclarados?: readonly { inicioS: number; finS: number }[];
  lector: LectorDeTexto;
  carpetaTrabajo: string;
}

export interface DetalleRotulo {
  id: string;
  muestras: { frame: number; caja: Caja | null }[];
  lecturas: string[];
  coincide: boolean;
}

function canales(color: string): [number, number, number] {
  return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
}

/** Máscara de píxeles del color del rótulo (1/0) en un fotograma de la región. */
export function mascaraDeColor(rgb: Uint8Array, npx: number, color: string): Uint8Array {
  const [r, g, b] = canales(color);
  const m = new Uint8Array(npx);
  for (let i = 0; i < npx; i++) {
    m[i] = Math.abs(rgb[i * 3]! - r) <= TOLERANCIA_COLOR && Math.abs(rgb[i * 3 + 1]! - g) <= TOLERANCIA_COLOR && Math.abs(rgb[i * 3 + 2]! - b) <= TOLERANCIA_COLOR ? 1 : 0;
  }
  return m;
}

/** Caja (coordenadas de la región) de los píxeles de la máscara que además son tinta persistente; null si apenas hay. */
function cajaDeMascara(m: Uint8Array, persistente: Uint8Array, ancho: number): Caja | null {
  let x0 = ancho, y0 = m.length, x1 = -1, y1 = -1, n = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || !persistente[i]) continue;
    const x = i % ancho; const y = (i - x) / ancho;
    n++;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return n < MIN_PIXELES_TINTA ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Perfiles de columnas y filas, masa y centroide de la tinta (máscara de color completa) de un fotograma. */
function perfilesDeTinta(m: Uint8Array, ancho: number, alto: number) {
  const cols = new Float64Array(ancho); const filas = new Float64Array(alto);
  let n = 0, sx = 0, sy = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    const x = i % ancho; const y = (i - x) / ancho;
    cols[x]! += 1; filas[y]! += 1; n++; sx += x; sy += y;
  }
  return { cols, filas, n, cx: n ? sx / n : 0, cy: n ? sy / n : 0 };
}

/**
 * Desplazamiento (px) de un perfil respecto a otro: el que maximiza el solape (suma de mínimos sobre la menor masa).
 * El solape es tolerante a que un perfil sea subconjunto del otro; a igualdad gana el desplazamiento menor.
 */
function desplazamiento(a: Float64Array, b: Float64Array, maximo: number): number {
  const masa = Math.min(a.reduce((p, v) => p + v, 0), b.reduce((p, v) => p + v, 0));
  if (masa === 0) return 0;
  const puntuacion = (d: number) => {
    let suma = 0;
    for (let i = Math.max(0, -d); i < Math.min(a.length, b.length - d); i++) suma += Math.min(a[i]!, b[i + d]!);
    return suma / masa;
  };
  let mejor = 0; let mejorPuntos = puntuacion(0);
  for (let d = 1; d <= maximo; d++) {
    for (const signo of [1, -1]) {
      const puntos = puntuacion(signo * d);
      if (puntos > mejorPuntos + MARGEN_PERFIL) { mejor = signo * d; mejorPuntos = puntos; }
    }
  }
  return mejor;
}

/** Fracción de la tinta de `a` que cae sobre tinta de `b` desplazada (dx, dy), sobre la menor masa. */
function solape2D(a: Uint8Array, b: Uint8Array, ancho: number, dx: number, dy: number): number {
  const alto = a.length / ancho;
  let na = 0, nb = 0, comun = 0;
  for (let i = 0; i < a.length; i++) {
    if (b[i]) nb++;
    if (!a[i]) continue;
    na++;
    const x = (i % ancho) + dx; const y = Math.floor(i / ancho) + dy;
    if (x < 0 || x >= ancho || y < 0 || y >= alto) continue;
    const j = y * ancho + x;
    if (b[j]) comun++;
  }
  const masa = Math.min(na, nb);
  return masa === 0 ? 0 : comun / masa;
}

type Perfiles = ReturnType<typeof perfilesDeTinta>;

/**
 * Desplazamiento (px) de la tinta `b` respecto a `a`; 0 si no hay movimiento confirmado. Los perfiles proponen un candidato (con
 * alcance de toda la región, así que un salto grande no se pierde) y el solape 2D lo confirma.
 */
function desplazamientoEntre(a: Perfiles, ma: Uint8Array, b: Perfiles, mb: Uint8Array, ancho: number, alto: number): number {
  const dx = desplazamiento(a.cols, b.cols, ancho - 1);
  const dy = desplazamiento(a.filas, b.filas, alto - 1);
  const sinMover = solape2D(ma, mb, ancho, 0, 0);
  if ((dx !== 0 || dy !== 0)) {
    const candidato = solape2D(ma, mb, ancho, dx, dy);
    if (candidato >= SOLAPE_MINIMO_CONFIRMACION && candidato > sinMover + MARGEN_SOLAPE) return Math.max(Math.abs(dx), Math.abs(dy));
  }
  return 0;
}

const union = (cajas: Caja[]): Caja => {
  const x0 = Math.min(...cajas.map(c => c.x)); const y0 = Math.min(...cajas.map(c => c.y));
  const x1 = Math.max(...cajas.map(c => c.x + c.w)); const y1 = Math.max(...cajas.map(c => c.y + c.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/** Negros de al menos un fotograma: la duración mínima es medio fotograma del máster (un único fotograma negro a 30 fps dura 0,033 s). */
async function bloquesNegros(ruta: string, fps: number, fundidos: readonly { inicioS: number; finS: number }[]): Promise<Medidas['bloquesNegros']> {
  const d = (0.5 / fps).toFixed(4);
  const { stderr } = await ejecutarFFmpeg(ruta, ['-loglevel', 'info', '-an', '-vf', `blackdetect=d=${d}:pic_th=0.98`, '-f', 'null', '-']);
  const bloques: Medidas['bloquesNegros'] = [];
  for (const m of stderr.matchAll(/black_start:(\S+)\s+black_end:(\S+)/g)) {
    const inicioS = Number(m[1]); const finS = Number(m[2]);
    bloques.push({ inicioS, finS, declarado: fundidos.some(f => inicioS < f.finS && finS > f.inicioS) });
  }
  return bloques;
}

async function medirRotulo(
  r: RotuloAMedir, entrada: EntradaMedirMaster, fps: number,
): Promise<{ detalle: DetalleRotulo; caja: Caja | null; saltos: Medidas['saltosDeTexto'] }> {
  const frames: number[] = [];
  for (let f = r.frameIn; f < r.frameOut; f += MUESTREO_CADA_FRAMES) frames.push(f);
  const rgbs = await verificadorFFmpeg.muestrear(entrada.rutaMaster, frames, r.region);
  const npx = r.region.ancho * r.region.alto;
  const mascaras = rgbs.map(rgb => mascaraDeColor(rgb, npx, r.color));
  // Tinta persistente (solo para la caja): píxeles del color durante varias muestras estables seguidas; un destello del fondo no lo es,
  // y un rótulo que se revela o cambia al final del intervalo sí cuenta.
  const estable = (f: number) => f >= r.frameIn + r.fundidoEntradaFrames && f < r.frameOut - r.fundidoSalidaFrames;
  const estab = frames.flatMap((f, i) => (estable(f) ? [mascaras[i]!] : []));
  const persistente = new Uint8Array(npx);
  const racha = new Uint16Array(npx);
  const rachaMinima = Math.min(RACHA_MINIMA, Math.max(1, estab.length));
  for (const m of estab) {
    for (let i = 0; i < npx; i++) {
      racha[i] = m[i] ? racha[i]! + 1 : 0;
      if (racha[i]! >= rachaMinima) persistente[i] = 1;
    }
  }
  const cajas = mascaras.map(m => cajaDeMascara(m, persistente, r.region.ancho));
  const muestras = frames.map((frame, i) => ({ frame, caja: cajas[i] ? { ...cajas[i]!, x: cajas[i]!.x + r.region.x, y: cajas[i]!.y + r.region.y } : null }));
  const conTinta = muestras.filter((m): m is { frame: number; caja: Caja } => m.caja !== null);
  const estables = conTinta.filter(m => estable(m.frame));

  // Estabilidad con la máscara de color completa (la persistencia solo limpia la caja): un salto en el último tramo del intervalo
  // también se compara. Una oclusión (el sujeto pasa por delante) o un revelado al paso solo quitan o añaden tinta, no desplazan.
  const perfiles = mascaras.map(m => perfilesDeTinta(m, r.region.ancho, r.region.alto));
  const idx = frames.flatMap((f, i) => (estable(f) && perfiles[i]!.n >= MIN_PIXELES_COMPARABLES ? [i] : []));
  const saltos: Medidas['saltosDeTexto'] = [];
  const declarado = r.desplazamientoDeclarado !== undefined;
  const medir = (i: number, j: number) => desplazamientoEntre(perfiles[i]!, mascaras[i]!, perfiles[j]!, mascaras[j]!, r.region.ancho, r.region.alto);
  let referencia = idx[0];
  for (let k = 1; k < idx.length; k++) {
    const i = idx[k]!;
    const entreMuestras = medir(idx[k - 1]!, i);
    const acumulado = referencia === undefined ? 0 : medir(referencia, i);
    if (entreMuestras > UMBRAL_SALTO_PX) {
      saltos.push({ rotuloId: r.id, tiempoS: frames[i]! / fps, desplazamientoPx: entreMuestras, motivoDeclarado: declarado });
      referencia = i;
    } else if (acumulado > UMBRAL_DERIVA_PX) {
      saltos.push({ rotuloId: r.id, tiempoS: frames[i]! / fps, desplazamientoPx: acumulado, motivoDeclarado: declarado });
      referencia = i;
    }
  }

  let lecturas: string[] = [];
  const mejor = (estables.length ? estables : conTinta).reduce<{ frame: number; caja: Caja } | null>((p, m) => (!p || m.caja.w > p.caja.w ? m : p), null);
  if (mejor) {
    const nombre = r.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const png = await verificadorFFmpeg.recortar(entrada.rutaMaster, mejor.frame, r.region, join(entrada.carpetaTrabajo, `${nombre}.png`));
    lecturas = await entrada.lector.leer(await ampliarParaOcr(png, join(entrada.carpetaTrabajo, `${nombre}-ocr.png`)), r.texto);
  }
  return {
    detalle: { id: r.id, muestras, lecturas, coincide: lecturas.length > 0 && coincideLectura(r.texto, lecturas) },
    caja: conTinta.length ? union(conTinta.map(m => m.caja)) : null,
    saltos,
  };
}

export async function medirMaster(entrada: EntradaMedirMaster): Promise<{ medidas: Medidas; detalleRotulos: DetalleRotulo[] }> {
  const sonda = await verificadorFFmpeg.sondear(entrada.rutaMaster);
  const sonoridad = await verificadorFFmpeg.medirSonoridad(entrada.rutaMaster);
  const negros = await bloquesNegros(entrada.rutaMaster, sonda.fps, entrada.fundidosDeclarados ?? []);
  const zonaSegura = zonaSeguraPara(sonda.ancho, sonda.alto);
  const rotulos: Medidas['rotulos'] = [];
  const saltosDeTexto: Medidas['saltosDeTexto'] = [];
  const detalleRotulos: DetalleRotulo[] = [];
  for (const r of entrada.rotulos) {
    const m = await medirRotulo(r, entrada, sonda.fps);
    detalleRotulos.push(m.detalle);
    saltosDeTexto.push(...m.saltos);
    rotulos.push({ id: r.id, caja: m.caja, zonaSegura });
  }
  return {
    medidas: {
      ancho: sonda.ancho, alto: sonda.alto, fps: sonda.fps, duracionS: sonda.duracionSegundos,
      videoCodec: sonda.codecVideo, audioCodec: sonda.codecAudio ?? '',
      lufs: sonoridad.integradoLufs ?? -70, dbtp: sonoridad.picoDbtp ?? -70,
      bloquesNegros: negros, rotulos, saltosDeTexto,
    },
    detalleRotulos,
  };
}
