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
import { type CriticaComparada, type Desviacion, Incidencia, marcarDesviacionesNoAnotadas, type PlanAnotado } from './criticaComparada.js';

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

export const MedidaDeMovimiento = z.strictObject({
  direccion: z.enum(['izquierda', 'derecha', 'ninguna']),
  /** Desplazamiento horizontal neto del centroide de la energía de movimiento, en fracción del ancho (negativo = izquierda). */
  desplazamientoRel: z.number().min(-1).max(1),
  saleDeCuadro: z.boolean(),
  /** Fracción media de píxeles de la banda que cambian entre fotogramas (0–1). */
  energiaMedia: z.number().min(0).max(1),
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

export const EvidenciaComparada = z.strictObject({
  referencia: z.strictObject({ ruta: Id }),
  master: z.strictObject({ ruta: Id, fps: z.number().positive() }),
  /** Rejilla tramo × banda que debe tener evidencia; lo que falte queda UNVERIFIED. */
  esperados: z.array(z.strictObject({ tramo: Id, banda: Id })).min(1),
  tramos: z.array(EvidenciaDeTramo),
  rotulos: z.array(EvidenciaDeRotulo),
});
export type EvidenciaComparada = z.infer<typeof EvidenciaComparada>;

const redondear = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/**
 * Parecido del movimiento del sujeto (0–10): 10 × (0,4·dirección + 0,3·salida + 0,3·amplitud).
 * - dirección: 1 si coincide (izquierda/derecha/ninguna).
 * - salida: 1 si coincide `saleDeCuadro`.
 * - amplitud: si los dos se desplazan en la misma dirección, min/max de |desplazamientoRel|; si ninguno se desplaza,
 *   min/max de `energiaMedia` (quieto frente a agitado no es lo mismo); con direcciones distintas, 0.
 */
export function puntuarMovimiento(ref: MedidaDeMovimiento, master: MedidaDeMovimiento): number {
  const direccion = ref.direccion === master.direccion ? 1 : 0;
  const salida = ref.saleDeCuadro === master.saleDeCuadro ? 1 : 0;
  const proporcion = (a: number, b: number) => {
    const [p, q] = [Math.abs(a), Math.abs(b)];
    return Math.max(p, q) < 1e-6 ? 1 : Math.min(p, q) / Math.max(p, q);
  };
  const amplitud = direccion === 0 ? 0
    : ref.direccion === 'ninguna' ? proporcion(ref.energiaMedia, master.energiaMedia)
    : proporcion(ref.desplazamientoRel, master.desplazamientoRel);
  return redondear(10 * (0.4 * direccion + 0.3 * salida + 0.3 * amplitud), 1);
}

function distanciaDePaletas(a: MedidaDeBanda['luz']['paleta'], b: MedidaDeBanda['luz']['paleta']): number {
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

export interface Techo { tramo: string; banda: string; calidad: number; parecido: number; motivos: string[] }
export interface TechosDeEvidencia { techos: Techo[]; incidencias: Incidencia[] }

const DESCRIPCION_LUZ = 'Luz y paleta del tramo distintas de la referencia (medida determinista).';
const coma = (n: number) => String(n).replace('.', ',');
const tiempoDe = (i: { tIn: number; tOut: number }) => `${i.tIn.toFixed(2)}-${i.tOut.toFixed(2)}`;

/**
 * Techos de nota e incidencias a partir de la evidencia medida. Reglas:
 * 1. Vídeo real: la referencia es vídeo real y el máster no (imagen fija animada) ⇒ parecido ≤ 3, calidad ≤ 5; incidencia mayor
 *    de `image_operator`, capa sujeto, para regenerar ese segmento con Magi 2 (nunca el reel entero).
 * 2. Movimiento: `puntuacionMovimiento` < 8,5 ⇒ parecido ≤ puntuación; incidencia de `motion_director`, capa sujeto (mayor si < 6).
 * 3. Tipografía: error de ancho de tinta > 3 % ⇒ calidad ≤ 6 en cada tramo/banda del rótulo; incidencia mayor de `editor`, capa
 *    texto, con la familia, el peso y el cuerpo medidos en la referencia.
 * 4. Capas: el rótulo sigue entero mientras el sujeto cruza su caja y en la referencia no ⇒ calidad ≤ 5, parecido ≤ 5;
 *    incidencia mayor de `editor`, capa texto: máscara del sujeto y rótulo detrás.
 * 5. Luz/paleta por encima de `UMBRAL_LUZ` ⇒ desviación detectada. Si el plan anota una desviación en ese tramo/banda, no hay
 *    techo por esta regla; si no, parecido ≤ 5 e incidencia mayor vía `marcarDesviacionesNoAnotadas`.
 * 6. Un tramo/banda esperado sin evidencia medida ⇒ techo 0 con motivo UNVERIFIED (skill critica-de-fidelidad).
 */
export function techosDeEvidencia(entrada: EvidenciaComparada, plan: PlanAnotado): TechosDeEvidencia {
  const evidencia = EvidenciaComparada.parse(entrada);
  const techos = new Map<string, Techo>();
  const clave = (tramo: string, banda: string) => `${tramo}\u0000${banda}`;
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

    if (e.referencia.videoReal.esVideoReal && !e.master.videoReal.esVideoReal) {
      limitar(t, 'parecido', 3, `Imagen fija animada (residuo local ${coma(e.master.videoReal.residuoLocal)} %) donde la referencia es vídeo real.`);
      limitar(t, 'calidad', 5, 'Imagen fija animada en un tramo de vídeo.');
      incidencias.push(Incidencia.parse({
        ...base, responsable: 'image_operator', capa: 'sujeto', gravedad: 'mayor', origen: 'validador',
        reparacion: `Generar clip Magi 2 real para ${destino} (la referencia es vídeo con movimiento local; el máster es una imagen fija con zoom o paneo). Solo este segmento.`,
      }));
    }

    if (e.puntuacionMovimiento !== null && e.puntuacionMovimiento < UMBRAL_MOVIMIENTO) {
      const [r, m] = [e.referencia.movimiento, e.master.movimiento];
      limitar(t, 'parecido', e.puntuacionMovimiento, `Movimiento del sujeto ${coma(e.puntuacionMovimiento)}/10 frente a la referencia.`);
      incidencias.push(Incidencia.parse({
        ...base, responsable: 'motion_director', capa: 'sujeto', origen: 'validador',
        gravedad: e.puntuacionMovimiento < 6 ? 'mayor' : 'menor',
        reparacion: `Rehacer el movimiento del sujeto en ${destino}: la referencia va hacia ${r.direccion}`
          + ` (desplazamiento ${coma(redondear(r.desplazamientoRel))} del ancho, ${r.saleDeCuadro ? 'sale' : 'no sale'} de cuadro);`
          + ` el máster va hacia ${m.direccion} (${coma(redondear(m.desplazamientoRel))}, ${m.saleDeCuadro ? 'sale' : 'no sale'}).`,
      }));
    }

    if (e.luz?.supera) {
      const anotacion = plan.desviacionesAnotadas.find(a => a.tramo === e.tramo && a.banda === e.banda);
      const desviacion: Desviacion = {
        tramo: e.tramo, banda: e.banda, descripcion: anotacion?.descripcion ?? DESCRIPCION_LUZ,
        tiempo: base.tiempo, fotogramas: base.fotogramas, anotada: anotacion !== undefined,
      };
      const nuevas = marcarDesviacionesNoAnotadas([desviacion], plan);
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
      const segmentId = r.segmentId ?? tramoEv?.segmentId;
      const base = {
        tiempo: tramoEv ? tiempoDe(tramoEv.tiempo.master) : '0',
        fotogramas: tip.fotogramas.length ? tip.fotogramas : (tramoEv?.fotogramas ?? [0]),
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

const claveIncidencia = (i: Incidencia) => JSON.stringify([i.tramo, i.banda, i.responsable, i.capa ?? null, i.origen, i.reparacion]);

/**
 * La misma crítica con cada puntuación = min(nota del modelo, techo de evidencia). Una puntuación sin techo para su tramo/banda
 * queda en 0 (UNVERIFIED). Las incidencias de evidencia se añaden sin duplicar.
 */
export function aplicarTechos(critica: CriticaComparada, techos: TechosDeEvidencia): CriticaComparada {
  const puntuaciones = critica.puntuaciones.map(p => {
    const t = techos.techos.find(x => x.tramo === p.tramo && x.banda === p.banda);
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
