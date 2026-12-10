import assert from 'node:assert/strict';
import { once } from 'node:events';
import { lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as pausa } from 'node:timers/promises';
import express from 'express';
import { RegistroDePilotoVideoFicheros } from '../src/adaptadores/ficheros/RegistroDePilotoVideoFicheros.js';
import { GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import { crearProductorReelDeChatSimulado, ENLACE_DE_REEL_CHAT } from '../src/adaptadores/simulado/reel/reelDeChatSimulado.js';
import { ServicioChat, type DepsChat } from '../src/aplicacion/chat/servicioChat.js';
import { leerConfig, RAIZ } from '../src/config.js';
import { describirError } from '../src/web/errores.js';
import { crearEstudio } from '../src/web/estudio.js';
import { rutasDeReelDeChat } from '../src/web/rutas/reelDeChat.js';

async function taller(t: TestContext, o: {
  perder?: boolean; saldo?: number; preparacionUsd?: number; pausaEnvio?: () => Promise<void>;
  precio?: { usd: number }; consulta?: { perder: boolean };
} = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci75-chat-'));
  const cierres: Array<() => Promise<void>> = [];
  t.after(async () => {
    await Promise.all(cierres.map(cerrar => cerrar()));
    await rm(carpeta, { recursive: true, force: true });
  });
  const config = leerConfig({ ESTUDIO_DATOS: join(carpeta, 'datos'), ESTUDIO_DATOS_SIMULADO: join(carpeta, 'sim') });
  const chat = new ServicioChat({ carpeta: join(carpeta, 'chat') } as DepsChat);
  const archivoRegistro = join(carpeta, 'video-simulado.json');
  const registro = new RegistroDePilotoVideoFicheros(archivoRegistro);
  const rastreo = { preparaciones: 0, solicitudes: 0 };
  const arrancar = async () => {
    const estudio = crearEstudio(config, { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') });
    const app = express();
    app.use('/api/chat', rutasDeReelDeChat(estudio, chat, undefined, raiz => crearProductorReelDeChatSimulado(raiz, {
      registro,
      saldo: () => o.saldo,
      estimarPreparacion: () => o.preparacionUsd ?? 0,
      preparar: async (e, maximoUsd) => {
        const expediente = JSON.parse(await readFile(join(raiz, 'reel-chat', 'conversaciones', e.conversacionId, 'expediente.json'), 'utf8'));
        assert.equal(expediente.presupuesto.preparacion.reservadoUsd, maximoUsd);
        assert.equal(expediente.consentimientoPreparacion.maximoUsd, maximoUsd);
        rastreo.preparaciones++;
        return o.preparacionUsd ?? 0;
      },
      doble: { perderEnvio: o.perder, perderConsulta: o.consulta?.perder, alEnviar: async ({ peticion }) => {
        assert.equal(peticion.modelo, 'happy-wan');
        assert.ok(await registro.comprometidoUsd() >= peticion.estimadoMaximoUsd!, 'reserva antes del envío');
        rastreo.solicitudes++;
        await o.pausaEnvio?.();
      }, ...(o.precio && { tarifa: () => o.precio!.usd }) },
    })));
    const errores: express.ErrorRequestHandler = (error, _req, res, _next) => {
      const { status, error: cuerpo } = describirError(error);
      res.status(status).json({ error: cuerpo });
    };
    app.use(errores);
    const servidor = app.listen(0, '127.0.0.1');
    let cierre: Promise<void> | undefined;
    const cerrar = () => cierre ??= new Promise<void>(resolve => {
      servidor.close(() => resolve());
      servidor.closeAllConnections();
    });
    cierres.push(cerrar);
    await once(servidor, 'listening');
    const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    const pedir = async (ruta: string, datos?: unknown) => {
      const res = await fetch(base + ruta, datos !== undefined ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
      } : undefined);
      return { status: res.status, cuerpo: await res.json() };
    };
    return { pedir, cerrar, base };
  };
  const api = await arrancar();
  const ruta = `/api/chat/${(await chat.crear()).id}/reel`;
  const abrir = () => api.pedir(`${ruta}/referencia?presupuesto=etapas`, { url: ENLACE_DE_REEL_CHAT });
  const expediente = join(carpeta, 'sim', 'reel-chat', 'conversaciones', ruta.split('/')[3]!, 'expediente.json');
  const esperarLiberacion = async () => {
    const cerrojo = join(dirname(expediente), '.orquestacion.lock');
    for (let intento = 0; intento < 200; intento++) {
      const cerrado = await lstat(cerrojo).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      if (!cerrado) return;
      await pausa(25);
    }
    assert.fail('El expediente sigue ocupado.');
  };
  return { api, abrir, ruta, archivoRegistro, registro, rastreo, arrancar, carpeta, expediente, esperarLiberacion };
}

const aprobar = (reel: any, idea?: string) => ({
  revision: reel.propuesta.revision, ...(idea === undefined ? {} : { idea }),
  autorizacionPreparacion: {
    revision: reel.presupuesto.preparacion.revision, maximoUsd: reel.presupuesto.preparacion.maximoUsd,
  },
});

async function esperar(api: Awaited<ReturnType<typeof taller>>['api'], ruta: string, estado: string) {
  for (let intento = 0; intento < 200; intento++) {
    const reel = (await api.pedir(ruta)).cuerpo.reel;
    if (reel.estado === estado) return reel;
    await pausa(25);
  }
  assert.fail(`No llegó a ${estado}.`);
}

test('SOCI-75: tres acciones, revisión y máximo exactos, una solicitud y MP4 en el chat al reanudar', async t => {
  const enviarLegacy = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'enviar');
  const tl = await taller(t);
  const propuesta = await tl.abrir();
  assert.equal(propuesta.status, 201);
  const reel = propuesta.cuerpo.reel;
  assert.equal(reel.presupuesto.preparacion.maximoUsd, 0);
  assert.deepEqual(tl.rastreo, { preparaciones: 0, solicitudes: 0 });
  const aprobada = await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel));
  assert.equal(aprobada.status, 200);
  const { autorizacion, presupuesto } = aprobada.cuerpo.reel;
  assert.equal(presupuesto.preparacion.estado, 'liquidado');
  assert.equal(autorizacion.importeUsd, 0.6);
  assert.equal(presupuesto.video.maximoUsd, 0.6);
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, { ...autorizacion, importeUsd: 0.59 })).cuerpo.error.code, 'AUTORIZACION_INSUFICIENTE');
  assert.equal(await tl.registro.comprometidoUsd(), 0);
  const resultados = await Promise.all([0, 1, 2].map(() => tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)));
  assert.ok(resultados.some(r => r.status === 202));
  const fin = await esperar(tl.api, tl.ruta, 'entregado');
  assert.equal(fin.entrega.url, `${tl.ruta}/entrega`);
  assert.equal(tl.rastreo.solicitudes, 1);
  assert.equal(enviarLegacy.mock.callCount(), 1);
  assert.equal(await tl.registro.comprometidoUsd(), 0.6);
  const bytes = await fetch(tl.api.base + fin.entrega.url, { headers: { Range: 'bytes=0-63' } });
  assert.equal(bytes.status, 206);
  assert.equal((await bytes.text()).slice(4, 8), 'ftyp');
  await tl.api.cerrar();
  const reabierto = await tl.arrancar();
  assert.equal((await reabierto.pedir(`${tl.ruta}/reanudar`, {})).cuerpo.reel.reelId, fin.reelId);
  assert.equal(tl.rastreo.solicitudes, 1);
});

test('SOCI-75: edición obsoleta conserva borrador y ninguna preparación se llama sin consentimiento', async t => {
  const tl = await taller(t, { preparacionUsd: 0.025000001 });
  const { reel } = (await tl.abrir()).cuerpo;
  const falta = await tl.api.pedir(`${tl.ruta}/propuesta`, { revision: reel.propuesta.revision });
  assert.equal(falta.cuerpo.error.code, 'AUTORIZACION_INSUFICIENTE');
  const cambio = await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel, 'Cerrar sobre el vaso de Bruma.'));
  assert.equal(cambio.status, 409);
  assert.equal(cambio.cuerpo.error.code, 'REVISION_OBSOLETA');
  assert.equal(cambio.cuerpo.reel.propuesta.idea, 'Cerrar sobre el vaso de Bruma.');
  assert.equal(tl.rastreo.preparaciones, 0);
  assert.equal(tl.rastreo.solicitudes, 0);
  const aprobado = await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(cambio.cuerpo.reel));
  assert.equal(aprobado.status, 200);
  assert.equal(aprobado.cuerpo.reel.presupuesto.preparacion.cargoUsd, 0.025000001);
  assert.equal(tl.rastreo.preparaciones, 1);
  assert.equal(tl.rastreo.solicitudes, 0);
});

for (const motivo of ['saldo', 'tope'] as const) {
  test(`SOCI-75: ${motivo} insuficiente antes de reservas o envíos nuevos`, async t => {
    const tl = await taller(t, motivo === 'saldo' ? { saldo: 0.2 } : {});
    let antecedentes: string | undefined;
    if (motivo === 'tope') {
      const entradas = Object.fromEntries(Array.from({ length: 7 }, (_, i) => {
        const clave = String(i).repeat(64);
        return [clave, { clave, estado: 'completado', estimadoUsd: i === 6 ? 1.4 : 1.3,
          requestId: `ficticio-${i}`, urls: [], referencias: [], prompt: 'Ensayo', fecha: new Date().toISOString() }];
      }));
      antecedentes = JSON.stringify({ entradas });
      await writeFile(tl.archivoRegistro, antecedentes);
    }
    const { reel } = (await tl.abrir()).cuerpo;
    const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
    const r = await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion);
    assert.equal(r.status, 409);
    assert.equal(r.cuerpo.error.code, `${motivo.toUpperCase()}_INSUFICIENTE`);
    assert.equal(r.cuerpo.reel.bloqueo.presupuesto.motivo, motivo);
    assert.equal(await tl.registro.comprometidoUsd(), motivo === 'tope' ? 9.2 : 0);
    if (antecedentes) assert.equal(await readFile(tl.archivoRegistro, 'utf8'), antecedentes);
    assert.equal(tl.rastreo.solicitudes, 0);
  });
}

test('SOCI-75: al cambiar el precio se emite nueva revisión y la anterior no reserva', async t => {
  const precio = { usd: 0.6 };
  const tl = await taller(t, { precio });
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  precio.usd = 0.8;
  const antigua = await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion);
  assert.equal(antigua.status, 409);
  assert.equal(antigua.cuerpo.error.code, 'REVISION_OBSOLETA');
  assert.equal(antigua.cuerpo.reel.autorizacion.importeUsd, 0.8);
  assert.notEqual(antigua.cuerpo.reel.autorizacion.revision, autorizacion.revision);
  assert.equal(await tl.registro.comprometidoUsd(), 0);
  assert.equal(tl.rastreo.solicitudes, 0);
});

test('SOCI-75: si la búsqueda de una respuesta perdida no encuentra trabajo, conserva incertidumbre sin reenviar', async t => {
  const recuperar = t.mock.method(GeneradorVideoMagiSimulado.prototype, 'recuperar', async () => undefined);
  const tl = await taller(t, { perder: true });
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)).status, 202);
  const incierta = await esperar(tl.api, tl.ruta, 'bloqueado');
  assert.equal(incierta.presupuesto.video.estado, 'incierto');
  assert.equal(incierta.presupuesto.video.reservadoUsd, 0.6);
  assert.equal(incierta.presupuesto.video.cargoUsd, undefined);
  assert.equal(incierta.reanudacion.permitida, false);
  await tl.api.cerrar();
  const nuevo = await tl.arrancar();
  assert.equal((await nuevo.pedir(tl.ruta)).cuerpo.reel.presupuesto.video.estado, 'incierto');
  assert.equal((await nuevo.pedir(`${tl.ruta}/reanudar`, {})).cuerpo.error.code, 'ENVIO_INCIERTO');
  assert.equal((await nuevo.pedir(`${tl.ruta}/autorizar`, autorizacion)).cuerpo.error.code, 'ENVIO_INCIERTO');
  assert.ok(recuperar.mock.callCount() > 0);
  assert.equal(tl.rastreo.solicitudes, 1);
  assert.equal(await tl.registro.comprometidoUsd(), 0.6);
});

test('SOCI-75: una consulta perdida tras guardar el identificador reanuda el mismo trabajo', async t => {
  const consulta = { perder: true };
  const tl = await taller(t, { consulta });
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)).status, 202);
  const interrumpida = await esperar(tl.api, tl.ruta, 'bloqueado');
  assert.deepEqual(interrumpida.reanudacion, { permitida: true, motivo: 'ya_enviado' });
  assert.equal(await tl.registro.comprometidoUsd(), 0.6);
  await tl.api.cerrar();
  consulta.perder = false;
  const nuevo = await tl.arrancar();
  assert.equal((await nuevo.pedir(`${tl.ruta}/reanudar`, {})).status, 202);
  const entregado = await esperar(nuevo, tl.ruta, 'entregado');
  assert.equal(entregado.reelId, reel.reelId);
  assert.equal(entregado.presupuesto.video.cargoUsd, 0.6);
  assert.equal(tl.rastreo.solicitudes, 1);
});

test('Revisión SOCI-75: reanudar un consentimiento sin reserva vuelve a comprobar el saldo', async t => {
  const opciones = { saldo: 1 };
  const tl = await taller(t, opciones);
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  const original = tl.registro.reservar.bind(tl.registro);
  let falla = true;
  t.mock.method(tl.registro, 'reservar', async (...args: Parameters<typeof original>) => {
    if (falla) { falla = false; throw new Error('EIO simulado antes de reservar'); }
    return original(...args);
  });
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)).status, 500);
  assert.equal(await tl.registro.comprometidoUsd(), 0);
  assert.equal(tl.rastreo.solicitudes, 0);
  opciones.saldo = 0;
  await tl.api.cerrar();
  const otra = await tl.arrancar();
  const resultado = await otra.pedir(`${tl.ruta}/reanudar`, {});
  // Si reaparece la regresión, deja que el trabajo termine antes de desmontar el taller.
  if (resultado.status === 202) {
    await esperar(otra, tl.ruta, 'entregado');
    await tl.esperarLiberacion();
  }
  assert.equal(resultado.status, 409);
  assert.equal(resultado.cuerpo.error.code, 'SALDO_INSUFICIENTE');
  assert.equal(resultado.cuerpo.reel.bloqueo.presupuesto.disponibleUsd, 0);
  assert.equal(tl.rastreo.solicitudes, 0);
  assert.equal(await tl.registro.comprometidoUsd(), 0);
});

test('Revisión SOCI-75: una reserva ya escrita se recupera con saldo cero desde dos instancias', async t => {
  const opciones = { saldo: 1 };
  const tl = await taller(t, opciones);
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  const original = tl.registro.reservar.bind(tl.registro);
  let falla = true;
  t.mock.method(tl.registro, 'reservar', async (...args: Parameters<typeof original>) => {
    const resultado = await original(...args);
    if (falla) { falla = false; throw new Error('EIO simulado tras reservar y antes de escribir en expediente'); }
    return resultado;
  });
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)).status, 500);
  assert.equal(await tl.registro.comprometidoUsd(), 0.6);
  assert.equal(tl.rastreo.solicitudes, 0);
  await tl.api.cerrar();
  opciones.saldo = 0;
  const [una, otra] = await Promise.all([tl.arrancar(), tl.arrancar()]);
  const respuestas = await Promise.all([una, otra].map(api => api.pedir(`${tl.ruta}/reanudar`, {})));
  assert.ok(respuestas.some(r => r.status === 202));
  assert.ok(respuestas.every(r => [200, 202, 409].includes(r.status)));
  await esperar(una, tl.ruta, 'entregado');
  assert.equal(await tl.registro.comprometidoUsd(), 0.6);
  assert.equal(tl.rastreo.solicitudes, 1);
});

test('Revisión SOCI-75: reanudar tras perder la respuesta recupera el trabajo por su clave', async t => {
  const tl = await taller(t, { perder: true });
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)).status, 202);
  await esperar(tl.api, tl.ruta, 'bloqueado');
  await tl.esperarLiberacion();
  const registro = JSON.parse(await readFile(tl.archivoRegistro, 'utf8'));
  const [clave] = Object.keys(registro.entradas);
  const doble = new GeneradorVideoMagiSimulado({ carpetaTrabajos: join(tl.carpeta, 'sim', 'reel-chat', 'envios-happy-wan') });
  assert.ok(await doble.recuperar(clave!), 'el doble de este corte conoce el envío');
  await tl.api.cerrar();
  const otra = await tl.arrancar();
  const vista = (await otra.pedir(tl.ruta)).cuerpo.reel;
  const r = await otra.pedir(`${tl.ruta}/reanudar`, {});
  assert.equal(r.status, 202);
  assert.deepEqual(vista.reanudacion, { permitida: true, motivo: 'ya_enviado' });
  await esperar(otra, tl.ruta, 'entregado');
  assert.equal(tl.rastreo.solicitudes, 1);
  assert.equal(await tl.registro.comprometidoUsd(), 0.6);
});

test('Revisión SOCI-75: reanudar una preparación gratuita interrumpida la liquida localmente', async t => {
  const tl = await taller(t);
  await tl.abrir();
  const original = JSON.parse(await readFile(tl.expediente, 'utf8'));
  const preparacion = original.presupuesto.preparacion;
  original.consentimientoPreparacion = { revision: preparacion.revision, maximoUsd: 0, fecha: new Date().toISOString(), persona: 'usuario-local', via: 'web' };
  preparacion.estado = 'en_curso';
  await writeFile(tl.expediente, JSON.stringify(original));
  await tl.api.cerrar();
  const otra = await tl.arrancar();
  const vista = (await otra.pedir(tl.ruta)).cuerpo.reel;
  assert.deepEqual(vista.reanudacion, { permitida: true, motivo: 'sin_intento' });
  assert.equal(vista.presupuesto.preparacion.reservadoUsd, 0);
  const reanudada = await otra.pedir(`${tl.ruta}/reanudar`, {});
  assert.equal(reanudada.status, 200);
  assert.equal(reanudada.cuerpo.reel.estado, 'por_autorizar');
  assert.equal(reanudada.cuerpo.reel.presupuesto.preparacion.cargoUsd, 0);
  assert.deepEqual(tl.rastreo, { preparaciones: 0, solicitudes: 0 });
});
test('Revisión SOCI-75: una segunda instancia respeta un envío vivo', async t => {
  let avisar!: () => void;
  let terminar!: () => void;
  const enEnvio = new Promise<void>(resolve => { avisar = resolve; });
  const pausaEnvio = new Promise<void>(resolve => { terminar = resolve; });
  t.after(() => terminar());
  const tl = await taller(t, { pausaEnvio: async () => { avisar(); await pausaEnvio; } });
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  const otra = await tl.arrancar();
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)).status, 202);
  await enEnvio;
  const vistaReal = (await tl.api.pedir(tl.ruta)).cuerpo.reel;
  const vistaAjena = (await otra.pedir(tl.ruta)).cuerpo.reel;
  const reanudar = await otra.pedir(`${tl.ruta}/reanudar`, {});
  terminar();
  await esperar(otra, tl.ruta, 'entregado');
  assert.equal(vistaReal.estado, 'generando');
  assert.equal(vistaAjena.estado, 'generando');
  assert.equal(vistaAjena.bloqueo, undefined);
  assert.equal(reanudar.cuerpo.error.code, 'TRABAJO_EN_CURSO');
  assert.equal(tl.rastreo.solicitudes, 1);
});
test('Revisión SOCI-75: reiniciar después de liquidar conserva completado si se pierde la consulta', async t => {
  const consulta = { perder: false };
  const tl = await taller(t, { consulta });
  const original = tl.registro.resolverTrabajo.bind(tl.registro);
  let falla = true;
  t.mock.method(tl.registro, 'resolverTrabajo', async (...args: Parameters<typeof original>) => {
    await original(...args);
    if (falla) { falla = false; throw new Error('EIO simulado tras liquidar el registro'); }
  });
  const { reel } = (await tl.abrir()).cuerpo;
  const { autorizacion } = (await tl.api.pedir(`${tl.ruta}/propuesta`, aprobar(reel))).cuerpo.reel;
  assert.equal((await tl.api.pedir(`${tl.ruta}/autorizar`, autorizacion)).status, 202);
  await esperar(tl.api, tl.ruta, 'bloqueado');
  await tl.esperarLiberacion();
  const estadoRegistro = async () => Object.values(JSON.parse(await readFile(tl.archivoRegistro, 'utf8')).entradas)
    .map(e => (e as {estado:string}).estado);
  assert.deepEqual(await estadoRegistro(), ['completado']);
  await tl.api.cerrar();
  consulta.perder = true;
  const otra = await tl.arrancar();
  assert.equal((await otra.pedir(`${tl.ruta}/reanudar`, {})).status, 202);
  await esperar(otra, tl.ruta, 'bloqueado');
  await tl.esperarLiberacion();
  assert.deepEqual(await estadoRegistro(), ['completado']);
  assert.equal(tl.rastreo.solicitudes, 1);
});
