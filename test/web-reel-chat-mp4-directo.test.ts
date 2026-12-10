import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as pausa } from 'node:timers/promises';
import { promisify } from 'node:util';
import express from 'express';
import { referenciaDeReelChatSimulada } from '../src/adaptadores/simulado/reel/reelDeChatSimulado.js';
import { GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import { descargarMp4Directo } from '../src/adaptadores/video/descargarReferencia.js';
import { ServicioChat, type DepsChat } from '../src/aplicacion/chat/servicioChat.js';
import { ProductorReelDeChat } from '../src/aplicacion/productor/reelDeChat.js';
import { leerConfig, RAIZ } from '../src/config.js';
import { describirError } from '../src/web/errores.js';
import { crearEstudio } from '../src/web/estudio.js';
import { rutasDeReelDeChat } from '../src/web/rutas/reelDeChat.js';

const ORIGEN = 'https://media-ensayo.example';
const ENLACE = `${ORIGEN}/bruma.mp4?version=privada-de-prueba`;
const ENSAYO = 'https://referencias.society.test/bruma.mp4';
const ejecutar = promisify(execFile);

async function taller(t: TestContext, origen = ORIGEN) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci73-chat-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const config = leerConfig({
    ESTUDIO_DATOS: join(carpeta, 'datos'),
    ESTUDIO_DATOS_SIMULADO: join(carpeta, 'simulado'),
    ESTUDIO_BIBLIOTECA: join(carpeta, 'biblioteca'),
    ESTUDIO_REEL_CHAT_ORIGENES_MP4: origen,
  });
  const chat = new ServicioChat({ carpeta: join(carpeta, 'chat') } as DepsChat);
  const estudio = crearEstudio(config, { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') });
  const llamadas = { dns: 0, solicitudes: 0 };
  let respuesta = () => Promise.resolve(new Response(null, { status: 404 }));
  const app = express();
  app.use('/api/chat', rutasDeReelDeChat(estudio, chat, entrada => descargarMp4Directo(entrada, {
    resolver: async () => { llamadas.dns++; return [{ address: '93.184.215.14', family: 4 }]; },
    solicitar: async () => { llamadas.solicitudes++; return respuesta(); },
  })));
  const errores: express.ErrorRequestHandler = (error, _req, res, _next) => {
    const { status, error: cuerpo } = describirError(error);
    res.status(status).json({ error: cuerpo });
  };
  app.use(errores);
  const servidor = app.listen(0, '127.0.0.1');
  t.after(() => {
    servidor.closeAllConnections();
    return new Promise<void>(resolve => servidor.close(() => resolve()));
  });
  await once(servidor, 'listening');
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api/chat`;
  const abrir = async () => (await chat.crear()).id;
  const pedir = (id: string, datos?: unknown, signal?: AbortSignal) => fetch(`${base}/${id}/reel${datos ? '/referencia' : ''}`, datos ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos), signal,
  } : undefined);
  const adjuntar = (id: string, bytes: Uint8Array<ArrayBuffer>) => fetch(`${base}/${id}/reel/referencia`, {
    method: 'POST', headers: { 'Content-Type': 'video/mp4', 'X-Nombre-Archivo': 'bruma.mp4' }, body: bytes,
  });
  const carpetaChat = (id: string) => join(config.carpetaDatosSimulado, 'reel-chat', 'conversaciones', id);
  const expediente = async (id: string) => JSON.parse(await readFile(join(carpetaChat(id), 'expediente.json'), 'utf8'));
  return { carpeta, abrir, pedir, adjuntar, llamadas, carpetaChat, expediente,
    responder: (doble: () => Promise<Response>) => { respuesta = doble; } };
}

test('SOCI-73: el enlace autorizado y el adjunto de Bruma conservan la huella y abren propuesta sin enviar vídeo', async t => {
  const enviar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar');
  const tl = await taller(t);
  const fixture = await referenciaDeReelChatSimulada(join(tl.carpeta, 'fixture'));
  const bytes = new Uint8Array(await readFile(fixture.ruta));
  tl.responder(async () => new Response(bytes, { headers: { 'Content-Type': 'video/mp4' } }));
  const id = await tl.abrir();
  assert.equal((await tl.pedir(id, { url: ENLACE })).status, 400);
  const sinPermiso = await tl.pedir(id, { url: ENLACE, permisoUso: false });
  assert.equal((await sinPermiso.json()).error.code, 'PERMISO_REFERENCIA_REQUERIDO');
  assert.deepEqual(tl.llamadas, { dns: 0, solicitudes: 0 });
  assert.deepEqual(await (await tl.pedir(id)).json(), { reel: null });
  const enlace = await tl.pedir(id, { url: ENLACE, permisoUso: true });
  assert.equal(enlace.status, 201);
  const { reel } = await enlace.json();
  assert.equal(reel.estado, 'propuesta');
  assert.equal(reel.referencia.tipo, 'enlace');
  assert.deepEqual(await (await tl.pedir(id)).json(), { reel });
  assert.equal(reel.autorizacion, undefined);
  assert.equal(reel.entrega, undefined);
  assert.equal(tl.llamadas.solicitudes, 1);
  const otro = await tl.abrir();
  const adjunto = await tl.adjuntar(otro, bytes);
  assert.equal(adjunto.status, 201);
  assert.deepEqual((await adjunto.json()).reel.propuesta.idea, reel.propuesta.idea);
  const enlaceGuardado = await tl.expediente(id);
  const adjuntoGuardado = await tl.expediente(otro);
  assert.equal(enlaceGuardado.conversacionId, id);
  assert.equal(enlaceGuardado.referencia.sha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(enlaceGuardado.referencia.sha256, adjuntoGuardado.referencia.sha256);
  assert.equal(enlaceGuardado.referencia.permisoEnlace.origen, ORIGEN);
  assert.ok(enlaceGuardado.referencia.permisoEnlace.confirmadoEn);
  assert.doesNotMatch(JSON.stringify({ reel, enlaceGuardado }), /privada-de-prueba/);
  assert.equal(enviar.mock.callCount(), 0);
});

test('SOCI-73: el rechazo de un enlace deja libre el mismo chat para adjuntar, sin restos', async t => {
  const tl = await taller(t);
  const id = await tl.abrir();
  for (const [status, code, respuesta] of [
    [422, 'REFERENCIA_INACCESIBLE', () => new Response(null, { status: 403 })],
    [422, 'REFERENCIA_INACCESIBLE', () => new Response(null, { status: 404 })],
    [422, 'REFERENCIA_INACCESIBLE', () => new Response('HTML, no vídeo', { headers: { 'Content-Type': 'video/mp4' } })],
    [413, 'REFERENCIA_DEMASIADO_GRANDE', () => new Response('grande', { headers: { 'Content-Length': String(256 * 1024 * 1024 + 1) } })],
  ] as const) {
    tl.responder(async () => respuesta());
    const r = await tl.pedir(id, { url: ENLACE, permisoUso: true });
    assert.equal(r.status, status);
    const error = await r.json();
    assert.equal(error.error.code, code);
    assert.doesNotMatch(JSON.stringify(error), /privada-de-prueba/);
    assert.deepEqual(await (await tl.pedir(id)).json(), { reel: null });
    assert.deepEqual(await readdir(tl.carpetaChat(id)), []);
  }
  const fixture = await referenciaDeReelChatSimulada(join(tl.carpeta, 'fixture'));
  assert.equal((await tl.adjuntar(id, new Uint8Array(await readFile(fixture.ruta)))).status, 201);
  assert.equal((await tl.expediente(id)).conversacionId, id);
});

test('SOCI-73: la configuración vacía cierra la descarga y mantiene disponible Bruma de ensayo', async t => {
  const tl = await taller(t, '');
  const id = await tl.abrir();
  const deshabilitada = await tl.pedir(id, { url: ENLACE, permisoUso: true });
  assert.equal((await deshabilitada.json()).error.code, 'REFERENCIA_INACCESIBLE');
  assert.equal(deshabilitada.status, 422);
  const ensayo = await tl.pedir(id, { url: ENSAYO });
  assert.equal(ensayo.status, 201);
  assert.equal((await ensayo.json()).reel.estado, 'propuesta');
  assert.deepEqual(tl.llamadas, { dns: 0, solicitudes: 0 });
});

async function esperar<T>(leer: () => Promise<T | undefined>): Promise<T> {
  for (let intento = 0; intento < 180; intento++) {
    const valor = await leer();
    if (valor !== undefined) return valor;
    await pausa(20);
  }
  assert.fail('No se alcanzó el estado esperado.');
}

async function simularExtraccion(t: TestContext, carpeta: string, modo: 'fallar' | 'esperar') {
  const ffmpeg = (await ejecutar('/bin/sh', ['-c', 'command -v ffmpeg'])).stdout.trim();
  const bin = join(carpeta, 'bin');
  await mkdir(bin);
  const marca = join(carpeta, 'extraccion.pid');
  await writeFile(join(bin, 'ffmpeg'), `#!/usr/bin/env node
const { writeFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
if (args.includes('-frames:v')) {
  writeFileSync(${JSON.stringify(marca)}, String(process.pid));
  if (${JSON.stringify(modo)} === 'fallar') process.exit(1);
  else setTimeout(() => process.exit(1), 7000);
} else {
  const hijo = spawnSync(${JSON.stringify(ffmpeg)}, args, { stdio: 'inherit' });
  process.exit(hijo.status ?? 1);
}
`, { mode: 0o700 });
  const original = process.env.PATH;
  const restaurar = () => {
    if (original === undefined) delete process.env.PATH;
    else process.env.PATH = original;
  };
  process.env.PATH = `${bin}:${original ?? ''}`;
  t.after(restaurar);
  return { marca, restaurar };
}

test('SOCI-73 recuperación: un MP4 de un fotograma abre propuesta por enlace y por adjunto', async t => {
  const enviar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar');
  const tl = await taller(t);
  const origen = join(tl.carpeta, 'un-fotograma.mp4');
  await ejecutar('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=128x72:r=1', '-frames:v', '1',
    '-pix_fmt', 'yuv420p', '-c:v', 'libx264', origen]);
  const bytes = new Uint8Array(await readFile(origen));
  tl.responder(async () => new Response(bytes));
  const id = await tl.abrir();
  const enlace = await tl.pedir(id, { url: ENLACE, permisoUso: true });
  assert.equal(enlace.status, 201);
  assert.equal((await enlace.json()).reel.estado, 'propuesta');
  const otro = await tl.abrir();
  assert.equal((await tl.adjuntar(otro, bytes)).status, 201);
  assert.equal((await tl.expediente(id)).fotogramaSha256, (await tl.expediente(otro)).fotogramaSha256);
  assert.equal(enviar.mock.callCount(), 0);
});

test('SOCI-73 recuperación: un fallo de extracción distingue el enlace y deja volver al adjunto', async t => {
  const enviar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar');
  const tl = await taller(t);
  const fixture = await referenciaDeReelChatSimulada(join(tl.carpeta, 'fixture'));
  const bytes = new Uint8Array(await readFile(fixture.ruta));
  tl.responder(async () => new Response(bytes));
  const id = await tl.abrir();
  await mkdir(tl.carpetaChat(id), { recursive: true });
  await writeFile(join(tl.carpetaChat(id), 'ajeno.txt'), 'conservar');
  const { restaurar } = await simularExtraccion(t, tl.carpeta, 'fallar');
  const enlace = await tl.pedir(id, { url: ENLACE, permisoUso: true });
  assert.equal(enlace.status, 422);
  assert.equal((await enlace.json()).error.code, 'REFERENCIA_INACCESIBLE');
  assert.deepEqual(await (await tl.pedir(id)).json(), { reel: null });
  assert.deepEqual(await readdir(tl.carpetaChat(id)), ['ajeno.txt']);
  const adjuntoInvalido = await tl.adjuntar(id, bytes);
  assert.equal(adjuntoInvalido.status, 400);
  assert.equal((await adjuntoInvalido.json()).error.code, 'DATOS_NO_VALIDOS');
  restaurar();
  assert.equal((await tl.adjuntar(id, bytes)).status, 201);
  assert.equal(enviar.mock.callCount(), 0);
});

test('SOCI-73 recuperación: al cerrar durante la extracción se cancela FFmpeg y el chat queda disponible', async t => {
  const enviar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar');
  const tl = await taller(t);
  const fixture = await referenciaDeReelChatSimulada(join(tl.carpeta, 'fixture'));
  const bytes = new Uint8Array(await readFile(fixture.ruta));
  tl.responder(async () => new Response(bytes));
  const { marca, restaurar } = await simularExtraccion(t, tl.carpeta, 'esperar');
  const id = await tl.abrir();
  const cancelar = new AbortController();
  const pendiente = tl.pedir(id, { url: ENLACE, permisoUso: true }, cancelar.signal);
  const pid = await esperar(async () => {
    const contenido = await readFile(marca, 'utf8').catch(() => '');
    return /^[1-9]\d*$/.test(contenido) ? Number(contenido) : undefined;
  });
  cancelar.abort();
  await assert.rejects(pendiente, { name: 'AbortError' });
  await esperar(async () => (await readdir(tl.carpetaChat(id))).length === 0 ? true : undefined);
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  assert.deepEqual(await (await tl.pedir(id)).json(), { reel: null });
  restaurar();
  assert.equal((await tl.adjuntar(id, bytes)).status, 201);
  assert.equal(enviar.mock.callCount(), 0);
});

test('SOCI-73 recuperación: al cerrar tras guardar se conserva el MP4 y la propuesta', async t => {
  const enviar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar');
  const tl = await taller(t);
  const fixture = await referenciaDeReelChatSimulada(join(tl.carpeta, 'fixture'));
  const bytes = new Uint8Array(await readFile(fixture.ruta));
  tl.responder(async () => new Response(bytes));
  const abrirOriginal = ProductorReelDeChat.prototype.abrir;
  let aviso!: () => void;
  let responder!: () => void;
  const guardado = new Promise<void>(resolve => { aviso = resolve; });
  const esperarRespuesta = new Promise<void>(resolve => { responder = resolve; });
  t.after(responder);
  t.mock.method(ProductorReelDeChat.prototype, 'abrir', async function (
    this: ProductorReelDeChat, ...args: Parameters<typeof abrirOriginal>
  ) {
    const resultado = await abrirOriginal.apply(this, args);
    aviso();
    await esperarRespuesta;
    return resultado;
  });
  const id = await tl.abrir();
  const cancelar = new AbortController();
  const pendiente = tl.pedir(id, { url: ENLACE, permisoUso: true }, cancelar.signal);
  await Promise.race([guardado, pendiente.then(r => assert.fail(`El servidor respondió antes del punto de prueba (${r.status}).`))]);
  cancelar.abort();
  await assert.rejects(pendiente, { name: 'AbortError' });
  responder();
  const expediente = await tl.expediente(id);
  assert.equal(expediente.estado, 'propuesta');
  assert.equal((await (await tl.pedir(id)).json()).reel.reelId, expediente.reelId);
  assert.deepEqual(new Uint8Array(await readFile(join(tl.carpetaChat(id), expediente.referencia.archivo))), bytes);
  assert.equal(enviar.mock.callCount(), 0);
});
