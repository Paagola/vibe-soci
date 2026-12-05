/**
 * Evidencia comparada determinista referencia ↔ máster y techos de nota (Fase 8, tarea 5). Dominio puro, sin I/O.
 *
 * La evidencia la mide `src/adaptadores/video/metricasComparadas.ts`. Aquí se fija su forma (Zod), se comparan las medidas de
 * referencia y máster (`puntuarMovimiento`, `compararLuz`) y se convierten en techos de nota e incidencias
 * (`techosDeEvidencia`), que `aplicarTechos` impone a la crítica de un modelo: nota final = min(modelo, techo).
 *
 * Claves: `tramo` es el id del tramo de la referencia (arrastre/elaboracion/servicio) y `banda` el id de la banda del máster
 * (clover-club/old-fashioned/espresso-martini); `tramoMaster`, `bandaReferencia` y `segmentId` conservan el emparejamiento,
 * que se hace por orden.
 */
import { z } from 'zod';
import { hexARgb, rgbAOklab } from '../diseno/color.js';
import {
  claveIncidencia, type CriticaComparada, type Desviacion, Incidencia, marcarDesviacionesNoAnotadas, PlanAnotado, type ReglaAnulable,
} from './criticaComparada.js';

const Id = z.string().min(1);
const Segundos = z.number().nonnegative();
const Fotogramas = z.array(z.int().nonnegative());
const Intervalo = z.strictObject({ tIn: Segundos, tOut: Segundos });
const Hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const Nivel = z.number().min(0).max(255);

/** Error de ancho de tinta admisible (criterio del documento maestro y de `emparejarFuente`). */
export const ERROR_TIPOGRAFICO_MAX_PCT = 3;
/** Umbral de pase de las críticas (`criterioDePase`): por debajo, el movimiento pone techo. */
export const UMBRAL_MOVIMIENTO = 8.5;
/**
 * Distancias de luz por encima de las cuales el tramo «no se parece» a la referencia. Procedencia: la propia referencia
 * (`test/fixtures/reel/cocteles-evidencia.json`, bloque `calibracionLuz`). Dentro de un mismo plano (primera frente a segunda
 * mitad del arrastre) la luminancia varía ≤ 0,033 y la paleta ≤ 0,013 en las tres bandas. Los umbrales se fijan por encima de
 * esa variación con criterio perceptivo: 0,08 de luminancia ≈ 20 niveles de gris de media en media/p10/p90 (más del doble de la
 * variación intra-plano) y 0,07 en OKLab ≈ 3–4 diferencias apenas perceptibles (más de cinco veces la intra-plano). Ojo: entre
 * planos distintos de la referencia la distancia va de 0,017 a 0,386 (dos planos oscuros seguidos se parecen en luz), así que
 * esta regla detecta luz distinta, no plano distinto.
 */
export const UMBRAL_LUZ = { luminancia: 0.08, paleta: 0.07 } as const;

/**
 * Rigidez a partir de la cual el sujeto en movimiento se considera un recorte rígido animado (foreground estático movido con
 * fotogramas clave). Procedencia (solo referencia y sintéticos; informe de la tarea 5, ronda 1): un recorte rígido desplazado
 * sintético mide 0,999 y el mismo recorte deformándose 0,827; los gestos reales del arrastre de la referencia, 0,848–0,905.
 * Umbral = punto medio entre el gesto real más rígido de la referencia y el recorte sintético: 0,95.
 * NO validado con material real del piloto: no separa el v2 (0,919–0,946) del v3 (0,911–0,928) y no es evidencia del
 * «foreground estático animado» del v2; solo detecta recortes tan rígidos como el sintético.
 */
export const UMBRAL_RIGIDEZ = 0.95;
/** Energía media mínima (fracción de la banda) para decir que la referencia «tiene acción»; misma procedencia que el par activo del adaptador. */
export const ENERGIA_DE_ACCION = 0.005;

export const MedidaDeMovimiento = z.strictObject({
  direccion: z.enum(['izquierda', 'derecha', 'ninguna']),
  /** Desplazamiento del último trazo del centroide de la energía de movimiento, en fracción del ancho (negativo = izquierda). */
  desplazamientoRel: z.number().min(-1).max(1),
  saleDeCuadro: z.boolean(),
  /** Fracción media de píxeles de la banda que cambian entre fotogramas (0–1). */
  energiaMedia: z.number().min(0).max(1),
  /**
   * Fracción (0–1) de los píxeles que cambian explicada por una sola traslación del sujeto entre fotogramas (mediana de los pares
   * activos). ≈ 1: recorte rígido desplazado; menos: mano, líquido o reflejos que se deforman. null sin pares activos.
   */
  rigidez: z.number().min(0).max(1).nullable(),
  /** Banda del mismo tramo con la trayectoria del sujeto más parecida (distancia relativa al recorrido; admite espejo y desfase). */
  duplicado: z.strictObject({ banda: Id, distancia: z.number().nonnegative(), espejo: z.boolean() }).nullable(),
  /** Banda cuyo sujeto reutiliza esta (trayectoria casi idéntica); null si tiene el suyo. */
  duplicadoDe: Id.nullable(),
});
export type MedidaDeMovimiento = z.infer<typeof MedidaDeMovimiento>;

export const MedidaDeBanda = z.strictObject({
  movimiento: MedidaDeMovimiento,
  /** `residuoLocal`: % de píxeles que siguen cambiando tras compensar el mejor zoom + traslación global. */
  videoReal: z.strictObject({ residuoLocal: z.number().nonnegative(), esVideoReal: z.boolean() }),
  luz: z.strictObject({
    /** Luminancia (0–255) en 0,1 / 0,5 / 0,9 de la parte con imagen del tramo. */
    muestras: z.array(z.strictObject({ t: Segundos, media: Nivel, p10: Nivel, p90: Nivel })).length(3),
    paleta: z.array(z.strictObject({ hex: Hex, peso: z.number().min(0).max(1) })),
    /** Fracción del tramo en negro (fundido final de la referencia, p. ej.). */
    fraccionNegra: z.number().min(0).max(1),
  }),
});
export type MedidaDeBanda = z.infer<typeof MedidaDeBanda>;

export const ComparacionDeLuz = z.strictObject({
  /** Media de |Δ media|, |Δ p10| y |Δ p90| en las tres muestras, sobre 255. */
  distanciaLuminancia: z.number().nonnegative(),
  /** Distancia OKLab media entre paletas (vecino más cercano ponderado por peso, simétrica). */
  distanciaPaleta: z.number().nonnegative(),
  supera: z.boolean(),
});
export type ComparacionDeLuz = z.infer<typeof ComparacionDeLuz>;

export const EvidenciaDeTramo = z.strictObject({
  tramo: Id,
  banda: Id,
  tramoMaster: Id,
  bandaReferencia: Id,
  segmentId: Id.optional(),
  tiempo: z.strictObject({ referencia: Intervalo, master: Intervalo }),
  /** Fotogramas del máster que sustentan la medida (muestras de luz: 0,1 / 0,5 / 0,9 del tramo). */
  fotogramas: Fotogramas.min(1),
  referencia: MedidaDeBanda.nullable(),
  master: MedidaDeBanda.nullable(),
  puntuacionMovimiento: z.number().min(0).max(10).nullable(),
  /** Parecido de trayectoria sin salida de cuadro (`puntuarTrayectoria`). */
  puntuacionTrayectoria: z.number().min(0).max(10).nullable(),
  /** Vídeo real *equivalente* a la referencia (`esEquivalente`). */
  equivalente: z.boolean(),
  /** Qué hace el sujeto en la referencia (`analisis.json`, `queHaceElSujeto.verbo`), para la reparación. */
  accionReferencia: z.string().min(1).optional(),
  luz: ComparacionDeLuz.nullable(),
});
export type EvidenciaDeTramo = z.infer<typeof EvidenciaDeTramo>;

export const EvidenciaDeCapas = z.strictObject({
  tramo: Id,
  banda: Id,
  segmentId: Id.optional(),
  tiempo: z.string().min(1),
  /** Fotogramas del máster en que algo se mueve dentro de la caja del rótulo. */
  fotogramas: Fotogramas,
  /** Menor fracción de la tinta del rótulo visible en esos fotogramas (null si no hay cruce). */
  fraccionVisibleMin: z.number().min(0).max(1).nullable(),
  /** true: el texto sigue entero (≥ 95 %) mientras el sujeto cruza la caja; null: nada cruza la caja. */
  rotuloDelante: z.boolean().nullable(),
  /** La misma medida en la referencia, mismo tramo y banda. */
  referenciaDelante: z.boolean().nullable(),
});
export type EvidenciaDeCapas = z.infer<typeof EvidenciaDeCapas>;

const Caja = z.strictObject({ x: z.int().nonnegative(), y: z.int().nonnegative(), ancho: z.int().positive(), alto: z.int().positive() });

export const EvidenciaDeRotulo = z.strictObject({
  id: Id,
  texto: Id,
  banda: Id,
  /** Tramos de la referencia en los que está el rótulo. */
  tramos: z.array(Id).min(1),
  segmentId: Id.optional(),
  tipografia: z.strictObject({
    caja: Caja.nullable(),
    alturaVersalPx: z.number().positive().nullable(),
    anchoEsperadoPx: z.number().positive(),
    alturaVersalEsperadaPx: z.number().positive(),
    errorAnchoPct: z.number().nonnegative().nullable(),
    conforme: z.boolean(),
    /** `medida_referencia`: mismo texto que en la referencia (ancho medido × escala); `modelo_fuente`: el texto del máster compuesto con la fuente medida. */
    origenEsperado: z.enum(['medida_referencia', 'modelo_fuente']),
    fuenteEsperada: z.strictObject({ familia: Id, peso: z.number().positive().optional(), cuerpoPx: z.number().positive() }),
    fotogramas: Fotogramas,
  }),
  capas: z.array(EvidenciaDeCapas),
});
export type EvidenciaDeRotulo = z.infer<typeof EvidenciaDeRotulo>;

const CeldaDeRejilla = z.strictObject({ tramo: Id, banda: Id });
export type CeldaDeRejilla = z.infer<typeof CeldaDeRejilla>;

export const EvidenciaComparada = z.strictObject({
  referencia: z.strictObject({ ruta: Id }),
  master: z.strictObject({ ruta: Id, fps: z.number().positive() }),
  /** Rejilla tramo × banda de la referencia que debe tener evidencia; lo que falte queda UNVERIFIED. */
  esperados: z.array(CeldaDeRejilla).min(1),
  /** Celdas esperadas sin tramo o banda equivalente en el máster (sin evidencia: techo 0, UNVERIFIED). */
  faltantes: z.array(CeldaDeRejilla).optional(),
  /** Celdas del máster (ids del máster) sin tramo o banda equivalente en la referencia: se informan, no se puntúan. */
  sobrantes: z.array(CeldaDeRejilla).optional(),
  tramos: z.array(EvidenciaDeTramo),
  rotulos: z.array(EvidenciaDeRotulo),
  similitudVisual: z.strictObject({
    muestras: z.int().nonnegative(), coincidentes: z.int().nonnegative(), duracionComparable: z.boolean(),
  }).refine(m => m.coincidentes <= m.muestras).optional(),
});
export type EvidenciaComparada = z.infer<typeof EvidenciaComparada>;

/**
 * Rejilla esperada desde el análisis de la referencia: todas las celdas `tramos × bandas` de la referencia, emparejadas por
 * orden con los tramos y bandas del máster. Cada celda esperada lleva el tramo de la referencia y la banda del máster (o la
 * de la referencia si el máster no tiene banda equivalente). Las celdas sin tramo o banda del máster van a `faltantes`; los
 * tramos o bandas del máster de más, a `sobrantes` (con los ids del máster).
 */
export function rejillaEsperada<TR extends { id: string }, BR extends { id: string }, TM extends { id: string }, BM extends { id: string }>(
  referencia: { tramos: readonly TR[]; bandas: readonly BR[] },
  master: { tramos: readonly TM[]; bandas: readonly BM[] },
): {
  pares: { tr: TR; br: BR; tm: TM | undefined; bm: BM | undefined }[];
  esperados: CeldaDeRejilla[]; faltantes: CeldaDeRejilla[]; sobrantes: CeldaDeRejilla[];
} {
  const pares = referencia.tramos.flatMap((tr, i) => referencia.bandas.map((br, j) => ({ tr, br, tm: master.tramos[i], bm: master.bandas[j] })));
  const celda = (p: (typeof pares)[number]): CeldaDeRejilla => ({ tramo: p.tr.id, banda: p.bm?.id ?? p.br.id });
  const sobrantes = master.tramos.flatMap((tm, i) => master.bandas.flatMap((bm, j) =>
    (i >= referencia.tramos.length || j >= referencia.bandas.length ? [{ tramo: tm.id, banda: bm.id }] : [])));
  return { pares, esperados: pares.map(celda), faltantes: pares.filter(p => !p.tm || !p.bm).map(celda), sobrantes };
}

const redondear = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/**
 * Parecido del movimiento del sujeto (0–10): 10 × (0,4·dirección + 0,3·salida + 0,3·amplitud), con dos topes: ≤ 5 si el sujeto
 * del máster es un recorte rígido y el de la referencia no; ≤ 2 si el sujeto del máster duplica el de otra banda.
 * - dirección: 1 si coincide (izquierda/derecha/ninguna).
 * - salida: 1 si coincide `saleDeCuadro`.
 * - amplitud: si los dos se desplazan en la misma dirección, min/max de |desplazamientoRel|; si ninguno se desplaza,
 *   min/max de `energiaMedia` (quieto frente a agitado no es lo mismo); con direcciones distintas, 0.
 */
export function puntuarMovimiento(ref: MedidaDeMovimiento, master: MedidaDeMovimiento): number {
  let nota = puntuarConSalida(ref, master);
  // Recorte rígido animado donde la referencia tiene un gesto real: como mucho la mitad (la trayectoria puede calcarse, el gesto no).
  if (esRigido(master) && !esRigido(ref)) nota = Math.min(nota, 5);
  // Sujeto copiado de otra banda donde la referencia tiene uno propio: el movimiento de esta banda no existe (≤ 2).
  if (master.duplicadoDe !== null && ref.duplicadoDe === null) nota = Math.min(nota, 2);
  return nota;
}

export const esRigido = (m: MedidaDeMovimiento) => m.rigidez !== null && m.rigidez >= UMBRAL_RIGIDEZ;

/**
 * Vídeo real *equivalente* (criterio del usuario: «solo hay vídeo real equivalente en la toma 1»; ruling de la ronda 2): el sujeto
 * no copia el de otra banda y su trayectoria se parece (`puntuarTrayectoria` ≥ 8,5: dirección y amplitud, sin la salida de cuadro,
 * que sigue penalizando `puntuacionMovimiento` pero no decide la equivalencia); si la referencia es vídeo real o tiene acción, el
 * máster además debe ser vídeo real. Con una referencia quieta que no mide como vídeo, no se exige vídeo.
 */
export function esEquivalente(ref: MedidaDeBanda, master: MedidaDeBanda): boolean {
  const exigeVideo = ref.videoReal.esVideoReal || ref.movimiento.direccion !== 'ninguna' || ref.movimiento.energiaMedia >= ENERGIA_DE_ACCION;
  const parecido = puntuarTrayectoria(ref.movimiento, master.movimiento) >= UMBRAL_MOVIMIENTO && master.movimiento.duplicadoDe === null;
  return parecido && (!exigeVideo || master.videoReal.esVideoReal);
}

const proporcion = (a: number, b: number) => {
  const [p, q] = [Math.abs(a), Math.abs(b)];
  return Math.max(p, q) < 1e-6 ? 1 : Math.min(p, q) / Math.max(p, q);
};
/** Amplitud: min/max de |desplazamiento| en la misma dirección; si ninguno se desplaza, de la energía; 0 con direcciones distintas. */
const amplitudDe = (ref: MedidaDeMovimiento, master: MedidaDeMovimiento) =>
  ref.direccion !== master.direccion ? 0
    : ref.direccion === 'ninguna' ? proporcion(ref.energiaMedia, master.energiaMedia)
    : proporcion(ref.desplazamientoRel, master.desplazamientoRel);

/** Movimiento con salida de cuadro (sin topes de rigidez ni duplicado): 10 × (0,4·dirección + 0,3·salida + 0,3·amplitud). */
function puntuarConSalida(ref: MedidaDeMovimiento, master: MedidaDeMovimiento): number {
  const direccion = ref.direccion === master.direccion ? 1 : 0;
  const salida = ref.saleDeCuadro === master.saleDeCuadro ? 1 : 0;
  return redondear(10 * (0.4 * direccion + 0.3 * salida + 0.3 * amplitudDe(ref, master)), 1);
}

/**
 * Parecido de la trayectoria (0–10), solo dirección y amplitud, con los mismos pesos relativos que `puntuarMovimiento` sin el
 * término de salida: 10 × (4/7·dirección + 3/7·amplitud). Es lo que decide `esEquivalente` (ruling de la ronda 2).
 */
export function puntuarTrayectoria(ref: MedidaDeMovimiento, master: MedidaDeMovimiento): number {
  const direccion = ref.direccion === master.direccion ? 1 : 0;
  return redondear(10 * ((4 / 7) * direccion + (3 / 7) * amplitudDe(ref, master)), 1);
}

export function distanciaDePaletas(a: MedidaDeBanda['luz']['paleta'], b: MedidaDeBanda['luz']['paleta']): number {
  if (a.length === 0 || b.length === 0) return a.length === b.length ? 0 : 1;
  const lab = (p: typeof a) => p.map(c => ({ ...rgbAOklab(hexARgb(c.hex)), peso: c.peso }));
  const [la, lb] = [lab(a), lab(b)];
  const dirigida = (x: typeof la, y: typeof la) => {
    const total = x.reduce((s, c) => s + c.peso, 0) || 1;
    return x.reduce((s, c) => s + c.peso * Math.min(...y.map(d => Math.hypot(c.L - d.L, c.a - d.a, c.b - d.b))), 0) / total;
  };
  return (dirigida(la, lb) + dirigida(lb, la)) / 2;
}

/** Distancia de luz y paleta referencia ↔ máster; `supera` si cualquiera pasa su umbral (`UMBRAL_LUZ`). */
export function compararLuz(ref: MedidaDeBanda['luz'], master: MedidaDeBanda['luz']): ComparacionDeLuz {
  const difs = ref.muestras.map((r, i) => {
    const m = master.muestras[i]!;
    return (Math.abs(r.media - m.media) + Math.abs(r.p10 - m.p10) + Math.abs(r.p90 - m.p90)) / 3 / 255;
  });
  const distanciaLuminancia = redondear(difs.reduce((s, d) => s + d, 0) / difs.length, 3);
  const distanciaPaleta = redondear(distanciaDePaletas(ref.paleta, master.paleta), 3);
  return {
    distanciaLuminancia, distanciaPaleta,
    supera: distanciaLuminancia > UMBRAL_LUZ.luminancia || distanciaPaleta > UMBRAL_LUZ.paleta,
  };
}

/** Clave de un techo: tramo de la **referencia** (arrastre/elaboracion/servicio) y banda del **máster**. */
export const claveDeTecho = (tramo: string, banda: string) => `${tramo}\u0000${banda}`;

export interface Techo { tramo: string; banda: string; calidad: number; parecido: number; motivos: string[] }
export interface TechosDeEvidencia { techos: Techo[]; incidencias: Incidencia[] }

const DESCRIPCION_LUZ = 'Luz y paleta del tramo distintas de la referencia (medida determinista).';
const NOMBRE_REGLA: Record<ReglaAnulable, string> = { video: 'vídeo equivalente', movimiento: 'movimiento', luz: 'luz' };
const coma = (n: number) => String(n).replace('.', ',');
const tiempoDe = (i: { tIn: number; tOut: number }) => `${i.tIn.toFixed(2)}-${i.tOut.toFixed(2)}`;

/**
 * Techos de nota e incidencias a partir de la evidencia medida. Reglas:
 * 1. Vídeo real equivalente: `equivalente` falso (imagen fija animada, o vídeo con otra acción, donde la referencia es vídeo o
 *    tiene acción) ⇒ parecido ≤ 3, calidad ≤ 5; incidencia mayor de `image_operator`, capa sujeto, para generar con Magi 2 la
 *    acción de la referencia solo en ese segmento (nunca el reel entero).
 * 2. Movimiento: `puntuacionMovimiento` < 8,5 ⇒ parecido ≤ puntuación; incidencia mayor de `motion_director`, capa sujeto (desviación no anotada).
 *    Además, recorte rígido (ver `esRigido`) ⇒ incidencia mayor de `motion_director` («el sujeto no es un recorte animado»), y
 *    sujeto duplicado de otra banda ⇒ incidencia mayor de `image_operator`. Los topes de nota de ambos están en `puntuarMovimiento`.
 * 3. Tipografía: error de ancho de tinta > 3 % ⇒ calidad ≤ 6 en cada tramo/banda del rótulo; incidencia mayor de `editor`, capa
 *    texto, con la familia, el peso y el cuerpo medidos en la referencia. `errorAnchoPct` nulo (tinta sin medir) ⇒ calidad 0
 *    UNVERIFIED sin incidencia; un tramo del rótulo sin evidencia de tramo ⇒ celda UNVERIFIED (0/0) sin incidencia.
 * 4. Capas: el rótulo sigue entero mientras el sujeto cruza su caja y en la referencia no ⇒ calidad ≤ 5, parecido ≤ 5;
 *    incidencia mayor de `editor`, capa texto: máscara del sujeto y rótulo detrás.
 * 5. Luz/paleta por encima de `UMBRAL_LUZ` ⇒ desviación detectada. Si el plan anota una desviación en ese tramo/banda, no hay
 *    techo por esta regla; si no, parecido ≤ 5 e incidencia mayor vía `marcarDesviacionesNoAnotadas`.
 * 6. Un tramo/banda esperado sin evidencia medida ⇒ techo 0 con motivo UNVERIFIED (skill critica-de-fidelidad).
 *
 * Desviación anotada (ruling Fase 8, tarea 8): una anotación del plan en un (tramo, banda) anula en esa celda solo las reglas
 * que nombra en `anula` (`video` = 1, `movimiento` = 2 con rigidez y duplicado, `luz` = 5); el motivo queda en `techo.motivos`.
 * Las reglas 3, 4 y 6 se aplican siempre. Coste: el portón se supera anotando desviaciones con motivo, así que las anotaciones
 * son decisiones que el humano tiene que ver.
 */
export function techosDeEvidencia(entrada: EvidenciaComparada, planEntrada: PlanAnotado): TechosDeEvidencia {
  const evidencia = EvidenciaComparada.parse(entrada);
  const plan = PlanAnotado.parse(planEntrada);
  const techos = new Map<string, Techo>();
  const clave = claveDeTecho;
  for (const { tramo, banda } of evidencia.esperados) {
    techos.set(clave(tramo, banda), { tramo, banda, calidad: 10, parecido: 10, motivos: [] });
  }
  const techo = (tramo: string, banda: string) => {
    const k = clave(tramo, banda);
    if (!techos.has(k)) techos.set(k, { tramo, banda, calidad: 10, parecido: 10, motivos: [] });
    return techos.get(k)!;
  };
  const limitar = (t: Techo, eje: 'calidad' | 'parecido', valor: number, motivo: string) => {
    t[eje] = Math.min(t[eje], valor);
    t.motivos.push(motivo);
  };
  const incidencias: Incidencia[] = [];
  const medidos = new Set<string>();

  for (const e of evidencia.tramos) {
    const t = techo(e.tramo, e.banda);
    if (!e.referencia || !e.master) continue;
    medidos.add(clave(e.tramo, e.banda));
    const destino = e.segmentId ?? `${e.banda}/${e.tramoMaster}`;
    const base = {
      tiempo: tiempoDe(e.tiempo.master), fotogramas: e.fotogramas, tramo: e.tramo, banda: e.banda,
      ...(e.segmentId ? { segmentId: e.segmentId } : {}),
    };

    const anotaciones = plan.desviacionesAnotadas.filter(a => a.tramo === e.tramo && a.banda === e.banda);
    const anulada = (regla: ReglaAnulable) => anotaciones.some(a => a.anula.includes(regla));
    for (const a of anotaciones) {
      t.motivos.push(`Desviación anotada en el plan («${a.descripcion}»): ${a.motivo} `
        + `Sin techos de ${a.anula.map(r => NOMBRE_REGLA[r]).join(', ')} en esta celda.`);
    }

    const [mr, mm] = [e.referencia.movimiento, e.master.movimiento];
    const rigido = !anulada('movimiento') && esRigido(mm) && !esRigido(mr);
    if (!e.equivalente && !anulada('video')) {
      const motivo = !e.master.videoReal.esVideoReal
        ? `imagen fija animada (residuo local ${coma(e.master.videoReal.residuoLocal)} %)`
        : e.master.movimiento.duplicadoDe !== null ? `el sujeto copiado de ${e.master.movimiento.duplicadoDe}`
        : `vídeo con otra acción (trayectoria ${coma(e.puntuacionTrayectoria ?? 0)}/10)`;
      limitar(t, 'parecido', 3, `Sin vídeo real equivalente a la referencia: ${motivo}.`);
      limitar(t, 'calidad', 5, 'Sin vídeo real equivalente en este tramo.');
      const accion = e.accionReferencia ? `«${e.accionReferencia}»` : `el movimiento medido en ${e.bandaReferencia}/${e.tramo}`;
      incidencias.push(Incidencia.parse({
        ...base, responsable: 'image_operator', capa: 'sujeto', gravedad: 'mayor', origen: 'validador',
        reparacion: `Generar clip Magi 2 con la acción de la referencia (${accion}) solo para ${destino}: el máster tiene ${motivo}.`,
      }));
    }

    if (rigido) {
      incidencias.push(Incidencia.parse({
        ...base, responsable: 'motion_director', capa: 'sujeto', gravedad: 'mayor', origen: 'validador',
        reparacion: `Clip con gesto real para ${destino}: el sujeto no es un recorte animado (rigidez ${coma(mm.rigidez ?? 0)}; la mano y el líquido deben moverse, no desplazarse en bloque).`,
      }));
    }
    if (!anulada('movimiento') && mm.duplicadoDe !== null && mr.duplicadoDe === null) {
      incidencias.push(Incidencia.parse({
        ...base, responsable: 'image_operator', capa: 'sujeto', gravedad: 'mayor', origen: 'validador',
        reparacion: `El sujeto de ${e.banda} reutiliza el de ${mm.duplicadoDe}${mm.duplicado?.espejo ? ' (en espejo)' : ''}: generar su propio clip Magi 2 para ${destino}.`,
      }));
    }

    if (!anulada('movimiento') && e.puntuacionMovimiento !== null && e.puntuacionMovimiento < UMBRAL_MOVIMIENTO) {
      const [r, m] = [e.referencia.movimiento, e.master.movimiento];
      limitar(t, 'parecido', e.puntuacionMovimiento, `Movimiento del sujeto ${coma(e.puntuacionMovimiento)}/10 frente a la referencia.`);
      // Con recorte rígido la incidencia de movimiento es la de rigidez (más concreta): no se repite otra del mismo rol.
      if (!rigido) incidencias.push(Incidencia.parse({
        ...base, responsable: 'motion_director', capa: 'sujeto', origen: 'validador',
        // Una desviación de movimiento no anotada es siempre mayor (spec: desviación no anotada = incidencia mayor).
        gravedad: 'mayor',
        reparacion: `Rehacer el movimiento del sujeto en ${destino}: la referencia va hacia ${r.direccion}`
          + ` (desplazamiento ${coma(redondear(r.desplazamientoRel))} del ancho, ${r.saleDeCuadro ? 'sale' : 'no sale'} de cuadro);`
          + ` el máster va hacia ${m.direccion} (${coma(redondear(m.desplazamientoRel))}, ${m.saleDeCuadro ? 'sale' : 'no sale'}).`,
      }));
    }

    if (e.luz?.supera && !anulada('luz')) {
      const desviacion: Desviacion = {
        tramo: e.tramo, banda: e.banda, descripcion: DESCRIPCION_LUZ, tiempo: base.tiempo, fotogramas: base.fotogramas, anotada: false,
      };
      // La anulación la decide `anula`; sin `luz` en ninguna anotación de la celda, la desviación de luz es no anotada.
      const nuevas = marcarDesviacionesNoAnotadas([desviacion], { desviacionesAnotadas: [] });
      if (nuevas.length > 0) {
        limitar(t, 'parecido', 5, `Luz/paleta distinta de la referencia sin desviación anotada (luminancia ${coma(e.luz.distanciaLuminancia)}, paleta ${coma(e.luz.distanciaPaleta)}).`);
        incidencias.push(...nuevas.map(i => Incidencia.parse({ ...i, ...(e.segmentId ? { segmentId: e.segmentId } : {}) })));
      }
    }
  }

  for (const r of evidencia.rotulos) {
    const tip = r.tipografia;
    for (const tramo of r.tramos) {
      const t = () => techo(tramo, r.banda);
      const tramoEv = evidencia.tramos.find(e => e.tramo === tramo && e.banda === r.banda);
      if (!tramoEv) {
        // Sin evidencia del tramo no hay tiempo ni fotogramas que citar: la celda queda sin verificar y no se inventa incidencia.
        const c = t();
        limitar(c, 'calidad', 0, `UNVERIFIED: el rótulo «${r.texto}» está en ${tramo}/${r.banda}, que no tiene evidencia de tramo.`);
        limitar(c, 'parecido', 0, 'UNVERIFIED: tramo sin evidencia.');
        continue;
      }
      const segmentId = r.segmentId ?? tramoEv?.segmentId;
      const base = {
        tiempo: tiempoDe(tramoEv.tiempo.master),
        fotogramas: tip.fotogramas.length ? tip.fotogramas : tramoEv.fotogramas,
        tramo, banda: r.banda, ...(segmentId ? { segmentId } : {}),
      };
      if (tip.errorAnchoPct === null) {
        limitar(t(), 'calidad', 0, `UNVERIFIED: no se pudo medir la tinta del rótulo «${r.texto}».`);
      } else if (tip.errorAnchoPct > ERROR_TIPOGRAFICO_MAX_PCT) {
        const f = tip.fuenteEsperada;
        limitar(t(), 'calidad', 6, `Tipografía de «${r.texto}»: error de ancho ${coma(tip.errorAnchoPct)} % > ${ERROR_TIPOGRAFICO_MAX_PCT} %.`);
        incidencias.push(Incidencia.parse({
          ...base, responsable: 'editor', capa: 'texto', gravedad: 'mayor', origen: 'validador',
          reparacion: `Componer «${r.texto}» con ${f.familia}${f.peso ? ` ${f.peso}` : ''} a ${coma(redondear(f.cuerpoPx))} px, la fuente medida en la referencia`
            + ` (ancho de tinta esperado ${coma(redondear(tip.anchoEsperadoPx, 1))} px; medido ${coma(tip.caja?.ancho ?? 0)} px, error ${coma(tip.errorAnchoPct)} %).`,
        }));
      }
    }
    for (const c of r.capas) {
      if (c.rotuloDelante !== true || c.referenciaDelante === true) continue;
      const t = techo(c.tramo, r.banda);
      limitar(t, 'calidad', 5, `El rótulo «${r.texto}» queda delante del sujeto (la referencia lo pone detrás).`);
      limitar(t, 'parecido', 5, 'Orden de capas rótulo/sujeto distinto de la referencia.');
      const segmentId = c.segmentId ?? r.segmentId;
      incidencias.push(Incidencia.parse({
        tiempo: c.tiempo, fotogramas: c.fotogramas.length ? c.fotogramas : r.tipografia.fotogramas.length ? r.tipografia.fotogramas : [0],
        tramo: c.tramo, banda: r.banda, ...(segmentId ? { segmentId } : {}),
        responsable: 'editor', capa: 'texto', gravedad: 'mayor', origen: 'validador',
        reparacion: `Separar capas en ${segmentId ?? `${r.banda}/${c.tramo}`}: máscara del sujeto y rótulo detrás («${r.texto}» sigue entero mientras el sujeto cruza su caja).`,
      }));
    }
  }

  for (const { tramo, banda } of evidencia.esperados) {
    if (medidos.has(clave(tramo, banda))) continue;
    const t = techo(tramo, banda);
    t.calidad = 0;
    t.parecido = 0;
    t.motivos.push(`UNVERIFIED: sin evidencia medida de ${tramo}/${banda}.`);
  }
  return { techos: [...techos.values()], incidencias };
}

/**
 * La misma crítica con cada puntuación = min(nota del modelo, techo de evidencia). Una puntuación sin techo para su tramo/banda
 * queda en 0 (UNVERIFIED). Las incidencias de evidencia se añaden sin duplicar.
 *
 * Claves: `Puntuacion.tramo` debe ser el id del tramo de la **referencia** (arrastre, elaboracion, servicio) y `Puntuacion.banda`
 * el id de la banda del **máster** (clover-club, old-fashioned, espresso-martini), las mismas de `EvidenciaComparada.esperados`
 * (ver `claveDeTecho`). Un crítico que puntúe con otras claves queda en 0.
 */
export function aplicarTechos(critica: CriticaComparada, techos: TechosDeEvidencia): CriticaComparada {
  const puntuaciones = critica.puntuaciones.map(p => {
    const t = techos.techos.find(x => claveDeTecho(x.tramo, x.banda) === claveDeTecho(p.tramo, p.banda));
    return { ...p, calidad: Math.min(p.calidad, t?.calidad ?? 0), parecido: Math.min(p.parecido, t?.parecido ?? 0) };
  });
  const vistas = new Set(critica.incidencias.map(claveIncidencia));
  const nuevas = techos.incidencias.filter(i => {
    const k = claveIncidencia(i);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
  return { ...critica, puntuaciones, incidencias: [...critica.incidencias, ...nuevas] };
}
