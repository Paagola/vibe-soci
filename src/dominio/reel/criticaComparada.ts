import { z } from 'zod';
import type { VisualReviewReport } from './contratos/revision.js';
import type { RevisionCreativa } from './revisionCreativa.js';
import { RolDeAgente } from './roles.js';

export const Incidencia = z.strictObject({
  tiempo: z.union([z.string().min(1), z.number().nonnegative()]),
  fotogramas: z.union([z.string().min(1), z.array(z.number().int().nonnegative()).min(1)]),
  responsable: RolDeAgente,
  reparacion: z.string().min(1),
  gravedad: z.enum(['mayor', 'menor']),
  tramo: z.string().min(1),
  banda: z.string().min(1),
  origen: z.enum(['critico', 'validador', 'desviacion_no_anotada']),
  segmentId: z.string().min(1).optional(),
  capa: z.enum(['fondo', 'texto', 'sujeto', 'audio']).optional(),
});
export type Incidencia = z.infer<typeof Incidencia>;

export const Puntuacion = z.strictObject({
  tramo: z.string().min(1),
  banda: z.string().min(1),
  calidad: z.number().min(0).max(10),
  parecido: z.number().min(0).max(10),
});
export type Puntuacion = z.infer<typeof Puntuacion>;

export const CriticaComparada = z.strictObject({
  critico: z.enum(['fidelidad', 'editorial']),
  puntuaciones: z.array(Puntuacion),
  incidencias: z.array(Incidencia),
});
export type CriticaComparada = z.infer<typeof CriticaComparada>;

export const Desviacion = z.strictObject({
  tramo: z.string().min(1),
  banda: z.string().min(1),
  descripcion: z.string().min(1),
  tiempo: Incidencia.shape.tiempo,
  fotogramas: Incidencia.shape.fotogramas,
  anotada: z.boolean(),
  motivo: z.string().optional(),
});
export type Desviacion = z.infer<typeof Desviacion>;

/**
 * Reglas de comparación con la referencia que una desviación anotada puede anular en su celda (`techosDeEvidencia`):
 * `luz` = regla 5 (luz/paleta); `movimiento` = regla 2 (movimiento, recorte rígido y sujeto duplicado); `video` = regla 1
 * (sin vídeo real equivalente). Tipografía, capas, UNVERIFIED y el validador técnico no se pueden anular.
 */
export const ReglaAnulable = z.enum(['luz', 'movimiento', 'video']);
export type ReglaAnulable = z.infer<typeof ReglaAnulable>;

export const DesviacionAnotada = z.strictObject({
  tramo: z.string().min(1), banda: z.string().min(1), descripcion: z.string().min(1),
  /** Por qué se acepta la desviación: obligatorio. Una anotación sin motivo no es una decisión (ruling Fase 8, tarea 8). */
  motivo: z.string().trim().min(1),
  /** Qué reglas anula en su celda, explícitamente: una anotación no anula nada que no nombre. */
  anula: z.array(ReglaAnulable).min(1),
});
export type DesviacionAnotada = z.infer<typeof DesviacionAnotada>;

export const PlanAnotado = z.strictObject({
  desviacionesAnotadas: z.array(DesviacionAnotada),
});
export type PlanAnotado = z.infer<typeof PlanAnotado>;

/** Desviación que un corte supera por anotación: viaja en cada ronda, en el resultado del bucle y en la parada. */
export const DesviacionAceptada = DesviacionAnotada.pick({ tramo: true, banda: true, motivo: true, anula: true });
export type DesviacionAceptada = z.infer<typeof DesviacionAceptada>;

/** Las anotaciones de uno o varios planes como desviaciones aceptadas, sin repetir (tramo, banda, motivo, anula). */
export function desviacionesAceptadasDe(...planes: PlanAnotado[]): DesviacionAceptada[] {
  const vistas = new Set<string>();
  const salida: DesviacionAceptada[] = [];
  for (const plan of planes) {
    for (const { tramo, banda, motivo, anula } of PlanAnotado.parse(plan).desviacionesAnotadas) {
      const k = JSON.stringify([tramo, banda, motivo, anula]);
      if (vistas.has(k)) continue;
      vistas.add(k);
      salida.push({ tramo, banda, motivo, anula });
    }
  }
  return salida;
}

/** Clave de igualdad de incidencias (la misma reparación del mismo rol, capa y origen en la misma celda). */
export const claveIncidencia = (i: Incidencia): string =>
  JSON.stringify([i.tramo, i.banda, i.responsable, i.capa ?? null, i.origen, i.reparacion]);

/** Incidencias sin repetir por `claveIncidencia`, en el orden de su primera aparición. */
export function deduplicarIncidencias(incidencias: readonly Incidencia[]): Incidencia[] {
  const vistas = new Set<string>();
  return incidencias.filter((i) => {
    const k = claveIncidencia(i);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

export function marcarDesviacionesNoAnotadas(desviaciones: Desviacion[], plan: PlanAnotado): Incidencia[] {
  return desviaciones.flatMap((d) => {
    const enPlan = plan.desviacionesAnotadas.some(
      (a) => a.tramo === d.tramo && a.banda === d.banda && a.descripcion === d.descripcion);
    if (enPlan) return [];
    const reparacion = d.anotada
      ? `La desviación "${d.descripcion}" se marcó como anotada pero no figura en el plan: anotarla en el plan con motivo o corregirla en el tramo ${d.tramo}, banda ${d.banda}.`
      : `Eliminar o anotar en el plan con motivo la desviación "${d.descripcion}" en el tramo ${d.tramo}, banda ${d.banda}.`;
    return [{
      tiempo: d.tiempo,
      fotogramas: d.fotogramas,
      responsable: 'editor' as const,
      reparacion,
      gravedad: 'mayor' as const,
      tramo: d.tramo,
      banda: d.banda,
      origen: 'desviacion_no_anotada' as const,
    }];
  });
}

type IssueDeRevision = VisualReviewReport['issues'][number];

function segundosDe(texto: string): number {
  const partes = texto.trim().split(':');
  if (partes.length > 3 || partes.some((p) => !/^\d+(\.\d+)?$/.test(p))) throw new Error(`Tiempo no interpretable: "${texto}".`);
  return partes.reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** Intervalo en segundos de `Incidencia.tiempo` (número, «s», «s-s» o «mm:ss-mm:ss»). */
export function rangoDeTiempo(tiempo: Incidencia['tiempo']): [number, number] {
  if (typeof tiempo === 'number') return [tiempo, tiempo];
  const [a, b] = tiempo.split('-');
  const desde = segundosDe(a ?? '');
  return [desde, b === undefined ? desde : segundosDe(b)];
}

function fotogramasDe(f: Incidencia['fotogramas']): number[] {
  if (typeof f !== 'string') return [...f];
  const partes = f.split('-').map((p) => p.trim());
  if (partes.length > 2 || partes.some((p) => !/^\d+$/.test(p))) throw new Error(`Fotogramas no interpretables: "${f}".`);
  return partes.map(Number);
}

/** Convierte una incidencia de crítica en un elemento de `VisualReviewReport.issues`. */
export function aIssueDeRevision(incidencia: Incidencia, issueId: string): IssueDeRevision {
  const [timecodeIn, timecodeOut] = rangoDeTiempo(incidencia.tiempo);
  return {
    issueId,
    severity: incidencia.gravedad === 'mayor' ? 'major' : 'minor',
    description: `Incidencia de ${incidencia.origen} en ${incidencia.tramo}/${incidencia.banda}.`,
    timecodeIn,
    timecodeOut,
    evidenceFrames: fotogramasDe(incidencia.fotogramas),
    sourceRefs: [],
    repairOwner: incidencia.responsable,
    suggestedRepair: incidencia.reparacion,
    regeneratingRequired: incidencia.capa === undefined && incidencia.responsable === 'image_operator',
  };
}

export const UMBRAL = 8.5;

export const ResultadoPase = z.strictObject({ aprobado: z.boolean(), motivos: z.array(z.string()) });
export type ResultadoPase = z.infer<typeof ResultadoPase>;

const coma = (n: number): string => String(n).replace('.', ',');
const Validacion = z.looseObject({ valido: z.boolean() });

export function criterioDePase(
  criticas: CriticaComparada[], validacion: { valido: boolean; fallos?: readonly unknown[] }, revision?: RevisionCreativa,
): ResultadoPase {
  const valida = Validacion.safeParse(validacion).data?.valido === true;
  const motivos: string[] = [];
  for (const critico of ['fidelidad', 'editorial'] as const) {
    const delCritico = criticas.filter((c) => c.critico === critico);
    const puntuaciones = delCritico.flatMap((c) => c.puntuaciones);
    if (puntuaciones.length === 0) {
      motivos.push(`Falta la crítica de ${critico}: sin puntuaciones.`);
      continue;
    }
    for (const p of puntuaciones) {
      if (!(p.calidad >= UMBRAL)) motivos.push(`${critico}: calidad ${coma(p.calidad)} < ${coma(UMBRAL)} en ${p.tramo}/${p.banda}.`);
      if (!revision && !(p.parecido >= UMBRAL)) motivos.push(`${critico}: parecido ${coma(p.parecido)} < ${coma(UMBRAL)} en ${p.tramo}/${p.banda}.`);
    }
  }
  const mayores = criticas.flatMap((c) => c.incidencias).filter((i) => i.gravedad === 'mayor');
  if (mayores.length > 0) motivos.push(`${mayores.length} incidencia(s) de gravedad mayor.`);
  if (!valida) motivos.push('El validador técnico del máster no es válido.');
  if (revision) {
    for (const rasgo of revision.fidelidad.rasgos) {
      if (rasgo.estado !== 'conservado') motivos.push(`Rasgo elegido «${rasgo.nombre}»: ${rasgo.evidencia}`);
    }
    for (const cambio of revision.cambios) {
      if (cambio.verificacion?.estado === 'pendiente') motivos.push(`El cambio «${cambio.propuesta}» sigue pendiente de verificar: ${cambio.valor}`);
      if (cambio.evaluacion === 'empeora') motivos.push(`El cambio «${cambio.propuesta}» empeora la pieza: ${cambio.valor}`);
    }
    if (revision.similitud.estado !== 'dentro_del_limite') {
      const prefijo = revision.similitud.estado === 'supera_el_limite' ? 'Incidencia mayor: supera el límite de similitud.' : 'Límite de similitud sin verificar.';
      motivos.push(`${prefijo} ${revision.similitud.evidencia.join(' ')}`);
    }
  }
  return { aprobado: motivos.length === 0, motivos };
}

export const RondaBucle = z.strictObject({
  ronda: z.int().positive(),
  criterio: ResultadoPase,
  incidencias: z.array(Incidencia),
  corte: z.string().min(1),
  /** Desviaciones que el plan de esa ronda acepta por anotación (vacío si el plan no anota nada). */
  desviacionesAceptadas: z.array(DesviacionAceptada).default([]),
});
export type RondaBucle = z.infer<typeof RondaBucle>;
export interface DecisionBucle {
  accion: 'continuar' | 'aprobado' | 'parada_humana';
  ronda: number;
  parada?: { tipo: 'revision_creativa'; corte: string; incidencias: Incidencia[]; desviacionesAceptadas: DesviacionAceptada[] };
}

export const MAX_RONDAS = 3;

export function decidirBucle(entrada: z.input<typeof RondaBucle>[]): DecisionBucle {
  const rondas = z.array(RondaBucle).parse(entrada);
  if (rondas.length === 0) throw new Error('decidirBucle: la lista de rondas está vacía.');
  if (rondas.length > MAX_RONDAS) throw new Error(`decidirBucle: se supera el máximo de ${MAX_RONDAS} rondas.`);
  rondas.forEach((r, i) => {
    if (r.ronda !== i + 1) throw new Error(`decidirBucle: la ronda en la posición ${i + 1} debe numerarse ${i + 1}, no ${r.ronda}.`);
  });
  const ultima = rondas[rondas.length - 1]!;
  if (ultima.criterio.aprobado) return { accion: 'aprobado', ronda: ultima.ronda };
  if (rondas.length < MAX_RONDAS) return { accion: 'continuar', ronda: ultima.ronda };
  return {
    accion: 'parada_humana',
    ronda: ultima.ronda,
    parada: {
      tipo: 'revision_creativa', corte: ultima.corte,
      incidencias: deduplicarIncidencias(rondas.flatMap((r) => r.incidencias)),
      desviacionesAceptadas: ultima.desviacionesAceptadas,
    },
  };
}
