import assert from 'node:assert/strict';
import test from 'node:test';
import { bibliotecaDeElementos } from '../web/src/lib/bibliotecaDeElementos.js';

const referencias = [{ id: 'plato', sha256: 'a'.repeat(64) }, { id: 'entorno', sha256: 'b'.repeat(64) }];

test('ofrece los locales del estudio que admiten la biblioteca y excluye los de solo lectura', async (t) => {
  const localSimulado = { slug: 'ensayo', nombre: 'Ensayo', soloLectura: false };
  const doble = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({
    locales: [localSimulado, { slug: 'real', nombre: 'Real', soloLectura: true }],
  }));
  const signal = new AbortController().signal;
  assert.deepEqual(await bibliotecaDeElementos.locales(signal), [localSimulado]);
  assert.deepEqual(doble.mock.calls[0]?.arguments, ['/api/locales', { signal, cache: 'no-store' }]);
});

test('lee el catálogo del local sin caché y permite cancelar la consulta', async (t) => {
  const cuerpo = { elementos: [], maximoReferencias: 3 };
  const doble = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json(cuerpo));
  const signal = new AbortController().signal;
  assert.deepEqual(await bibliotecaDeElementos.leer('bruma/banco', signal), cuerpo);
  assert.deepEqual(doble.mock.calls[0]?.arguments, ['/api/locales/bruma%2Fbanco/elementos', { signal, cache: 'no-store' }]);
});

test('resuelve por identidad y huella en el orden seleccionado y conserva el conflicto', async (t) => {
  const doble = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) =>
    Response.json({ elementos: referencias }));
  const signal = new AbortController().signal;
  assert.deepEqual(await bibliotecaDeElementos.resolver('bruma', referencias, signal), referencias);
  const [ruta, opciones] = doble.mock.calls[0]!.arguments;
  assert.equal(ruta, '/api/locales/bruma/elementos/resolver');
  assert.equal(opciones?.method, 'POST');
  assert.equal(new Headers(opciones?.headers).get('Content-Type'), 'application/json');
  assert.equal(opciones?.signal, signal);
  assert.deepEqual(JSON.parse(String(opciones?.body)), { referencias });
  doble.mock.mockImplementation(async () => Response.json({}, { status: 409 }));
  await assert.rejects(bibliotecaDeElementos.resolver('bruma', referencias, signal), { status: 409 });
});
