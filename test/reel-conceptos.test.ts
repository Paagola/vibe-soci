import assert from 'node:assert/strict';
import test from 'node:test';
import { ConceptoDeReel, ConceptosDeReel } from '../src/dominio/reel/contratos/conceptos.js';

const demostracion = {
  id: 'servicio',
  titular: 'El servicio del cóctel',
  gancho: 'Mira cómo se sirve',
  mecanismo: 'demostracion',
  prueba: 'Se ve el vertido en la copa',
  fuenteInventario: ['copa'],
  escaletaResumida: ['Mostrar la copa', 'Enseñar el vertido'],
};

const contraste = {
  ...demostracion,
  id: 'superficies',
  titular: 'Dos superficies',
  gancho: 'Fíjate en las texturas',
  mecanismo: 'contraste',
  prueba: 'La copa refleja la luz de manera distinta al hielo',
  fuenteInventario: ['copa', 'hielo'],
  escaletaResumida: ['Enseñar el cristal', 'Cortar al hielo'],
};

const revelacion = {
  ...demostracion,
  id: 'detalle',
  titular: 'Lo que esconde la copa',
  gancho: 'Espera a ver dónde está el detalle',
  mecanismo: 'revelacion',
  prueba: 'El cambio de encuadre descubre la piel de naranja',
  fuenteInventario: ['copa', 'piel de naranja'],
  escaletaResumida: ['Cerrar el encuadre en la base', 'Abrir hasta descubrir el borde'],
};

test('acepta exactamente tres conceptos con mecanismos distintos', () => {
  const conceptos = [demostracion, contraste, revelacion];
  assert.deepEqual(ConceptosDeReel.parse({ conceptos }), { conceptos });
  assert.equal(ConceptosDeReel.safeParse({ conceptos: conceptos.slice(0, 2) }).success, false);
  assert.equal(ConceptosDeReel.safeParse({ conceptos: [...conceptos, demostracion] }).success, false);
  assert.equal(ConceptosDeReel.safeParse({ conceptos, extra: true }).success, false);
});

test('exige un concepto estructurado con fuente y escaleta', () => {
  for (const cambio of [
    { id: 'id con espacios' },
    { gancho: ' ' },
    { mecanismo: 'historia libre' },
    { fuenteInventario: [] },
    { fuenteInventario: [' '] },
    { escaletaResumida: [] },
    { escaletaResumida: [' '] },
    { extra: true },
  ]) {
    assert.equal(ConceptoDeReel.safeParse({ ...demostracion, ...cambio }).success, false, JSON.stringify(cambio));
  }
});

test('rechaza el ID de un concepto ya presente', () => {
  const conceptos = [demostracion, { ...contraste, id: demostracion.id }, revelacion];
  const resultado = ConceptosDeReel.safeParse({ conceptos });
  assert.ok(!resultado.success);
  assert.deepEqual(resultado.error.issues.map(({ path }) => path), [['conceptos', 1, 'id']]);
});

test('rechaza un mecanismo repetido aunque cambien prueba y escaleta', () => {
  const conceptos = [demostracion, { ...contraste, mecanismo: demostracion.mecanismo }, revelacion];
  const resultado = ConceptosDeReel.safeParse({ conceptos });
  assert.ok(!resultado.success);
  assert.deepEqual(resultado.error.issues.map(({ path }) => path), [['conceptos', 1, 'mecanismo']]);
});

test('rechaza una copia de prueba y escaleta con otro mecanismo', () => {
  const conceptos = [demostracion, {
    ...contraste,
    prueba: ' SE VE EL  VERTÍDO EN LA COPA ',
    escaletaResumida: ['mostrar LA cópa', ' ENSEÑAR  EL VERTIDO '],
  }, revelacion];
  assert.equal(ConceptosDeReel.safeParse({ conceptos }).success, false);
});

test('admite compartir una prueba si la escaleta cambia', () => {
  const conceptos = [demostracion, { ...contraste, prueba: demostracion.prueba }, revelacion];
  assert.equal(ConceptosDeReel.safeParse({ conceptos }).success, true);
});
