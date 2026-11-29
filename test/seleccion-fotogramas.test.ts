import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_TERMINOS, seleccionesDeFotogramas } from '../src/adaptadores/video/seleccionFotogramas.js';

test('muestreo regular de 217 fotogramas: un único término de progresión', () => {
  const frames = Array.from({ length: 217 }, (_, i) => i * 3);
  assert.deepEqual(seleccionesDeFotogramas(frames), [{ filtro: "select='between(n\\,0\\,648)*not(mod(n-0\\,3))'", cuantos: 217 }]);
});

test('fotograma suelto, tramo contiguo y progresión mezclados', () => {
  assert.deepEqual(seleccionesDeFotogramas([5]), [{ filtro: "select='eq(n\\,5)'", cuantos: 1 }]);
  assert.deepEqual(seleccionesDeFotogramas([1, 2, 3, 10, 20, 30]), [{ filtro: "select='between(n\\,1\\,3)+between(n\\,10\\,30)*not(mod(n-10\\,10))'", cuantos: 6 }]);
});

test('conjunto irregular grande: tandas de como mucho MAX_TERMINOS términos que cubren todos los fotogramas', () => {
  const frames: number[] = [];
  for (let f = 0, salto = 1; frames.length < 300; salto = (salto % 7) + 1) { frames.push(f); f += salto; }
  const tandas = seleccionesDeFotogramas(frames);
  assert.ok(tandas.length > 1);
  assert.equal(tandas.reduce((s, t) => s + t.cuantos, 0), 300);
  assert.ok(tandas.every(t => (t.filtro.match(/\+/g)?.length ?? 0) + 1 <= MAX_TERMINOS));
});

test('fotogramas desordenados o repetidos: error explícito', () => {
  assert.throws(() => seleccionesDeFotogramas([3, 3]), /estrictamente creciente/);
  assert.throws(() => seleccionesDeFotogramas([6, 3]), /estrictamente creciente/);
});
