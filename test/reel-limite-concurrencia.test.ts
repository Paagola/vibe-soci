import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ejecutarConLimite } from '../src/adaptadores/video/procesosVideo.js';

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('ejecutarConLimite nunca supera el límite y conserva el orden de salida', async () => {
  let activas = 0;
  let maximo = 0;
  const entradas = Array.from({ length: 12 }, (_, i) => i);
  const salida = await ejecutarConLimite(entradas, 3, async (n) => {
    activas += 1;
    maximo = Math.max(maximo, activas);
    await pausa(15 - n);
    activas -= 1;
    return n * 2;
  });
  assert.deepEqual(salida, entradas.map((n) => n * 2));
  assert.equal(maximo, 3);
});

test('ejecutarConLimite propaga el error y no lanza más tareas tras fallar', async () => {
  const lanzadas: number[] = [];
  await assert.rejects(
    ejecutarConLimite([0, 1, 2, 3, 4, 5, 6, 7], 2, async (n) => {
      lanzadas.push(n);
      await pausa(5);
      if (n === 1) throw new Error('fallo-1');
      return n;
    }),
    /fallo-1/,
  );
  await pausa(40);
  assert.ok(lanzadas.length < 8, `no debe lanzar todas (lanzadas: ${lanzadas.length})`);
});

test('ejecutarConLimite rechaza límites no válidos y acepta lista vacía', async () => {
  assert.deepEqual(await ejecutarConLimite([], 3, async (n: number) => n), []);
  await assert.rejects(ejecutarConLimite([1], 0, async (n) => n), /límite/);
});
