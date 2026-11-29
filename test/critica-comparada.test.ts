import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aIssueDeRevision, criterioDePase, decidirBucle, marcarDesviacionesNoAnotadas, PlanAnotado,
  type CriticaComparada, type Incidencia,
} from '../src/dominio/reel/criticaComparada.js';
import { VisualReviewReport } from '../src/dominio/reel/contratos/revision.js';

const IssueDeRevision = VisualReviewReport.shape.issues.element;

const ok = { valido: true, fallos: [] };
const crit = (critico: 'fidelidad' | 'editorial', calidad = 9, parecido = 9, extra: Partial<CriticaComparada> = {}): CriticaComparada => ({
  critico,
  puntuaciones: [{ tramo: 't1', banda: 'b1', calidad, parecido }, { tramo: 't2', banda: 'b1', calidad: 9, parecido: 9 }],
  incidencias: [],
  ...extra,
});
const inc = (tramo = 't1'): Incidencia => ({
  tiempo: '00:03', fotogramas: '90-95', responsable: 'editor', reparacion: 'rehacer', gravedad: 'menor',
  tramo, banda: 'b1', origen: 'critico',
});
const aprueba = criterioDePase([crit('fidelidad'), crit('editorial')], ok);
const falla = { aprobado: false, motivos: ['x'] };

const dev = { tramo: 't1', banda: 'b1', descripcion: 'zoom', tiempo: '00:03-00:04', fotogramas: '90-95' };

test('desviación anotada en el plan no genera incidencia', () => {
  const d = { ...dev, anotada: true };
  assert.deepEqual(marcarDesviacionesNoAnotadas([d], { desviacionesAnotadas: [{ tramo: 't1', banda: 'b1', descripcion: 'zoom', motivo: 'Decisión de montaje.', anula: ['luz'] }] }), []);
});

test('PlanAnotado: cada anotación exige un motivo no vacío', () => {
  const a = { tramo: 't1', banda: 'b1', descripcion: 'zoom' };
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [a] }).success, false, 'sin motivo');
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [{ ...a, motivo: '' }] }).success, false, 'motivo vacío');
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [{ ...a, motivo: '   ' }] }).success, false, 'motivo en blanco');
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [{ ...a, motivo: 'Decisión de montaje.' }] }).success, false, 'sin anula');
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [{ ...a, motivo: 'Decisión de montaje.', anula: ['luz'] }] }).success, true);
});

test('PlanAnotado: cada anotación declara qué reglas anula (al menos una, de luz/movimiento/video)', () => {
  const a = { tramo: 't1', banda: 'b1', descripcion: 'zoom', motivo: 'Decisión de montaje.' };
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [{ ...a, anula: [] }] }).success, false, 'anula vacío');
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [{ ...a, anula: ['tipografia'] }] }).success, false, 'regla no anulable');
  assert.equal(PlanAnotado.safeParse({ desviacionesAnotadas: [{ ...a, anula: ['video', 'movimiento', 'luz'] }] }).success, true);
});

test('anotada: true sin entrada en el plan genera incidencia mayor', () => {
  const r = marcarDesviacionesNoAnotadas([{ ...dev, anotada: true }], { desviacionesAnotadas: [] });
  assert.equal(r.length, 1);
  assert.equal(r[0]!.gravedad, 'mayor');
  assert.match(r[0]!.reparacion, /plan/);
});

test('la incidencia de desviación copia tiempo y fotogramas y asigna editor', () => {
  const r = marcarDesviacionesNoAnotadas([{ ...dev, anotada: false }], { desviacionesAnotadas: [] });
  assert.equal(r[0]!.tiempo, '00:03-00:04');
  assert.equal(r[0]!.fotogramas, '90-95');
  assert.equal(r[0]!.responsable, 'editor');
});

test('desviación no anotada genera incidencia mayor', () => {
  const d = { ...dev, anotada: false };
  const r = marcarDesviacionesNoAnotadas([d], { desviacionesAnotadas: [{ tramo: 't1', banda: 'b1', descripcion: 'otra', motivo: 'Decisión de montaje.', anula: ['luz'] }] });
  assert.equal(r.length, 1);
  assert.equal(r[0]!.gravedad, 'mayor');
  assert.equal(r[0]!.origen, 'desviacion_no_anotada');
  assert.equal(r[0]!.responsable, 'editor');
  assert.match(r[0]!.reparacion, /t1/);
  const r2 = marcarDesviacionesNoAnotadas([d], { desviacionesAnotadas: [{ tramo: 't1', banda: 'b1', descripcion: 'zoom', motivo: 'Decisión de montaje.', anula: ['luz'] }] });
  assert.equal(r2.length, 0);
});

test('criterioDePase aprueba con 8,5 en todo y validación válida', () => {
  assert.deepEqual(criterioDePase([crit('fidelidad', 8.5, 8.5), crit('editorial')], ok), { aprobado: true, motivos: [] });
});

test('rechaza por 8,4 en un solo tramo', () => {
  const r = criterioDePase([crit('fidelidad'), crit('editorial', 9, 8.4)], ok);
  assert.equal(r.aprobado, false);
  assert.ok(r.motivos.length > 0);
});

test('rechaza por 8,4 de calidad y el mensaje usa coma decimal', () => {
  const r = criterioDePase([crit('fidelidad', 8.4, 9), crit('editorial')], ok);
  assert.equal(r.aprobado, false);
  assert.match(r.motivos.join(' '), /8,4/);
  assert.match(r.motivos.join(' '), /8,5/);
});

test('editorial con 8,5 exacto aprueba y con 8,4 no', () => {
  assert.equal(criterioDePase([crit('fidelidad'), crit('editorial', 8.5, 8.5)], ok).aprobado, true);
  assert.equal(criterioDePase([crit('fidelidad'), crit('editorial', 8.4, 9)], ok).aprobado, false);
});

test('NaN no aprueba', () => {
  assert.equal(criterioDePase([crit('fidelidad', NaN, 9), crit('editorial')], ok).aprobado, false);
  assert.equal(criterioDePase([crit('fidelidad'), crit('editorial', 9, NaN)], ok).aprobado, false);
});

test('aIssueDeRevision produce un issue válido de VisualReviewReport', () => {
  const i: Incidencia = { ...inc(), tiempo: '00:03-00:04', fotogramas: '90-95', segmentId: 's1', capa: 'texto' };
  const issue = IssueDeRevision.parse(aIssueDeRevision(i, 'iss-1'));
  assert.equal(issue.severity, 'minor');
  assert.equal(issue.repairOwner, 'editor');
  assert.equal(issue.suggestedRepair, 'rehacer');
  assert.equal(issue.timecodeIn, 3);
  assert.equal(issue.timecodeOut, 4);
  assert.deepEqual(issue.evidenceFrames, [90, 95]);
  assert.equal(issue.regeneratingRequired, false);
  const mayor = IssueDeRevision.parse(aIssueDeRevision({ ...inc(), gravedad: 'mayor', responsable: 'image_operator', tiempo: 2.5, fotogramas: [10] }, 'iss-2'));
  assert.equal(mayor.severity, 'major');
  assert.equal(mayor.regeneratingRequired, true);
  assert.equal(mayor.timecodeIn, 2.5);
});

test('rechaza por validación inválida', () => {
  const r = criterioDePase([crit('fidelidad'), crit('editorial')], { valido: false, fallos: [] });
  assert.equal(r.aprobado, false);
  assert.ok(r.motivos.length > 0);
});

test('rechaza si falta un crítico o sus puntuaciones', () => {
  const r = criterioDePase([crit('fidelidad')], ok);
  assert.equal(r.aprobado, false);
  assert.match(r.motivos.join(' '), /editorial/);
  const r2 = criterioDePase([crit('fidelidad'), crit('editorial', 9, 9, { puntuaciones: [] })], ok);
  assert.equal(r2.aprobado, false);
});

test('incidencia mayor bloquea', () => {
  const mayor = { ...inc(), gravedad: 'mayor' as const };
  const r = criterioDePase([crit('fidelidad', 9, 9, { incidencias: [mayor] }), crit('editorial')], ok);
  assert.equal(r.aprobado, false);
});

test('decidirBucle continúa tras ronda 1 y 2', () => {
  const r1 = { ronda: 1, criterio: falla, incidencias: [inc()], corte: 'c1' };
  const r2 = { ronda: 2, criterio: falla, incidencias: [inc()], corte: 'c2' };
  assert.equal(decidirBucle([r1]).accion, 'continuar');
  assert.equal(decidirBucle([r1, r2]).accion, 'continuar');
});

test('decidirBucle valida numeración, máximo y vacío', () => {
  const r = (n: number) => ({ ronda: n, criterio: falla, incidencias: [], corte: 'c' });
  assert.throws(() => decidirBucle([]), /vac/i);
  assert.throws(() => decidirBucle([r(2)]), /ronda/i);
  assert.throws(() => decidirBucle([r(1), r(3)]), /ronda/i);
  assert.throws(() => decidirBucle([r(1), r(2), r(3), r(4)]), /máximo|3/i);
});

test('decidirBucle aprueba en ronda 2', () => {
  const r = decidirBucle([
    { ronda: 1, criterio: falla, incidencias: [], corte: 'c1' },
    { ronda: 2, criterio: aprueba, incidencias: [], corte: 'c2' },
  ]);
  assert.equal(r.accion, 'aprobado');
  assert.equal(r.ronda, 2);
});

test('parada humana tras 3 rondas fallidas con incidencias acumuladas', () => {
  const r = decidirBucle([
    { ronda: 1, criterio: falla, incidencias: [inc('a')], corte: 'c1' },
    { ronda: 2, criterio: falla, incidencias: [inc('b')], corte: 'c2' },
    { ronda: 3, criterio: falla, incidencias: [inc('c')], corte: 'c3' },
  ]);
  assert.equal(r.accion, 'parada_humana');
  assert.equal(r.ronda, 3);
  assert.equal(r.parada?.tipo, 'revision_creativa');
  assert.equal(r.parada?.corte, 'c3');
  assert.deepEqual(r.parada?.incidencias.map((i) => i.tramo), ['a', 'b', 'c']);
});

test('parada humana: incidencias idénticas de varias rondas una sola vez; desviaciones aceptadas de la última ronda', () => {
  const aceptada = { tramo: 'a', banda: 'b', motivo: 'Decisión de montaje.', anula: ['luz' as const] };
  const r = decidirBucle([
    { ronda: 1, criterio: falla, incidencias: [inc('a')], corte: 'c1' },
    { ronda: 2, criterio: falla, incidencias: [inc('a'), inc('b')], corte: 'c2' },
    { ronda: 3, criterio: falla, incidencias: [inc('a'), inc('b')], corte: 'c3', desviacionesAceptadas: [aceptada] },
  ]);
  assert.deepEqual(r.parada?.incidencias.map((i) => i.tramo), ['a', 'b']);
  assert.deepEqual(r.parada?.desviacionesAceptadas, [aceptada]);
});
