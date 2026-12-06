import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criterioDePase, type CriticaComparada } from '../src/dominio/reel/criticaComparada.js';
import { EvidenciaComparada } from '../src/dominio/reel/evidenciaComparada.js';
import type { LecturaDeReferencia } from '../src/dominio/reel/lecturaDeReferencia.js';
import { evaluarRevisionCreativa } from '../src/dominio/reel/revisionCreativa.js';

const intervalo = { tIn: 0, tOut: 4 };
const bandas = ['arriba', 'centro', 'abajo'];
const lectura = {
  mecanismos: [],
  recursos: [{ id: 'montaje-en-bandas', descripcion: 'Montaje en tres bandas.', evidencia: [{ tramoId: 'apertura', ...intervalo }] }],
  conservarIds: ['montaje-en-bandas'],
} satisfies Pick<LecturaDeReferencia, 'mecanismos' | 'recursos' | 'conservarIds'>;
const concepto = { cambia: ['Cambiar el cierre por el vertido.'], porQueCambia: 'El gesto presenta el producto.' };
const cambios = [{
  eje: 'edicion' as const, tramo: 'apertura', banda: 'centro', indiceDeclarado: 0,
  referencia: 'Cierre con el vaso quieto.', propuesta: 'Cierre con el vertido.',
  valor: 'El movimiento dirige la mirada al producto.', evaluacion: 'mejora' as const,
  evidencia: { fotograma: 40, observacion: 'Se ve el vertido sobre el vaso.' },
}];
const mostrados = [{ tramo: 'apertura', banda: 'centro', fotograma: 40 }];
const criticas: CriticaComparada[] = (['fidelidad', 'editorial'] as const).map(critico => ({
  critico, incidencias: [], puntuaciones: [{ tramo: 'apertura', banda: 'centro', calidad: 9, parecido: 2 }],
}));

function evidencia(coincidentes: number) {
  return EvidenciaComparada.parse({
    referencia: { ruta: 'referencia.mp4' }, master: { ruta: 'master.mp4', fps: 25 },
    esperados: bandas.map(banda => ({ tramo: 'apertura', banda })),
    tramos: bandas.map(banda => ({
      tramo: 'apertura', tramoMaster: 'apertura', banda, bandaReferencia: banda,
      tiempo: { referencia: intervalo, master: intervalo }, fotogramas: [40],
      referencia: null, master: null, puntuacionMovimiento: null, puntuacionTrayectoria: null, equivalente: false, luz: null,
    })),
    rotulos: [], similitudVisual: { muestras: 9, coincidentes, duracionComparable: true },
  });
}

test('R2 suspende un calco plano a plano aunque el montaje elegido y el oficio pasen', () => {
  const revision = evaluarRevisionCreativa(evidencia(9), { lectura, concepto }, { rasgos: [], cambios }, false, mostrados);
  assert.equal(revision.fidelidad.rasgos[0]?.estado, 'conservado');
  assert.equal(revision.similitud.estado, 'supera_el_limite');
  const resultado = criterioDePase(criticas, { valido: true }, revision);
  assert.equal(resultado.aprobado, false);
  assert.match(resultado.motivos.join(' '), /límite de similitud/i);
  assert.doesNotMatch(resultado.motivos.join(' '), /parecido 2/);
});

test('R2 aprueba una reinterpretación con las bandas elegidas y una mejora concreta aunque el parecido general sea bajo', () => {
  const revision = evaluarRevisionCreativa(evidencia(1), { lectura, concepto }, { rasgos: [], cambios }, false, mostrados);
  assert.deepEqual(revision.fidelidad.rasgos.map(r => [r.id, r.estado]), [['montaje-en-bandas', 'conservado']]);
  assert.equal(revision.similitud.estado, 'dentro_del_limite');
  assert.equal(revision.cambios[0]?.valor, cambios[0]!.valor);
  assert.deepEqual(revision.cambios[0]?.verificacion, { estado: 'verificada', tiempoS: 1.6, ...cambios[0]!.evidencia });
  assert.deepEqual(criterioDePase(criticas, { valido: true }, revision), { aprobado: true, motivos: [] });
});

test('R2 solo exige las bandas si el usuario las eligió', () => {
  const unaBanda = evidencia(1);
  unaBanda.tramos = unaBanda.tramos.filter(c => c.banda === cambios[0]!.banda);
  const elegida = evaluarRevisionCreativa(unaBanda, { lectura, concepto }, { rasgos: [], cambios }, false, mostrados);
  assert.equal(elegida.fidelidad.rasgos[0]?.estado, 'no_conservado');
  assert.equal(criterioDePase(criticas, { valido: true }, elegida).aprobado, false);

  const libre = evaluarRevisionCreativa(unaBanda, { lectura: { ...lectura, conservarIds: [] }, concepto }, { rasgos: [], cambios }, false, mostrados);
  assert.deepEqual(libre.fidelidad.rasgos, []);
  assert.equal(criterioDePase(criticas, { valido: true }, libre).aprobado, true);
});

test('R2 suspende si el aporte del cambio empeora la pieza y conserva el motivo localizado', () => {
  const revision = evaluarRevisionCreativa(evidencia(1), { lectura, concepto }, {
    rasgos: [], cambios: [{ ...cambios[0]!, evaluacion: 'empeora', valor: 'El reflejo tapa el nombre en el cierre.',
      evidencia: { fotograma: 40, observacion: 'El reflejo impide leer el nombre.' } }],
  }, false, mostrados);
  const pase = criterioDePase(criticas, { valido: true }, revision);
  assert.equal(pase.aprobado, false);
  assert.match(pase.motivos.join(' '), /empeora la pieza: El reflejo tapa el nombre/);
  assert.equal(revision.cambios[0]?.banda, 'centro');
});

test('R2 separa un archivo idéntico de la similitud sin evidencia suficiente', () => {
  const sinComparar = evidencia(0);
  delete sinComparar.similitudVisual;
  assert.equal(evaluarRevisionCreativa(sinComparar, {}).similitud.estado, 'sin_evidencia');
  assert.equal(evaluarRevisionCreativa(sinComparar, {}, undefined, true).similitud.estado, 'supera_el_limite');
});

test('R2 suspende si la mejora declarada sigue sin observación', () => {
  const revision = evaluarRevisionCreativa(evidencia(1), { lectura, concepto }, { rasgos: [], cambios: [] });
  const pase = criterioDePase(criticas, { valido: true }, revision);
  assert.equal(pase.aprobado, false);
  assert.match(pase.motivos.join(' '), /pendiente de verificar/);
  assert.deepEqual(revision.cambios[0]?.verificacion, { estado: 'pendiente' });
});

test('R2 suspende una mejora sin localización ni evidencia en el máster', () => {
  const { tramo: _tramo, banda: _banda, evidencia: _evidencia, ...sinLocalizar } = cambios[0]!;
  const revision = evaluarRevisionCreativa(evidencia(1), { lectura, concepto }, { rasgos: [], cambios: [sinLocalizar] });
  assert.equal(criterioDePase(criticas, { valido: true }, revision).aprobado, false);
  assert.equal(revision.cambios[0]?.evaluacion, 'neutro');
  assert.deepEqual(revision.cambios[0]?.verificacion, { estado: 'pendiente' });
});

test('R2 no da por verificado un fotograma que la hoja no contiene en la celda citada', () => {
  const cambio = { ...cambios[0]!, evidencia: { ...cambios[0]!.evidencia, fotograma: 42 } };
  const revision = evaluarRevisionCreativa(evidencia(1), { lectura, concepto }, { rasgos: [], cambios: [cambio] }, false,
    [...mostrados, { tramo: 'apertura', banda: 'arriba', fotograma: 42 }]);
  assert.equal(criterioDePase(criticas, { valido: true }, revision).aprobado, false);
  assert.deepEqual(revision.cambios[0]?.verificacion, { estado: 'pendiente' });
});
