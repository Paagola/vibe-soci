/**
 * SOCI-53 · Happy Wan reference-to-video por la API HTTP de Higgsfield, solo con dobles de `fetch`: ninguna llamada real.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { RegistroDePilotoVideoFicheros } from '../src/adaptadores/ficheros/RegistroDePilotoVideoFicheros.js';
import { ClienteHiggsfield } from '../src/adaptadores/higgsfield/ClienteHiggsfield.js';
import { estimarHappyWan, GeneradorVideoHappyWan, MODELO_HAPPY_WAN } from '../src/adaptadores/higgsfield/GeneradorVideoHappyWan.js';
import { GeneradorVideoMagi } from '../src/adaptadores/higgsfield/GeneradorVideoMagi.js';
import { leerConfig } from '../src/config.js';
import { crearGeneradorDeVideo } from '../src/contenedorReel.js';
import { RegistroMagi } from '../src/dominio/reel/generacion.js';
import { EnvioRechazado, PeticionVideo, type GeneradorVideo } from '../src/puertos/GeneradorVideo.js';

interface Llamada { metodo: string; url: string; cuerpo?: Record<string, unknown>; clave?: string | null; auth?: string | null }

async function imagenes(t: TestContext, n: number) {
  const carpeta = await mkdtemp(join(tmpdir(), 'happy-wan-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const lista = [];
  for (let i = 0; i < n; i++) {
    const bytes = await sharp({ create: { width: 9, height: 16, channels: 3, background: { r: 40 * i, g: 10, b: 10 } } }).png().toBuffer();
    const ruta = join(carpeta, `r${i + 1}.png`);
    await writeFile(ruta, bytes);
    lista.push({ ruta, sha256: createHash('sha256').update(bytes).digest('hex'), etiqueta: `R${i + 1}` });
  }
  return { carpeta, lista };
}

function higgsfield(t: TestContext, carpeta: string, opciones: {
  envio?: () => Response | Promise<Response>; estado?: unknown; estimacion?: () => Response; topeUsd?: number;
} = {}) {
  const llamadas: Llamada[] = [];
  let subidas = 0;
  let pedidos = 0;
  const fetchFalso = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = String(entrada);
    const metodo = init?.method ?? 'GET';
    const cabeceras = new Headers(init?.headers);
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : undefined;
    llamadas.push({ metodo, url, cuerpo, clave: cabeceras.get('Idempotency-Key'), auth: cabeceras.get('Authorization') });
    if (url.endsWith('/files/generate-upload-url')) {
      subidas++;
      return Response.json({ public_url: `https://cdn.higgsfield.test/u${subidas}.png`, upload_url: `https://subida.test/${subidas}` });
    }
    if (url.startsWith('https://subida.test/')) return new Response(null, { status: 200 });
    // /estimate de Happy Wan: describe la tarifa y NO trae importe en USD.
    if (url.includes('/estimate/')) return opciones.estimacion ? opciones.estimacion() : Response.json({ type: 'description', pricing_description: 'USD per second by resolution' });
    if (url.endsWith('/status')) return Response.json(opciones.estado ?? { status: 'queued' });
    if (metodo === 'POST' && url === `https://api.higgsfield.ai/${MODELO_HAPPY_WAN}`) {
      pedidos++;
      return opciones.envio ? opciones.envio() : Response.json({ request_id: `r-${pedidos}`, status_url: `https://api.higgsfield.ai/requests/r-${pedidos}/status` });
    }
    if (url.startsWith('https://cdn.higgsfield.test/v')) return new Response(Buffer.from('video'), { headers: { 'content-type': 'video/mp4' } });
    throw new Error('URL inesperada ' + url);
  }) as typeof fetch;
  const cliente = new ClienteHiggsfield('id-cuenta:secreto', { fetch: fetchFalso, dormir: async () => {} });
  const registro = new RegistroDePilotoVideoFicheros(join(carpeta, 'gasto', 'happy-wan-piloto.json'));
  const generador = new GeneradorVideoHappyWan(cliente, 'id-cuenta:secreto', registro, opciones.topeUsd !== undefined ? { topeUsd: opciones.topeUsd } : {});
  return { llamadas, generador, registro, subidas: () => subidas, generaciones: () => pedidos };
}

const base = { modelo: 'happy-wan', modo: 'reference-to-video', aspecto: '9:16', resolucion: '720p', duracion: 3, audio: false, prompt: 'Overhead pour of glossy sauce.' } as const;
const posts = (llamadas: Llamada[]) => llamadas.filter(l => l.metodo === 'POST' && l.url === `https://api.higgsfield.ai/${MODELO_HAPPY_WAN}`);
const clave = (c: string) => c.repeat(64);

test('envía exactamente los 6 campos permitidos, con Key, las referencias en orden y la Idempotency-Key', async t => {
  const { carpeta, lista } = await imagenes(t, 2);
  const { llamadas, generador } = higgsfield(t, carpeta);
  const peticion = { ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  assert.equal(await generador.estimar(peticion), 0.3);
  assert.equal(llamadas.length, 0, 'estimar no usa la red');
  const trabajo = await generador.enviar(peticion, clave('a'));
  assert.deepEqual(trabajo, { requestId: 'r-1', urlEstado: 'https://api.higgsfield.ai/requests/r-1/status' });
  const [envio] = posts(llamadas);
  assert.equal(envio?.clave, clave('a'));
  assert.match(envio?.auth ?? '', /^Key id-cuenta:secreto$/);
  assert.deepEqual(envio?.cuerpo, {
    prompt: 'Overhead pour of glossy sauce.', image_urls: ['https://cdn.higgsfield.test/u1.png', 'https://cdn.higgsfield.test/u2.png'],
    duration: 3, resolution: '720p', aspect_ratio: '9:16', generate_audio: false,
  });
  assert.ok(!('video_urls' in envio!.cuerpo!) && !('audio_urls' in envio!.cuerpo!) && !('mode' in envio!.cuerpo!));
  assert.ok(llamadas.every(l => !/mcp/i.test(l.url)), 'solo HTTP de la API');
});

test('la tarifa local es 0,10 USD/s a 720p (0,05 a 480p y 0,20 a 1080p) y 3 s cuestan 0,30', () => {
  assert.equal(estimarHappyWan({ resolucion: '720p', duracion: 3 }), 0.3);
  assert.equal(estimarHappyWan({ resolucion: '720p', duracion: 15 }), 1.5);
  assert.equal(estimarHappyWan({ resolucion: '480p', duracion: 3 }), 0.15);
  assert.equal(estimarHappyWan({ resolucion: '1080p', duracion: 3 }), 0.6);
});

test('la petición admite 720p y 3 s solo con Happy Wan; Magi 2 sigue siendo 1080p y de 4 a 30 s', async t => {
  const { lista } = await imagenes(t, 1);
  assert.doesNotThrow(() => PeticionVideo.parse({ ...base, fotogramas: lista }));
  assert.throws(() => PeticionVideo.parse({ ...base, modelo: undefined, fotogramas: lista }), /magi-2/);
  assert.throws(() => PeticionVideo.parse({ ...base, resolucion: '1080p', modelo: undefined, duracion: 3, fotogramas: lista }), /de 4 a 30/);
  assert.doesNotThrow(() => PeticionVideo.parse({ ...base, modelo: undefined, resolucion: '1080p', duracion: 4, fotogramas: lista }));
  assert.throws(() => PeticionVideo.parse({ ...base, modo: 'image-to-video', fotogramas: lista }), /reference-to-video/);
  assert.throws(() => PeticionVideo.parse({ ...base, duracion: 46, fotogramas: lista }), /de 2 a 45/);
  assert.throws(() => PeticionVideo.parse({ ...base, video_urls: ['https://example.com/v.mp4'], fotogramas: lista }), /video_urls|Unrecognized/);
});

test('Magi no cambia: sin `modelo` en sus peticiones y su cuerpo y tarifa siguen igual', async t => {
  const { lista } = await imagenes(t, 1);
  const peticion = PeticionVideo.parse({ modo: 'image-to-video', aspecto: '9:16', resolucion: '1080p', duracion: 4, audio: false, prompt: 'x', fotogramas: lista });
  assert.ok(!('modelo' in peticion), 'el modelo no se añade: las claves de idempotencia anteriores no cambian');
  const registro = RegistroMagi.shape.parametros.parse({ ...peticion, fotogramas: [{ ruta: lista[0]!.ruta, sha256: lista[0]!.sha256, etiqueta: 'R1', bytes: 1 }] });
  assert.ok(!('modelo' in registro) || registro.modelo === undefined);
  const magi = new GeneradorVideoMagi(new ClienteHiggsfield('id:s'), 'id:s');
  assert.equal(await magi.estimar(peticion), 0.32);
  assert.equal((magi as GeneradorVideo).perfil, undefined);
  await assert.rejects(new GeneradorVideoHappyWan(new ClienteHiggsfield('id:s'), 'id:s', new RegistroDePilotoVideoFicheros('/tmp/no-se-usa.json'))
    .enviar(peticion as PeticionVideo, clave('b')), EnvioRechazado);
});

test('/estimate sin importe no deja pasar nada: falla en cerrado con la estimación local frente a lo aprobado', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const sinImporte = higgsfield(t, carpeta);
  // Aprobado 0,20 y la estimación local de 3 s a 720p es 0,30.
  await assert.rejects(sinImporte.generador.enviar({ ...base, fotogramas: lista, estimadoMaximoUsd: 0.2 }, clave('c')), /estimación local es 0\.3/);
  // Sin importe aprobado tampoco se envía.
  await assert.rejects(sinImporte.generador.enviar({ ...base, fotogramas: lista }, clave('c')), /Falta el importe aprobado/);
  assert.equal(sinImporte.llamadas.length, 0, 'ni subidas ni estimación remota ni POST');
  assert.equal(await sinImporte.registro.comprometidoUsd(), 0);
  // Con un importe remoto superior a lo aprobado, tampoco.
  const conImporte = higgsfield(t, carpeta, { estimacion: () => Response.json({ usd: '0.50' }) });
  await assert.rejects(conImporte.generador.enviar({ ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 }, clave('d')), EnvioRechazado);
  assert.equal(posts(conImporte.llamadas).length, 0);
  assert.equal(await conImporte.registro.comprometidoUsd(), 0, 'el rechazo sin cargo libera la reserva');
});

test('el tope acumulado del piloto se comprueba antes de cada envío y cuenta entre reels', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const { generador, registro, llamadas } = higgsfield(t, carpeta, { topeUsd: 0.7 });
  const peticion = { ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  await generador.enviar(peticion, clave('1')); // reel A
  await generador.enviar(peticion, clave('2')); // reel B
  assert.equal(await registro.comprometidoUsd(), 0.6);
  // El tercero (0,60 + 0,30 > 0,70) no se envía y no llega a subir nada.
  const antes = llamadas.length;
  await assert.rejects(generador.enviar(peticion, clave('3')), /tope del piloto es 0\.7/);
  assert.equal(llamadas.length, antes);
  assert.equal(posts(llamadas).length, 2);
  // Un registro ilegible no abre el tope: falla en cerrado.
  await writeFile(join(carpeta, 'gasto', 'happy-wan-piloto.json'), '{no es json');
  await assert.rejects(generador.enviar(peticion, clave('4')));
  assert.equal(posts(llamadas).length, 2);
});

test('el tope por defecto es 4,50 USD: 15 planos de 3 s caben y el siguiente no', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const { generador, registro } = higgsfield(t, carpeta);
  const peticion = { ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  for (let i = 0; i < 15; i++) await generador.enviar(peticion, String(i).padStart(64, '0'));
  assert.equal(await registro.comprometidoUsd(), 4.5);
  await assert.rejects(generador.enviar(peticion, 'f'.repeat(64)), /tope del piloto es 4\.5/);
});

test('idempotencia por plano: repetir la clave reutiliza las public_url y el prompt, sin subir ni contar dos veces', async t => {
  const { carpeta, lista } = await imagenes(t, 2);
  const { generador, registro, llamadas, subidas } = higgsfield(t, carpeta, { envio: () => { throw new DOMException('perdida', 'TimeoutError'); } });
  const peticion = { ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  const error = await generador.enviar(peticion, clave('e')).catch(e => e);
  assert.ok(!(error instanceof EnvioRechazado), 'un timeout deja el resultado en duda');
  assert.equal(await registro.comprometidoUsd(), 0.3, 'en duda la reserva sigue contando');
  assert.equal(subidas(), 2);
  const guardado = JSON.parse(await readFile(join(carpeta, 'gasto', 'happy-wan-piloto.json'), 'utf8')).entradas[clave('e')];
  assert.deepEqual(guardado.urls, ['https://cdn.higgsfield.test/u1.png', 'https://cdn.higgsfield.test/u2.png'], 'public_url guardadas antes del POST');
  assert.deepEqual(guardado.referencias.map((r: { etiqueta: string }) => r.etiqueta), ['R1', 'R2']);
  assert.equal(guardado.prompt, 'Overhead pour of glossy sauce.');
  // Repetición con la misma clave: mismas URL, misma clave de idempotencia, sin subidas nuevas ni doble reserva.
  const repetida = higgsfield(t, carpeta);
  await repetida.generador.enviar(peticion, clave('e'));
  assert.equal(repetida.subidas(), 0, 'no vuelve a subir');
  const [primero] = posts(llamadas);
  const [segundo] = posts(repetida.llamadas);
  assert.deepEqual(segundo?.cuerpo, primero?.cuerpo, 'mismo cuerpo byte a byte');
  assert.equal(segundo?.clave, clave('e'));
  assert.equal(await registro.comprometidoUsd(), 0.3, 'una clave, una reserva');
});

test('un 4xx definitivo libera la reserva; un 5xx o un 409 la conservan (puede haber trabajo remoto)', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const peticion = { ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  const invalido = higgsfield(t, carpeta, { envio: () => new Response('{"detail":"bad"}', { status: 422 }) });
  await assert.rejects(invalido.generador.enviar(peticion, clave('1')), EnvioRechazado);
  assert.equal(await invalido.registro.comprometidoUsd(), 0);
  const caido = higgsfield(t, carpeta, { envio: () => new Response('boom', { status: 503 }) });
  const e503 = await caido.generador.enviar(peticion, clave('2')).catch(e => e);
  assert.ok(!(e503 instanceof EnvioRechazado));
  assert.equal(await caido.registro.comprometidoUsd(), 0.3);
  const conflicto = higgsfield(t, carpeta, { envio: () => new Response('{}', { status: 409 }) });
  const e409 = await conflicto.generador.enviar(peticion, clave('3')).catch(e => e);
  assert.ok(!(e409 instanceof EnvioRechazado));
  assert.equal(await conflicto.registro.comprometidoUsd(), 0.6);
});

test('una referencia alterada no se sube ni reserva nada', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const { generador, llamadas, registro } = higgsfield(t, carpeta);
  await assert.rejects(generador.enviar({ ...base, fotogramas: [{ ...lista[0]!, sha256: '0'.repeat(64) }], estimadoMaximoUsd: 0.3 }, clave('9')), /huella/);
  assert.equal(llamadas.length, 0);
  assert.equal(await registro.comprometidoUsd(), 0);
});

test('estados: completed devuelve la URL y descarga los bytes; failed/nsfw/canceled no cobran y liberan la reserva', async t => {
  const trabajo = { requestId: 'r-1', urlEstado: 'https://api.higgsfield.ai/requests/r-1/status' };
  // Cada caso con su propio registro: los request_id de los dobles empiezan todos en r-1.
  const solo = async (estado: unknown) => {
    const { carpeta, lista } = await imagenes(t, 1);
    const h = higgsfield(t, carpeta, { estado });
    await h.generador.enviar({ ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 }, clave('1'));
    assert.equal(await h.registro.comprometidoUsd(), 0.3, 'enviado: la reserva cuenta');
    return { h, resultado: await h.generador.consultar(trabajo) };
  };
  assert.deepEqual((await solo({ status: 'in_progress' })).resultado, { estado: 'pendiente' });
  const ok = await solo({ status: 'completed', video: { url: 'https://cdn.higgsfield.test/v1.mp4' } });
  assert.deepEqual(ok.resultado, { estado: 'completado', urlVideo: 'https://cdn.higgsfield.test/v1.mp4' });
  assert.equal((await ok.h.generador.descargar('https://cdn.higgsfield.test/v1.mp4')).toString(), 'video');
  assert.equal(await ok.h.registro.comprometidoUsd(), 0.3, 'completado: se cobra');
  for (const estado of [{ status: 'failed', error: 'x' }, { status: 'nsfw' }, { status: 'canceled' }]) {
    const f = await solo(estado);
    assert.equal(f.resultado.estado, 'fallido');
    assert.equal((f.resultado as { debitadoUsd?: number }).debitadoUsd, 0);
    assert.equal(await f.h.registro.comprometidoUsd(), 0, `${estado.status}: no se cobra y libera la reserva`);
  }
  const { carpeta } = await imagenes(t, 1);
  await assert.rejects(higgsfield(t, carpeta, { estado: { status: 'completed' } }).generador.consultar(trabajo), /video\.url/);
});

test('la selección por configuración: Magi 2 por defecto y Happy Wan solo con VIDEO_PROVEEDOR=happy-wan', async t => {
  const { carpeta } = await imagenes(t, 1);
  const cliente = new ClienteHiggsfield('id:s');
  const config = { hfKey: 'id:s', carpetaDatos: carpeta } as never;
  assert.ok(crearGeneradorDeVideo(config, cliente) instanceof GeneradorVideoMagi);
  assert.ok(crearGeneradorDeVideo({ ...(config as object), videoProveedor: 'magi-2' } as never, cliente) instanceof GeneradorVideoMagi);
  const piloto = crearGeneradorDeVideo({ ...(config as object), videoProveedor: 'happy-wan', happyWanTopeUsd: 4.5 } as never, cliente);
  assert.ok(piloto instanceof GeneradorVideoHappyWan);
  assert.deepEqual(piloto.perfil, { modelo: 'happy-wan', resolucion: '720p', duracionControlS: 3 });
});

// --- SOCI-53 · condiciones de Revisión (registro entre procesos, tope máximo, audio, no reenviar) ---------------------

test('T1: dos procesos reservando a la vez no superan el tope del piloto (cerradura de fichero)', async t => {
  const { carpeta } = await imagenes(t, 1);
  const ruta = join(carpeta, 'gasto', 'happy-wan-piloto.json');
  const hijo = `
    import { RegistroDePilotoVideoFicheros } from '${process.cwd()}/src/adaptadores/ficheros/RegistroDePilotoVideoFicheros.ts';
    const r = new RegistroDePilotoVideoFicheros(process.argv[2]);
    let ok = 0;
    for (let i = 0; i < 12; i++) { const x = await r.reservar({ clave: process.argv[3] + i, estimadoUsd: 0.3, referencias: [], prompt: 'p' }, 4.5); if (x.ok) ok++; }
    console.log('OK ' + ok);`;
  const script = join(carpeta, 'hijo.mts');
  await writeFile(script, hijo);
  const lanzar = (pref: string) => new Promise<string>((res, rej) => {
    const p = spawn('node', ['--import', 'tsx', script, ruta, pref], { cwd: process.cwd() });
    let salida = '';
    p.stdout.on('data', d => { salida += d; });
    p.stderr.on('data', d => { salida += d; });
    p.on('error', rej);
    p.on('close', () => res(salida.trim()));
  });
  const [a, b] = await Promise.all([lanzar('A'), lanzar('B')]);
  const confirmadas = [a, b].map(x => Number(/OK (\d+)/.exec(x)?.[1]));
  assert.ok(confirmadas.every(Number.isInteger), `los dos procesos terminan bien: ${a} | ${b}`);
  const final = JSON.parse(await readFile(ruta, 'utf8')).entradas as Record<string, { estimadoUsd: number; estado: string }>;
  const suma = Object.values(final).filter(e => e.estado !== 'liberado').reduce((s, e) => s + e.estimadoUsd, 0);
  assert.ok(suma <= 4.5 + 1e-9, `suma en el registro ${suma}`);
  assert.equal(Object.keys(final).length, 15, 'caben exactamente 15 planos de 3 s');
  assert.equal(confirmadas[0]! + confirmadas[1]!, 15, 'las reservas confirmadas por los hijos coinciden con el registro');
});

test('una cerradura abandonada caduca; una viva hace fallar en cerrado sin reservar', async t => {
  const { carpeta } = await imagenes(t, 1);
  const ruta = join(carpeta, 'gasto', 'happy-wan-piloto.json');
  await mkdir(join(carpeta, 'gasto'), { recursive: true });
  const entrada = { clave: clave('1'), estimadoUsd: 0.3, referencias: [], prompt: 'p' };
  await writeFile(`${ruta}.lock`, 'otro-proceso');
  const ocupado = new RegistroDePilotoVideoFicheros(ruta, undefined, { esperaMaximaMs: 120 });
  await assert.rejects(ocupado.reservar(entrada, 4.5), /ocupado por otro proceso/);
  await assert.rejects(readFile(ruta, 'utf8'), /ENOENT/, 'sin cerradura no se reservó nada');
  const vieja = new Date(Date.now() - 60_000);
  await utimes(`${ruta}.lock`, vieja, vieja);
  const r = await new RegistroDePilotoVideoFicheros(ruta, undefined, { esperaMaximaMs: 2000, caducidadDeCerraduraMs: 1000 }).reservar(entrada, 4.5);
  assert.equal(r.ok, true);
  await assert.rejects(stat(`${ruta}.lock`), 'la cerradura se libera al terminar');
});

test('T3: si el registro existía y desaparece, todo falla en cerrado y no se envía ni sube nada', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const h = higgsfield(t, carpeta);
  const peticion = { ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  await h.generador.enviar(peticion, clave('a'));
  const antes = h.llamadas.length;
  await rm(join(carpeta, 'gasto', 'happy-wan-piloto.json'));
  await assert.rejects(h.generador.enviar(peticion, clave('b')), /ha desaparecido/);
  await assert.rejects(h.registro.comprometidoUsd(), /ha desaparecido/);
  assert.equal(h.llamadas.length, antes, 'ninguna subida ni POST nuevo');
  // Restaurar el registro desbloquea; un registro nunca creado sí empieza vacío.
  const nuevo = new RegistroDePilotoVideoFicheros(join(carpeta, 'otro', 'registro.json'));
  assert.equal(await nuevo.comprometidoUsd(), 0);
});

test('el tope máximo está en el código: 4,50 USD; un tope mayor, negativo o no finito no arranca', async t => {
  const { carpeta } = await imagenes(t, 1);
  const cliente = new ClienteHiggsfield('id:s');
  const registro = new RegistroDePilotoVideoFicheros(join(carpeta, 'gasto', 'r.json'));
  for (const topeUsd of [4.51, 10, -1, Number.NaN, Infinity]) {
    assert.throws(() => new GeneradorVideoHappyWan(cliente, 'id:s', registro, { topeUsd }), /no puede superar 4.5/, String(topeUsd));
  }
  assert.doesNotThrow(() => new GeneradorVideoHappyWan(cliente, 'id:s', registro, { topeUsd: 4.5 }));
  assert.doesNotThrow(() => new GeneradorVideoHappyWan(cliente, 'id:s', registro, { topeUsd: 1 }));
  assert.throws(() => crearGeneradorDeVideo({ hfKey: 'id:s', carpetaDatos: carpeta, videoProveedor: 'happy-wan', happyWanTopeUsd: 9 } as never, cliente), /no puede superar/);
  // Y la variable de entorno: HAPPY_WAN_TOPE_USD=9 no pasa la validación de la configuración.
  assert.equal(leerConfig({ ...process.env, HAPPY_WAN_TOPE_USD: '4.5' }).happyWanTopeUsd, 4.5);
  assert.throws(() => leerConfig({ ...process.env, HAPPY_WAN_TOPE_USD: '9' }), /configuración/);
});

test('el audio no se envía: audio:true se rechaza antes de reservar y el cuerpo lleva siempre generate_audio:false', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const h = higgsfield(t, carpeta);
  const conAudio = { ...base, audio: true, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  await assert.rejects(h.generador.enviar(conAudio as never, clave('a')), error => error instanceof EnvioRechazado && /generate_audio:false/.test(error.message));
  assert.equal(h.llamadas.length, 0);
  assert.equal(await h.registro.comprometidoUsd(), 0);
  await assert.rejects(h.generador.estimar(conAudio as never), EnvioRechazado);
  await h.generador.enviar({ ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 }, clave('b'));
  assert.equal(posts(h.llamadas)[0]?.cuerpo?.generate_audio, false);
});

test('una clave ya enviada o completada no vuelve a hacer POST', async t => {
  const { carpeta, lista } = await imagenes(t, 1);
  const h = higgsfield(t, carpeta);
  const peticion = { ...base, fotogramas: lista, estimadoMaximoUsd: 0.3 };
  await h.generador.enviar(peticion, clave('a'));
  assert.equal(h.generaciones(), 1);
  await assert.rejects(h.generador.enviar(peticion, clave('a')), error => error instanceof EnvioRechazado && /ya se envió/.test(error.message));
  assert.equal(h.generaciones(), 1, 'sigue habiendo un solo POST');
  assert.equal(await h.registro.comprometidoUsd(), 0.3, 'sin doble reserva');
  await h.registro.resolverTrabajo('r-1', 'completado');
  await assert.rejects(h.generador.enviar(peticion, clave('a')), /ya se envió/);
  assert.equal(h.generaciones(), 1);
});

test('la cerradura de un proceso vivo no caduca mientras se usa (latido) y una nueva de otro proceso no se retira', async t => {
  const { carpeta } = await imagenes(t, 1);
  const ruta = join(carpeta, 'gasto', 'happy-wan-piloto.json');
  const entrada = (c: string) => ({ clave: clave(c), estimadoUsd: 0.3, referencias: [], prompt: 'p' });
  const a = new RegistroDePilotoVideoFicheros(ruta, undefined, { caducidadDeCerraduraMs: 60, esperaMaximaMs: 3000 });
  const b = new RegistroDePilotoVideoFicheros(ruta, undefined, { caducidadDeCerraduraMs: 60, esperaMaximaMs: 3000 });
  // A mantiene la cerradura mucho más que su caducidad; B espera y no se la roba: las dos reservas quedan y suman bien.
  const lenta = (a as unknown as { serializar<T>(f: () => Promise<T>): Promise<T> }).serializar(async () => {
    await new Promise(r => setTimeout(r, 400));
    return 'a';
  });
  await new Promise(r => setTimeout(r, 30));
  const reservaB = b.reservar(entrada('2'), 4.5);
  assert.equal(await lenta, 'a');
  assert.equal((await reservaB).ok, true);
  assert.equal(await a.comprometidoUsd(), 0.3);
  // Una cerradura nueva (fresca) de otro proceso no se retira aunque se vea una caducada antes.
  await writeFile(`${ruta}.lock`, 'nueva-de-otro');
  const c = new RegistroDePilotoVideoFicheros(ruta, undefined, { caducidadDeCerraduraMs: 60_000, esperaMaximaMs: 100 });
  await assert.rejects(c.reservar(entrada('3'), 4.5), /ocupado/);
  assert.equal(await readFile(`${ruta}.lock`, 'utf8'), 'nueva-de-otro');
});
