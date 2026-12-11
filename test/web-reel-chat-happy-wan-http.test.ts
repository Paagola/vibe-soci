import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as pausa } from 'node:timers/promises';
import sharp from 'sharp';
import { RegistroDePilotoVideoFicheros } from '../src/adaptadores/ficheros/RegistroDePilotoVideoFicheros.js';
import { ClienteHiggsfield } from '../src/adaptadores/higgsfield/ClienteHiggsfield.js';
import { crearPilotoHappyWanDeReelChat } from '../src/adaptadores/higgsfield/pilotoHappyWanDeReelChat.js';
import { ENLACE_DE_REEL_CHAT } from '../src/adaptadores/simulado/reel/reelDeChatSimulado.js';
import { crearMediosDeDemostracion } from '../src/adaptadores/simulado/reel/mediosDeDemostracion.js';
import { ServicioChat, type DepsChat } from '../src/aplicacion/chat/servicioChat.js';
import { leerConfig, RAIZ } from '../src/config.js';
import { crearEstudio } from '../src/web/estudio.js';
import { crearApp } from '../src/web/servidor.js';
import { prepararPilotoHappyWanPublicado } from '../src/web/pilotoHappyWanPublicado.js';
import { crearPreparacionAutomaticaReel } from '../src/adaptadores/guia3d/preparacionAutomaticaReel.js';

async function servir(t: TestContext, manejar: RequestListener) {
  const servidor = createServer(manejar).listen(0, '127.0.0.1');
  let cierre: Promise<void> | undefined;
  const cerrar = () => cierre ??= new Promise<void>(resolve => {
    servidor.close(() => resolve());
    servidor.closeAllConnections();
  });
  t.after(cerrar);
  await once(servidor, 'listening');
  return { url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`, cerrar };
}

async function taller(t: TestContext, o: { automatico?: true; saldo?: number; tope?: number; perder?: boolean; cambiarAlSubir?: boolean; cambiarLocalAlSubir?: boolean; cambiarDuranteUltimaLectura?: boolean; presupuestoSoci23?: 'presente' | 'ausente'; guia?: 'ausente' | 'fallida'; publicado?: true | 'cuenta-ajena' | 'sin-clave' | 'sin-manifiesto' } = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci78-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const png = join(carpeta, 'foto-aprobada.png');
  await sharp({ create: { width: 90, height: 160, channels: 3, background: '#98554e' } }).png().toFile(png);
  const bytes = await readFile(png);
  const fotogramas = [{ ruta: png, sha256: createHash('sha256').update(bytes).digest('hex'), etiqueta: 'Personaje de ensayo' }];
  const llamadas: Array<{ metodo: string; ruta: string; cuerpo: Buffer; clave?: string }> = [];
  let completar = false;
  let escena = 'escena-v1';
  let estimacionRespondida = false;
  const restricciones = {
    camara: 'Mantener lente fija', posicion: 'Plato en el tercio central',
    continuidad: 'Transición sin saltos', objetos: 'Una mesa y un plato',
  };
  const proveedor = await servir(t, async (req, res) => {
    const bloques: Buffer[] = [];
    for await (const bloque of req) bloques.push(bloque);
    const cuerpo = Buffer.concat(bloques);
    const ruta = req.url!;
    llamadas.push({ metodo: req.method!, ruta, cuerpo, clave: req.headers['idempotency-key'] as string | undefined });
    const json = (datos: unknown) => res.setHeader('content-type', 'application/json').end(JSON.stringify(datos));
    if (ruta === '/files/generate-upload-url') return json({ upload_url: proveedor.url + '/subida', public_url: proveedor.url + '/imagen' });
    if (ruta === '/subida') {
      if (o.cambiarAlSubir) escena = 'escena-v2';
      if (o.cambiarLocalAlSubir) await confirmarLocal('otro-local');
      return res.end();
    }
    if (ruta.startsWith('/estimate/')) {
      estimacionRespondida = true;
      return json({});
    }
    if (ruta === '/alibaba/happy-wan/reference-to-video') {
      if (o.perder) return res.end('{}');
      return json({ request_id: 'ensayo-unico', status_url: proveedor.url + '/requests/ensayo-unico/status' });
    }
    if (ruta === '/requests/ensayo-unico/status') {
      return json(completar ? { status: 'completed', video: { url: proveedor.url + '/entrega' } } : { status: 'queued' });
    }
    if (ruta === '/entrega') {
      const salida = await crearMediosDeDemostracion(join(carpeta, 'cache')).clip(png, 6);
      return res.setHeader('content-type', 'video/mp4').end(salida);
    }
    res.statusCode = 404;
    return res.end();
  });
  const transporte: typeof fetch = (entrada, init) => {
    const url = new URL(String(entrada));
    if (url.origin === 'https://api.higgsfield.ai') return fetch(proveedor.url + url.pathname, init);
    assert.equal(url.origin, proveedor.url, 'todo el tráfico se queda en el servidor ficticio');
    return fetch(url, init);
  };
  const credencial = 'ensayo:ficticia';
  const manifiesto = join(carpeta, 'conciliacion.json');
  const llamadasGemini: string[] = [];
  const fotosEnviadas: string[] = [];
  let fotoDuranteAnalisis: string | undefined;
  let fotoAnalizada: string | undefined;
  const gemini: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada));
    assert.equal(url.origin, 'https://generativelanguage.googleapis.com');
    llamadasGemini.push(url.pathname);
    const imagen = url.pathname.includes('/gemini-nano-banana-3:');
    const { contents } = JSON.parse(String(init?.body)) as {
      contents: Array<{ parts: Array<{ inlineData?: { data: string }; inline_data?: { data: string } }> }>;
    };
    const medios = contents[0]!.parts.flatMap(parte => {
      const dato = (parte.inlineData ?? parte.inline_data)?.data;
      return dato ? [createHash('sha256').update(Buffer.from(dato, 'base64')).digest('hex')] : [];
    });
    if (imagen) fotosEnviadas.push(medios[0]!);
    if (!imagen && fotoDuranteAnalisis) {
      fotoAnalizada = medios.at(-1);
      const sustituta = await sharp({ create: { width: 90, height: 160, channels: 3, background: '#ff00ff' } }).jpeg().toBuffer();
      await writeFile(fotoDuranteAnalisis, sustituta);
    }
    if (url.pathname.endsWith(':countTokens')) return Response.json({ totalTokens: 1400 });
    const salida = { foto: 2, movimiento: 'arco', angulo: 'picado', ritmo: 'suave',
      idea: 'Abrir cerca del plato y recorrer un arco corto.', momentos: ['Presentación', 'Arco corto', 'Detalle final'] };
    const parte = imagen ? { inlineData: { mimeType: 'image/png', data: bytes.toString('base64') } }
      : { text: JSON.stringify({ status: 'completed', artifactRefs: [], evidence: [], issues: [], confidence: 1, salida }) };
    return Response.json({
      candidates: [{ content: { parts: [parte] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 1400, candidatesTokenCount: imagen ? 1120 : 210,
        ...(imagen && { candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }] }) },
    });
  };
  const config = leerConfig({
    ESTUDIO_DATOS: join(carpeta, 'datos'), ESTUDIO_DATOS_SIMULADO: join(carpeta, 'sim'),
    ...(o.automatico && { GEMINI_API_KEY: 'ficticia', GEMINI_FACTURACION: 'si', GEMINI_TOPE_USD_REEL: '1', GEMINI_TOPE_USD: '1' }),
    ...(o.tope !== undefined && { HAPPY_WAN_TOPE_USD: String(o.tope) }),
    ...(o.publicado && {
      ESTUDIO_HAPPY_WAN_CHAT: 'si', ESTUDIO_HAPPY_WAN_CHAT_TOPE_USD: '16.38',
      ESTUDIO_HAPPY_WAN_CHAT_CONCILIACION: manifiesto,
      ...(o.publicado !== 'sin-clave' && { HF_KEY: credencial }),
    }),
  });
  const cuentaId = 'higgsfield:' + createHash('sha256').update('ensayo').digest('hex').slice(0, 16);
  const historico = [1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 2].map((importeUsd, i) => ({
    clave: `historia-${i}`, requestId: `anterior-${i}`, importeUsd,
  }));
  if (o.publicado && o.publicado !== 'sin-manifiesto') await writeFile(manifiesto, JSON.stringify({
    cuentaId: o.publicado === 'cuenta-ajena' ? 'higgsfield:otra-cuenta' : cuentaId,
    saldoTrasHistoricoUsd: o.saldo, historico,
  }));
  const archivoRegistro = join(carpeta, 'datos', 'gasto', 'happy-wan-piloto.json');
  const registroLocal = new RegistroDePilotoVideoFicheros(archivoRegistro);
  if (o.presupuestoSoci23 === 'presente') {
    for (const anterior of historico) {
      await registroLocal.reservar({ clave: anterior.clave, estimadoUsd: anterior.importeUsd, prompt: 'Histórico ficticio conciliado', referencias: [] }, 16.38);
      await registroLocal.marcarEnviado(anterior.clave, anterior.requestId);
      await registroLocal.resolverTrabajo(anterior.requestId, 'completado');
    }
  }
  const guiaReal = {
    local: 'local-del-reel', idea: 'Abrir en la mesa del local y seguir su plato', permisoUso: true, restricciones,
    png: await Promise.all(['#98554e', '#488959', '#4a5a91'].map(async background =>
      (await sharp({ create: { width: 90, height: 160, channels: 3, background } }).png().toBuffer()).toString('base64'))),
  };
  const chat = new ServicioChat({ carpeta: join(carpeta, 'chat') } as DepsChat);
  const id = (await chat.crear()).id;
  const ruta = `/api/chat/${id}/reel`;
  const confirmarLocal = async (local: string) => {
    const conversacion = await chat.leer(id);
    conversacion.hechos = {
      local, plato: 'Plato de ensayo', elementos: [{ nombre: 'Plato', estado: '', recuento: 1 }],
      mensaje: 'Escena de ensayo', foto: 'foto-de-ensayo', activoReal: 'ensayo',
    };
    await writeFile(join(carpeta, 'chat', id, 'conversacion.json'), JSON.stringify(conversacion));
  };
  const iniciar = async (conPiloto = true, credencialHttp = credencial) => {
    const simulado = !o.publicado;
    const cliente = (clave: string) => new ClienteHiggsfield(clave, { fetch: transporte, dormir: async () => {} });
    const estudio = crearEstudio(config, { simuladoAlArrancar: simulado, carpetaPlantillas: join(RAIZ, 'plantillas') });
    if (!simulado) {
      const marca = { slug: guiaReal.local, nombre: 'Local del reel', ciudad: 'Ensayo', descripcion: '', tonos: ['natural'], colores: [], tipografias: [] };
      await estudio.deps().locales.guardar(marca);
      await estudio.deps().locales.guardar({ ...marca, slug: 'otro-local', nombre: 'Otro local' });
    }
    const piloto = conPiloto && simulado ? crearPilotoHappyWanDeReelChat(config, {
      cliente: cliente(credencialHttp),
      credencial, saldo: cuenta => {
        assert.equal(cuenta, cuentaId, 'el saldo se consulta para la cuenta del cliente HTTP');
        return o.saldo;
      }, revisionEscena: () => {
        if (o.cambiarDuranteUltimaLectura && estimacionRespondida && escena === 'escena-v1') {
          // Cambia después de leer la revisión, durante la primera espera de la comprobación de archivos.
          queueMicrotask(() => { escena = 'escena-v2'; });
        }
        return escena;
      },
      ...(o.presupuestoSoci23 && { presupuestoSoci23: { cuentaId, historico } }),
      prepararGuia: () => {
        if (o.guia === 'fallida') throw new Error('Render local fallido');
        if (o.guia === 'ausente') return undefined;
        return { escena, restricciones, fotogramas };
      },
    }) : undefined;
    const publicado = conPiloto && !simulado ? await prepararPilotoHappyWanPublicado(config, false, cliente) : {};
    const api = await servir(t, crearApp(estudio, chat, undefined, undefined, { simulado: piloto, real: publicado.real, motivoReal: publicado.motivo,
      automatico: o.automatico ? crearPreparacionAutomaticaReel(config, gemini) : undefined }));
    const pedir = async (sufijo = '', datos?: unknown) => {
      const r = await fetch(api.url + ruta + sufijo, datos === undefined ? undefined : {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos),
      });
      return { status: r.status, cuerpo: await r.json() };
    };
    return {
      cerrar: api.cerrar, pedir, cambiarModo: estudio.cambiarModo, motivo: publicado.motivo,
      abrir: () => pedir('/referencia?presupuesto=etapas&piloto=happy-wan', { url: ENLACE_DE_REEL_CHAT }),
      guiaReal,
      abrirReal: async (guia: { local: string; revision: string }, modoGuia?: 'automatica') => {
        const consulta = new URLSearchParams({ presupuesto: 'etapas', piloto: 'happy-wan', local: guia.local, guia: guia.revision, ...(modoGuia && { modoGuia }) });
        const mp4 = await crearMediosDeDemostracion(join(carpeta, 'cache')).clip(png, 6);
        const r = await fetch(api.url + ruta + '/referencia?' + consulta, {
          method: 'POST', headers: { 'content-type': 'video/mp4', 'x-nombre-archivo': 'referencia.mp4' }, body: new Uint8Array(mp4),
        });
        return { status: r.status, cuerpo: await r.json() };
      },
      descarga: () => fetch(api.url + ruta + '/entrega'),
      previsualizar: (sha256: string) => fetch(api.url + ruta + '/guia/' + sha256),
    };
  };
  const api = await iniciar();
  const aprobar = async (vista: any) => api.pedir('/propuesta', {
    revision: vista.propuesta.revision, autorizacionPreparacion: {
      revision: vista.presupuesto.preparacion.revision, maximoUsd: vista.presupuesto.preparacion.maximoUsd,
    },
  });
  const expediente = join(carpeta, o.publicado ? 'datos' : 'sim', 'reel-chat', 'conversaciones', id, 'expediente.json');
  const esperar = async (condicion: () => Promise<boolean> | boolean) => {
    for (let intento = 0; intento < 250; intento++) {
      if (await condicion()) return;
      await pausa(25);
    }
    assert.fail('no se alcanzó el estado esperado');
  };
  return {
    api, iniciar, aprobar, llamadas, llamadasGemini, esperar, expediente, bytes, confirmarLocal, completar: () => { completar = true; },
    sustituirDuranteElAnalisis(guia: { local: string; revision: string }) {
      fotoDuranteAnalisis = join(config.carpetaDatos, 'reel-chat', 'material-automatico', id, guia.local, guia.revision, '1.jpg');
    },
    fotosEnviadas, fotoAnalizada: () => fotoAnalizada,
    cambiarEscena: () => { escena = 'escena-v2'; }, restricciones,
    cuentaId, historico, config, credencial, registroLocal, registro: archivoRegistro };
}

test('entrega tras tres acciones y recarga mientras consulta el mismo trabajo HTTP', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 1 });
  assert.equal((await x.api.pedir()).cuerpo.capacidades.happyWanHttp, true);
  const apertura = await x.api.abrir();
  assert.equal(apertura.status, 201);
  assert.equal(apertura.cuerpo.reel.piloto, 'happy-wan');
  assert.equal(apertura.cuerpo.reel.simulado, false);
  assert.equal(apertura.cuerpo.reel.presupuesto.preparacion.maximoUsd, 0);
  assert.equal(apertura.cuerpo.reel.guia3D.estado, 'vigente');
  assert.equal(apertura.cuerpo.reel.guia3D.revisionPropuesta, apertura.cuerpo.reel.propuesta.revision);
  const vista = await x.api.previsualizar(apertura.cuerpo.reel.guia3D.referencias[0].sha256);
  assert.equal(vista.status, 200);
  assert.equal(vista.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await vista.arrayBuffer()), x.bytes);
  const otra = await x.api.previsualizar('0'.repeat(64));
  assert.equal(otra.status, 404);
  await otra.arrayBuffer();
  assert.equal(x.llamadas.length, 0);
  const propuesta = await x.aprobar(apertura.cuerpo.reel);
  assert.equal(propuesta.status, 200);
  assert.equal(propuesta.cuerpo.reel.autorizacion.importeUsd, 0.6);
  assert.equal(propuesta.cuerpo.reel.guia3D.revisionVideo, propuesta.cuerpo.reel.autorizacion.revision);
  assert.equal(x.llamadas.length, 0);
  assert.equal((await x.api.pedir('/autorizar', { ...propuesta.cuerpo.reel.autorizacion, revision: '0'.repeat(64) })).cuerpo.error.code, 'REVISION_OBSOLETA');
  assert.equal(x.llamadas.length, 0);
  assert.equal((await x.api.pedir('/autorizar', propuesta.cuerpo.reel.autorizacion)).status, 202);
  await x.esperar(() => x.llamadas.some(l => l.ruta.endsWith('/status')));
  await x.api.cerrar();
  const recarga = await x.iniciar();
  x.completar();
  await x.esperar(async () => (await recarga.pedir()).cuerpo.reel.estado === 'entregado');
  const entrega = await recarga.descarga();
  assert.equal(entrega.status, 200);
  assert.equal(entrega.headers.get('content-type'), 'video/mp4');
  assert.equal(Buffer.from(await entrega.arrayBuffer()).subarray(4, 8).toString(), 'ftyp');
  const envios = x.llamadas.filter(l => l.ruta === '/alibaba/happy-wan/reference-to-video');
  assert.equal(envios.length, 1);
  assert.match(envios[0]!.clave!, /^[0-9a-f]{64}$/);
  const cuerpo = JSON.parse(envios[0]!.cuerpo.toString());
  assert.equal(cuerpo.resolution, '720p');
  assert.equal(cuerpo.generate_audio, false);
  assert.equal(cuerpo.image_urls.length, 1);
  for (const texto of Object.values(x.restricciones)) assert.ok(cuerpo.prompt.includes(texto));
  assert.ok(!('video_urls' in cuerpo) && !('audio_urls' in cuerpo));
  assert.deepEqual(x.llamadas.find(l => l.ruta === '/subida')?.cuerpo, x.bytes);
  const registro = JSON.parse(await readFile(x.registro, 'utf8')).entradas;
  assert.deepEqual(Object.keys(registro), [envios[0]!.clave]);
  assert.equal(registro[envios[0]!.clave!].estado, 'completado');
});

test('el arranque real entrega el MP4 de un nuevo local con sus tres PNG y un único envío', { timeout: 45_000 }, async t => {
  const x = await taller(t, { publicado: true, saldo: 7.18, presupuestoSoci23: 'presente' });
  assert.equal((await x.api.pedir()).cuerpo.capacidades.happyWanHttp, true);
  assert.equal((await x.api.pedir('/referencia?presupuesto=etapas', { url: ENLACE_DE_REEL_CHAT })).cuerpo.error.code, 'PILOTO_NO_DISPONIBLE');
  x.api.cambiarModo(true);
  assert.equal((await x.api.pedir()).cuerpo.capacidades, undefined);
  assert.equal((await x.api.abrir()).cuerpo.error.code, 'PILOTO_NO_DISPONIBLE');
  x.api.cambiarModo(false);

  assert.equal((await x.api.abrir()).cuerpo.error.code, 'GUIA_LOCAL_REQUERIDA');
  assert.equal((await x.api.pedir('/guia-local', { ...x.api.guiaReal, local: 'sin-alta' })).status, 409);
  assert.equal((await x.api.pedir('/guia-local', { ...x.api.guiaReal, png: ['AAAA', 'AAAA', 'AAAA'] })).status, 422);
  const alta = await x.api.pedir('/guia-local', x.api.guiaReal);
  assert.equal(alta.status, 201);
  const guia = alta.cuerpo.guia;
  assert.equal((await x.api.abrirReal({ ...guia, local: 'otro-local' })).cuerpo.error.code, 'GUIA_LOCAL_NO_DISPONIBLE');
  const query = new URLSearchParams({ presupuesto: 'etapas', piloto: 'happy-wan', local: guia.local, guia: guia.revision });
  assert.equal((await x.api.pedir('/referencia?' + query, { url: ENLACE_DE_REEL_CHAT })).cuerpo.error.code, 'REFERENCIA_DE_PRUEBA');
  const apertura = await x.api.abrirReal(guia);
  assert.equal(apertura.status, 201);
  assert.equal(apertura.cuerpo.reel.local, x.api.guiaReal.local);
  assert.equal(apertura.cuerpo.reel.propuesta.idea, x.api.guiaReal.idea);
  const vista = await x.api.previsualizar(apertura.cuerpo.reel.guia3D.referencias[0].sha256);
  assert.equal(vista.status, 200);
  assert.equal(vista.headers.get('content-type'), 'image/png');
  await vista.arrayBuffer();
  assert.equal((await x.api.pedir('/propuesta', { revision: apertura.cuerpo.reel.propuesta.revision, idea: 'otra escena' })).status, 400);
  const propuesta = await x.aprobar(apertura.cuerpo.reel);
  assert.equal(propuesta.status, 200);
  assert.equal(propuesta.cuerpo.reel.guia3D.referencias.length, 3);
  assert.equal(propuesta.cuerpo.reel.autorizacion.importeUsd, 0.6);
  assert.equal(x.llamadas.length, 0);
  assert.equal((await x.api.pedir('/autorizar', propuesta.cuerpo.reel.autorizacion)).status, 202);
  await x.esperar(() => x.llamadas.some(l => l.ruta.endsWith('/status')));
  await x.api.cerrar();
  const recarga = await x.iniciar();
  x.completar();
  await x.esperar(async () => (await recarga.pedir()).cuerpo.reel.estado === 'entregado');

  const entrega = await recarga.descarga();
  assert.equal(entrega.status, 200);
  assert.equal(Buffer.from(await entrega.arrayBuffer()).subarray(4, 8).toString(), 'ftyp');
  const envios = x.llamadas.filter(l => l.ruta === '/alibaba/happy-wan/reference-to-video');
  assert.equal(envios.length, 1);
  const cuerpo = JSON.parse(envios[0]!.cuerpo.toString());
  assert.equal(cuerpo.image_urls.length, 3);
  assert.ok(!('video_urls' in cuerpo) && !('audio_urls' in cuerpo));
  for (const texto of ['Cámara:', 'Posición:', 'Continuidad:', 'Objetos:', x.api.guiaReal.idea, ...Object.values(x.restricciones)]) assert.ok(cuerpo.prompt.includes(texto));
  const huellasSubidas = x.llamadas.filter(l => l.ruta === '/subida')
    .map(l => createHash('sha256').update(l.cuerpo).digest('hex'));
  assert.deepEqual(huellasSubidas, propuesta.cuerpo.reel.guia3D.referencias.map((f: { sha256: string }) => f.sha256));
  assert.equal(await x.registroLocal.comprometidoUsd(), 9.8);
});

test('el modo automático prepara tres imágenes tras aprobar y usa la foto original aunque cambie en disco', { timeout: 45_000 }, async t => {
  const x = await taller(t, { publicado: true, automatico: true, saldo: 7.18, presupuestoSoci23: 'presente' });
  assert.equal((await x.api.pedir()).cuerpo.capacidades.guiaAutomatica, true);
  const local = x.api.guiaReal.local;
  const fotos = x.api.guiaReal.png.slice(0, 2);
  assert.equal((await x.api.pedir('/guia-automatica', { local, permisoUso: false, fotos })).status, 400);
  const alta = await x.api.pedir('/guia-automatica', { local, permisoUso: true, fotos });
  assert.equal(alta.status, 201);
  const apertura = await x.api.abrirReal(alta.cuerpo.guia, 'automatica');
  assert.equal(apertura.status, 201);
  assert.equal(apertura.cuerpo.reel.automatica, true);
  assert.equal(apertura.cuerpo.reel.presupuesto.preparacion.maximoUsd, 0.32);
  assert.equal(x.llamadasGemini.length, 0);
  assert.equal(x.llamadas.length, 0);
  assert.equal((await x.api.pedir('/autorizar', { revision: 'a'.repeat(64), importeUsd: 1 })).status, 409);
  x.sustituirDuranteElAnalisis(alta.cuerpo.guia);
  const aprobada = await x.aprobar(apertura.cuerpo.reel);
  assert.equal(aprobada.status, 200, JSON.stringify(aprobada.cuerpo));
  assert.ok(x.fotoAnalizada(), 'el análisis recibió la foto seleccionada');
  assert.deepEqual(x.fotosEnviadas, Array(6).fill(x.fotoAnalizada()), 'conteo y generación usan la foto analizada');
  assert.equal(aprobada.cuerpo.reel.propuesta.idea, 'Abrir cerca del plato y recorrer un arco corto.');
  assert.equal(aprobada.cuerpo.reel.guia3D.referencias.length, 3);
  assert.equal(x.llamadasGemini.filter(ruta => ruta.endsWith(':generateContent')).length, 4);
  assert.equal(x.llamadasGemini.filter(ruta => ruta.includes('/gemini-nano-banana-3:generateContent')).length, 3);
  assert.equal(x.llamadas.length, 0);
  const vista = await x.api.previsualizar(aprobada.cuerpo.reel.guia3D.referencias[0].sha256);
  assert.equal(vista.status, 200);
  await vista.arrayBuffer();
  assert.equal((await x.api.pedir('/autorizar', aprobada.cuerpo.reel.autorizacion)).status, 202);
  x.completar();
  await x.esperar(async () => (await x.api.pedir()).cuerpo.reel.estado === 'entregado');
  assert.equal(x.llamadas.filter(l => l.ruta === '/alibaba/happy-wan/reference-to-video').length, 1);
});

test('al confirmar otro local, el chat deja de servir el reel y bloquea sus acciones', { timeout: 45_000 }, async t => {
  const x = await taller(t, { publicado: true, saldo: 7.18, presupuestoSoci23: 'presente' });
  await x.confirmarLocal(x.api.guiaReal.local);
  const alta = await x.api.pedir('/guia-local', x.api.guiaReal);
  const apertura = await x.api.abrirReal(alta.cuerpo.guia);
  assert.equal(apertura.status, 201);
  const reel = apertura.cuerpo.reel;
  const sha256 = reel.guia3D.referencias[0].sha256;

  await x.confirmarLocal('otro-local');
  const vista = await x.api.pedir();
  assert.equal(vista.status, 409);
  assert.equal(vista.cuerpo.error?.code, 'LOCAL_REEL_NO_DISPONIBLE');
  assert.equal(vista.cuerpo.reel, undefined);
  assert.equal((await x.api.previsualizar(sha256)).status, 404);
  assert.equal((await x.aprobar(reel)).cuerpo.error?.code, 'LOCAL_REEL_NO_DISPONIBLE');
  await x.confirmarLocal(x.api.guiaReal.local);
  const propuesta = await x.aprobar(reel);
  assert.equal(propuesta.status, 200);

  await x.confirmarLocal('otro-local');
  const autorizacion = await x.api.pedir('/autorizar', propuesta.cuerpo.reel.autorizacion);
  assert.equal(autorizacion.status, 409);
  assert.equal(autorizacion.cuerpo.error?.code, 'LOCAL_REEL_NO_DISPONIBLE');
  assert.equal(autorizacion.cuerpo.reel, undefined);
  assert.equal((await x.api.pedir('/reanudar', {})).cuerpo.error?.code, 'LOCAL_REEL_NO_DISPONIBLE');
  assert.deepEqual(x.llamadas, []);
  assert.equal(await x.registroLocal.comprometidoUsd(), 9.2);
});

test('un cambio de local durante la primera subida detiene las siguientes y libera la reserva', { timeout: 45_000 }, async t => {
  const x = await taller(t, { publicado: true, saldo: 7.18, presupuestoSoci23: 'presente', cambiarLocalAlSubir: true });
  const alta = await x.api.pedir('/guia-local', x.api.guiaReal);
  const apertura = await x.api.abrirReal(alta.cuerpo.guia);
  const propuesta = await x.aprobar(apertura.cuerpo.reel);
  assert.equal((await x.api.pedir('/autorizar', propuesta.cuerpo.reel.autorizacion)).status, 202);
  await x.esperar(async () => JSON.parse(await readFile(x.expediente, 'utf8')).estado === 'bloqueado');
  assert.deepEqual(x.llamadas.map(l => l.ruta), ['/files/generate-upload-url', '/subida']);
  assert.equal(await x.registroLocal.comprometidoUsd(), 9.2);
});

test('una guía real manipulada tras aprobar queda obsoleta antes de contactar al proveedor', { timeout: 45_000 }, async t => {
  const x = await taller(t, { publicado: true, saldo: 7.18, presupuestoSoci23: 'presente' });
  assert.equal((await x.api.pedir('/guia-local', { ...x.api.guiaReal, permisoUso: false })).status, 400);
  const alta = await x.api.pedir('/guia-local', x.api.guiaReal);
  const apertura = await x.api.abrirReal(alta.cuerpo.guia);
  const propuesta = await x.aprobar(apertura.cuerpo.reel);
  const expediente = JSON.parse(await readFile(x.expediente, 'utf8'));
  await writeFile(expediente.guia3D.fotogramas[0].ruta, 'fotograma alterado');
  assert.equal((await x.api.previsualizar(expediente.guia3D.fotogramas[0].sha256)).status, 404);
  const intento = await x.api.pedir('/autorizar', propuesta.cuerpo.reel.autorizacion);
  assert.equal(intento.status, 409);
  assert.equal(intento.cuerpo.error.code, 'GUIA_3D_OBSOLETA');
  assert.deepEqual(x.llamadas, []);
  assert.equal(await x.registroLocal.comprometidoUsd(), 9.2);
});

test('el arranque publicado bloquea clave, manifiesto, cuenta ajena y registro ausentes', { timeout: 45_000 }, async t => {
  for (const [publicado, presupuestoSoci23] of [
    ['sin-clave', 'presente'], ['sin-manifiesto', 'presente'], ['cuenta-ajena', 'presente'], [true, 'ausente'],
  ] as const) {
    const x = await taller(t, { publicado, presupuestoSoci23, saldo: 7.18 });
    assert.ok(x.api.motivo);
    const consulta = await x.api.pedir();
    assert.equal(consulta.status, 200);
    assert.equal(consulta.cuerpo.reel, null);
    assert.equal(consulta.cuerpo.capacidades.happyWanHttp, false);
    assert.ok(consulta.cuerpo.capacidades.motivoHappyWan.includes(x.api.motivo));
    assert.equal((await x.api.abrir()).status, 404);
    assert.equal(x.llamadas.length, 0);
  }
});

test('bloquea saldo desconocido, saldo cero y tope acumulado antes de cualquier HTTP', { timeout: 45_000 }, async t => {
  for (const [o, codigo, disponible] of [
    [{}, 'SALDO_INSUFICIENTE', undefined],
    [{ saldo: 0 }, 'SALDO_INSUFICIENTE', 0],
    [{ saldo: 1, tope: 0.5 }, 'TOPE_INSUFICIENTE', 0.5],
  ] as const) {
    const x = await taller(t, o);
    const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
    const r = await x.api.pedir('/autorizar', p.cuerpo.reel.autorizacion);
    assert.equal(r.status, 409);
    assert.equal(r.cuerpo.error.code, codigo);
    assert.equal(r.cuerpo.reel.bloqueo.presupuesto.disponibleUsd, disponible);
    assert.equal(x.llamadas.length, 0);
  }
});

test('conserva la reserva y evita reenviar si se pierde la respuesta al POST', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 1, perder: true });
  const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
  assert.equal((await x.api.pedir('/autorizar', p.cuerpo.reel.autorizacion)).status, 202);
  await x.esperar(async () => (await x.api.pedir()).cuerpo.reel.bloqueo?.codigo === 'ENVIO_INCIERTO');
  const recarga = await x.iniciar();
  const r = await recarga.pedir('/reanudar', {});
  assert.equal(r.status, 409);
  assert.equal(r.cuerpo.error.code, 'ENVIO_INCIERTO');
  assert.equal(r.cuerpo.reel.presupuesto.video.reservadoUsd, 0.6);
  assert.equal(x.llamadas.filter(l => l.ruta === '/alibaba/happy-wan/reference-to-video').length, 1);
  const entradas = Object.values(JSON.parse(await readFile(x.registro, 'utf8')).entradas);
  assert.equal(entradas.length, 1);
  assert.equal((entradas[0] as { estado: string }).estado, 'reservado');
});

test('rechaza opt-in sin piloto y protege el expediente existente si se retira la capacidad', async t => {
  const x = await taller(t, { saldo: 1 });
  const desactivado = await x.iniciar(false);
  assert.equal((await desactivado.pedir()).cuerpo.capacidades?.happyWanHttp ?? false, false);
  assert.equal((await desactivado.abrir()).cuerpo.error.code, 'PILOTO_NO_DISPONIBLE');
  const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
  assert.equal((await desactivado.pedir()).cuerpo.reel.piloto, 'happy-wan');
  assert.equal((await desactivado.pedir('/autorizar', p.cuerpo.reel.autorizacion)).cuerpo.error.code, 'PILOTO_NO_DISPONIBLE');
  assert.equal(x.llamadas.length, 0);
});

test('muestra la guía ausente o fallida y bloquea antes de reservar o enviar', { timeout: 45_000 }, async t => {
  for (const guia of ['ausente', 'fallida'] as const) {
    const x = await taller(t, { saldo: 1, guia });
    const vista = (await x.api.abrir()).cuerpo.reel;
    assert.equal(vista.guia3D.estado, guia);
    const aprobado = await x.aprobar(vista);
    assert.equal(aprobado.status, 409);
    assert.equal(aprobado.cuerpo.error.code, 'GUIA_3D_NO_DISPONIBLE');
    assert.equal(x.llamadas.length, 0);
    await assert.rejects(readFile(x.registro), { code: 'ENOENT' });
  }
});

test('la cotización vigente deja de autorizar si cambia la escena de la guía', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 1 });
  const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
  x.cambiarEscena();
  assert.equal((await x.api.pedir()).cuerpo.reel.guia3D.estado, 'obsoleta');
  const r = await x.api.pedir('/autorizar', p.cuerpo.reel.autorizacion);
  assert.equal(r.status, 409);
  assert.equal(r.cuerpo.error.code, 'GUIA_3D_OBSOLETA');
  assert.equal(r.cuerpo.reel.guia3D.estado, 'obsoleta');
  assert.equal(x.llamadas.length, 0);
  await assert.rejects(readFile(x.registro), { code: 'ENOENT' });
});

test('si cambia la escena durante la subida, no hace el POST y libera la reserva', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 1, cambiarAlSubir: true });
  const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
  assert.equal((await x.api.pedir('/autorizar', p.cuerpo.reel.autorizacion)).status, 202);
  await x.esperar(async () => (await x.api.pedir()).cuerpo.reel.bloqueo?.codigo === 'GUIA_3D_OBSOLETA');
  assert.equal(x.llamadas.filter(l => l.ruta === '/subida').length, 1);
  assert.equal(x.llamadas.filter(l => l.ruta === '/alibaba/happy-wan/reference-to-video').length, 0);
  const entradas = Object.values(JSON.parse(await readFile(x.registro, 'utf8')).entradas);
  assert.equal((entradas[0] as { estado: string }).estado, 'liberado');
});

test('SOCI-23 habilita exactamente 7,18 USD nuevos con 9,20 USD históricos y cada reserva reduce el margen', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 8, presupuestoSoci23: 'presente' });
  assert.equal(await x.registroLocal.comprometidoUsd(), 9.2);
  const perfil = crearPilotoHappyWanDeReelChat(x.config, {
    cliente: new ClienteHiggsfield(x.credencial, { fetch: async () => { throw new Error('HTTP inesperado'); } }),
    credencial: x.credencial, saldo: () => 7.18, revisionEscena: () => undefined, prepararGuia: () => undefined,
    presupuestoSoci23: { cuentaId: x.cuentaId, historico: x.historico },
  });
  assert.equal(perfil.topeUsd, 16.38);
  const reservar = (clave: string, estimadoUsd: number) => perfil.registro.reservar({ clave, estimadoUsd, prompt: 'Ensayo', referencias: [] }, perfil.topeUsd);
  assert.equal((await reservar('reserva-nueva', 6.7)).ok, true);
  assert.deepEqual(await reservar('sobre-el-margen', 0.49), { ok: false, comprometidoUsd: 15.9, topeUsd: 16.38 });
  const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
  const r = await x.api.pedir('/autorizar', p.cuerpo.reel.autorizacion);
  assert.equal(r.status, 409);
  assert.equal(r.cuerpo.error.code, 'TOPE_INSUFICIENTE');
  assert.equal(r.cuerpo.reel.bloqueo.presupuesto.disponibleUsd, 0.48);
  assert.equal(x.llamadas.length, 0);
});

test('el piloto de SOCI-23 bloquea un registro vacío aunque tenga saldo', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 7.18, presupuestoSoci23: 'ausente' });
  const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
  const r = await x.api.pedir('/autorizar', p.cuerpo.reel.autorizacion);
  assert.equal(r.status, 409);
  assert.equal(r.cuerpo.error.code, 'HISTORIAL_NO_CONCILIADO');
  assert.equal(x.llamadas.length, 0);
  await assert.rejects(readFile(x.registro), { code: 'ENOENT' });
});

test('el piloto rechaza una cuenta HTTP ficticia distinta de la cuenta conciliada', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 7.18, presupuestoSoci23: 'presente' });
  await assert.rejects(() => x.iniciar(true, 'otra-cuenta:fixture'), /cuenta.*cliente HTTP/i);
  assert.equal(x.llamadas.length, 0);
  assert.equal(await x.registroLocal.comprometidoUsd(), 9.2);
});

test('la escena cambiada durante la última lectura libera la reserva y evita el POST de vídeo', { timeout: 45_000 }, async t => {
  const x = await taller(t, { saldo: 1, cambiarDuranteUltimaLectura: true });
  const p = await x.aprobar((await x.api.abrir()).cuerpo.reel);
  assert.equal((await x.api.pedir('/autorizar', p.cuerpo.reel.autorizacion)).status, 202);
  // Leer el expediente evita que un GET del chat intervenga en la carrera que se quiere probar.
  await x.esperar(async () => x.llamadas.some(l => l.ruta.endsWith('/status'))
    || JSON.parse(await readFile(x.expediente, 'utf8')).bloqueo?.codigo === 'GUIA_3D_OBSOLETA');
  assert.equal(x.llamadas.filter(l => l.ruta === '/alibaba/happy-wan/reference-to-video').length, 0);
  const expediente = JSON.parse(await readFile(x.expediente, 'utf8'));
  assert.equal(expediente.bloqueo.codigo, 'GUIA_3D_OBSOLETA');
  assert.equal(expediente.presupuesto.video.reservadoUsd, 0);
  const entradas = Object.values(JSON.parse(await readFile(x.registro, 'utf8')).entradas);
  assert.equal((entradas[0] as { estado: string }).estado, 'liberado');
});
