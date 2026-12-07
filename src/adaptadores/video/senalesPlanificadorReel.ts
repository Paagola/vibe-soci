import { mkdtemp, open, rm, type FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ejecutarFFmpeg, sondearVideo } from './procesosVideo.js';

type Tramo = { id: string; tIn: number; tOut: number };
type Ventana = { inicio: number; fin: number; tipo: 'fundido' | 'negro' | 'congelado' };
type Movimiento = 'estatica' | 'desplazamiento' | 'zoom_in' | 'zoom_out' | 'incierto';
type Camara = { tramoId: string; movimiento: Movimiento; metodo: string };

const FPS = 8;
const LADO = 96;
const BYTES = LADO * LADO;
const MAX_PASOS_FUNDIDO = 12;
const POSICIONES = [18, 38, 58, 78];
const METODO = 'correspondencia de parches y consenso espacial y temporal';
const NUMERO = '(-?\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?)';

function ventanasFFmpeg(stderr: string, duracion: number): Ventana[] {
  const negros = [...stderr.matchAll(new RegExp(`black_start:${NUMERO} black_end:${NUMERO}`, 'gi'))]
    .map(([, inicio, fin]): Ventana => ({ inicio: Number(inicio), fin: Number(fin), tipo: 'negro' }));
  const congelados: Ventana[] = [];
  let desde: number | undefined;
  for (const [, marca, tiempo] of stderr.matchAll(new RegExp(`lavfi\\.freezedetect\\.freeze_(start|end):\\s*${NUMERO}`, 'gi'))) {
    if (marca === 'start') {
      desde = Number(tiempo);
    } else if (desde !== undefined) {
      congelados.push({ inicio: desde, fin: Number(tiempo), tipo: 'congelado' });
      desde = undefined;
    }
  }
  if (desde !== undefined) congelados.push({ inicio: desde, fin: duracion, tipo: 'congelado' });
  return [...negros, ...congelados];
}

async function leerFotograma(archivo: FileHandle, indice: number): Promise<Buffer> {
  const cuadro = Buffer.allocUnsafe(BYTES);
  let leidos = 0;
  while (leidos < BYTES) {
    const { bytesRead } = await archivo.read(cuadro, leidos, BYTES - leidos, indice * BYTES + leidos);
    if (!bytesRead) throw new Error('FFmpeg produjo un fotograma incompleto');
    leidos += bytesRead;
  }
  return cuadro;
}

const rejilla = Array.from({ length: 16 * 16 }, (_, i) => (3 + 6 * Math.floor(i / 16)) * LADO + 3 + 6 * (i % 16));

/** Un fundido conserva una mezcla aproximadamente lineal de dos imágenes y progresa sin saltos. */
function esFundido(muestras: Buffer[], pasos: number): boolean {
  const primero = muestras.length - 1 - pasos;
  const inicio = muestras[primero]!;
  const fin = muestras.at(-1)!;
  const distancia = rejilla.reduce((suma, p) => suma + (fin[p]! - inicio[p]!) ** 2, 0);
  if (distancia < rejilla.length * 18 ** 2) return false;

  let anterior = 0;
  for (let paso = 1; paso < pasos; paso++) {
    const cuadro = muestras[primero + paso]!;
    const mezcla = rejilla.reduce((suma, p) => suma + (cuadro[p]! - inicio[p]!) * (fin[p]! - inicio[p]!), 0) / distancia;
    if (mezcla < 0.1 || mezcla > 0.9 || mezcla < anterior - 0.035 || mezcla - anterior > 0.48) return false;
    const residuo = rejilla.reduce((suma, p) => suma + (cuadro[p]! - inicio[p]! - mezcla * (fin[p]! - inicio[p]!)) ** 2, 0);
    if (residuo > distancia * 0.012) return false;
    anterior = mezcla;
  }
  return anterior >= 0.52;
}

async function medirFundidos(archivo: FileHandle, cuadros: number): Promise<Ventana[]> {
  const muestras: Buffer[] = [];
  const ventanas: Ventana[] = [];
  for (let i = 0; i < cuadros; i++) {
    muestras.push(await leerFotograma(archivo, i));
    if (muestras.length > MAX_PASOS_FUNDIDO + 1) muestras.shift();
    for (let pasos = muestras.length - 1; pasos >= 3; pasos--) {
      if (!esFundido(muestras, pasos)) continue;
      const inicio = (i - pasos) / FPS;
      const fin = i / FPS;
      const anterior = ventanas.at(-1);
      if (anterior && inicio < anterior.fin) {
        anterior.inicio = Math.min(anterior.inicio, inicio);
        anterior.fin = fin;
      } else {
        ventanas.push({ inicio, fin, tipo: 'fundido' });
      }
      break;
    }
  }
  return ventanas;
}

type Coincidencia = { x: number; y: number; dx: number; dy: number };
const EJE_PARCHE = [-4, -2, 0, 2, 4];
const DESPLAZAMIENTOS_PARCHE = EJE_PARCHE.flatMap(y => EJE_PARCHE.map(x => y * LADO + x));

function buscarParche(a: Buffer, b: Buffer, x: number, y: number): Coincidencia | undefined {
  const centro = y * LADO + x;
  const intensidades = DESPLAZAMIENTOS_PARCHE.map(i => a[centro + i]!);
  const media = intensidades.reduce((suma, v) => suma + v, 0) / intensidades.length;
  if (intensidades.every(v => Math.abs(v - media) < 12)) return undefined;

  const candidatos: { dx: number; dy: number; error: number }[] = [];
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const destino = centro + dy * LADO + dx;
      let error = 0;
      for (let j = 0; j < intensidades.length; j++) {
        error += Math.abs(b[destino + DESPLAZAMIENTOS_PARCHE[j]!]! - intensidades[j]!);
      }
      candidatos.push({ dx, dy, error: error / intensidades.length });
    }
  }
  const mejor = candidatos.reduce((a, b) => a.error < b.error ? a : b);
  const ambiguo = candidatos.some(c => Math.max(Math.abs(c.dx - mejor.dx), Math.abs(c.dy - mejor.dy)) > 1
    && c.error <= mejor.error + 2);
  if (mejor.error > 14 || ambiguo || Math.max(Math.abs(mejor.dx), Math.abs(mejor.dy)) === 8) return undefined;
  return { x, y, dx: mejor.dx, dy: mejor.dy };
}

function mediana(valores: number[]): number {
  const orden = valores.sort((a, b) => a - b);
  return (orden[Math.floor((orden.length - 1) / 2)]! + orden[Math.floor(orden.length / 2)]!) / 2;
}

function hayConsenso(coincidencias: Coincidencia[], total: number): boolean {
  const cuadrantes = new Set(coincidencias.map(({ x, y }) => (x > LADO / 2 ? 1 : 0) + (y > LADO / 2 ? 2 : 0)));
  return coincidencias.length >= Math.max(6, Math.ceil(total * 0.65)) && cuadrantes.size === 4;
}

type Medida = { movimiento: Exclude<Movimiento, 'incierto'>; dx: number; dy: number };

function medirPar(a: Buffer, b: Buffer): Medida | undefined {
  const puntos = POSICIONES.flatMap(y => POSICIONES.map(x => buscarParche(a, b, x, y)))
    .filter((p): p is Coincidencia => p !== undefined);
  const quietos = puntos.filter(({ dx, dy }) => Math.hypot(dx, dy) <= 1);
  if (hayConsenso(quietos, puntos.length)) return { movimiento: 'estatica', dx: 0, dy: 0 };
  if (!hayConsenso(puntos, puntos.length)) return undefined;

  // Un zoom isotrópico genera una pendiente común en los dos ejes, aunque su centro se desplace.
  const pendientesX: number[] = [];
  const pendientesY: number[] = [];
  for (const p of puntos) {
    for (const q of puntos) {
      if (q.x - p.x >= 40) pendientesX.push((q.dx - p.dx) / (q.x - p.x));
      if (q.y - p.y >= 40) pendientesY.push((q.dy - p.dy) / (q.y - p.y));
    }
  }
  if (!pendientesX.length || !pendientesY.length) return undefined;
  const escalaX = mediana(pendientesX);
  const escalaY = mediana(pendientesY);
  if (Math.abs(escalaX - escalaY) > 0.045) return undefined;
  const escala = (escalaX + escalaY) / 2;
  const dx = mediana(puntos.map(p => p.dx - escala * (p.x - LADO / 2)));
  const dy = mediana(puntos.map(p => p.dy - escala * (p.y - LADO / 2)));
  const coherentes = puntos.filter(p => Math.hypot(
    p.dx - dx - escala * (p.x - LADO / 2),
    p.dy - dy - escala * (p.y - LADO / 2),
  ) <= 1.65);
  if (!hayConsenso(coherentes, puntos.length)) return undefined;

  if (Math.abs(escala) >= 0.025) return { movimiento: escala > 0 ? 'zoom_in' : 'zoom_out', dx, dy };
  if (Math.hypot(dx, dy) >= 1.75) return { movimiento: 'desplazamiento', dx, dy };
  return undefined;
}

async function medirCamara(archivo: FileHandle, cuadros: number, tramo: Tramo, ventanas: Ventana[]): Promise<Camara> {
  const inicio = Math.max(0, Math.ceil(tramo.tIn * FPS));
  const fin = Math.min(cuadros - 1, Math.ceil(tramo.tOut * FPS) - 1);
  const salto = Math.min(5, Math.floor((fin - inicio) / 2));
  const votos: Medida[] = [];
  if (salto >= 2) {
    const ultimo = fin - salto;
    for (const i of new Set([inicio, Math.round((inicio + ultimo) / 2), ultimo])) {
      const j = i + salto;
      if (ventanas.some(v => v.tipo !== 'congelado' && v.inicio < j / FPS && v.fin > i / FPS)) continue;
      const primero = await leerFotograma(archivo, i);
      const segundo = await leerFotograma(archivo, j);
      const directa = medirPar(primero, segundo);
      if (directa) {
        votos.push(directa);
        continue;
      }
      const inversa = medirPar(segundo, primero);
      if (inversa) {
        const { movimiento, dx, dy } = inversa;
        const tipo = movimiento === 'zoom_in' ? 'zoom_out' : movimiento === 'zoom_out' ? 'zoom_in' : movimiento;
        votos.push({ movimiento: tipo, dx: -dx, dy: -dy });
      }
    }
  }
  const consenso = votos.find(a => votos.filter(b => a.movimiento === b.movimiento
    && (a.movimiento !== 'desplazamiento' || a.dx * b.dx + a.dy * b.dy > 0)).length >= 2);
  return { tramoId: tramo.id, movimiento: consenso?.movimiento ?? 'incierto', metodo: METODO };
}

export async function medirSenalesPlanificadorReel(
  rutaVideo: string, tramos: readonly Tramo[],
): Promise<{ ventanas: Ventana[]; camara: Camara[] }> {
  const { archivo, indiceVideo, inicioVideo, duracionVideo } = await sondearVideo(rutaVideo);
  const carpeta = await mkdtemp(join(tmpdir(), 'planificador-video-'));
  const muestras = join(carpeta, 'muestras.gray');
  try {
    const { stderr } = await ejecutarFFmpeg(archivo, [
      '-loglevel', 'info', '-filter_complex_threads', '1',
      '-filter_complex', `[0:${indiceVideo}]setpts=PTS-STARTPTS,split[det][mu];`
        + '[det]blackdetect=d=0.25:pix_th=0.10:pic_th=0.98,freezedetect=n=-50dB:d=0.35[detected];'
        + `[mu]fps=${FPS}:start_time=0,scale=${LADO}:${LADO}:flags=area,format=gray[sampled]`,
      '-map', '[detected]', '-f', 'null', '-',
      '-map', '[sampled]', '-c:v', 'rawvideo', '-threads:v', '1', '-f', 'rawvideo', muestras,
    ]);
    const fotogramas = await open(muestras, 'r');
    try {
      const cuadros = Math.floor((await fotogramas.stat()).size / BYTES);
      const ventanas = [...ventanasFFmpeg(stderr, duracionVideo), ...await medirFundidos(fotogramas, cuadros)]
        .map(v => ({ ...v, inicio: Math.max(0, v.inicio), fin: Math.min(duracionVideo, v.fin) }))
        .filter(v => v.fin > v.inicio)
        .sort((a, b) => a.inicio - b.inicio || a.fin - b.fin);
      const camara: Camara[] = [];
      for (const tramo of tramos) {
        camara.push(await medirCamara(fotogramas, cuadros, {
          ...tramo, tIn: tramo.tIn - inicioVideo, tOut: tramo.tOut - inicioVideo,
        }, ventanas));
      }
      return { ventanas: ventanas.map(v => ({ ...v, inicio: v.inicio + inicioVideo, fin: v.fin + inicioVideo })), camara };
    } finally {
      await fotogramas.close();
    }
  } finally {
    await rm(carpeta, { recursive: true, force: true });
  }
}
