import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as pausa } from 'node:timers/promises';
import { GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import { referenciaDeReelChatSimulada } from '../src/adaptadores/simulado/reel/reelDeChatSimulado.js';
import { ServicioChat, type DepsChat } from '../src/aplicacion/chat/servicioChat.js';
import { RAIZ, type Config } from '../src/config.js';
import { crearEstudio } from '../src/web/estudio.js';
import { crearApp } from '../src/web/servidor.js';

const ENLACE = 'https://referencias.society.test/bruma.mp4';

async function taller(t: TestContext) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci69-reel-chat-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const config = {
    geminiModelo: 'x', geminiFacturacion: false, geminiTopeUsd: 0, geminiModeloImagen: 'x',
    hfModelo: 'x', hfResolucion: '2k', limiteImagenesDia: 0, carpetaDatos: join(carpeta, 'datos'),
    carpetaDatosSimulado: join(carpeta, 'simulado'), carpetaBiblioteca: join(carpeta, 'biblioteca'),
    zonaHoraria: 'Europe/Madrid',
  } as Config;
  const chat = new ServicioChat({ carpeta: join(carpeta, 'chat') } as DepsChat);
  const arrancar = async (simuladoAlArrancar = true) => {
    const estudio = crearEstudio(config, { simuladoAlArrancar, carpetaPlantillas: join(RAIZ, 'plantillas') });
    const servidor = crearApp(estudio, chat).listen(0, '127.0.0.1');
    const cerrar = () => {
      servidor.closeAllConnections();
      return new Promise<void>(resolve => servidor.close(() => resolve()));
    };
    t.after(cerrar);
    await once(servidor, 'listening');
    const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api/chat`;
    const json = async (ruta: string, datos?: unknown) => {
      const r = await fetch(base + ruta, datos === undefined ? undefined : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
      });
      return { status: r.status, cuerpo: await r.json() };
    };
    return { base, json, cerrar };
  };
  const api = await arrancar();
  const crearChat = async () => (await api.json('/', {})).cuerpo.conversacion.id as string;
  const rutaDe = (id: string) => `/${id}/reel`;
  const envios = async () => {
    const ruta = join(config.carpetaDatosSimulado, 'reel-chat', 'envios');
    const archivos = await readdir(ruta).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [];
      throw e;
    });
    return Promise.all(archivos.filter(a => a.endsWith('.json')).map(async a => JSON.parse(await readFile(join(ruta, a), 'utf8'))));
  };
  return { api, arrancar, crearChat, rutaDe, envios, carpeta };
}

async function esperarEstado(api: Awaited<ReturnType<typeof taller>>['api'], ruta: string, esperado: string) {
  let vista = (await api.json(ruta)).cuerpo.reel;
  for (let intento = 0; vista.estado !== esperado && vista.estado === 'generando' && intento < 200; intento++) {
    await pausa(50);
    vista = (await api.json(ruta)).cuerpo.reel;
  }
  assert.equal(vista.estado, esperado, JSON.stringify(vista));
  return vista;
}

test('SOCI-69 API: referencia de ensayo, idea editable y un solo envío con entrega en el chat original', async t => {
  const enviar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar');
  const { api, arrancar, crearChat, rutaDe, envios } = await taller(t);
  const ruta = rutaDe(await crearChat());
  const ajena = rutaDe(await crearChat());
  assert.deepEqual(await api.json(ruta), { status: 200, cuerpo: { reel: null } });
  const inaccesible = await api.json(`${ruta}/referencia`, { url: 'https://referencias.society.test/ausente.mp4', permisoUso: true });
  assert.equal(inaccesible.status, 422);
  assert.equal(inaccesible.cuerpo.error.code, 'REFERENCIA_INACCESIBLE');
  assert.equal((await api.json(ruta)).cuerpo.reel, null);
  const abierta = await api.json(`${ruta}/referencia`, { url: ENLACE });
  assert.equal(abierta.status, 201);
  assert.equal(abierta.cuerpo.reel.estado, 'propuesta');
  const revision = abierta.cuerpo.reel.propuesta.revision;
  const idea = 'Abrir con el cóctel de Bruma y cerrar en su guarnición';
  const aprobada = await api.json(`${ruta}/propuesta`, { revision, idea });
  assert.equal(aprobada.status, 200);
  assert.equal(aprobada.cuerpo.reel.propuesta.idea, idea);
  assert.equal(aprobada.cuerpo.reel.estado, 'por_autorizar');
  const autorizacion = aprobada.cuerpo.reel.autorizacion;
  assert.ok(autorizacion.importeUsd > 0);
  const vieja = await api.json(`${ruta}/autorizar`, { ...autorizacion, revision });
  assert.equal(vieja.status, 409);
  assert.equal(vieja.cuerpo.error.code, 'REVISION_OBSOLETA');
  const insuficiente = await api.json(`${ruta}/autorizar`, { ...autorizacion, importeUsd: autorizacion.importeUsd / 2 });
  assert.equal(insuficiente.status, 400);
  assert.equal(insuficiente.cuerpo.error.code, 'DATOS_NO_VALIDOS');
  assert.deepEqual((await api.json(ruta)).cuerpo.reel, aprobada.cuerpo.reel);
  assert.equal((await envios()).length, 0);
  const respuestas = await Promise.all(Array.from({ length: 4 }, () => api.json(`${ruta}/autorizar`, autorizacion)));
  assert.ok(respuestas.some(r => r.status === 202));
  assert.ok(respuestas.every(r => [200, 202, 409].includes(r.status)));
  const vista = await esperarEstado(api, ruta, 'entregado');
  assert.equal(enviar.mock.callCount(), 1);
  const [unico] = await envios();
  assert.deepEqual((await envios()).map(e => e.peticion.prompt), [idea]);
  assert.equal(unico.peticion.estimadoMaximoUsd, autorizacion.importeUsd);
  assert.equal(vista.entrega.url, `/api/chat${ruta}/entrega`);
  assert.equal((await fetch(api.base + ajena + '/entrega')).status, 404);
  const mp4 = await fetch(api.base + ruta + '/entrega', { headers: { Range: 'bytes=0-63' } });
  assert.equal(mp4.status, 206);
  assert.match(mp4.headers.get('content-type') ?? '', /^video\/mp4/);
  assert.equal((await mp4.text()).slice(4, 8), 'ftyp');
  await api.cerrar();
  const nueva = await arrancar();
  assert.deepEqual((await nueva.json(`${ruta}/reanudar`, {})).cuerpo.reel, vista);
  assert.deepEqual((await nueva.json(`${ruta}/autorizar`, autorizacion)).cuerpo.reel, vista);
  assert.equal(enviar.mock.callCount(), 1);
  assert.deepEqual(await envios(), [unico]);
});

test('SOCI-69 API: el MP4 abre la propuesta simulada y el modo real sin piloto solo informa del estado', async t => {
  const { api, arrancar, crearChat, rutaDe, envios, carpeta } = await taller(t);
  const ruta = rutaDe(await crearChat());
  const referencia = await referenciaDeReelChatSimulada(join(carpeta, 'fixture'));
  const bytes = await readFile(referencia.ruta);
  const r = await fetch(api.base + ruta + '/referencia', {
    method: 'POST', headers: { 'Content-Type': 'video/mp4', 'X-Nombre-Archivo': 'referencia.mp4' },
    body: new Uint8Array(bytes),
  });
  assert.equal(r.status, 201);
  const { reel } = await r.json();
  assert.equal(reel.estado, 'propuesta');
  assert.deepEqual(reel.referencia, { tipo: 'adjunto', nombre: 'referencia.mp4' });
  assert.equal((await api.json(ruta)).cuerpo.reel.reelId, reel.reelId);
  const enlazada = await api.json(`${rutaDe(await crearChat())}/referencia`, { url: ENLACE });
  assert.equal(enlazada.status, 201);
  assert.equal(enlazada.cuerpo.reel.propuesta.idea, reel.propuesta.idea);
  assert.equal(enlazada.cuerpo.reel.propuesta.duracionS, reel.propuesta.duracionS);
  assert.notEqual(enlazada.cuerpo.reel.propuesta.revision, reel.propuesta.revision);
  const real = await arrancar(false);
  const estado = await real.json(ruta);
  assert.equal(estado.status, 200);
  assert.equal(estado.cuerpo.reel, null);
  assert.equal(estado.cuerpo.capacidades.happyWanHttp, false);
  assert.equal((await real.json(ruta + '/referencia', { url: ENLACE })).status, 404);
  assert.equal((await envios()).length, 0);
});

test('SOCI-69 API: perder la respuesta de envío y reiniciar recupera el trabajo del doble sin reenviar', async t => {
  const enviarOriginal = GeneradorVideoMagiSimulado.prototype.enviar;
  const enviar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar', async function (
    this: GeneradorVideoMagiSimulado, ...args: Parameters<typeof enviarOriginal>
  ) {
    await enviarOriginal.apply(this, args);
    throw new DOMException('Respuesta perdida (simulada)', 'TimeoutError');
  });
  const { api, arrancar, crearChat, rutaDe, envios } = await taller(t);
  const ruta = rutaDe(await crearChat());
  const { reel: propuesta } = (await api.json(`${ruta}/referencia`, { url: ENLACE })).cuerpo;
  assert.equal((await api.json(`${ruta}/reanudar`, {})).status, 409);
  const { reel: aprobada } = (await api.json(`${ruta}/propuesta`, { revision: propuesta.propuesta.revision })).cuerpo;
  assert.equal((await api.json(`${ruta}/autorizar`, aprobada.autorizacion)).status, 202);
  const bloqueada = await esperarEstado(api, ruta, 'bloqueado');
  assert.equal(bloqueada.bloqueo.codigo, 'GENERACION_INTERRUMPIDA');
  const [unico] = await envios();
  assert.ok(unico.trabajo.requestId);
  assert.equal(enviar.mock.callCount(), 1);
  await api.cerrar();
  const nueva = await arrancar();
  assert.equal((await nueva.json(`${ruta}/reanudar`, {})).status, 202);
  const entregada = await esperarEstado(nueva, ruta, 'entregado');
  assert.equal(entregada.reelId, propuesta.reelId);
  assert.equal(enviar.mock.callCount(), 1);
  assert.deepEqual(await envios(), [unico]);
});
