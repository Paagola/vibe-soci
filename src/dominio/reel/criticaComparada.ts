import { z } from 'zod';

export const Responsable = z.enum(['hydrogen-fidelidad', 'hydrogen-editorial', 'montaje', 'generacion', 'validador']);

export const Incidencia = z.strictObject({
  tiempo: z.union([z.string().min(1), z.number().nonnegative()]),
  fotogramas: z.union([z.string().min(1), z.array(z.number().int().nonnegative()).min(1)]),
  responsable: Responsable,
  reparacion: z.string().min(1),
  gravedad: z.enum(['mayor', 'menor']),
  tramo: z.string().min(1),
  banda: z.string().min(1),
  origen: z.enum(['critico', 'validador', 'desviacion_no_anotada']),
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
  anotada: z.boolean(),
  motivo: z.string().optional(),
});
export type Desviacion = z.infer<typeof Desviacion>;

export const PlanAnotado = z.strictObject({
  desviacionesAnotadas: z.array(z.strictObject({
    tramo: z.string().min(1), banda: z.string().min(1), descripcion: z.string().min(1),
  })),
});
export type PlanAnotado = z.infer<typeof PlanAnotado>;

export function marcarDesviacionesNoAnotadas(desviaciones: Desviacion[], plan: PlanAnotado): Incidencia[] {
  return desviaciones
    .filter((d) => !d.anotada && !plan.desviacionesAnotadas.some(
      (a) => a.tramo === d.tramo && a.banda === d.banda && a.descripcion === d.descripcion))
    .map((d) => ({
      tiempo: `tramo ${d.tramo}`,
      fotogramas: `tramo ${d.tramo}`,
      responsable: 'montaje' as const,
      reparacion: `Eliminar o anotar en el plan la desviación "${d.descripcion}" en el tramo ${d.tramo}, banda ${d.banda}.`,
      gravedad: 'mayor' as const,
      tramo: d.tramo,
      banda: d.banda,
      origen: 'desviacion_no_anotada' as const,
    }));
}

const UMBRAL = 8.5;

export interface ResultadoPase { aprobado: boolean; motivos: string[] }

export function criterioDePase(criticas: CriticaComparada[], validacion: { valido: boolean; fallos?: readonly unknown[] }): ResultadoPase {
  const motivos: string[] = [];
  for (const critico of ['fidelidad', 'editorial'] as const) {
    const delCritico = criticas.filter((c) => c.critico === critico);
    const puntuaciones = delCritico.flatMap((c) => c.puntuaciones);
    if (puntuaciones.length === 0) {
      motivos.push(`Falta la crítica de ${critico}: sin puntuaciones.`);
      continue;
    }
    for (const p of puntuaciones) {
      if (p.calidad < UMBRAL) motivos.push(`${critico}: calidad ${p.calidad} < ${UMBRAL} en ${p.tramo}/${p.banda}.`);
      if (p.parecido < UMBRAL) motivos.push(`${critico}: parecido ${p.parecido} < ${UMBRAL} en ${p.tramo}/${p.banda}.`);
    }
  }
  const mayores = criticas.flatMap((c) => c.incidencias).filter((i) => i.gravedad === 'mayor');
  if (mayores.length > 0) motivos.push(`${mayores.length} incidencia(s) de gravedad mayor.`);
  if (!validacion.valido) motivos.push('El validador técnico del máster no es válido.');
  return { aprobado: motivos.length === 0, motivos };
}

export interface RondaBucle { ronda: number; criterio: ResultadoPase; incidencias: Incidencia[]; corte: string }
export interface DecisionBucle {
  accion: 'continuar' | 'aprobado' | 'parada_humana';
  ronda: number;
  parada?: { tipo: 'revision_creativa'; corte: string; incidencias: Incidencia[] };
}

export const MAX_RONDAS = 3;

export function decidirBucle(rondas: RondaBucle[]): DecisionBucle {
  const ultima = rondas[rondas.length - 1];
  if (!ultima) return { accion: 'continuar', ronda: 0 };
  if (ultima.criterio.aprobado) return { accion: 'aprobado', ronda: ultima.ronda };
  if (rondas.length < MAX_RONDAS) return { accion: 'continuar', ronda: ultima.ronda };
  return {
    accion: 'parada_humana',
    ronda: ultima.ronda,
    parada: { tipo: 'revision_creativa', corte: ultima.corte, incidencias: rondas.flatMap((r) => r.incidencias) },
  };
}
