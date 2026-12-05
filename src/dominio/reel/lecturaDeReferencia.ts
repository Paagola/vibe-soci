import { z } from 'zod';
import { FichaReferencia } from '../referencia.js';
import { Id, Texto } from './contratos/comun.js';
import type { ConceptoDeReel } from './contratos/conceptos.js';
import type { AnalisisDeReferencia } from './contratos/referencia.js';

const IntervaloDeReferencia = z.strictObject({
  tramoId: Id, bandaId: Id.optional(), tIn: z.number().nonnegative(), tOut: z.number().positive(),
}).refine(({ tIn, tOut }) => tIn < tOut, 'El intervalo debe tener duración positiva.');

const RasgoDeReferencia = z.strictObject({
  id: Id, descripcion: Texto, evidencia: z.array(IntervaloDeReferencia).min(1),
});

export const EleccionDeLectura = z.strictObject({
  conservarIds: z.array(Id), gustoManager: z.string().trim().min(1).max(2000).optional(),
});
export type EleccionDeLectura = z.infer<typeof EleccionDeLectura>;

export const LecturaDeReferencia = EleccionDeLectura.extend({
  fichas: z.array(z.strictObject({ tramoId: Id, bandaId: Id, ficha: FichaReferencia })).min(1),
  mecanismos: z.array(RasgoDeReferencia.extend({ tipo: z.enum(['gancho', 'revelado', 'ritmo', 'contraste', 'emocion']) })).min(1),
  recursos: z.array(RasgoDeReferencia),
  descartes: z.array(z.strictObject({ id: Id, descripcion: Texto, motivo: Texto })),
}).superRefine((lectura, ctx) => {
  const ids = [...lectura.mecanismos, ...lectura.recursos].map(r => r.id);
  const conocidos = new Set(ids);
  if (conocidos.size !== ids.length) ctx.addIssue({ code: 'custom', path: ['mecanismos'], message: 'Los rasgos necesitan IDs únicos.' });
  if (lectura.conservarIds.some(id => !conocidos.has(id)) || new Set(lectura.conservarIds).size !== lectura.conservarIds.length) {
    ctx.addIssue({ code: 'custom', path: ['conservarIds'], message: 'Elige rasgos conocidos y cita cada uno una sola vez.' });
  }
});
export type LecturaDeReferencia = z.infer<typeof LecturaDeReferencia>;

type Tramo = AnalisisDeReferencia['tramos'][number];
const intervalo = (tramo: Tramo, bandaId?: string) => ({
  tramoId: tramo.id, tIn: tramo.tIn, tOut: tramo.tOut, ...(bandaId ? { bandaId } : {}),
});
const cantidad = (n: number) => n === 3 ? 'tres' : String(n);

/** Proyecta la evidencia del analista existente, sin volver a mirar el vídeo ni llamar a un modelo. */
export function leerReferencia(analisis: AnalisisDeReferencia): LecturaDeReferencia {
  const { tramos, bandas, decisiones } = analisis;
  const apertura = tramos[0]!;
  const primeraBanda = apertura.porBanda[0]!;
  const mecanismos: LecturaDeReferencia['mecanismos'] = [{
    id: 'gancho-apertura', tipo: 'gancho', descripcion: primeraBanda.ficha.porQueFunciona,
    evidencia: [intervalo(apertura, primeraBanda.bandaId)],
  }];
  const revelados = tramos.flatMap(tramo => tramo.porBanda
    .filter(b => b.queHaceElTexto.estado === 'aparece' && b.ficha.mecanismos.includes('PALABRA_DETRAS'))
    .map(b => ({ evidencia: intervalo(tramo, b.bandaId), descripcion: b.queHaceElTexto.como })));
  if (revelados.length) mecanismos.push({
    id: 'revelado-por-capas', tipo: 'revelado',
    descripcion: `Revelado por capas. ${revelados[0]!.descripcion}`,
    evidencia: revelados.map(r => r.evidencia),
  });

  mecanismos.push({ id: 'ritmo-tramos', tipo: 'ritmo',
    descripcion: tramos.length === 1 ? 'Ritmo de un solo tramo.' : `Ritmo de ${cantidad(tramos.length)} tramos: ${tramos.map(t => t.id).join(', ')}.`,
    evidencia: tramos.map(t => intervalo(t)),
  });
  const contraste = tramos.find(t => t.porBanda.some(b => b.bandaId === primeraBanda.bandaId && b.fondo !== primeraBanda.fondo));
  const fondo = contraste?.porBanda.find(b => b.bandaId === primeraBanda.bandaId)?.fondo;
  if (contraste && fondo) mecanismos.push({ id: 'contraste-fondos', tipo: 'contraste',
    descripcion: `Contraste de fondos. ${primeraBanda.fondo} ${fondo}`,
    evidencia: [intervalo(apertura, primeraBanda.bandaId), intervalo(contraste, primeraBanda.bandaId)],
  });
  if (primeraBanda.ficha.lecturaFotografica) mecanismos.push({ id: 'emocion-del-gesto', tipo: 'emocion',
    descripcion: primeraBanda.ficha.lecturaFotografica.sensacion, evidencia: [intervalo(apertura, primeraBanda.bandaId)],
  });

  return LecturaDeReferencia.parse({
    fichas: tramos.flatMap(t => t.porBanda.map(b => ({ tramoId: t.id, bandaId: b.bandaId, ficha: b.ficha }))),
    mecanismos,
    recursos: bandas.length > 1 ? [{ id: 'montaje-en-bandas',
      descripcion: `Montaje en ${cantidad(bandas.length)} bandas: ${bandas.map(b => b.id).join(', ')}.`,
      evidencia: tramos.map(t => intervalo(t)),
    }] : [],
    conservarIds: [],
    descartes: decisiones.flatMap((d, i) => d.accion === 'descartar'
      ? [{ id: `descarte-analisis-${i}`, descripcion: d.elemento, motivo: d.motivo }] : []),
  });
}

export function elegirRasgos(lectura: LecturaDeReferencia, eleccion: EleccionDeLectura): LecturaDeReferencia {
  const rasgos = [...lectura.mecanismos, ...lectura.recursos];
  const conocidos = new Set(rasgos.map(r => r.id));
  const conservar = new Set(eleccion.conservarIds);
  return LecturaDeReferencia.parse({
    ...lectura, gustoManager: eleccion.gustoManager,
    conservarIds: [...conservar].sort(),
    descartes: [
      ...lectura.descartes.filter(d => !conocidos.has(d.id)),
      ...rasgos.filter(r => !conservar.has(r.id)).map(({ id, descripcion }) => ({ id, descripcion, motivo: 'No elegido para conservar.' })),
    ],
  });
}

export function validarConceptoParaLectura(concepto: ConceptoDeReel, lectura?: LecturaDeReferencia): void {
  if (!lectura) return;
  const conserva = new Set(concepto.conserva);
  if (!concepto.conserva || conserva.size !== concepto.conserva.length || conserva.size !== lectura.conservarIds.length
    || !lectura.conservarIds.every(id => conserva.has(id)) || !concepto.cambia?.length || !concepto.porQueCambia) {
    throw new Error(`El concepto ${concepto.id} debe declarar exactamente los rasgos elegidos, qué cambia y por qué.`);
  }
}
