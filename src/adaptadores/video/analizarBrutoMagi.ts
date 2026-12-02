/**
 * Herramienta determinista tipo C sobre un bruto Magi descargado (FFmpeg + Sharp, sin shell):
 * muestrea el clip cada 0,5 s, separa el sujeto con un mate por diferencia frente al fondo vacío
 * (la mediana por píxel de las muestras, o una placa limpia si se aporta) y decide la dirección de salida
 * con la regla del dominio. Deja a resolución completa los fotogramas de inicio, contacto y salida
 * para la comprobación visual (RevisorVisual).
 */
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type { ShotContract } from '../../dominio/reel/contratos/plano.js';
import { decidirDireccionMagi, tiemposMagi, type DecisionDeDireccion, type MuestraDeMate } from '../../dominio/reel/movimientoMagi.js';
import { ejecutarFFmpeg, sondearVideo } from './procesosVideo.js';

export const PASO_MUESTREO_S = 0.5;
const ANCHO_ANALISIS = 320;
const UMBRAL_DIFERENCIA = 40;

export interface EntradaAnalisisBruto {
  archivo: string;
  /** Carpeta nueva donde quedan inicio.png, contacto.png y salida.png. */
  carpetaFotogramas: string;
  contrato: ShotContract;
  /** Duración pedida a Magi; el plazo de salida se escala con ella. Por defecto, la del archivo. */
  duracionSegundos?: number;
  /** Placa limpia opcional (fondo sin sujeto) del mismo encuadre. */
  fondoVacio?: string;
  /** Intervalo útil del bruto compartido, en segundos y con final excluido. */
  ventana?: { inicio: number; fin: number };
}

export interface AnalisisBruto {
  direccion: DecisionDeDireccion;
  fotogramas: { inicio: string; contacto: string; salida: string };
  muestras: MuestraDeMate[];
}

async function extraer(archivo: string, t: number, fps: number, destino: string): Promise<void> {
  // Un cuarto de fotograma antes del instante: FFmpeg entrega el primer fotograma con pts ≥ t.
  const inicio = Math.max(0, t - 0.25 / fps).toFixed(4);
  await ejecutarFFmpeg(archivo, ['-frames:v', '1', '-an', destino], { antesEntrada: ['-ss', inicio] });
}

async function gris(ruta: string, ancho: number, alto: number): Promise<Uint8Array> {
  return sharp(ruta).resize(ancho, alto, { fit: 'fill' }).greyscale().raw().toBuffer();
}

function mediana(capas: readonly Uint8Array[], n: number): Uint8Array {
  const fondo = new Uint8Array(n);
  const valores = new Uint8Array(capas.length);
  for (let p = 0; p < n; p++) {
    for (let i = 0; i < capas.length; i++) valores[i] = capas[i]![p]!;
    valores.sort();
    fondo[p] = valores[valores.length >> 1]!;
  }
  return fondo;
}

function mate(t: number, capa: Uint8Array, fondo: Uint8Array, ancho: number): MuestraDeMate {
  let area = 0, sx = 0, sy = 0, minX = Infinity, maxX = -1, minY = Infinity, maxY = -1;
  for (let p = 0; p < capa.length; p++) {
    if (Math.abs(capa[p]! - fondo[p]!) <= UMBRAL_DIFERENCIA) continue;
    const x = p % ancho, y = (p - x) / ancho;
    area++; sx += x; sy += y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return area ? { t, area, caja: { minX, maxX, minY, maxY }, centro: { x: sx / area, y: sy / area } } : { t, area };
}

export async function analizarBrutoMagi(entrada: EntradaAnalisisBruto): Promise<AnalisisBruto> {
  const sondeo = await sondearVideo(entrada.archivo);
  const fps = sondeo.metadata.fps ?? 25;
  const inicio = entrada.ventana?.inicio ?? 0;
  const fin = Math.min(entrada.ventana?.fin ?? sondeo.duracionVideo, sondeo.duracionVideo);
  if (fin <= inicio) throw new Error('El intervalo de análisis queda fuera del bruto Magi.');
  const ultimo = Math.max(0, fin - inicio - 1 / fps);
  const { contacto, salida } = tiemposMagi(entrada.contrato, entrada.duracionSegundos ?? sondeo.duracionVideo);
  const enClip = (t: number) => Number(Math.min(t, ultimo).toFixed(4));
  const instantes = new Set<number>();
  for (let t = 0; t <= ultimo + 1e-6; t += PASO_MUESTREO_S) instantes.add(enClip(t));
  const clave = { inicio: 0, contacto: enClip(contacto), salida: enClip(salida) };
  for (const t of Object.values(clave)) instantes.add(t);
  const orden = [...instantes].sort((a, b) => a - b);

  const ancho = Math.min(ANCHO_ANALISIS, sondeo.metadata.ancho);
  const alto = Math.max(1, Math.round(sondeo.metadata.alto * ancho / sondeo.metadata.ancho));
  const temporal = await mkdtemp(join(entrada.carpetaFotogramas, '.muestras-'));
  try {
    const rutas = new Map<number, string>();
    for (const [i, t] of orden.entries()) {
      const ruta = join(temporal, `muestra-${String(i).padStart(3, '0')}.png`);
      await extraer(sondeo.archivo, inicio + t, fps, ruta);
      rutas.set(t, ruta);
    }
    const capas = await Promise.all(orden.map(t => gris(rutas.get(t)!, ancho, alto)));
    const fondo = entrada.fondoVacio ? await gris(entrada.fondoVacio, ancho, alto) : mediana(capas, ancho * alto);
    const muestras = orden.map((t, i) => mate(t, capas[i]!, fondo, ancho));
    const direccion = decidirDireccionMagi(entrada.contrato, muestras, { ancho, alto }, salida);
    const fotogramas = { inicio: '', contacto: '', salida: '' };
    for (const nombre of ['inicio', 'contacto', 'salida'] as const) {
      const destino = join(entrada.carpetaFotogramas, `${nombre}.png`);
      // Varios nombres pueden caer en el mismo instante: cada uno recibe su propia copia.
      await copyFile(rutas.get(clave[nombre])!, destino);
      fotogramas[nombre] = destino;
    }
    return { direccion, fotogramas, muestras };
  } finally {
    await rm(temporal, { recursive: true, force: true });
  }
}
