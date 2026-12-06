/**
 * Evidencia comparada determinista referencia ↔ máster (Fase 8, tarea 5): movimiento del sujeto, vídeo real frente a imagen
 * fija animada, luz y paleta por tramo y banda, tipografía medida y orden de capas rótulo/sujeto. Produce `EvidenciaComparada`.
 *
 * Movimiento, vídeo real y luz se miden a resolución reducida (ANCHO_ANALISIS px de ancho) sobre una sola decodificación por
 * vídeo; tipografía y capas, a resolución nativa en la región del rótulo con la máscara de color de `medicionesMaster`.
 * Sin shell: FFmpeg por `fotogramasCrudos` (argumentos en array) y `sondearVideo`.
 */
import { fileURLToPath } from 'node:url';
import type { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import type { TextoMedido } from '../../dominio/reel/contratos/tipografia.js';
import { paletaDominante } from '../../dominio/diseno/color.js';
import {
  compararLuz, ERROR_TIPOGRAFICO_MAX_PCT, esEquivalente, EvidenciaComparada, type EvidenciaDeCapas, type EvidenciaDeRotulo,
  type EvidenciaDeTramo, type MedidaDeBanda, puntuarMovimiento, puntuarTrayectoria, rejillaEsperada,
} from '../../dominio/reel/evidenciaComparada.js';
import { MotorTexto } from '../compositor/MotorTexto.js';
import { CatalogoTipografico } from '../compositor/tipografias.js';
import { fotogramasCrudos } from './ffmpegMontaje.js';
import { mascaraDeColor } from './medicionesMaster.js';
import { muestrearFotogramas } from './seleccionFotogramas.js';
import { sondearVideo } from './procesosVideo.js';

/** Ancho de análisis: a 180 px un reel de 12 s ocupa ~60 MB en RGB y cada medida tarda segundos. */
export const ANCHO_ANALISIS = 180;
/** Fotogramas entre los dos de cada par comparado (≈ 0,07–0,08 s a 25–30 fps). */
const PASO = 2;
/** Banda «en negro»: luminancia media < 10 (fundido final de la referencia). */
const NEGRO = 10;

// --- Movimiento ---
/**
 * Un píxel «se mueve» si su gris cambia más de 20 niveles (de 255) entre los dos fotogramas del par: en el plano más quieto de
 * la referencia (servicio, banda central) solo lo supera el 0,0–0,2 % de la banda, así que la compresión no cuenta como movimiento.
 */
const UMBRAL_DIFERENCIA = 20;
/**
 * Par «activo» (hay sujeto en movimiento): ≥ 0,5 % de la banda cambia. Procedencia: los planos quietos de la referencia
 * (servicio, banda central) miden 0,0–0,2 %; los arrastres, 2–9 %.
 */
const ENERGIA_ACTIVA = 0.005;
/** Por debajo de este desplazamiento neto (fracción del ancho) no hay dirección: zoom o gesto en el sitio dejan el centroide quieto. */
const DESPLAZAMIENTO_MINIMO = 0.15;
/** Último movimiento del sujeto: ≥ 5 % de la energía del pico y por encima del ruido de compresión (0,1 % de la banda). */
const ENERGIA_RESTO = 0.001;
const RESTO_RELATIVO = 0.05;
/** Último 15 % del tramo: si el sujeto ha salido, ahí la energía media no pasa del ruido (0,2 %, plano quieto de la referencia). */
const COLA_SALIDA = 0.15;
const ENERGIA_COLA = 0.002;
/** Tolerancia (niveles de gris, fotogramas suavizados) para dar un píxel por explicado por la traslación del sujeto. */
const TOLERANCIA_RIGIDEZ = 8;
/** Pares activos muestreados para la rigidez (mediana). */
const PARES_RIGIDEZ = 15;
const DESFASE_DUPLICADO = 3;
const MIN_PARES_DUPLICADO = 10;
const RECORRIDO_DUPLICADO = 0.25;
/**
 * Distancia relativa por debajo de la cual dos bandas comparten sujeto. Procedencia (solo referencia y sintéticos): el mismo clip
 * en dos bandas mide 0 y un movimiento propio desfasado 0,8 s, 0,127; en la referencia, donde cada banda tiene su clip pero la
 * coreografía es parecida (superior e inferior arrastran a la izquierda a la vez), la pareja más cercana mide 0,071. Umbral =
 * punto medio entre el duplicado sintético y esa pareja: 0,035.
 */
export const UMBRAL_DUPLICADO = 0.035;
/** Retroceso mínimo del centroide (fracción del ancho) para dar por terminado un trazo; por debajo es temblor. */
const GIRO_MINIMO = 0.08;
/** El sujeto «sale de cuadro» si el centroide de su último movimiento queda a ≤ 8 % del borde hacia el que va (solo asoma una parte). */
const BORDE = 0.08;

// --- Vídeo real ---
/** Nivel de gris que debe seguir cambiando tras compensar el movimiento global para contar como movimiento local. */
const NIVEL_RESIDUO = 10;
/** Pares muestreados por tramo y banda para el residuo, repartidos por todo el tramo. */
const PARES_RESIDUO = 15;
/**
 * Umbral de `residuoLocal` (% de píxeles con movimiento local, segundo mayor de 15 pares) para `esVideoReal`. Procedencia,
 * solo con la referencia y sintéticos (fixture `cocteles-evidencia.json`, informe de la tarea 5): los tramos de la referencia
 * con gesto visible (arrastre y elaboración, 6 bandas) miden 4,6–11,7 %; su servicio, casi quieto, 0,1–1,2 %; una imagen fija
 * con zoompan de `testsrc2` (test sintético, bordes duros) 1,3 %; ruido con movimiento, 8,8 %. El umbral se pone en el hueco de
 * la referencia, 2,5 % (≈ media geométrica de 1,2 y 4,6). Ningún tramo del v2 ni del v3 cae entre 1,5 y 9 %, así que el resultado no depende de dónde caiga dentro del hueco.
 * Límite: un plano real casi quieto (servicio de la referencia) no se distingue de una imagen fija; la regla de techo solo
 * actúa donde la referencia sí mide vídeo real.
 */
export const UMBRAL_VIDEO_REAL = 2.5;
const ESCALAS = [0.97, 0.98, 0.99, 1, 1.01, 1.02, 1.03];

// --- Rótulos ---
const PASO_ROTULO = 2;
/** Un fotograma «completo» para la plantilla del rótulo tiene ≥ 85 % de la tinta del percentil 90 (rótulo ya revelado y sin tapar). */
const FRACCION_COMPLETO = 0.85;
/** Píxel de la plantilla: tinta en ≥ 60 % de los fotogramas completos (un brillo del fondo no persiste). */
const PERSISTENCIA = 0.6;
/**
 * Algo cruza la caja del rótulo si ≥ 8 % de sus píxeles que no son tinta cambian más de 25 niveles entre muestras. Criterio: una
 * copa o una mano que pasa por la caja cambia buena parte de ella; un fondo quieto con compresión no (en los tramos quietos de la
 * referencia no se cuenta ningún cruce).
 */
const CRUCE_NIVEL = 25;
const CRUCE_FRACCION = 0.08;
/** Texto «entero» mientras el sujeto cruza: ≥ 95 % de la tinta de la plantilla visible (brief de la tarea 5). */
const VISIBLE_ENTERO = 0.95;
const MIN_TINTA = 8;
/**
 * Un cruce necesita ≥ 3 muestras (≈ 0,2 s): el paso de una copa o una mano por la caja dura más; un único par con cambio es un
 * corte o una transición (medido: el primer par del detalle del v3, 4,68 s).
 */
const MIN_CRUCES = 3;

export interface VideoReducido {
  ruta: string;
  ancho: number;
  alto: number;
  fps: number;
  /** Fotogramas decodificados. */
  n: number;
  /** Ancho y alto de análisis. */
  w: number;
  h: number;
  rgb: Uint8Array;
  gris: Uint8Array;
}

export interface BandaAMedir { id: string; y: number; alto: number }
export interface TramoAMedir { id: string; tIn: number; tOut: number }

/** Decodifica el vídeo entero a ANCHO_ANALISIS px (RGB y gris Rec. 601). */
export async function reducirVideo(ruta: string, anchoAnalisis = ANCHO_ANALISIS): Promise<VideoReducido> {
  const { metadata } = await sondearVideo(ruta);
  const { ancho, alto, fps } = metadata;
  const w = anchoAnalisis;
  const h = Math.max(2, Math.round((alto * w) / ancho / 2) * 2);
  const datos = await fotogramasCrudos({ ruta }, `scale=${w}:${h}:flags=area`, 'rgb24', ['-fps_mode', 'passthrough']);
  const rgb = new Uint8Array(datos.buffer, datos.byteOffset, datos.length);
  const npx = w * h;
  const n = Math.floor(rgb.length / (npx * 3));
  const gris = new Uint8Array(n * npx);
  for (let i = 0; i < n * npx; i++) gris[i] = Math.round(0.299 * rgb[i * 3]! + 0.587 * rgb[i * 3 + 1]! + 0.114 * rgb[i * 3 + 2]!);
  return { ruta, ancho, alto, fps, n, w, h, rgb, gris };
}

interface Recorte { y0: number; y1: number }
const filas = (v: VideoReducido, banda: BandaAMedir): Recorte => {
  const k = v.w / v.ancho;
  const y0 = Math.max(0, Math.min(v.h - 1, Math.round(banda.y * k)));
  return { y0, y1: Math.max(y0 + 1, Math.min(v.h, Math.round((banda.y + banda.alto) * k))) };
};
/** Fotogramas del tramo: del primero tras el corte al último antes del siguiente. */
export function fotogramasDeTramo(fps: number, n: number, tramo: { tIn: number; tOut: number }): [number, number] {
  const f0 = Math.min(n - 1, Math.ceil(tramo.tIn * fps - 1e-6));
  const f1 = Math.min(n - 1, Math.max(f0, Math.ceil(tramo.tOut * fps - 1e-6) - 1));
  return [f0, f1];
}

function mediaBanda(v: VideoReducido, f: number, r: Recorte): number {
  const base = f * v.w * v.h;
  let s = 0;
  for (let i = base + r.y0 * v.w; i < base + r.y1 * v.w; i++) s += v.gris[i]!;
  return s / ((r.y1 - r.y0) * v.w);
}

/** Mediana móvil de 5 pares (≈ 0,3–0,4 s): un salto aislado del centroide (una parte que aparece o se tapa) no es trayectoria. */
function suavizarTrayectoria(xs: number[]): number[] {
  return xs.map((_, i) => {
    const ventana = xs.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b);
    return ventana[Math.floor(ventana.length / 2)]!;
  });
}

/**
 * Desplazamiento del último trazo de la trayectoria: se parte en tramos monótonos (un giro cuenta si retrocede más de
 * GIRO_MINIMO desde el extremo) y se devuelve el Δx del último con |Δx| ≥ DESPLAZAMIENTO_MINIMO, o el mayor si ninguno llega.
 * El último trazo es la acción que el espectador lee (la mano entra hacia la copa y luego la arrastra: cuenta el arrastre).
 */
function ultimoTrazo(xs: number[]): number {
  if (xs.length < 2) return 0;
  const trazos: number[] = [];
  let inicio = xs[0]!, extremo = xs[0]!, sentido = 0;
  for (const x of xs.slice(1)) {
    if (sentido === 0) {
      if (Math.abs(x - inicio) >= GIRO_MINIMO) { sentido = Math.sign(x - inicio); extremo = x; }
      else if (Math.abs(x - inicio) > Math.abs(extremo - inicio)) extremo = x;
      continue;
    }
    if ((x - extremo) * sentido > 0) extremo = x;
    else if (Math.abs(x - extremo) >= GIRO_MINIMO) { trazos.push(extremo - inicio); inicio = extremo; extremo = x; sentido = -sentido; }
  }
  trazos.push(extremo - inicio);
  const largos = trazos.filter(t => Math.abs(t) >= DESPLAZAMIENTO_MINIMO);
  return largos.at(-1) ?? trazos.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
}

interface ParDeMovimiento { f: number; e: number; cx: number }

/** Energía (fracción de la banda que cambia > UMBRAL_DIFERENCIA) y centroide horizontal de cada par del tramo, sin pares en negro. */
function paresDeMovimiento(v: VideoReducido, [f0, f1]: [number, number], r: Recorte, negro: boolean[]): ParDeMovimiento[] {
  const npx = v.w * v.h;
  const total = (r.y1 - r.y0) * v.w;
  const pares: ParDeMovimiento[] = [];
  for (let f = f0; f + PASO <= f1; f += PASO) {
    if (negro[f - f0] && negro[f + PASO - f0]) continue;
    let nMov = 0, sx = 0;
    for (let y = r.y0; y < r.y1; y++) {
      const a = f * npx + y * v.w, b = (f + PASO) * npx + y * v.w;
      for (let x = 0; x < v.w; x++) {
        if (Math.abs(v.gris[a + x]! - v.gris[b + x]!) > UMBRAL_DIFERENCIA) { nMov++; sx += x; }
      }
    }
    pares.push({ f, e: nMov / total, cx: nMov ? sx / nMov / (v.w - 1) : 0.5 });
  }
  return pares;
}

/**
 * Rigidez del sujeto en un par: de los píxeles que cambian (> UMBRAL_DIFERENCIA), fracción explicada por UNA sola traslación
 * (dx ±10, dy ±6 px a 180 px) del parche: el píxel nuevo es el de antes desplazado (B(x) ≈ A(x−d)) o el sitio que el sujeto ha
 * dejado (A(x) ≈ B(x+d)), con tolerancia TOLERANCIA_RIGIDEZ sobre los fotogramas suavizados 3×3. Un recorte estático movido por
 * fotogramas clave se explica entero; una mano o un líquido que se deforman, o reflejos que cambian, no.
 */
function rigidezDePar(v: VideoReducido, f: number, r: Recorte): number {
  const w = v.w, hb = r.y1 - r.y0, base = (fr: number) => fr * w * v.h + r.y0 * w;
  const A = suavizar(v.gris.subarray(base(f), base(f) + hb * w), w, hb);
  const B = suavizar(v.gris.subarray(base(f + PASO), base(f + PASO) + hb * w), w, hb);
  const crudoA = v.gris.subarray(base(f), base(f) + hb * w), crudoB = v.gris.subarray(base(f + PASO), base(f + PASO) + hb * w);
  const cambian: number[] = [];
  for (let i = 0; i < hb * w; i++) if (Math.abs(crudoA[i]! - crudoB[i]!) > UMBRAL_DIFERENCIA) cambian.push(i);
  if (cambian.length === 0) return 1;
  let mejor = 0;
  for (let dx = -10; dx <= 10; dx++) {
    for (let dy = -6; dy <= 6; dy++) {
      let explicados = 0;
      for (const i of cambian) {
        const x = i % w, y = (i - x) / w;
        const [xa, ya, xb, yb] = [x - dx, y - dy, x + dx, y + dy];
        if ((xa >= 0 && xa < w && ya >= 0 && ya < hb && Math.abs(B[i]! - A[ya * w + xa]!) <= TOLERANCIA_RIGIDEZ)
          || (xb >= 0 && xb < w && yb >= 0 && yb < hb && Math.abs(A[i]! - B[yb * w + xb]!) <= TOLERANCIA_RIGIDEZ)) explicados++;
      }
      if (explicados > mejor) mejor = explicados;
    }
  }
  return mejor / cambian.length;
}

/**
 * Energía de movimiento por diferencia entre fotogramas (paso PASO) y trayectoria horizontal de su centroide (pares activos,
 * suavizada). `desplazamientoRel` es el Δx del último trazo de esa trayectoria (ver `ultimoTrazo`). `duplicado`/`duplicadoDe`
 * comparan bandas entre sí y los rellena `duplicadosDeTramo`.
 */
function medirMovimiento(v: VideoReducido, rango: [number, number], r: Recorte, negro: boolean[]): MedidaDeBanda['movimiento'] {
  const todos = paresDeMovimiento(v, rango, r, negro);
  const pares = todos.filter(p => p.e >= ENERGIA_ACTIVA);
  const energiaMedia = todos.length ? todos.reduce((s, p) => s + p.e, 0) / todos.length : 0;
  const eMax = Math.max(0, ...pares.map(p => p.e));
  const trazo = ultimoTrazo(suavizarTrayectoria(pares.map(p => p.cx)));
  const desplazamiento = Math.max(-1, Math.min(1, trazo));
  const direccion = Math.abs(desplazamiento) < DESPLAZAMIENTO_MINIMO ? 'ninguna' : desplazamiento < 0 ? 'izquierda' : 'derecha';
  // Al salir, el sujeto mueve cada vez menos píxeles: el último movimiento se busca con un umbral relativo al pico, no con el absoluto.
  const ultimo = todos.findLast(p => p.e >= Math.max(ENERGIA_RESTO, RESTO_RELATIVO * eMax));
  // Salir es irse y que no quede nada moviéndose: en el último 15 % del tramo la energía media cae al ruido. Si el sujeto aún se
  // mueve en el borde cuando llega el corte, ha llegado al borde, no ha salido.
  const desdeCola = rango[0] + (1 - COLA_SALIDA) * (rango[1] - rango[0]);
  const cola = todos.filter(p => p.f >= desdeCola);
  const colaQuieta = cola.length > 0 && cola.reduce((s, p) => s + p.e, 0) / cola.length <= ENERGIA_COLA;
  const saleDeCuadro = ultimo !== undefined && colaQuieta
    && ((direccion === 'izquierda' && ultimo.cx <= BORDE) || (direccion === 'derecha' && ultimo.cx >= 1 - BORDE));
  const muestra = pares.length <= PARES_RIGIDEZ ? pares
    : Array.from({ length: PARES_RIGIDEZ }, (_, i) => pares[Math.round((i * (pares.length - 1)) / (PARES_RIGIDEZ - 1))]!);
  const rigideces = muestra.map(p => rigidezDePar(v, p.f, r)).sort((a, b) => a - b);
  const rigidez = rigideces.length ? Math.round(rigideces[Math.floor((rigideces.length - 1) / 2)]! * 1000) / 1000 : null;
  return {
    direccion, saleDeCuadro,
    desplazamientoRel: Math.round(desplazamiento * 1000) / 1000,
    energiaMedia: Math.round(energiaMedia * 10000) / 10000,
    rigidez, duplicado: null, duplicadoDe: null,
  };
}

export interface Duplicado { duplicado: { banda: string; distancia: number; espejo: boolean } | null; duplicadoDe: string | null }

/**
 * Sujeto reutilizado entre bandas del mismo tramo: distancia entre las trayectorias del centroide de la energía de dos bandas,
 * = media |x_a(t) − x_b(t+τ)| sobre los pares activos en ambas, dividida entre el recorrido (rango de x). Admite espejo
 * horizontal (x → 1 − x) y desfase τ de hasta ±3 pares (±0,24 s). Solo cuenta si hay ≥ 10 pares comunes y el sujeto recorre
 * ≥ 0,25 del ancho: un centroide quieto en el centro (zoom, gesto en el sitio) se parece a cualquier otro sin ser el mismo sujeto.
 * Si dos bandas quedan por debajo de UMBRAL_DUPLICADO, la posterior en el orden del máster es la duplicada.
 */
export function duplicadosDeTramo(v: VideoReducido, tramo: TramoAMedir, bandas: BandaAMedir[]): Map<string, Duplicado> {
  const rango = fotogramasDeTramo(v.fps, v.n, tramo);
  const trayectorias = bandas.map(b => {
    const r = filas(v, b);
    const negro = Array.from({ length: rango[1] - rango[0] + 1 }, (_, i) => mediaBanda(v, rango[0] + i, r) < NEGRO);
    return paresDeMovimiento(v, rango, r, negro);
  });
  const salida = new Map<string, Duplicado>(bandas.map(b => [b.id, { duplicado: null, duplicadoDe: null }]));
  for (let a = 0; a < bandas.length; a++) {
    for (let b = a + 1; b < bandas.length; b++) {
      const [ta, tb] = [trayectorias[a]!, trayectorias[b]!];
      let mejor: { distancia: number; espejo: boolean } | null = null;
      for (const espejo of [false, true]) {
        for (let desfase = -DESFASE_DUPLICADO; desfase <= DESFASE_DUPLICADO; desfase++) {
          const xa: number[] = [], xb: number[] = [];
          for (let i = 0; i < ta.length; i++) {
            const j = i + desfase;
            if (j < 0 || j >= tb.length || ta[i]!.e < ENERGIA_ACTIVA || tb[j]!.e < ENERGIA_ACTIVA) continue;
            xa.push(ta[i]!.cx);
            xb.push(espejo ? 1 - tb[j]!.cx : tb[j]!.cx);
          }
          if (xa.length < MIN_PARES_DUPLICADO) continue;
          const recorrido = Math.max(Math.max(...xa) - Math.min(...xa), Math.max(...xb) - Math.min(...xb));
          if (recorrido < RECORRIDO_DUPLICADO) continue;
          const distancia = xa.reduce((s, x, k) => s + Math.abs(x - xb[k]!), 0) / xa.length / recorrido;
          if (!mejor || distancia < mejor.distancia) mejor = { distancia, espejo };
        }
      }
      if (!mejor) continue;
      const distancia = Math.round(mejor.distancia * 1000) / 1000;
      for (const [yo, otra] of [[a, b], [b, a]] as const) {
        const actual = salida.get(bandas[yo]!.id)!;
        if (!actual.duplicado || distancia < actual.duplicado.distancia) actual.duplicado = { banda: bandas[otra]!.id, distancia, espejo: mejor.espejo };
      }
      const posterior = salida.get(bandas[b]!.id)!;
      if (distancia < UMBRAL_DUPLICADO && posterior.duplicadoDe === null) posterior.duplicadoDe = bandas[a]!.id;
    }
  }
  return salida;
}

/** Ejes de muestreo bilineal para una escala y un desplazamiento (coordenadas de la banda, centro fijo). */
function eje(posiciones: Int32Array, centro: number, s: number, d: number, limite: number) {
  const i0 = new Int32Array(posiciones.length);
  const t = new Float32Array(posiciones.length);
  for (let k = 0; k < posiciones.length; k++) {
    const p = Math.min(limite - 1.001, Math.max(0, centro + (posiciones[k]! - centro - d) / s));
    i0[k] = Math.floor(p);
    t[k] = p - i0[k]!;
  }
  return { i0, t };
}

/** Diferencia media (o fracción > NIVEL_RESIDUO) entre B y A transformado por (s, dx, dy) en la rejilla dada. */
function coste(A: Uint8Array, B: Uint8Array, w: number, hb: number, xs: Int32Array, ys: Int32Array, s: number, dx: number, dy: number, fraccion: boolean): number {
  const ex = eje(xs, (w - 1) / 2, s, dx, w);
  const ey = eje(ys, (hb - 1) / 2, s, dy, hb);
  let suma = 0;
  for (let j = 0; j < ys.length; j++) {
    const fila = ey.i0[j]! * w, ty = ey.t[j]!, yB = ys[j]! * w;
    for (let i = 0; i < xs.length; i++) {
      const p = fila + ex.i0[i]!, tx = ex.t[i]!;
      const arriba = A[p]! + (A[p + 1]! - A[p]!) * tx;
      const abajo = A[p + w]! + (A[p + w + 1]! - A[p + w]!) * tx;
      const d = Math.abs(B[yB + xs[i]!]! - (arriba + (abajo - arriba) * ty));
      suma += fraccion ? (d > NIVEL_RESIDUO ? 1 : 0) : d;
    }
  }
  return suma / (xs.length * ys.length);
}

const rejilla = (desde: number, hasta: number, paso: number) => {
  const v: number[] = [];
  for (let p = desde; p < hasta; p += paso) v.push(p);
  return Int32Array.from(v);
};

/**
 * Media 3×3: el remuestreo bilineal de un borde duro desplazado una fracción de píxel deja un error que no es movimiento; el
 * suavizado lo absorbe sin borrar el movimiento local (que desplaza masas de varios píxeles).
 */
function suavizar(src: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { s += src[yy * w + xx]!; n++; }
      }
      out[y * w + x] = Math.round(s / n);
    }
  }
  return out;
}

/**
 * Residuo de movimiento local de un par tras compensar el mejor zoom + traslación global: búsqueda gruesa (escala 0,97–1,03
 * cada 0,01, desplazamiento ±4 px enteros, rejilla cada 3 px) y fina (±0,005 de escala, ±0,75 px cada 0,25). Devuelve la
 * fracción de píxeles que aún cambian más de NIVEL_RESIDUO.
 */
function residuoDePar(v: VideoReducido, fa: number, fb: number, r: Recorte): number {
  const hb = r.y1 - r.y0;
  const A = suavizar(v.gris.subarray(fa * v.w * v.h + r.y0 * v.w, fa * v.w * v.h + r.y1 * v.w), v.w, hb);
  const B = suavizar(v.gris.subarray(fb * v.w * v.h + r.y0 * v.w, fb * v.w * v.h + r.y1 * v.w), v.w, hb);
  const margen = 8;
  if (hb <= 2 * margen + 2 || v.w <= 2 * margen + 2) return 0;
  const [xg, yg] = [rejilla(margen, v.w - margen, 3), rejilla(margen, hb - margen, 3)];
  const [xf, yf] = [rejilla(margen, v.w - margen, 2), rejilla(margen, hb - margen, 2)];
  let mejor = { c: Infinity, s: 1, dx: 0, dy: 0 };
  for (const s of ESCALAS) for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) {
    const c = coste(A, B, v.w, hb, xg, yg, s, dx, dy, false);
    if (c < mejor.c) mejor = { c, s, dx, dy };
  }
  const grueso = { ...mejor };
  mejor.c = coste(A, B, v.w, hb, xf, yf, grueso.s, grueso.dx, grueso.dy, false);
  for (let ds = -0.005; ds <= 0.0051; ds += 0.0025) for (let ddx = -0.75; ddx <= 0.76; ddx += 0.25) for (let ddy = -0.75; ddy <= 0.76; ddy += 0.25) {
    const s = grueso.s + ds, dx = grueso.dx + ddx, dy = grueso.dy + ddy;
    const c = coste(A, B, v.w, hb, xf, yf, s, dx, dy, false);
    if (c < mejor.c) mejor = { c, s, dx, dy };
  }
  return coste(A, B, v.w, hb, rejilla(margen, v.w - margen, 1), rejilla(margen, hb - margen, 1), mejor.s, mejor.dx, mejor.dy, true);
}

function medirVideoReal(v: VideoReducido, [f0, f1]: [number, number], r: Recorte, negro: boolean[]): MedidaDeBanda['videoReal'] {
  const candidatos: number[] = [];
  for (let f = f0; f + PASO <= f1; f++) if (!negro[f - f0] && !negro[f + PASO - f0]) candidatos.push(f);
  const elegidos = candidatos.length <= PARES_RESIDUO ? candidatos
    : Array.from({ length: PARES_RESIDUO }, (_, i) => candidatos[Math.round((i * (candidatos.length - 1)) / (PARES_RESIDUO - 1))]!);
  // Segundo mayor residuo de los pares: basta que el sujeto se mueva en una parte del tramo para que sea vídeo (la mediana lo
  // perdía cuando el gesto ocupa menos de la mitad: cierre del v2, banda superior), y un único par con corte o transición no decide.
  const residuos = elegidos.map(f => residuoDePar(v, f, f + PASO, r)).sort((a, b) => b - a);
  const valor = residuos[Math.min(1, residuos.length - 1)] ?? 0;
  const residuoLocal = Math.round(valor * 10000) / 100;
  return { residuoLocal, esVideoReal: residuoLocal > UMBRAL_VIDEO_REAL };
}

function percentil(hist: Uint32Array, total: number, q: number): number {
  let acumulado = 0;
  for (let i = 0; i < 256; i++) {
    acumulado += hist[i]!;
    if (acumulado >= q * total) return i;
  }
  return 255;
}

/** Fotogramas de las muestras de luz (0,1 / 0,5 / 0,9 de la parte con imagen del tramo). */
function muestrasDeLuz([f0, f1]: [number, number], negro: boolean[]): number[] {
  const conImagen: number[] = [];
  for (let f = f0; f <= f1; f++) if (!negro[f - f0]) conImagen.push(f);
  const lista = conImagen.length ? conImagen : Array.from({ length: f1 - f0 + 1 }, (_, i) => f0 + i);
  return [0.1, 0.5, 0.9].map(q => lista[Math.round(q * (lista.length - 1))]!);
}

function medirLuz(v: VideoReducido, rango: [number, number], r: Recorte, negro: boolean[]): MedidaDeBanda['luz'] {
  const npx = v.w * v.h;
  const total = (r.y1 - r.y0) * v.w;
  const frames = muestrasDeLuz(rango, negro);
  const pixeles = new Uint8Array(frames.length * total * 3);
  const muestras = frames.map((f, k) => {
    const hist = new Uint32Array(256);
    let s = 0;
    const desde = f * npx + r.y0 * v.w;
    for (let i = 0; i < total; i++) { const g = v.gris[desde + i]!; hist[g]!++; s += g; }
    pixeles.set(v.rgb.subarray(desde * 3, (desde + total) * 3), k * total * 3);
    return { t: Math.round((f / v.fps) * 1000) / 1000, media: Math.round((s / total) * 10) / 10, p10: percentil(hist, total, 0.1), p90: percentil(hist, total, 0.9) };
  });
  const paleta = paletaDominante(pixeles, 5).map(({ hex, peso }) => ({ hex, peso }));
  const fraccionNegra = Math.round((negro.filter(Boolean).length / negro.length) * 1000) / 1000;
  return { muestras, paleta, fraccionNegra };
}

/** Movimiento, vídeo real y luz de una banda en un tramo. */
export function medirBanda(v: VideoReducido, tramo: TramoAMedir, banda: BandaAMedir): MedidaDeBanda {
  const rango = fotogramasDeTramo(v.fps, v.n, tramo);
  const r = filas(v, banda);
  const negro = Array.from({ length: rango[1] - rango[0] + 1 }, (_, i) => mediaBanda(v, rango[0] + i, r) < NEGRO);
  return {
    movimiento: medirMovimiento(v, rango, r, negro),
    videoReal: medirVideoReal(v, rango, r, negro),
    luz: medirLuz(v, rango, r, negro),
  };
}

// --- Tipografía y capas ---

export interface TextoAComparar {
  ruta: string;
  id: string;
  texto: string;
  color: string;
  /** Región de búsqueda en píxeles nativos del vídeo. */
  region: { x: number; y: number; ancho: number; alto: number };
  frameIn: number;
  frameOut: number;
  /** Fotogramas finales en fundido de salida: no cuentan ni para la plantilla ni para las capas. */
  fundidoSalidaFrames?: number;
  /** Tramos (en segundos de este vídeo) en que se evalúan las capas; el id se devuelve tal cual. */
  tramos: TramoAMedir[];
  fps: number;
  /** Rótulo medido en la referencia (misma banda) y escala referencia → este vídeo (ancho / ancho de la referencia). */
  referencia: TextoMedido;
  escala: number;
}

export interface TextoComparado {
  tipografia: EvidenciaDeRotulo['tipografia'];
  capas: { tramo: string; tiempo: string; fotogramas: number[]; fraccionVisibleMin: number | null; rotuloDelante: boolean | null }[];
}

const carpetaTipografias = fileURLToPath(new URL('../../../recursos/tipografias/', import.meta.url));
let motor: { motor: MotorTexto; catalogo: CatalogoTipografico } | undefined;
function anchoConFuente(texto: string, fuente: TextoMedido['fuenteCandidata'], cuerpoPx: number): number | null {
  motor ??= (() => { const catalogo = new CatalogoTipografico(carpetaTipografias); return { catalogo, motor: new MotorTexto(catalogo) }; })();
  const entrada = motor.catalogo.listar().find(e => e.archivo === fuente.archivo);
  if (!entrada) return null;
  const ancho = motor.motor.medir({ fuente: entrada.id, ejes: fuente.peso ? { wght: fuente.peso } : {}, tracking: 0 }, texto, cuerpoPx).ancho;
  return ancho > 0 ? ancho : null;
}

const normalizar = (t: string) => t.normalize('NFC').trim().replace(/\s+/g, ' ');

function plantillaDeTinta(mascaras: Uint8Array[], ancho: number) {
  const cuentas = mascaras.map(m => m.reduce((s, v) => s + v, 0));
  const ordenadas = [...cuentas].sort((a, b) => a - b);
  const p90 = ordenadas[Math.floor(0.9 * (ordenadas.length - 1))] ?? 0;
  const completos = mascaras.flatMap((m, i) => (p90 > 0 && cuentas[i]! >= FRACCION_COMPLETO * p90 ? [i] : []));
  const npx = mascaras[0]?.length ?? 0;
  const plantilla = new Uint8Array(npx);
  if (completos.length === 0) return { plantilla, caja: null, completos };
  const votos = new Uint16Array(npx);
  for (const i of completos) { const m = mascaras[i]!; for (let p = 0; p < npx; p++) votos[p]! += m[p]!; }
  for (let p = 0; p < npx; p++) plantilla[p] = votos[p]! >= PERSISTENCIA * completos.length ? 1 : 0;
  // Línea de texto: la racha de filas (huecos ≤ 2) que contiene la fila de más tinta; dentro, el grupo de columnas (huecos ≤ 0,9 ×
  // alto de línea) con más tinta. Así un brillo persistente lejos del rótulo no ensancha la caja.
  const alto = npx / ancho;
  const porFila = new Uint32Array(alto);
  for (let p = 0; p < npx; p++) if (plantilla[p]) porFila[Math.floor(p / ancho)]!++;
  let filaMax = 0;
  for (let y = 0; y < alto; y++) if (porFila[y]! > porFila[filaMax]!) filaMax = y;
  if (porFila[filaMax]! === 0) return { plantilla, caja: null, completos };
  const racha = (cuentas: Uint32Array, centro: number, hueco: number) => {
    let a = centro, b = centro;
    for (let y = centro - 1, vacio = 0; y >= 0; y--) { if (cuentas[y]) { a = y; vacio = 0; } else if (++vacio > hueco) break; }
    for (let y = centro + 1, vacio = 0; y < cuentas.length; y++) { if (cuentas[y]) { b = y; vacio = 0; } else if (++vacio > hueco) break; }
    return [a, b] as const;
  };
  const [y0, y1] = racha(porFila, filaMax, 2);
  const porColumna = new Uint32Array(ancho);
  for (let y = y0; y <= y1; y++) for (let x = 0; x < ancho; x++) porColumna[x]! += plantilla[y * ancho + x]!;
  let colMax = 0;
  for (let x = 0; x < ancho; x++) if (porColumna[x]! > porColumna[colMax]!) colMax = x;
  const [x0, x1] = racha(porColumna, colMax, Math.max(6, Math.round(0.9 * (y1 - y0 + 1))));
  for (let p = 0; p < npx; p++) {
    const x = p % ancho, y = Math.floor(p / ancho);
    if (x < x0 || x > x1 || y < y0 || y > y1) plantilla[p] = 0;
  }
  const tinta = plantilla.reduce((s, v) => s + v, 0);
  if (tinta < MIN_TINTA) return { plantilla, caja: null, completos };
  // Línea de base: última fila con ≥ 25 % de la fila más cargada (los trazos descendentes son finos).
  let base = y0;
  for (let y = y0; y <= y1; y++) if (porFila[y]! >= 0.25 * porFila[filaMax]!) base = y;
  return { plantilla, caja: { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1, base }, completos };
}

/** Recortes RGB de `cuantos` fotogramas desde `desde` cada `paso` (selección por progresión, compartida con el verificador). */
const muestrearCada = (ruta: string, desde: number, cuantos: number, paso: number, region: TextoAComparar['region']): Promise<Uint8Array[]> =>
  muestrearFotogramas(ruta, Array.from({ length: cuantos }, (_, i) => desde + i * paso), region);

/** Caja de tinta del rótulo frente a la de la referencia escalada, y orden de capas rótulo/sujeto por tramo. */
export async function medirTextoComparado(e: TextoAComparar): Promise<TextoComparado> {
  const finUtil = e.frameOut - (e.fundidoSalidaFrames ?? 0);
  const frames: number[] = [];
  for (let f = e.frameIn; f < finUtil; f += PASO_ROTULO) frames.push(f);
  const { ancho, alto } = e.region;
  const npx = ancho * alto;
  const rgbs = frames.length ? await muestrearCada(e.ruta, e.frameIn, frames.length, PASO_ROTULO, e.region) : [];
  const mascaras = rgbs.map(rgb => mascaraDeColor(rgb, npx, e.color));
  const { plantilla, caja, completos } = plantillaDeTinta(mascaras, ancho);

  const ref = e.referencia;
  const cuerpoPx = ref.fuenteCandidata.cuerpoPx * e.escala;
  const mismoTexto = normalizar(ref.texto) === normalizar(e.texto);
  const modelo = mismoTexto ? null : anchoConFuente(e.texto, ref.fuenteCandidata, cuerpoPx);
  const anchoEsperadoPx = Math.round((modelo ?? ref.cajaDeTinta.ancho * e.escala) * 10) / 10;
  const alturaVersalPx = caja ? caja.base - caja.y + 1 : null;
  const errorAnchoPct = caja ? Math.round((Math.abs(caja.ancho - anchoEsperadoPx) / anchoEsperadoPx) * 10000) / 100 : null;
  const tipografia: EvidenciaDeRotulo['tipografia'] = {
    caja: caja ? { x: e.region.x + caja.x, y: e.region.y + caja.y, ancho: caja.ancho, alto: caja.alto } : null,
    alturaVersalPx,
    anchoEsperadoPx,
    alturaVersalEsperadaPx: Math.round(ref.alturaVersalPx * e.escala * 10) / 10,
    errorAnchoPct,
    conforme: errorAnchoPct !== null && errorAnchoPct <= ERROR_TIPOGRAFICO_MAX_PCT,
    origenEsperado: modelo === null ? 'medida_referencia' : 'modelo_fuente',
    fuenteEsperada: { familia: ref.fuenteCandidata.familia, ...(ref.fuenteCandidata.peso ? { peso: ref.fuenteCandidata.peso } : {}), cuerpoPx: Math.round(cuerpoPx * 100) / 100 },
    fotogramas: completos.slice(0, 3).map(i => frames[i]!),
  };

  const capas: TextoComparado['capas'] = [];
  if (!caja) {
    for (const t of e.tramos) capas.push({ tramo: t.id, tiempo: `${t.tIn.toFixed(2)}-${t.tOut.toFixed(2)}`, fotogramas: [], fraccionVisibleMin: null, rotuloDelante: null });
    return { tipografia, capas };
  }
  // Caja ampliada 4 px; fuera de la tinta (dilatada 2 px) se mide si algo se mueve; dentro, cuánta tinta sigue a la vista.
  const bx0 = Math.max(0, caja.x - 4), bx1 = Math.min(ancho - 1, caja.x + caja.ancho + 3);
  const by0 = Math.max(0, caja.y - 4), by1 = Math.min(alto - 1, caja.y + caja.alto + 3);
  const cercaDeTinta = new Uint8Array(npx);
  for (let p = 0; p < npx; p++) {
    if (!plantilla[p]) continue;
    const x = p % ancho, y = Math.floor(p / ancho);
    for (let yy = Math.max(0, y - 2); yy <= Math.min(alto - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(ancho - 1, x + 2); xx++) cercaDeTinta[yy * ancho + xx] = 1;
  }
  const tinta = plantilla.reduce((s, v) => s + v, 0);
  const luma = (rgb: Uint8Array, p: number) => 0.299 * rgb[p * 3]! + 0.587 * rgb[p * 3 + 1]! + 0.114 * rgb[p * 3 + 2]!;
  for (const t of e.tramos) {
    const [fi, ff] = [Math.ceil(t.tIn * e.fps - 1e-6), Math.ceil(t.tOut * e.fps - 1e-6)];
    const cruces: { frame: number; visible: number }[] = [];
    for (let k = 1; k < frames.length; k++) {
      if (frames[k - 1]! < fi || frames[k]! >= ff) continue;
      const [a, b, m] = [rgbs[k - 1]!, rgbs[k]!, mascaras[k]!];
      let fuera = 0, cambian = 0, visibles = 0;
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
        const p = y * ancho + x;
        if (plantilla[p] && m[p]) visibles++;
        if (cercaDeTinta[p]) continue;
        fuera++;
        if (Math.abs(luma(a, p) - luma(b, p)) > CRUCE_NIVEL) cambian++;
      }
      if (fuera > 0 && cambian / fuera >= CRUCE_FRACCION) cruces.push({ frame: frames[k]!, visible: visibles / tinta });
    }
    const minimo = cruces.length >= MIN_CRUCES ? Math.min(...cruces.map(c => c.visible)) : null;
    capas.push({
      tramo: t.id,
      tiempo: cruces.length ? `${(cruces[0]!.frame / e.fps).toFixed(2)}-${(cruces.at(-1)!.frame / e.fps).toFixed(2)}` : `${t.tIn.toFixed(2)}-${t.tOut.toFixed(2)}`,
      fotogramas: cruces.map(c => c.frame),
      fraccionVisibleMin: minimo === null ? null : Math.round(minimo * 1000) / 1000,
      rotuloDelante: minimo === null ? null : minimo >= VISIBLE_ENTERO,
    });
  }
  return { tipografia, capas };
}

// --- Evidencia completa ---

export interface RotuloDelMaster {
  id: string;
  texto: string;
  /** Id de la banda del máster. */
  banda: string;
  segmentId?: string;
  color: string;
  region: { x: number; y: number; ancho: number; alto: number };
  frameIn: number;
  frameOut: number;
  fundidoSalidaFrames?: number;
}

export interface EntradaEvidenciaComparada {
  referencia: { ruta: string; analisis: AnalisisDeReferencia };
  /** Tramos y bandas del máster en el mismo orden que los de la referencia (se emparejan por orden; ver `rejillaEsperada`). */
  master: { ruta: string; tramos: TramoAMedir[]; bandas: BandaAMedir[]; segmento?: (tramoMaster: string, bandaMaster: string) => string | undefined };
  rotulos: RotuloDelMaster[];
  anchoAnalisis?: number;
}

/** Último fotograma con imagen antes de un negro que dura hasta el final (fundido final de la referencia). */
function finDeImagen(v: VideoReducido): number {
  const todo = { y0: 0, y1: v.h };
  let f = v.n - 1;
  while (f > 0 && mediaBanda(v, f, todo) < NEGRO) f--;
  return f + 1;
}

const FUNDIDO_FINAL_REF_S = 0.6;

// Muestreo de la luminancia en coordenadas relativas. Probar también el espejo y recortes
// centrados leves evita que cambios de encuadre oculten la estructura del plano.
const COLUMNAS_SIMILITUD = 32;
const FILAS_SIMILITUD = 56;
const ESCALAS_SIMILITUD = [1, 0.98, 0.96, 0.94];

function posicionesDeSimilitud(v: VideoReducido, escala: number, espejo = false): number[] {
  const posicion = (i: number, total: number, dimension: number) =>
    Math.floor((0.5 + escala * ((i + 0.5) / total - 0.5)) * dimension);
  return Array.from({ length: FILAS_SIMILITUD }, (_, y) =>
    Array.from({ length: COLUMNAS_SIMILITUD }, (_, x) =>
      posicion(y, FILAS_SIMILITUD, v.h) * v.w
      + posicion(espejo ? COLUMNAS_SIMILITUD - 1 - x : x, COLUMNAS_SIMILITUD, v.w))).flat();
}

function luminanciaNormalizada(v: VideoReducido, frame: number, posiciones: number[]): Float64Array | undefined {
  const inicio = frame * v.w * v.h;
  const valores = Float64Array.from(posiciones, p => v.gris[inicio + p]!);
  const media = valores.reduce((suma, valor) => suma + valor, 0) / valores.length;
  const desviacion = Math.sqrt(valores.reduce((suma, valor) => suma + (valor - media) ** 2, 0) / valores.length);
  // Los negros y los fondos planos aportan poca información para afirmar que dos planos son el mismo.
  if (desviacion < 6) return;
  return valores.map(valor => (valor - media) / desviacion);
}

function coincidePlano(a: Float64Array, b: Float64Array): boolean {
  let diferenciaCuadratica = 0;
  let parecidos = 0;
  for (let i = 0; i < a.length; i++) {
    const diferencia = Math.abs(a[i]! - b[i]!);
    diferenciaCuadratica += diferencia ** 2;
    if (diferencia <= 0.5) parecidos++;
  }
  // Tras normalizar brillo y contraste, el error equivale a exigir una correlación de al menos 0,96.
  // También exigimos que la coincidencia se reparta por la imagen y no solo por el fondo.
  return diferenciaCuadratica <= 0.08 * a.length && parecidos >= 0.9 * a.length;
}

/** Compara el contenido visible en el orden de reproducción, al margen del emparejamiento de tramos o bandas. */
export function medirSimilitudDeCorte(
  referencia: VideoReducido, master: VideoReducido, tramos: readonly { tIn: number; tOut: number }[],
): NonNullable<EvidenciaComparada['similitudVisual']> {
  const duracionRef = referencia.n / referencia.fps;
  const duracionMaster = master.n / master.fps;
  const duracionComparable = Math.min(duracionRef, duracionMaster) >= 0.8 * Math.max(duracionRef, duracionMaster);
  const fotogramas = [...new Set(tramos.flatMap(t => [0.1, 0.3, 0.5, 0.7, 0.9].map(p =>
    Math.floor((t.tIn + p * (t.tOut - t.tIn)) * referencia.fps))).filter(f => f >= 0 && f < referencia.n))].sort((a, b) => a - b);
  const rejillasRef = ESCALAS_SIMILITUD.flatMap(s => [posicionesDeSimilitud(referencia, s), posicionesDeSimilitud(referencia, s, true)]);
  const rejillaMaster = posicionesDeSimilitud(master, 1);
  const muestras = fotogramas.flatMap(frame => {
    const variantes = rejillasRef.map(p => luminanciaNormalizada(referencia, frame, p));
    return variantes[0] ? [{ frame, variantes }] : [];
  });
  // El tiempo proporcional cubre un cambio de velocidad. El tiempo absoluto solo es
  // comparable para cortes de duración próxima, donde permite pequeños cambios del final.
  const escalasDeTiempo = duracionComparable ? [1, duracionMaster / duracionRef] : [duracionMaster / duracionRef];
  const coincidencias = escalasDeTiempo.map(escala => {
    let anterior = -1;
    return muestras.filter(({ frame, variantes }) => {
      const centro = Math.round(frame / referencia.fps * escala * master.fps);
      for (const candidato of [centro - 1, centro, centro + 1]) {
        if (candidato <= anterior || candidato >= master.n) continue;
        const plano = luminanciaNormalizada(master, candidato, rejillaMaster);
        if (plano && variantes.some(v => v && coincidePlano(v, plano))) {
          anterior = candidato;
          return true;
        }
      }
      return false;
    }).length;
  });
  return { muestras: muestras.length, coincidentes: Math.max(...coincidencias), duracionComparable };
}

export async function medirEvidenciaComparada(entrada: EntradaEvidenciaComparada): Promise<EvidenciaComparada> {
  const { analisis } = entrada.referencia;
  const [vr, vm] = [await reducirVideo(entrada.referencia.ruta, entrada.anchoAnalisis), await reducirVideo(entrada.master.ruta, entrada.anchoAnalisis)];
  const escala = vm.ancho / vr.ancho;
  // Rejilla completa de la referencia: una celda sin tramo o banda equivalente en el máster queda esperada y sin evidencia.
  const { pares, esperados, faltantes, sobrantes } = rejillaEsperada(analisis, entrada.master);

  // Sujeto duplicado entre bandas: se mide por tramo, en la referencia (debe salir sin duplicados) y en el máster.
  const bandasRef = analisis.bandas.map(b => ({ id: b.id, y: b.y, alto: b.alto }));
  const dupRef = new Map(analisis.tramos.map(t => [t.id, duplicadosDeTramo(vr, { id: t.id, tIn: t.tIn, tOut: t.tOut }, bandasRef)]));
  const dupMaster = new Map(entrada.master.tramos.map(t => [t.id, duplicadosDeTramo(vm, t, entrada.master.bandas)]));
  const conDuplicado = (m: MedidaDeBanda, d: Duplicado | undefined): MedidaDeBanda =>
    ({ ...m, movimiento: { ...m.movimiento, duplicado: d?.duplicado ?? null, duplicadoDe: d?.duplicadoDe ?? null } });

  const tramos: EvidenciaDeTramo[] = [];
  for (const { tr, br, tm, bm } of pares) {
    if (!tm || !bm) continue;
    const referencia = conDuplicado(medirBanda(vr, { id: tr.id, tIn: tr.tIn, tOut: tr.tOut }, bandasRef.find(b => b.id === br.id)!), dupRef.get(tr.id)?.get(br.id));
    const master = conDuplicado(medirBanda(vm, tm, bm), dupMaster.get(tm.id)?.get(bm.id));
    const puntuacionMovimiento = puntuarMovimiento(referencia.movimiento, master.movimiento);
    const accionReferencia = tr.porBanda.find(p => p.bandaId === br.id)?.queHaceElSujeto.verbo;
    const [f0, f1] = fotogramasDeTramo(vm.fps, vm.n, tm);
    const fotogramas = master.luz.muestras.map(m => Math.round(m.t * vm.fps)).filter(f => f >= f0 && f <= f1);
    const segmentId = entrada.master.segmento?.(tm.id, bm.id);
    tramos.push({
      tramo: tr.id, banda: bm.id, tramoMaster: tm.id, bandaReferencia: br.id, ...(segmentId ? { segmentId } : {}),
      tiempo: { referencia: { tIn: tr.tIn, tOut: tr.tOut }, master: { tIn: tm.tIn, tOut: tm.tOut } },
      fotogramas: fotogramas.length ? fotogramas : [f0],
      referencia, master,
      puntuacionMovimiento,
      puntuacionTrayectoria: puntuarTrayectoria(referencia.movimiento, master.movimiento),
      equivalente: esEquivalente(referencia, master),
      ...(accionReferencia ? { accionReferencia } : {}),
      luz: compararLuz(referencia.luz, master.luz),
    });
  }

  // Capas en la referencia, una vez por banda: región = caja de tinta medida ± margen; hasta el fundido final.
  const finRef = finDeImagen(vr) - Math.round(FUNDIDO_FINAL_REF_S * vr.fps);
  const capasRef = new Map<string, Map<string, boolean | null>>();
  for (const br of analisis.bandas) {
    const medido = analisis.tipografia.find(t => t.bandaId === br.id);
    if (!medido) continue;
    const c = medido.cajaDeTinta;
    const x = Math.max(0, c.x - 12), y = Math.max(0, br.y + c.y - 10);
    const region = { x, y, ancho: Math.min(vr.ancho - x, c.ancho + 24), alto: Math.min(vr.alto - y, c.alto + 20) };
    const r = await medirTextoComparado({
      ruta: vr.ruta, id: `referencia/${br.id}`, texto: medido.texto, color: medido.color, region, frameIn: 0, frameOut: Math.max(1, finRef),
      tramos: analisis.tramos.map(t => ({ id: t.id, tIn: t.tIn, tOut: t.tOut })), fps: vr.fps, referencia: medido, escala: 1,
    });
    capasRef.set(br.id, new Map(r.capas.map(c2 => [c2.tramo, c2.rotuloDelante])));
  }

  const rotulos: EvidenciaDeRotulo[] = [];
  for (const rot of entrada.rotulos) {
    const j = entrada.master.bandas.findIndex(b => b.id === rot.banda);
    const br = analisis.bandas[j];
    const medido = br ? analisis.tipografia.find(t => t.bandaId === br.id) : undefined;
    if (j < 0 || !br || !medido) continue;
    const tramosDelRotulo = entrada.master.tramos.flatMap((tm, i) => {
      const [f0, f1] = fotogramasDeTramo(vm.fps, vm.n, tm);
      const tr = analisis.tramos[i];
      return tr && rot.frameIn <= f1 && rot.frameOut > f0 ? [{ tm, tr }] : [];
    });
    if (tramosDelRotulo.length === 0) continue;
    const medida = await medirTextoComparado({
      ruta: vm.ruta, id: rot.id, texto: rot.texto, color: rot.color, region: rot.region, frameIn: rot.frameIn, frameOut: rot.frameOut,
      fundidoSalidaFrames: rot.fundidoSalidaFrames, fps: vm.fps, referencia: medido, escala,
      tramos: tramosDelRotulo.map(({ tm, tr }) => ({ id: tr.id, tIn: Math.max(tm.tIn, rot.frameIn / vm.fps), tOut: Math.min(tm.tOut, rot.frameOut / vm.fps) })),
    });
    const capas: EvidenciaDeCapas[] = medida.capas.map(c => {
      const tm = tramosDelRotulo.find(p => p.tr.id === c.tramo)!.tm;
      const segmentId = rot.segmentId ?? entrada.master.segmento?.(tm.id, rot.banda);
      return {
        tramo: c.tramo, banda: rot.banda, ...(segmentId ? { segmentId } : {}), tiempo: c.tiempo, fotogramas: c.fotogramas,
        fraccionVisibleMin: c.fraccionVisibleMin, rotuloDelante: c.rotuloDelante,
        referenciaDelante: capasRef.get(br.id)?.get(c.tramo) ?? null,
      };
    });
    rotulos.push({
      id: rot.id, texto: rot.texto, banda: rot.banda, tramos: tramosDelRotulo.map(p => p.tr.id),
      ...(rot.segmentId ? { segmentId: rot.segmentId } : {}), tipografia: medida.tipografia, capas,
    });
  }

  return EvidenciaComparada.parse({
    referencia: { ruta: entrada.referencia.analisis.fuente.rutaLocal }, master: { ruta: entrada.master.ruta, fps: vm.fps },
    esperados, faltantes, sobrantes, tramos, rotulos, similitudVisual: medirSimilitudDeCorte(vr, vm, analisis.tramos),
  });
}
