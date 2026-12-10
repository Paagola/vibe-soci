import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import type { RequestOptions } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { descargarMp4Directo, ReferenciaDemasiadoGrande } from '../src/adaptadores/video/descargarReferencia.js';
import { leerConfig } from '../src/config.js';

const ORIGEN = 'https://media-ensayo.example';
const ENLACE = `${ORIGEN}/bruma.mp4?version=1`;
const publica = { address: '93.184.215.14', family: 4 };

async function destino(t: TestContext) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci73-descarga-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  return { carpeta, rutaSalida: join(carpeta, 'bruma.mp4') };
}

test('SOCI-73: orígenes HTTPS exactos y valor inicial vacío', () => {
  assert.deepEqual(leerConfig({}).reelChatOrigenesMp4, []);
  assert.deepEqual(leerConfig({
    ESTUDIO_REEL_CHAT_ORIGENES_MP4: 'https://MEDIA-ENSAYO.example/, https://media-ensayo.example:443, https://cdn.example:8443',
  }).reelChatOrigenesMp4, [ORIGEN, 'https://cdn.example:8443']);
  for (const origen of ['http://media-ensayo.example', `${ORIGEN}/ruta`, `${ORIGEN}/?version=1`]) {
    assert.throws(() => leerConfig({ ESTUDIO_REEL_CHAT_ORIGENES_MP4: origen }), /configuración/);
  }
});

test('SOCI-73: los orígenes y tipos de enlace fuera del corte se rechazan antes de resolver', async t => {
  const { carpeta, rutaSalida } = await destino(t);
  const resolver = t.mock.fn(async () => [publica]);
  const solicitar = t.mock.fn(async () => new Response(null, { status: 404 }));
  const deps = { resolver, solicitar };
  await assert.rejects(descargarMp4Directo({ url: ENLACE, rutaSalida, origenes: [] }, deps), /Origen HTTPS/);
  await assert.rejects(descargarMp4Directo({ url: 'https://otro.example/bruma.mp4', rutaSalida, origenes: [ORIGEN] }, deps), /Origen HTTPS/);
  await assert.rejects(descargarMp4Directo({ url: `${ORIGEN}/reproductor`, rutaSalida, origenes: [ORIGEN] }, deps), /directamente/);
  assert.equal(resolver.mock.callCount(), 0);
  assert.equal(solicitar.mock.callCount(), 0);
  assert.deepEqual(await readdir(carpeta), []);
});

test('SOCI-73: una resolución vacía, no pública o mixta no conecta', async t => {
  const { carpeta, rutaSalida } = await destino(t);
  const solicitar = t.mock.fn(async () => new Response(null, { status: 404 }));
  for (const direcciones of [
    [], [{ address: '127.0.0.1', family: 4 }], [{ address: '192.168.10.1', family: 4 }],
    [{ address: '169.254.1.1', family: 4 }], [{ address: '100.64.10.1', family: 4 }],
    [{ address: '::1', family: 6 }], [{ address: '::ffff:127.0.0.1', family: 6 }],
    [{ address: 'fd00::1', family: 6 }], [{ address: '2001:db8::1', family: 6 }],
    [publica, { address: '192.168.10.1', family: 4 }],
  ]) {
    const resolver = async () => direcciones;
    await assert.rejects(descargarMp4Directo({ url: ENLACE, rutaSalida, origenes: [ORIGEN] }, { resolver, solicitar }), /Destino HTTPS/);
  }
  assert.equal(solicitar.mock.callCount(), 0);
  assert.deepEqual(await readdir(carpeta), []);
});

test('SOCI-73: fija la IP pública, conserva TLS y Host y no sigue una redirección', async t => {
  const { carpeta, rutaSalida } = await destino(t);
  const solicitar = t.mock.fn(async (opciones: RequestOptions) => {
    assert.equal(opciones.hostname, publica.address);
    assert.equal(opciones.servername, 'media-ensayo.example');
    assert.equal(opciones.rejectUnauthorized, true);
    assert.equal(opciones.agent, false);
    assert.equal(opciones.port, 443);
    assert.equal(opciones.method, 'GET');
    assert.equal(opciones.path, '/bruma.mp4?version=1');
    assert.deepEqual(opciones.headers, { Host: 'media-ensayo.example', Accept: 'video/mp4, application/octet-stream' });
    return new Response(null, { status: 302, headers: { Location: 'https://otro.example/bruma.mp4' } });
  });
  const resolver = t.mock.fn(async (_host: string) => [publica]);
  await assert.rejects(descargarMp4Directo({ url: ENLACE, rutaSalida, origenes: [ORIGEN] }, { resolver, solicitar }), /HTTP 302/);
  assert.equal(resolver.mock.callCount(), 1);
  assert.equal(resolver.mock.calls[0]?.arguments[0], 'media-ensayo.example');
  assert.equal(solicitar.mock.callCount(), 1);
  assert.deepEqual(await readdir(carpeta), []);
});

test('SOCI-73: el límite de bytes actúa incluso sin Content-Length y retira el parcial', async t => {
  const { carpeta, rutaSalida } = await destino(t);
  const bloque = new Uint8Array(1024 * 1024);
  let restante = 257;
  const cuerpo = new ReadableStream({
    pull(controller) {
      if (restante-- === 0) controller.close();
      else controller.enqueue(bloque);
    },
  });
  await assert.rejects(descargarMp4Directo({ url: ENLACE, rutaSalida, origenes: [ORIGEN] }, {
    resolver: async () => [publica], solicitar: async () => new Response(cuerpo),
  }), ReferenciaDemasiadoGrande);
  assert.deepEqual(await readdir(carpeta), []);
});

test('SOCI-73: cancelar durante la resolución o el cuerpo retira el parcial', async t => {
  const { carpeta, rutaSalida } = await destino(t);
  const dns = new AbortController();
  const solicitar = t.mock.fn(async () => new Response(null, { status: 404 }));
  await assert.rejects(descargarMp4Directo({ url: ENLACE, rutaSalida, origenes: [ORIGEN], signal: dns.signal }, {
    resolver: () => { dns.abort(); return new Promise(() => {}); }, solicitar,
  }), { name: 'AbortError' });
  assert.equal(solicitar.mock.callCount(), 0);
  const http = new AbortController();
  let cancelado = false;
  let bloques = 0;
  const cuerpo = new ReadableStream({
    pull(controller) {
      if (++bloques === 2) http.abort();
      else controller.enqueue(new Uint8Array(1024));
    },
    cancel() { cancelado = true; },
  });
  await assert.rejects(descargarMp4Directo({ url: ENLACE, rutaSalida, origenes: [ORIGEN], signal: http.signal }, {
    resolver: async () => [publica], solicitar: async () => new Response(cuerpo),
  }), { name: 'AbortError' });
  assert.equal(cancelado, true);
  assert.deepEqual(await readdir(carpeta), []);
});
