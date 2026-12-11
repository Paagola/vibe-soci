import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dirigirToma3D } from '../src/aplicacion/productor/direccionDeCamara3D.js';

test('la intención elige encuadre, movimiento y ritmo sin mover el producto cuando solo cambia la cámara', () => {
  const abierto = dirigirToma3D('Revela la barra desde arriba con un vaso, a ritmo lento');
  const volumen = dirigirToma3D('Órbita rápida a ras de barra para mostrar el vaso');
  assert.deepEqual([abierto.movimiento, abierto.angulo, abierto.ritmo], ['apertura', 'cenital', 'pausado']);
  assert.deepEqual([volumen.movimiento, volumen.angulo, volumen.ritmo], ['arco', 'bajo', 'ágil']);
  assert.ok(abierto.pasos.every(paso => paso.camara[2] - paso.mira[2] > 1));
  assert.ok(volumen.pasos.every(paso => paso.camara[2] - paso.mira[2] < 0.15));
  for (const plan of [abierto, volumen]) {
    assert.ok(plan.pasos.every(paso => paso.camara[1] < 0));
    assert.ok(plan.pasos.every(paso => paso.desplazamiento[0] === 0));
  }
  assert.ok(volumen.pasos[2]!.fraccion < abierto.pasos[2]!.fraccion);
});

test('sigue el plato que entra por la derecha y lo deja quieto si se pide un detalle', () => {
  const secuencia = dirigirToma3D('Sigue el plato que entra por la derecha');
  assert.equal(secuencia.movimiento, 'seguimiento');
  assert.deepEqual(secuencia.pasos.map(paso => paso.desplazamiento[0]), [0.38, 0.16, 0]);
  assert.ok(secuencia.pasos.every(paso => paso.mira[0] === paso.desplazamiento[0]));
  const quieto = dirigirToma3D('Detalle picado y fijo del plato');
  assert.deepEqual([quieto.motivo, quieto.movimiento, quieto.angulo], ['plato', 'fijo', 'picado']);
  assert.deepEqual(quieto.pasos.map(paso => paso.desplazamiento), [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  assert.ok(quieto.pasos.every(paso => paso.camara.every((coord, eje) => coord === quieto.pasos[0]!.camara[eje])));
});
