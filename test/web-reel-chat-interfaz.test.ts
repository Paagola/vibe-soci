import assert from 'node:assert/strict';
import test from 'node:test';
import { ReelChatError, reelEnChat, requierePermisoDeReferencia, type ReelChat } from '../web/src/lib/reelEnChat.js';

const reel: ReelChat = {
  reelId: 'bruma',
  simulado: true,
  estado: 'propuesta',
  referencia: { tipo: 'enlace', nombre: 'bruma.mp4' },
  propuesta: { idea: 'Servir el plato', duracionS: 15, revision: 'idea-1' },
};

test('consulta el estado de la conversación sin reenviar la referencia y permite cancelar la consulta', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel }));
  const signal = new AbortController().signal;
  assert.deepEqual(await reelEnChat.leer('chat con espacios', signal), reel);
  assert.deepEqual(request.mock.calls[0]?.arguments, ['/api/chat/chat%20con%20espacios/reel', { signal, cache: 'no-store' }]);
});

test('envía el enlace como JSON y el MP4 crudo solo a la conversación', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel }));
  await reelEnChat.referencia('chat', 'https://referencias.society.test/bruma.mp4');
  const mp4 = new File(['mp4 de prueba'], 'menú de Bruma.mp4', { type: 'video/mp4' });
  await reelEnChat.referencia('chat', mp4);
  const primera = request.mock.calls[0];
  const segunda = request.mock.calls[1];
  assert.ok(primera && segunda);
  const [url, enlace] = primera.arguments;
  const [urlMp4, adjunto] = segunda.arguments;
  assert.ok(enlace && adjunto);
  assert.equal(url, '/api/chat/chat/reel/referencia?presupuesto=etapas');
  assert.equal(urlMp4, url);
  assert.deepEqual(JSON.parse(String(enlace.body)), { url: 'https://referencias.society.test/bruma.mp4' });
  assert.equal(adjunto.body, mp4);
  assert.equal(new Headers(adjunto.headers).get('X-Nombre-Archivo'), encodeURIComponent(mp4.name));
  assert.equal(new Headers(adjunto.headers).get('Content-Type'), 'video/mp4');
});

test('incluye la idea editada y conserva la revisión y el importe exactos de la autorización', async (t) => {
  const vigente = { revision: 'cotizacion-2', importeUsd: 0.045607 };
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel }, { status: 202 }));
  await reelEnChat.propuesta('chat', 'idea-1', 'Servir en mesa');
  await reelEnChat.autorizar('chat', vigente);
  await reelEnChat.reanudar('chat');
  const aprobacion = request.mock.calls[0]?.arguments[1];
  assert.ok(aprobacion);
  assert.deepEqual(JSON.parse(String(aprobacion.body)), { revision: 'idea-1', idea: 'Servir en mesa' });
  const autorizacion = request.mock.calls[1]?.arguments[1];
  assert.ok(autorizacion);
  assert.deepEqual(JSON.parse(String(autorizacion.body)), vigente);
  const reanudacion = request.mock.calls[2]?.arguments[1];
  assert.equal(reanudacion?.method, 'POST');
  assert.equal(reanudacion.body, undefined);
});

test('conserva los errores de referencia inaccesible y revisión obsoleta', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: { code: 'REFERENCIA_INACCESIBLE', message: 'Enlace inaccesible' } }, { status: 422 }));
  await assert.rejects(reelEnChat.referencia('chat', 'https://referencias.society.test/no.mp4'),
    (e) => e instanceof ReelChatError && e.code === 'REFERENCIA_INACCESIBLE' && e.message === 'Enlace inaccesible');
  request.mock.mockImplementation(async () =>
    Response.json({ error: { code: 'REVISION_OBSOLETA', message: 'La revisión ha cambiado' } }, { status: 409 }));
  await assert.rejects(reelEnChat.autorizar('chat', { revision: 'obsoleta', importeUsd: 0.05 }),
    (e) => e instanceof ReelChatError && e.status === 409 && e.code === 'REVISION_OBSOLETA');
});

test('pide permiso solo para enlaces distintos del fixture exacto de Bruma', () => {
  assert.equal(requierePermisoDeReferencia(' https://referencias.society.test/bruma.mp4 '), false);
  assert.equal(requierePermisoDeReferencia('https://referencias.society.test/bruma.mp4?ejemplo=1'), true);
  assert.equal(requierePermisoDeReferencia('https://medio.example.test/bruma.mp4'), true);
  assert.equal(requierePermisoDeReferencia('  '), false);
});

test('la referencia externa envía el permiso afirmativo junto a la URL, sin alterar Bruma', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel }));
  const url = 'https://medio.example.test/bruma.mp4?fixture=1';
  await reelEnChat.referencia('chat', url, true);
  await reelEnChat.referencia('chat', 'https://referencias.society.test/bruma.mp4');
  assert.deepEqual(JSON.parse(String(request.mock.calls[0]?.arguments[1]?.body)), { url, permisoUso: true });
  assert.deepEqual(JSON.parse(String(request.mock.calls[1]?.arguments[1]?.body)), { url: 'https://referencias.society.test/bruma.mp4' });
});

test('conserva los códigos de permiso y de tamaño para que se pueda corregir la referencia', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: { code: 'PERMISO_REFERENCIA_REQUERIDO', message: 'Confirma el permiso.' } }, { status: 400 }));
  const url = 'https://medio.example.test/bruma.mp4';
  await assert.rejects(reelEnChat.referencia('chat', url),
    (e) => e instanceof ReelChatError && e.code === 'PERMISO_REFERENCIA_REQUERIDO' && e.status === 400);
  request.mock.mockImplementation(async () =>
    Response.json({ error: { code: 'REFERENCIA_DEMASIADO_GRANDE', message: 'El vídeo supera 256 MiB.' } }, { status: 413 }));
  await assert.rejects(reelEnChat.referencia('chat', url, true),
    (e) => e instanceof ReelChatError && e.code === 'REFERENCIA_DEMASIADO_GRANDE' && e.status === 413);
});
