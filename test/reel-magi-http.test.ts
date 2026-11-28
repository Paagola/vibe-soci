import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { ClienteHiggsfield } from '../src/adaptadores/higgsfield/ClienteHiggsfield.js';
import { GeneradorVideoMagi } from '../src/adaptadores/higgsfield/GeneradorVideoMagi.js';
import { EnvioRechazado, PeticionVideo } from '../src/puertos/GeneradorVideo.js';

interface Llamada { metodo: string; url: string; cuerpo?: Record<string, unknown>; clave?: string | null }

async function fotogramas(t: TestContext, n: number) {
  const carpeta = await mkdtemp(join(tmpdir(), 'magi-http-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const lista = [];
  for (let i = 0; i < n; i++) {
    const bytes = await sharp({ create: { width: 9, height: 16, channels: 3, background: { r: 40 * i, g: 10, b: 10 } } }).png().toBuffer();
    const ruta = join(carpeta, `f${i}.png`);
    await writeFile(ruta, bytes);
    lista.push({ ruta, sha256: createHash('sha256').update(bytes).digest('hex'), etiqueta: `p${i}` });
  }
  return lista;
}

function higgsfield(opciones: { envio?: () => Response | Promise<Response>; estado?: unknown; usd?: string } = {}) {
  const llamadas: Llamada[] = [];
  let subidas = 0;
  const fetchFalso = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = String(entrada);
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : undefined;
    llamadas.push({ metodo, url, cuerpo, clave: new Headers(init?.headers).get('Idempotency-Key') });
    if (url.endsWith('/files/generate-upload-url')) {
      subidas++;
      return Response.json({ public_url: `https://cdn.higgsfield.test/f${subidas}.png`, upload_url: `https://subida.test/${subidas}` });
    }
    if (url.startsWith('https://subida.test/')) return new Response(null, { status: 200 });
    if (url.includes('/estimate/')) return Response.json({ usd: opciones.usd ?? '0.32' });
    if (url.endsWith('/status')) return Response.json(opciones.estado ?? { status: 'queued' });
    if (metodo === 'POST' && url.startsWith('https://api.higgsfield.ai/sand/magi-2/')) {
      return opciones.envio ? opciones.envio() : Response.json({ request_id: 'r-1', status_url: 'https://api.higgsfield.ai/requests/r-1/status' });
    }
    throw new Error('URL inesperada ' + url);
  }) as typeof fetch;
  const cliente = new ClienteHiggsfield('id-cuenta:secreto', { fetch: fetchFalso, dormir: async () => {} });
  return { llamadas, generador: new GeneradorVideoMagi(cliente, 'id-cuenta:secreto') };
}

const base = { aspecto: '9:16', resolucion: '1080p', duracion: 4, audio: false, prompt: 'Keep the glass.' } as const;
const envios = (llamadas: Llamada[]) => llamadas.filter(l => l.metodo === 'POST' && /\/sand\/magi-2\//.test(l.url) && !l.url.includes('/estimate/'));

test('image-to-video sube los fotogramas aprobados y envía image_url, end_image_url y los parámetros explícitos', async t => {
  const { llamadas, generador } = higgsfield();
  const peticion = { ...base, modo: 'image-to-video' as const, fotogramas: await fotogramas(t, 2), estimadoMaximoUsd: 0.32 };
  assert.equal(await generador.estimar(peticion), 0.32);
  assert.equal(llamadas.length, 0, 'estimar no usa la red ni sube nada');
  const trabajo = await generador.enviar(peticion, 'c'.repeat(64));
  assert.deepEqual(trabajo, { requestId: 'r-1', urlEstado: 'https://api.higgsfield.ai/requests/r-1/status' });
  const [envio] = envios(llamadas);
  assert.equal(envio?.url, 'https://api.higgsfield.ai/sand/magi-2/image-to-video');
  assert.equal(envio?.clave, 'c'.repeat(64));
  assert.deepEqual(envio?.cuerpo, {
    prompt: 'Keep the glass.', duration: 4, resolution: '1080p', aspect_ratio: '9:16', generate_audio: false,
    image_url: 'https://cdn.higgsfield.test/f1.png', end_image_url: 'https://cdn.higgsfield.test/f2.png',
  });
  assert.ok(llamadas.every(l => !/mcp/i.test(l.url)), 'solo HTTP de la API');
  assert.match(generador.cuentaId, /^higgsfield:[a-f0-9]{16}$/);
  assert.doesNotMatch(generador.cuentaId, /secreto/);
});

test('reference-to-video conserva el orden de las referencias en image_urls', async t => {
  const { llamadas, generador } = higgsfield();
  await generador.enviar({ ...base, modo: 'reference-to-video', fotogramas: await fotogramas(t, 3) }, 'd'.repeat(64));
  const [envio] = envios(llamadas);
  assert.equal(envio?.url, 'https://api.higgsfield.ai/sand/magi-2/reference-to-video');
  assert.deepEqual(envio?.cuerpo?.image_urls, ['https://cdn.higgsfield.test/f1.png', 'https://cdn.higgsfield.test/f2.png', 'https://cdn.higgsfield.test/f3.png']);
});

test('un timeout en el POST de generación no se reintenta y deja el resultado en duda', async t => {
  const { llamadas, generador } = higgsfield({ envio: () => { throw new DOMException('perdida', 'TimeoutError'); } });
  const error = await generador.enviar({ ...base, modo: 'image-to-video', fotogramas: await fotogramas(t, 1) }, 'e'.repeat(64)).catch(e => e);
  assert.ok(!(error instanceof EnvioRechazado), 'no es un rechazo seguro: puede haber trabajo remoto');
  assert.equal(envios(llamadas).length, 1, 'un único POST de generación');
});

test('un 422, una cotización mayor que la aprobada o un fotograma alterado son rechazos sin cargo', async t => {
  const lista = await fotogramas(t, 1);
  const peticion = { ...base, modo: 'image-to-video' as const, fotogramas: lista, estimadoMaximoUsd: 0.32 };
  const invalido = higgsfield({ envio: () => new Response('{"detail":"bad"}', { status: 422 }) });
  await assert.rejects(invalido.generador.enviar(peticion, 'f'.repeat(64)), EnvioRechazado);
  const caro = higgsfield({ usd: '0.40' });
  await assert.rejects(caro.generador.enviar(peticion, 'f'.repeat(64)), EnvioRechazado);
  assert.equal(envios(caro.llamadas).length, 0, 'no llega a enviar');
  const alterado = higgsfield();
  await assert.rejects(alterado.generador.enviar({ ...peticion, fotogramas: [{ ...lista[0]!, sha256: '0'.repeat(64) }] }, 'f'.repeat(64)), /huella/);
  assert.equal(alterado.llamadas.length, 0);
});

test('consultar traduce los estados de Higgsfield y exige video.url al completar', async () => {
  const trabajo = { requestId: 'r-1', urlEstado: 'https://api.higgsfield.ai/requests/r-1/status' };
  assert.deepEqual(await higgsfield({ estado: { status: 'in_progress' } }).generador.consultar(trabajo), { estado: 'pendiente' });
  assert.deepEqual(await higgsfield({ estado: { status: 'completed', video: { url: 'https://cdn.test/v.mp4' } } }).generador.consultar(trabajo),
    { estado: 'completado', urlVideo: 'https://cdn.test/v.mp4' });
  assert.equal((await higgsfield({ estado: { status: 'nsfw' } }).generador.consultar(trabajo)).estado, 'fallido');
  assert.equal((await higgsfield({ estado: { status: 'failed', error: 'Generation failed' } }).generador.consultar(trabajo)).estado, 'fallido');
  await assert.rejects(higgsfield({ estado: { status: 'completed' } }).generador.consultar(trabajo), /video\.url/);
});

test('PeticionVideo exige 9:16 o 16:9, 1080p, segundos enteros de 4 a 30, audio explícito y fotogramas por modo', () => {
  const fotograma = { ruta: '/x.png', sha256: 'a'.repeat(64), etiqueta: 'p1' };
  const valida = { ...base, modo: 'image-to-video', fotogramas: [fotograma] };
  assert.ok(PeticionVideo.safeParse(valida).success);
  assert.ok(PeticionVideo.safeParse({ ...valida, aspecto: '16:9', duracion: 30 }).success);
  for (const cambio of [
    { aspecto: '3:4' }, { aspecto: '1:1' }, { resolucion: '720p' }, { duracion: 3 }, { duracion: 31 }, { duracion: 4.5 },
    { audio: undefined }, { fotogramas: [] }, { fotogramas: [fotograma, fotograma, fotograma] },
  ]) assert.equal(PeticionVideo.safeParse({ ...valida, ...cambio }).success, false, JSON.stringify(cambio));
  assert.ok(PeticionVideo.safeParse({ ...valida, modo: 'reference-to-video', fotogramas: Array(10).fill(fotograma) }).success);
  assert.equal(PeticionVideo.safeParse({ ...valida, modo: 'reference-to-video', fotogramas: Array(11).fill(fotograma) }).success, false);
});
