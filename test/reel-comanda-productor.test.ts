/**
 * Fase 9 · tarea 6 · El Productor de El Pase lleva la comanda del reel de extremo a extremo con las etapas simuladas:
 * cuatro paradas humanas, una sola cola de peticiones, gasto vigilado e invalidación selectiva. Sin red ni gasto:
 * las etapas usan los dobles deterministas (Nano, Magi, revisor), el análisis del piloto de cócteles guardado en el
 * repositorio y un almacén de expedientes en una carpeta temporal.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { crearEtapasSimuladas, type OpcionesEtapasSimuladas } from '../src/adaptadores/simulado/reel/etapasSimuladas.js';
import { GeneradorFotoReelSimulado } from '../src/adaptadores/simulado/reel/GeneradorFotoReelSimulado.js';
import { GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import { RevisorVisualReelSimulado } from '../src/adaptadores/simulado/reel/RevisorVisualReelSimulado.js';
import {
  crearProductorDeReel, type EventoDelProductor, type ProductorDeReel, type VistaDeComanda,
} from '../src/aplicacion/productor/comandaReel.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import type { ElementoDelInventario } from '../src/dominio/brief.js';
import { ErrorDeComanda, MENSAJE_SIN_VIA, PARADAS_DE_COMANDA, type ComandaDeEntrada } from '../src/dominio/reel/comanda.js';
import type { z } from 'zod';
import { MENSAJE_HUELLA_OBSOLETA, puertaDelTimeline } from '../src/dominio/reel/tableroDeActivos.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';

const REEL = 'reel-cocteles';
const PLATOS = [
  { platoId: 'old-fashioned', nombre: 'Old Fashioned', color: 'orange', elemento: 'Old Fashioned' },
  { platoId: 'espresso-martini', nombre: 'Espresso Martini', color: 'brown', elemento: 'Espresso Martini' },
  { platoId: 'clover-club', nombre: 'Clover Club', color: 'pink', elemento: 'Clover Club' },
] as const;
/** Control de 4 s + tanda de 3 planos de 6 s a 0,08 USD/s. */
const MAGI_USD = 0.32 + 3 * 6 * 0.08;
const COSTE_FOTO = 0.13;

const propuesto = (elementos: ElementoDelInventario[]) => ({ estado: 'PROPUESTO' as const, elementos, huella: huellaDelInventario(elementos) });

async function foto(carpeta: string, nombre: string, color: string): Promise<string> {
  const ruta = join(carpeta, 'fotos', `${nombre}.png`);
  await mkdir(join(carpeta, 'fotos'), { recursive: true });
  await sharp({ create: { width: 24, height: 40, channels: 3, background: color } }).png().toFile(ruta);
  return ruta;
}

async function taller(t: TestContext, opciones: Omit<OpcionesEtapasSimuladas, 'almacen' | 'carpetaDatos'> = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), 'fase9-comanda-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const etapas = crearEtapasSimuladas({ almacen, carpetaDatos: carpeta, costeFotoUsd: COSTE_FOTO, ...opciones });
  const eventos: EventoDelProductor[] = [];
  const crear = (e = etapas) => {
    const productor = crearProductorDeReel({ almacen, etapas: e, carpetaDatos: carpeta, ahora: () => new Date('2026-11-30T10:00:00.000Z') });
    productor.alEvento(evento => eventos.push(evento));
    return productor;
  };
  const platos = [];
  for (const p of PLATOS) {
    platos.push({
      platoId: p.platoId, nombre: p.nombre, foto: await foto(carpeta, p.platoId, p.color),
      inventario: propuesto([{ nombre: p.elemento, estado: 'servido en copa', recuento: 1, origen: 'NOTA' }]),
    });
  }
  const entrada: z.input<typeof ComandaDeEntrada> = {
    reelId: REEL, privacidad: 'sintetico', local: 'hara', marca: 'Hará',
    nota: 'Tres cócteles de la carta: Old Fashioned, Espresso Martini y Clover Club.',
    referencia: { ruta: 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4', duracionS: 12.1 },
    platos, mezcla: { rotulos: [{ rotuloId: 'r1', texto: 'Old Fashioned' }], audio: null, efectos: [] },
  };
  /** Otro proceso: etapas nuevas sobre los mismos dobles (el proveedor externo no olvida sus trabajos). */
  const reiniciado = (extra: Partial<OpcionesEtapasSimuladas> = {}) =>
    crear(crearEtapasSimuladas({ almacen, carpetaDatos: carpeta, costeFotoUsd: COSTE_FOTO, ...opciones, ...extra, dobles: etapas.dobles }));
  return {
    carpeta, almacen, etapas, eventos, productor: crear(), reiniciado, entrada,
    nano: () => etapas.dobles.foto.llamadas.generar,
    magi: () => etapas.dobles.video.llamadas.enviar,
  };
}

/** Aprueba la parada pendiente por la terminal, con la huella que el Productor enseñó. */
async function aprobarPendiente(productor: ProductorDeReel, persona = 'Ana'): Promise<VistaDeComanda> {
  const vista = await productor.vista(REEL);
  const pendiente = vista.paradaPendiente;
  assert.ok(pendiente, `no hay parada pendiente (paso ${vista.paso})`);
  const conceptoId = pendiente.parada === 'concepto'
    ? (pendiente.contenido as { lote: { conceptos: { id: string }[] } }).lote.conceptos[1]!.id : undefined;
  return productor.decidir(REEL, {
    tipo: 'aprobar', parada: pendiente.parada, revision: pendiente.huella, persona, via: 'terminal', ...(conceptoId ? { conceptoId } : {}),
  });
}

/** Avanza y aprueba cada parada que aparezca hasta llegar a `entrega`. Devuelve las paradas que se mostraron. */
async function hastaEntrega(productor: ProductorDeReel): Promise<string[]> {
  const vistas: string[] = [];
  for (let i = 0; i < 12; i++) {
    const vista = await productor.avanzarComanda(REEL);
    if (vista.paso === 'entrega') return vistas;
    assert.ok(vista.paradaPendiente, `se detuvo sin parada en ${vista.paso}: ${vista.bloqueo?.motivo ?? ''}`);
    vistas.push(vista.paradaPendiente.parada);
    await aprobarPendiente(productor);
  }
  assert.fail('no llegó a entrega');
}

const bitacora = (carpeta: string) => readFileSync(join(carpeta, 'reels', REEL, 'bitacora.jsonl'), 'utf8')
  .split('\n').filter(Boolean).map(l => JSON.parse(l) as { tipo: string; [k: string]: unknown });

test('flujo completo: las cuatro paradas, aprobadas por la terminal, llevan la comanda a entrega', async t => {
  const tl = await taller(t);
  const { productor } = tl;
  await productor.crearComanda(tl.entrada);

  let vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_concepto');
  const concepto = vista.paradaPendiente!;
  assert.equal(concepto.parada, 'concepto');
  const contenido1 = concepto.contenido as {
    lote: { conceptos: unknown[] }; inventarios: { platoId: string; estado: string }[];
    gastoEstimado: { geminiImagenesUsd: number; higgsfieldControlUsd: number; higgsfieldTandaUsd: number; totalUsd: number };
  };
  assert.equal(contenido1.lote.conceptos.length, 3);
  assert.deepEqual(contenido1.inventarios.map(i => [i.platoId, i.estado]), PLATOS.map(p => [p.platoId, 'PROPUESTO']));
  assert.ok(contenido1.gastoEstimado.geminiImagenesUsd > 0 && contenido1.gastoEstimado.higgsfieldTandaUsd > 0);
  assert.equal(contenido1.gastoEstimado.higgsfieldControlUsd, 0.32);
  assert.ok(contenido1.gastoEstimado.totalUsd >= contenido1.gastoEstimado.geminiImagenesUsd + contenido1.gastoEstimado.higgsfieldTandaUsd);
  assert.deepEqual([tl.nano(), tl.magi()], [0, 0], 'nada se genera antes de la parada 1');

  await aprobarPendiente(productor);
  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_fotogramas');
  assert.deepEqual([tl.nano(), tl.magi()], [3, 0]);
  assert.equal(vista.tablero.filter(a => a.procedencia.tipo === 'fotograma_nano').length, 3);
  assert.equal(vista.tablero.filter(a => a.procedencia.tipo === 'fuente_local').length, 3);

  await aprobarPendiente(productor);
  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_control_tanda');
  assert.deepEqual([tl.nano(), tl.magi()], [3, 1], 'solo el control de 4 s antes de la parada 3');
  assert.equal((vista.paradaPendiente!.contenido as { estimadoTandaUsd: number }).estimadoTandaUsd, 1.44);

  await aprobarPendiente(productor);
  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.deepEqual([tl.nano(), tl.magi()], [3, 4]);
  const contenido4 = vista.paradaPendiente!.contenido as {
    desviacionesAceptadas: unknown[]; informes: { fidelidad: { reviewerRole: string }; editorial: { reviewerRole: string } };
    validador: { valido: boolean }; master: { version: number };
  };
  assert.ok(Array.isArray(contenido4.desviacionesAceptadas));
  assert.equal(contenido4.informes.fidelidad.reviewerRole, 'visual_fidelity');
  assert.equal(contenido4.informes.editorial.reviewerRole, 'editorial_social');
  assert.equal(contenido4.validador.valido, true);
  assert.equal(contenido4.master.version, 1);

  await aprobarPendiente(productor);
  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'entrega');
  assert.equal(vista.paradaPendiente, undefined);
  for (const p of PARADAS_DE_COMANDA) assert.equal(vista.paradas[p].estado, 'aprobada', p);

  const expediente = await tl.almacen.leer(REEL);
  const comanda = expediente.comanda!;
  for (const p of PARADAS_DE_COMANDA) assert.deepEqual([comanda.paradas[p].aprobacion?.via, comanda.paradas[p].aprobacion?.persona], ['terminal', 'Ana'], p);
  assert.ok(comanda.entrada.platos.every(p => p.inventario.estado === 'CONFIRMADO' && p.inventario.confirmadoPor?.via === 'terminal'));
  assert.deepEqual(expediente.generacion!.aprobaciones.map(a => [a.parada, a.via, a.persona]), [
    ['fotogramas', 'terminal', 'Ana'], ['control', 'terminal', 'Ana'], ['tanda', 'terminal', 'Ana'],
  ]);
  // Tablero: fuentes, fotogramas, brutos (control + tanda) y la capa del rótulo, todo aprobado y con procedencia.
  const tipos = (tipo: string) => comanda.tablero.activos.filter(a => a.procedencia.tipo === tipo);
  assert.equal(tipos('fotograma_nano').length, 3);
  assert.equal(tipos('bruto_magi').length, 4);
  assert.equal(tipos('rotulo').length, 1);
  assert.ok([...tipos('fotograma_nano'), ...tipos('bruto_magi'), ...tipos('rotulo')].every(a => a.estado === 'aprobado' && a.aprobacion?.via === 'terminal'));
  assert.ok([...tipos('fotograma_nano'), ...tipos('bruto_magi')].every(a => a.procedencia.platoId && a.procedencia.planoId));
  // El montaje usa solo activos aprobados del tablero.
  const paquete = PaqueteDeMontaje.parse(JSON.parse(readFileSync(expediente.produccion!.montaje!.paquete.ruta, 'utf8')));
  assert.equal(puertaDelTimeline(comanda.tablero, paquete.manifest).ok, true);
  assert.equal(paquete.manifest.segments.length, 3);

  assert.deepEqual(vista.gasto.higgsfield.magiUsd, Number(MAGI_USD.toFixed(4)));
  assert.equal(vista.gasto.gemini.imagenesUsd, Number((3 * COSTE_FOTO).toFixed(4)));
  assert.equal(vista.gasto.totalUsd, Number((vista.gasto.gemini.totalUsd + vista.gasto.higgsfield.totalUsd).toFixed(4)));
  assert.deepEqual(vista.peticiones, []);

  const registro = bitacora(tl.carpeta);
  assert.equal(registro.filter(e => e.tipo === 'parada_mostrada').length, 4);
  assert.equal(registro.filter(e => e.tipo === 'parada_aprobada').length, 4);
  assert.ok(registro.some(e => e.tipo === 'tanda_aprobada_por_parada' && /parada 3/.test(String(e.motivo))));
  assert.ok(tl.eventos.some(e => e.tipo === 'agente' && e.rol === 'reference_analyst'));
  assert.ok(tl.eventos.some(e => e.tipo === 'comanda' && e.vista.paso === 'entrega'));
});

test('una aprobación con la huella caducada o sin vía humana se rechaza y la parada sigue pendiente', async t => {
  const { productor, entrada } = await taller(t);
  await productor.crearComanda(entrada);
  const vista = await productor.avanzarComanda(REEL);
  const { huella, contenido } = vista.paradaPendiente!;
  const conceptoId = (contenido as { lote: { conceptos: { id: string }[] } }).lote.conceptos[0]!.id;
  const base = { tipo: 'aprobar' as const, parada: 'concepto' as const, persona: 'Ana', conceptoId };

  await assert.rejects(productor.decidir(REEL, { ...base, revision: 'b'.repeat(64), via: 'terminal' }),
    (e: unknown) => e instanceof ErrorDeComanda && e.codigo === 'REVISION_OBSOLETA' && e.message === MENSAJE_HUELLA_OBSOLETA);
  await assert.rejects(productor.decidir(REEL, { ...base, revision: huella, via: 'script' as never }),
    (e: unknown) => e instanceof ErrorDeComanda && e.codigo === 'SIN_VIA' && e.message === MENSAJE_SIN_VIA);
  await assert.rejects(productor.decidir(REEL, { ...base, revision: huella, via: undefined as never }),
    (e: unknown) => e instanceof ErrorDeComanda && e.codigo === 'SIN_VIA');

  const sigue = await productor.vista(REEL);
  assert.equal(sigue.paso, 'parada_concepto');
  assert.equal(sigue.paradas.concepto.estado, 'pendiente');
  assert.equal(sigue.paradaPendiente?.huella, huella);
  // Aprobada la parada 1, la huella vieja de la parada 2 que se viera antes ya no vale tras regenerar.
  await productor.decidir(REEL, { ...base, revision: huella, via: 'web' });
  assert.equal((await productor.vista(REEL)).paradas.concepto.aprobacion?.via, 'web');
});

test('cambiar un plato tras la parada 4 regenera solo sus planos y caduca las paradas 1-4', async t => {
  const tl = await taller(t);
  const { productor } = tl;
  await productor.crearComanda(tl.entrada);
  await hastaEntrega(productor);
  assert.deepEqual([tl.nano(), tl.magi()], [3, 4]);
  const antes = (await tl.almacen.leer(REEL)).generacion!;
  const revisionHash = (await tl.almacen.leer(REEL)).revisionHash;

  const nueva = await foto(tl.carpeta, 'espresso-martini-nueva', 'black');
  let vista = await productor.decidir(REEL, { tipo: 'cambiar_plato', platoId: 'espresso-martini', cambios: { foto: nueva }, persona: 'Ana', via: 'terminal' });
  for (const p of PARADAS_DE_COMANDA) assert.equal(vista.paradas[p].aprobacion, undefined, `${p} caduca`);
  assert.equal(vista.paso, 'direccion');
  const invalidadas = bitacora(tl.carpeta).filter(e => e.tipo === 'aprobacion_invalidada').map(e => e.parada);
  assert.deepEqual(invalidadas, [...PARADAS_DE_COMANDA]);

  const paradas = await hastaEntrega(productor);
  assert.deepEqual(paradas, [...PARADAS_DE_COMANDA]);
  assert.deepEqual(tl.etapas.direccion.llamadas, { conceptos: 2, planificar: 2 }, 'el lote y el plan se rehacen con el plato nuevo');
  assert.equal(tl.etapas.analisis.llamadas, 1, 'el análisis de la referencia no se repite');
  assert.deepEqual([tl.nano(), tl.magi()], [4, 5], 'un fotograma y una tanda nuevos; el control del plano de riesgo se conserva');
  const expediente = await tl.almacen.leer(REEL);
  assert.equal(expediente.revisionHash, revisionHash, 'la revisión del expediente no cambia (la clave Magi la incluye)');
  const gen = expediente.generacion!;
  assert.deepEqual(gen.descartados?.fotogramas.map(f => f.planoId), ['espresso-martini']);
  assert.deepEqual(gen.descartados?.videos.map(v => `${v.clase}:${v.planoId}`), ['tanda:espresso-martini']);
  for (const planoId of ['old-fashioned', 'clover-club']) {
    assert.deepEqual(gen.fotogramas.find(f => f.planoId === planoId), antes.fotogramas.find(f => f.planoId === planoId), planoId);
  }
  const obsoletos = expediente.comanda!.tablero.activos.filter(a => a.obsoleto).map(a => [a.procedencia.tipo, a.procedencia.platoId]);
  assert.deepEqual(obsoletos.filter(([tipo]) => tipo !== 'rotulo'), [
    ['fuente_local', 'espresso-martini'], ['fotograma_nano', 'espresso-martini'], ['bruto_magi', 'espresso-martini'],
  ]);
  assert.equal(expediente.comanda!.versionMaster, 2);
  vista = await productor.vista(REEL);
  assert.equal(vista.gasto.higgsfield.magiUsd, Number((MAGI_USD + 6 * 0.08).toFixed(4)), 'lo descartado sigue contando');
});

test('cambiar un rótulo tras la parada 4: cero llamadas a Nano y Magi, nueva versión del máster y solo caduca la parada 4', async t => {
  const tl = await taller(t);
  const { productor } = tl;
  await productor.crearComanda(tl.entrada);
  await hastaEntrega(productor);
  const llamadas = [tl.nano(), tl.magi()];
  const anterior = (await tl.almacen.leer(REEL)).comanda!.master!;

  let vista = await productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r1', texto: 'Espresso Martini' } }, persona: 'Ana', via: 'terminal',
  });
  assert.deepEqual(PARADAS_DE_COMANDA.map(p => vista.paradas[p].estado), ['aprobada', 'aprobada', 'aprobada', 'sin_mostrar']);
  assert.equal(vista.paso, 'montaje');

  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.deepEqual([tl.nano(), tl.magi()], llamadas, 'sin regenerar fotogramas ni brutos');
  const master = (await tl.almacen.leer(REEL)).comanda!.master!;
  assert.notEqual(master.ruta, anterior.ruta);
  assert.notEqual(master.sha256, anterior.sha256);
  assert.equal(vista.master?.version, 2);
  assert.ok(existsSync(anterior.ruta), 'la versión anterior no se sobrescribe');
  await aprobarPendiente(productor);
  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'entrega');
  const rotulos = (await tl.almacen.leer(REEL)).comanda!.tablero.activos.filter(a => a.procedencia.tipo === 'rotulo');
  assert.deepEqual(rotulos.map(a => [Boolean(a.obsoleto), a.estado]), [[true, 'aprobado'], [false, 'aprobado']]);
});

test('reanudar tras una muerte en mitad de la tanda continúa sin repetir cargos', async t => {
  // El proceso muere al analizar el primer bruto de la tanda: el envío ya está cobrado y el bruto descargado.
  const tl = await taller(t, { morirAlAnalizarBruto: 2 });
  await tl.productor.crearComanda(tl.entrada);
  for (let i = 0; i < 3; i++) {
    await tl.productor.avanzarComanda(REEL);
    await aprobarPendiente(tl.productor);
  }
  await assert.rejects(tl.productor.avanzarComanda(REEL), /proceso muerto/);
  assert.equal(tl.magi(), 2);

  const otro = tl.reiniciado({ morirAlAnalizarBruto: undefined });
  const vista = await otro.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.deepEqual([tl.nano(), tl.magi()], [3, 4], 'cada plano se cobra una sola vez');
  assert.equal(tl.etapas.dobles.video.envios.length, 4);
  assert.equal(vista.gasto.higgsfield.magiUsd, Number(MAGI_USD.toFixed(4)));
  assert.equal(vista.gasto.gemini.imagenesUsd, Number((3 * COSTE_FOTO).toFixed(4)));
  // Volver a avanzar en la parada no gasta nada más.
  await otro.avanzarComanda(REEL);
  assert.deepEqual([tl.nano(), tl.magi()], [3, 4]);
});

test('un escalado a Argon sin autorización queda como petición de gasto en la cola y su autorización reanuda la crítica', async t => {
  const tl = await taller(t, { critica: { argonUsd: 0.42 } });
  await tl.productor.crearComanda(tl.entrada);
  for (let i = 0; i < 3; i++) {
    await tl.productor.avanzarComanda(REEL);
    await aprobarPendiente(tl.productor);
  }
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'critica');
  assert.equal(vista.paradaPendiente, undefined);
  assert.equal(vista.peticiones.length, 1);
  const [peticion] = vista.peticiones;
  assert.equal(peticion!.estado, 'pendiente');
  assert.equal(peticion!.origen, 'critica');
  assert.deepEqual([peticion!.peticion.tipo, peticion!.peticion.taskId], ['gasto', 'arbitraje-r1']);
  assert.equal(peticion!.peticion.tipo === 'gasto' && peticion!.peticion.estimadoUsd, 0.42);
  assert.equal(vista.bloqueo?.peticionId, peticion!.id);
  assert.equal(tl.etapas.critica.llamadas, 1);

  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.etapas.critica.llamadas, 1, 'bloqueada: no se repite la crítica sin decisión');

  await assert.rejects(tl.productor.decidir(REEL, {
    tipo: 'resolver_peticion', peticionId: peticion!.id, revision: 'c'.repeat(64), persona: 'Ana', via: 'terminal', autorizar: true,
  }), /La comanda ha cambiado/);
  await tl.productor.decidir(REEL, {
    tipo: 'resolver_peticion', peticionId: peticion!.id, revision: peticion!.huella, persona: 'Ana', via: 'terminal', autorizar: true,
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.equal(tl.etapas.critica.llamadas, 2);
  // Limitada a esa petición y a una sola vez: un segundo escalado en la misma crítica ya no se concede.
  assert.deepEqual(tl.etapas.critica.autorizaciones, [
    { taskId: 'arbitraje-r1', estimadoUsd: 0.42, autorizado: false },
    { taskId: 'arbitraje-r1', estimadoUsd: 0.42, autorizado: true },
    { taskId: 'arbitraje-r1', estimadoUsd: 0.42, autorizado: false },
  ]);
  assert.equal(vista.peticiones[0]!.estado, 'autorizada');
  assert.equal(vista.peticiones[0]!.resolucion?.via, 'terminal');
});

test('un análisis que no coincide bloquea la comanda con una aclaración que el chat responde', async t => {
  const tl = await taller(t, { cotejo: 'contradicciones' });
  await tl.productor.crearComanda(tl.entrada);
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'bloqueado');
  assert.equal(vista.peticiones[0]?.peticion.tipo, 'aclaracion');
  assert.equal(vista.bloqueo?.peticionId, vista.peticiones[0]!.id);
  vista = await tl.productor.decidir(REEL, { tipo: 'mensaje', persona: 'Ana', via: 'web', texto: 'Sigue: la referencia vale así.' });
  assert.equal(vista.peticiones[0]!.estado, 'respondida');
  assert.equal(vista.peticiones[0]!.resolucion?.respuesta, 'Sigue: la referencia vale así.');
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_concepto');
  assert.ok(bitacora(tl.carpeta).some(e => e.tipo === 'mensaje' && e.via === 'web'));
});

/** Taller con un Magi que se puede pausar: sus trabajos quedan «pendiente» en el proveedor mientras dure la pausa. */
async function tallerPausable(t: TestContext) {
  class MagiPausable extends GeneradorVideoMagiSimulado {
    pausado = false;
    override async consultar(trabajo: Parameters<GeneradorVideoMagiSimulado['consultar']>[0]) {
      return this.pausado ? { estado: 'pendiente' as const } : super.consultar(trabajo);
    }
  }
  const video = new MagiPausable();
  const dobles = { foto: new GeneradorFotoReelSimulado({ costeUsd: COSTE_FOTO }), video, revisor: new RevisorVisualReelSimulado() };
  const tl = await taller(t, { dobles });
  await tl.productor.crearComanda(tl.entrada);
  for (let i = 0; i < 3; i++) {
    await tl.productor.avanzarComanda(REEL);
    await aprobarPendiente(tl.productor);
  }
  video.pausado = true;
  const vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'generacion', 'la tanda espera al proveedor');
  assert.equal(tl.magi(), 2, 'control y el primer plano de la tanda (old-fashioned), que queda en vuelo');
  return { ...tl, video };
}

test('con un Magi en vuelo de ese plato, el cambio queda pendiente y se aplica al terminar sin cobrar dos veces el envío', async t => {
  const tl = await tallerPausable(t);
  const nueva = await foto(tl.carpeta, 'old-fashioned-nueva', 'white');
  let vista = await tl.productor.decidir(REEL, { tipo: 'cambiar_plato', platoId: 'old-fashioned', cambios: { foto: nueva }, persona: 'Ana', via: 'web' });
  assert.equal(vista.cambiosPendientes.length, 1);
  assert.deepEqual(PARADAS_DE_COMANDA.slice(0, 3).map(p => vista.paradas[p].estado), ['aprobada', 'aprobada', 'aprobada'], 'aún no se aplica');
  assert.ok(bitacora(tl.carpeta).some(e => e.tipo === 'cambio_de_plato_pendiente' && /Magi en curso/.test(String(e.motivo))));
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.cambiosPendientes.length, 1, 'sigue pendiente mientras el envío está en vuelo');

  tl.video.pausado = false;
  await hastaEntrega(tl.productor);
  const expediente = await tl.almacen.leer(REEL);
  assert.deepEqual(expediente.produccion!.cambiosPendientes, []);
  assert.equal(expediente.comanda!.entrada.platos.find(p => p.platoId === 'old-fashioned')!.foto, nueva);
  const descartados = expediente.generacion!.descartados!.videos;
  assert.deepEqual(descartados.map(v => [v.clase, v.planoId, v.estado]), [['control', 'old-fashioned', 'verificado'], ['tanda', 'old-fashioned', 'verificado']]);
  assert.equal(tl.video.envios.filter(e => e.clave === descartados[1]!.clave).length, 1, 'el envío en vuelo se cobró una sola vez');
  assert.deepEqual([tl.nano(), tl.magi()], [4, 6], 'old-fashioned es el plano de riesgo: su control y su tanda se rehacen');
});

test('con un Magi en vuelo de otro plato, el cambio se aplica enseguida y el envío en vuelo se conserva', async t => {
  const tl = await tallerPausable(t);
  const nueva = await foto(tl.carpeta, 'clover-club-nueva', 'white');
  const vista = await tl.productor.decidir(REEL, { tipo: 'cambiar_plato', platoId: 'clover-club', cambios: { foto: nueva }, persona: 'Ana', via: 'web' });
  assert.equal(vista.cambiosPendientes.length, 0);
  for (const p of PARADAS_DE_COMANDA) assert.equal(vista.paradas[p].aprobacion, undefined, p);
  tl.video.pausado = false;
  await hastaEntrega(tl.productor);
  const gen = (await tl.almacen.leer(REEL)).generacion!;
  assert.deepEqual([tl.nano(), tl.magi()], [4, 4], 'clover-club no llegó a enviarse con la foto vieja');
  assert.deepEqual(gen.descartados!.videos.map(v => [v.planoId, v.estado]), [['clover-club', 'cotizado']], 'solo se descarta lo no enviado');
  const old = gen.videos.find(v => v.clase === 'tanda' && v.planoId === 'old-fashioned')!;
  assert.equal(tl.video.envios.filter(e => e.clave === old.clave).length, 1);
});

test('tras un reinicio sin tanda nueva, la tanda de 0 USD se aprueba con la parada 3 vigente y no crea otra parada', async t => {
  const tl = await taller(t, { enFoto: ['clover-club'] });
  await tl.productor.crearComanda(tl.entrada);
  await hastaEntrega(tl.productor);
  assert.deepEqual([tl.nano(), tl.magi()], [3, 3], 'control + dos tandas: el plano en foto no va a Magi');
  const nueva = await foto(tl.carpeta, 'clover-club-nueva', 'white');
  await tl.productor.decidir(REEL, { tipo: 'cambiar_plato', platoId: 'clover-club', cambios: { foto: nueva }, persona: 'Ana', via: 'terminal' });
  const paradas = await hastaEntrega(tl.productor);
  assert.deepEqual(paradas, [...PARADAS_DE_COMANDA], 'sin parada extra para la tanda');
  assert.deepEqual([tl.nano(), tl.magi()], [4, 3]);
  const tanda = (await tl.almacen.leer(REEL)).generacion!.aprobaciones.filter(a => a.parada === 'tanda');
  assert.equal(tanda.at(-1)!.estimadoUsd, 0);
  assert.ok(bitacora(tl.carpeta).some(e => e.tipo === 'tanda_aprobada_por_parada' && /sin gasto nuevo/.test(String(e.motivo))));
});

test('rechazar el lote pide otro con el motivo; rechazar el máster lo bloquea hasta cambiar la mezcla', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(tl.entrada);
  let vista = await tl.productor.avanzarComanda(REEL);
  await tl.productor.decidir(REEL, {
    tipo: 'rechazar', parada: 'concepto', revision: vista.paradaPendiente!.huella, persona: 'Ana', via: 'terminal', motivo: 'Quiero algo más sobrio.',
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_concepto');
  assert.equal(tl.etapas.direccion.llamadas.conceptos, 2);
  assert.equal(vista.paradas.concepto.rechazos[0]?.motivo, 'Quiero algo más sobrio.');
  await aprobarPendiente(tl.productor);
  for (let i = 0; i < 3; i++) {
    await tl.productor.avanzarComanda(REEL);
    if ((await tl.productor.vista(REEL)).paso === 'parada_master') break;
    await aprobarPendiente(tl.productor);
  }
  vista = await tl.productor.vista(REEL);
  assert.equal(vista.paso, 'parada_master');
  await tl.productor.decidir(REEL, {
    tipo: 'rechazar', parada: 'master', revision: vista.paradaPendiente!.huella, persona: 'Ana', via: 'web', motivo: 'El rótulo no es el bueno.',
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.match(vista.bloqueo?.motivo ?? '', /rechazada por Ana/);
  assert.equal(vista.paradaPendiente, undefined);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r1', texto: 'Clover Club' } }, persona: 'Ana', via: 'web',
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.bloqueo, undefined);
  assert.equal(vista.paso, 'parada_master');
  assert.equal(vista.master?.version, 2);
});

test('si se deniega el escalado a Argon, la crítica no gasta y la parada 4 enseña el corte con el motivo', async t => {
  const tl = await taller(t, { critica: { argonUsd: 0.42 } });
  await tl.productor.crearComanda(tl.entrada);
  for (let i = 0; i < 3; i++) {
    await tl.productor.avanzarComanda(REEL);
    await aprobarPendiente(tl.productor);
  }
  let vista = await tl.productor.avanzarComanda(REEL);
  const [peticion] = vista.peticiones;
  await tl.productor.decidir(REEL, {
    tipo: 'resolver_peticion', peticionId: peticion!.id, revision: peticion!.huella, persona: 'Ana', via: 'web', autorizar: false,
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.equal(tl.etapas.critica.llamadas, 2);
  assert.ok(tl.etapas.critica.autorizaciones.every(a => !a.autorizado), 'Argon nunca se autoriza');
  const contenido = vista.paradaPendiente!.contenido as { estadoBucle: string; motivo: string };
  assert.equal(contenido.estadoBucle, 'parada_humana');
  assert.match(contenido.motivo, /Argon pendiente de autorización/);
  assert.equal(vista.peticiones[0]!.estado, 'denegada');
});
