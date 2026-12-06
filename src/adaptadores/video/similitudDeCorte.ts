import type { EvidenciaComparada } from '../../dominio/reel/evidenciaComparada.js';
import type { VideoReducido } from './metricasComparadas.js';

type Geometria = { escala: number; x: number; y: number; espejo: boolean };
type Muestra = { frame: number; candidatos: number[] };
type Registro = { geometria: Geometria; puntuacion: number };

const IDENTIDAD: Geometria = { escala: 1, x: 0, y: 0, espejo: false };
const DESPLAZAMIENTOS = [-0.08, -0.04, 0, 0.04, 0.08];
const ANCLAJES = [-0.5, -0.25, 0, 0.25, 0.5];
const encuadres = (escala: number, desplazamientos: number[]) =>
  desplazamientos.flatMap(x => desplazamientos.flatMap(y => [false, true].map(espejo => ({ escala, x, y, espejo }))));
// En un recorte, los márgenes disponibles dependen de la escala. Se exploran anclajes dentro
// de ese rango, además de las traslaciones en el lienzo que pueden dejar bordes visibles.
const GEOMETRIAS = [
  ...Array.from({ length: 10 }, (_, i) => (90 + i) / 100).flatMap(escala =>
    encuadres(escala, ANCLAJES.map(a => a * (1 - escala)))),
  ...[0.90, 0.94, 0.98, 1, 1.02, 1.06].flatMap(escala => encuadres(escala, DESPLAZAMIENTOS)),
];

/** Rejilla interior bilineal. Deja margen para comparar el área común aunque haya bordes añadidos o recortados. */
function muestreador(v: VideoReducido, g: Geometria, columnas: number, filas: number) {
  function eje(n: number, longitud: number, desfase: number, invertir: boolean) {
    return Array.from({ length: n }, (_, i) => {
      const relativo = ((i + 0.5) / n - 0.5) * 0.78;
      const p = (0.5 + desfase + g.escala * (invertir ? -relativo : relativo)) * longitud - 0.5;
      const ajustado = Math.max(0, Math.min(longitud - 1.001, p));
      const base = Math.floor(ajustado);
      return { base, resto: ajustado - base };
    });
  }
  const xs = eje(columnas, v.w, g.x, g.espejo);
  const ys = eje(filas, v.h, g.y, false);
  const n = columnas * filas;
  return (frame: number): Float32Array | undefined => {
    const valores = new Float32Array(n);
    const inicio = frame * v.w * v.h;
    let suma = 0;
    let cuadrados = 0;
    let i = 0;
    for (const { base: y, resto: fy } of ys) for (const { base: x, resto: fx } of xs) {
      const p = inicio + y * v.w + x;
      const a = v.gris[p]! * (1 - fx) + v.gris[p + 1]! * fx;
      const b = v.gris[p + v.w]! * (1 - fx) + v.gris[p + v.w + 1]! * fx;
      const luma = a * (1 - fy) + b * fy;
      valores[i++] = luma;
      suma += luma;
      cuadrados += luma * luma;
    }
    const media = suma / n;
    const desviacion = Math.sqrt(cuadrados / n - media * media);
    if (!(desviacion >= 6)) return;
    for (let k = 0; k < n; k++) valores[k] = (valores[k]! - media) / desviacion;
    return valores;
  };
}

function correlacion(a: Float32Array, b: Float32Array): number {
  let suma = 0;
  for (let i = 0; i < a.length; i++) suma += a[i]! * b[i]!;
  return suma / a.length;
}

function coincidePlano(a: Float32Array, b: Float32Array): boolean {
  const maxError = a.length * 0.08;
  let error = 0;
  let distintos = 0;
  for (let i = 0; i < a.length; i++) {
    const diferencia = Math.abs(a[i]! - b[i]!);
    error += diferencia ** 2;
    if (diferencia > 0.5) distintos++;
    if (error > maxError || distintos > a.length * 0.1) return false;
  }
  return true;
}

function alrededor(frame: number, radio: number, total: number): number[] {
  const inicio = Math.max(0, frame - radio);
  const fin = Math.min(total - 1, frame + radio);
  return Array.from({ length: Math.max(0, fin - inicio + 1) }, (_, i) => inicio + i);
}

function registrar(
  referencia: VideoReducido, muestras: Muestra[], g: Geometria,
  huellas: Map<number, Float32Array | undefined>, columnas: number, filas: number,
): Registro {
  const describir = muestreador(referencia, g, columnas, filas);
  let puntuacion = 0;
  for (const { frame, candidatos } of muestras) {
    const a = describir(frame);
    let mejor = 0;
    if (a) for (const f of candidatos) {
      const b = huellas.get(f);
      if (!b) continue;
      mejor = Math.max(mejor, correlacion(a, b));
    }
    puntuacion += mejor;
  }
  return { geometria: g, puntuacion };
}

function vecinas(g: Geometria, paso: number): Geometria[] {
  const cambios = [-paso, 0, paso];
  return cambios.flatMap(ds => cambios.flatMap(dx => cambios.map(dy =>
    ({ escala: g.escala + ds, x: g.x + dx, y: g.y + dy, espejo: g.espejo })))).filter(c =>
    c.escala >= 0.89 && c.escala <= 1.09 && Math.abs(c.x) <= 0.09 && Math.abs(c.y) <= 0.09);
}

function coincidenciasEnOrden(
  muestras: Muestra[], referencia: VideoReducido, master: VideoReducido, margen: number, tolerancia: number,
): number {
  const pasos = Math.ceil(margen / 0.06);
  const desfases = Array.from({ length: 2 * pasos + 1 }, (_, i) => (i - pasos) * margen / pasos * master.fps);
  let maximo = 0;
  for (const comienzo of desfases) for (const final of desfases) {
    let anterior = -1;
    let total = 0;
    const escala = (master.n + final - comienzo) / referencia.n;
    if (escala <= 0) continue;
    for (const { frame, candidatos } of muestras) {
      const esperado = comienzo + escala * frame;
      const siguiente = candidatos.find(f => f > anterior && Math.abs(f - esperado) <= tolerancia);
      if (siguiente === undefined) continue;
      anterior = siguiente;
      total++;
    }
    maximo = Math.max(maximo, total);
  }
  return maximo;
}

/** Registra encuadre y tiempo antes de contar coincidencias. Todo el corte comparte geometría y ajuste temporal. */
export function medirSimilitudDeCorte(
  referencia: VideoReducido, master: VideoReducido, tramos: readonly { tIn: number; tOut: number }[],
): NonNullable<EvidenciaComparada['similitudVisual']> {
  const duracionRef = referencia.n / referencia.fps;
  const duracionMaster = master.n / master.fps;
  const duracionComparable = Math.min(duracionRef, duracionMaster) >= 0.8 * Math.max(duracionRef, duracionMaster);
  if (!referencia.n || !master.n || Math.min(referencia.w, referencia.h, master.w, master.h) < 2) {
    return { muestras: 0, coincidentes: 0, duracionComparable };
  }
  const margen = Math.min(duracionMaster * 0.20, 0.66 * Math.max(1, duracionMaster / duracionRef));
  const borde = Math.min(0.52, duracionRef * 0.05);
  const tolerancia = Math.max(1, Math.ceil(master.fps * 0.045));
  const fotogramas = [...new Set(tramos.flatMap(t => [0.1, 0.3, 0.5, 0.7, 0.9].map(p =>
    Math.floor((t.tIn + p * (t.tOut - t.tIn)) * referencia.fps))))].sort((a, b) => a - b);
  const describir = muestreador(referencia, IDENTIDAD, 24, 42);
  const muestras = fotogramas.filter(f => f / referencia.fps >= borde && f / referencia.fps <= duracionRef - borde
    && f >= 0 && f < referencia.n && describir(f)).map(frame => ({
    frame,
    candidatos: alrededor(Math.round(frame / referencia.n * master.n), Math.ceil(margen * master.fps) + tolerancia, master.n),
  }));
  const base = { muestras: muestras.length, coincidentes: 0, duracionComparable };
  if (muestras.length < 3) return base;

  const candidatos = [...new Set(muestras.flatMap(m => m.candidatos))];
  function firmaMaster(columnas: number, filas: number) {
    const leer = muestreador(master, IDENTIDAD, columnas, filas);
    return new Map(candidatos.map(f => [f, leer(f)]));
  }
  const fina = firmaMaster(24, 42);
  const medir = (g: Geometria): number => {
    const leer = muestreador(referencia, g, 24, 42);
    const parejas = muestras.map(({ frame, candidatos: cerca }) => {
      const a = leer(frame);
      return { frame, candidatos: a ? cerca.filter(f => {
        const b = fina.get(f);
        return b !== undefined && coincidePlano(a, b);
      }) : [] };
    });
    return coincidenciasEnOrden(parejas, referencia, master, margen, tolerancia);
  };
  let coincidentes = Math.max(medir(IDENTIDAD), medir({ ...IDENTIDAD, espejo: true }));
  if (coincidentes === muestras.length) return { ...base, coincidentes };

  const gruesa = firmaMaster(9, 16);
  const tanteos = muestras.map(m => ({ ...m, candidatos: m.candidatos.filter((_, i) => i % 2 === 0) }));
  const mejores = GEOMETRIAS.map(g => registrar(referencia, tanteos, g, gruesa, 9, 16))
    .sort((a, b) => b.puntuacion - a.puntuacion).slice(0, 3);
  for (const { geometria } of mejores) coincidentes = Math.max(coincidentes, medir(geometria));
  if (coincidentes === muestras.length) return { ...base, coincidentes };

  const media = firmaMaster(12, 20);
  for (let registro of mejores) {
    for (const paso of [0.02, 0.01, 0.005, 0.0025]) {
      // La mejor imagen con una geometría provisional puede pertenecer a otro instante.
      // Se deja abierta la búsqueda temporal al afinar el encuadre.
      registro = vecinas(registro.geometria, paso).map(g => registrar(referencia, muestras, g, media, 12, 20))
        .reduce((a, b) => a.puntuacion >= b.puntuacion ? a : b);
    }
    coincidentes = Math.max(coincidentes, medir(registro.geometria));
    if (coincidentes === muestras.length) break;
  }
  return { ...base, coincidentes };
}
