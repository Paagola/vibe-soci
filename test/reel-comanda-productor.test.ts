/**
 * Fase 9 · tarea 6 · El Productor de El Pase lleva la comanda del reel de extremo a extremo con las etapas simuladas:
 * cuatro paradas humanas, una sola cola de peticiones, gasto vigilado e invalidación selectiva. Sin red ni gasto:
 * las etapas usan los dobles deterministas (Nano, Magi, revisor), el análisis del piloto de cócteles guardado en el
 * repositorio y un almacén de expedientes en una carpeta temporal.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
import { COSTE_HAPPY_WAN_720P, COSTE_HAPPY_WAN_720P_FASE_A, motivosDeFaseA } from '../src/dominio/reel/modelosDeVideo.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import type { ElementoDelInventario } from '../src/dominio/brief.js';
import { ErrorDeComanda, MENSAJE_SIN_VIA, PARADAS_DE_COMANDA, type ComandaDeEntrada } from '../src/dominio/reel/comanda.js';
import type { z } from 'zod';
import { MENSAJE_HUELLA_OBSOLETA, puertaDelTimeline } from '../src/dominio/reel/tableroDeActivos.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';
import { repararConAplicador } from '../src/aplicacion/reel/etapasReales.js';
import { verificarPaqueteDeEntrega } from '../src/aplicacion/reel/entregarReel.js';
import type { EntradaDeCritica } from '../src/puertos/EtapasDelReel.js';
import type { AgentTask } from '../src/dominio/reel/contratos/agentes.js';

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

async function taller(
  t: TestContext, opciones: Omit<OpcionesEtapasSimuladas, 'almacen' | 'carpetaDatos'> = {},
  platoIds: readonly string[] = PLATOS.map(p => p.platoId),
) {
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
  for (const p of PLATOS.filter(p => platoIds.includes(p.platoId))) {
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

/** Parada 1 en su primer tiempo: solo el inventario por confirmar, sin conceptos. */
const esInventario = (v: VistaDeComanda) => v.paradaPendiente?.parada === 'concepto'
  && (v.paradaPendiente.contenido as { fase?: string }).fase === 'inventario';
const esLectura = (v: VistaDeComanda) => v.paradaPendiente?.parada === 'concepto'
  && (v.paradaPendiente.contenido as { fase?: string }).fase === 'lectura';

/** Aprueba la parada pendiente por la terminal, con la huella que el Productor enseñó. */
async function aprobarPendiente(productor: ProductorDeReel, persona = 'Ana'): Promise<VistaDeComanda> {
  const vista = await productor.vista(REEL);
  const pendiente = vista.paradaPendiente;
  assert.ok(pendiente, `no hay parada pendiente (paso ${vista.paso})`);
  if (esInventario(vista)) {
    return productor.decidir(REEL, { tipo: 'confirmar_inventario', revision: pendiente.huella, persona, via: 'terminal' });
  }
  if (esLectura(vista)) {
    return productor.decidir(REEL, { tipo: 'confirmar_lectura', revision: vista.lecturaReferencia!.huella, conservarIds: [], persona, via: 'terminal' });
  }
  const conceptoId = pendiente.parada === 'concepto'
    ? (pendiente.contenido as { lote: { conceptos: { id: string }[] } }).lote.conceptos[1]!.id : undefined;
  return productor.decidir(REEL, {
    tipo: 'aprobar', parada: pendiente.parada, revision: pendiente.huella, persona, via: 'terminal', ...(conceptoId ? { conceptoId } : {}),
  });
}

/** Avanza y aprueba cada parada que aparezca hasta que la comanda queda `entregado`. Devuelve las paradas que se mostraron. */
async function hastaEntrega(productor: ProductorDeReel): Promise<string[]> {
  const vistas: string[] = [];
  for (let i = 0; i < 12; i++) {
    const vista = await productor.avanzarComanda(REEL);
    if (vista.paso === 'entregado') return vistas;
    assert.ok(vista.paradaPendiente, `se detuvo sin parada en ${vista.paso}: ${vista.bloqueo?.motivo ?? ''}`);
    vistas.push(esInventario(vista) ? 'inventario' : esLectura(vista) ? 'lectura' : vista.paradaPendiente.parada);
    await aprobarPendiente(productor);
  }
  assert.fail('no llegó a entrega');
}

/** Avanza y aprueba hasta dejar aprobada la parada 3 (control y tanda). */
async function hastaAprobarParada3(productor: ProductorDeReel): Promise<void> {
  for (let i = 0; i < 8; i++) {
    const vista = await productor.avanzarComanda(REEL);
    assert.ok(vista.paradaPendiente, `se detuvo sin parada en ${vista.paso}: ${vista.bloqueo?.motivo ?? ''}`);
    await aprobarPendiente(productor);
    if (vista.paradaPendiente.parada === 'control_tanda') return;
  }
  assert.fail('no llegó a la parada 3');
}

const CON_INVENTARIO = ['inventario', ...PARADAS_DE_COMANDA];

/** Paquete de montaje vigente del expediente. */
const paqueteVigente = async (almacen: AlmacenExpedientesReelFicheros) =>
  PaqueteDeMontaje.parse(JSON.parse(readFileSync((await almacen.leer(REEL)).produccion!.montaje!.paquete.ruta, 'utf8')));
const anclados = (paquete: PaqueteDeMontaje) => paquete.manifest.segments.flatMap(s => s.textoAnclado.map(t => [t.layerId, t.texto]));

const bitacora = (carpeta: string) => readFileSync(join(carpeta, 'reels', REEL, 'bitacora.jsonl'), 'utf8')
  .split('\n').filter(Boolean).map(l => JSON.parse(l) as { tipo: string; [k: string]: unknown });

test('flujo completo: las cuatro paradas, aprobadas por la terminal, llevan la comanda a entregado con su paquete', async t => {
  const tl = await taller(t);
  const { productor } = tl;
  await productor.crearComanda(tl.entrada);

  let vista = await productor.avanzarComanda(REEL);
  // Parada 1, primer tiempo: solo el inventario; el Director aún no ha recibido nada.
  assert.equal(vista.paso, 'parada_concepto');
  assert.ok(esInventario(vista));
  const inventario = vista.paradaPendiente!.contenido as { lote?: unknown; inventarios: { platoId: string; estado: string }[] };
  assert.equal(inventario.lote, undefined);
  assert.deepEqual(inventario.inventarios.map(i => [i.platoId, i.estado]), PLATOS.map(p => [p.platoId, 'PROPUESTO']));
  assert.deepEqual(tl.etapas.direccion.llamadas, { conceptos: 0, planificar: 0 });
  await assert.rejects(productor.decidir(REEL, {
    tipo: 'aprobar', parada: 'concepto', revision: vista.paradaPendiente!.huella, persona: 'Ana', via: 'terminal', conceptoId: 'contraste',
  }), (e: unknown) => e instanceof ErrorDeComanda && e.codigo === 'FUERA_DE_PASO');
  await aprobarPendiente(productor);
  const confirmados = (await tl.almacen.leer(REEL)).comanda!.entrada.platos;
  assert.ok(confirmados.every(p => p.inventario.estado === 'CONFIRMADO' && p.inventario.confirmadoPor?.via === 'terminal'));
  assert.equal((await productor.vista(REEL)).paradas.concepto.aprobacion, undefined, 'confirmar el inventario no aprueba la parada 1');

  // Segundo tiempo: la lectura se confirma antes de enviar nada al Director.
  vista = await productor.avanzarComanda(REEL);
  assert.ok(esLectura(vista));
  assert.equal(tl.etapas.direccion.llamadas.conceptos, 0);
  await aprobarPendiente(productor);

  // Tercer tiempo: lote, inventario confirmado y gasto estimado.
  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_concepto');
  assert.ok(!esInventario(vista));
  const concepto = vista.paradaPendiente!;
  assert.equal(concepto.parada, 'concepto');
  const contenido1 = concepto.contenido as {
    lote: { conceptos: unknown[] }; inventarios: { platoId: string; estado: string }[];
    gastoEstimado: { geminiImagenesUsd: number; higgsfieldControlUsd: number; higgsfieldTandaUsd: number; totalUsd: number };
  };
  assert.equal(contenido1.lote.conceptos.length, 3);
  assert.deepEqual(contenido1.inventarios.map(i => [i.platoId, i.estado]), PLATOS.map(p => [p.platoId, 'CONFIRMADO']));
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
  assert.equal(vista.paso, 'entregado');
  assert.equal(vista.paradaPendiente, undefined);
  assert.equal(vista.bloqueo, undefined);
  for (const p of PARADAS_DE_COMANDA) assert.equal(vista.paradas[p].estado, 'aprobada', p);
  // Tras la parada 4 vigente, el Productor entrega: paquete v1 enlazado desde la comanda.
  const entrega = (await tl.almacen.leer(REEL)).comanda!.entrega!;
  assert.equal(entrega.ruta, join(tl.carpeta, 'reels', REEL, 'entrega', 'v1', 'entrega.json'));
  const { paquete: entregado, incidencias } = await verificarPaqueteDeEntrega(entrega.ruta);
  assert.deepEqual(incidencias, []);
  assert.equal(entregado.expediente.master.sha256, (await tl.almacen.leer(REEL)).comanda!.master!.sha256);
  assert.deepEqual([entregado.gasto.geminiUsd, entregado.gasto.higgsfieldUsd], [vista.gasto.gemini.totalUsd, vista.gasto.higgsfield.totalUsd]);
  assert.equal(entregado.archivos.filter(a => a.tipo === 'bruto').length, 4);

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
  assert.deepEqual(anclados(paquete), [['rotulo-r1', 'Old Fashioned']], 'el rótulo de la mezcla está en el máster');

  assert.deepEqual(vista.gasto.higgsfield.magiUsd, Number(MAGI_USD.toFixed(4)));
  assert.equal(vista.gasto.gemini.imagenesUsd, Number((3 * COSTE_FOTO).toFixed(4)));
  assert.equal(vista.gasto.totalUsd, Number((vista.gasto.gemini.totalUsd + vista.gasto.higgsfield.totalUsd).toFixed(4)));
  assert.deepEqual(vista.peticiones, []);

  const registro = bitacora(tl.carpeta);
  assert.equal(registro.filter(e => e.tipo === 'parada_mostrada').length, 6, 'la parada 1 se enseña en tres tiempos');
  assert.equal(registro.filter(e => e.tipo === 'lectura_confirmada' && e.via === 'terminal').length, 1);
  assert.equal(registro.filter(e => e.tipo === 'inventario_confirmado' && e.via === 'terminal').length, 3);
  assert.equal(registro.filter(e => e.tipo === 'parada_aprobada').length, 4);
  assert.ok(registro.some(e => e.tipo === 'tanda_aprobada_por_parada' && /parada 3/.test(String(e.motivo))));
  assert.ok(tl.eventos.some(e => e.tipo === 'agente' && e.rol === 'reference_analyst'));
  assert.ok(registro.some(e => e.tipo === 'entrega' && /v1/.test(String(e.motivo))));
  assert.ok(tl.eventos.some(e => e.tipo === 'agente' && e.rol === 'editor' && e.zona === 'entrega'));
  assert.ok(tl.eventos.some(e => e.tipo === 'comanda' && e.vista.paso === 'entregado'));
  assert.equal((await productor.avanzarComanda(REEL)).paso, 'entregado', 'avanzar otra vez no vuelve a entregar');
  assert.deepEqual(readdirSync(join(tl.carpeta, 'reels', REEL, 'entrega')), ['v1']);
});

test('una decisión con la huella caducada o sin vía humana se rechaza y la parada sigue pendiente', async t => {
  const { productor, entrada } = await taller(t);
  await productor.crearComanda(entrada);
  let vista = await productor.avanzarComanda(REEL);
  const confirmar = { tipo: 'confirmar_inventario' as const, persona: 'Ana' };
  await assert.rejects(productor.decidir(REEL, { ...confirmar, revision: 'b'.repeat(64), via: 'terminal' }),
    (e: unknown) => e instanceof ErrorDeComanda && e.codigo === 'REVISION_OBSOLETA' && e.message === MENSAJE_HUELLA_OBSOLETA);
  await assert.rejects(productor.decidir(REEL, { ...confirmar, revision: vista.paradaPendiente!.huella, via: 'script' as never }),
    (e: unknown) => e instanceof ErrorDeComanda && e.codigo === 'SIN_VIA' && e.message === MENSAJE_SIN_VIA);
  assert.ok(esInventario(await productor.vista(REEL)));
  await productor.decidir(REEL, { ...confirmar, revision: vista.paradaPendiente!.huella, via: 'web' });

  await productor.avanzarComanda(REEL);
  await aprobarPendiente(productor);
  vista = await productor.avanzarComanda(REEL);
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

  const planAntes = (await tl.almacen.leer(REEL)).produccion;
  assert.equal(planAntes?.plan, undefined);
  const paradas = await hastaEntrega(productor);
  assert.deepEqual(paradas, CON_INVENTARIO, 'el cambio de plato vuelve a pedir la confirmación del inventario');
  // Se conservan el lote y el concepto; el plan nuevo solo aporta los planos del plato cambiado.
  assert.deepEqual(tl.etapas.direccion.llamadas, { conceptos: 1, planificar: 2 });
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
  const plan = expediente.produccion!.plan!.plan as { planos: { contrato: { shotId: string }; prompts: { fotograma: string } }[] };
  assert.match(plan.planos.find(p => p.contrato.shotId === 'old-fashioned')!.prompts.fotograma, /encargo 1/, 'plano conservado idéntico');
  assert.match(plan.planos.find(p => p.contrato.shotId === 'espresso-martini')!.prompts.fotograma, /encargo 2/, 'plano del plato nuevo');
  const obsoletos = expediente.comanda!.tablero.activos.filter(a => a.obsoleto).map(a => [a.procedencia.tipo, a.procedencia.platoId]);
  assert.deepEqual(obsoletos.filter(([tipo]) => tipo !== 'rotulo'), [
    ['fuente_local', 'espresso-martini'], ['fotograma_nano', 'espresso-martini'], ['bruto_magi', 'espresso-martini'],
  ]);
  assert.equal(expediente.comanda!.versionMaster, 2);
  assert.deepEqual(readdirSync(join(tl.carpeta, 'reels', REEL, 'entrega')).sort(), ['v1', 'v2'], 'el plato nuevo se entrega en una versión nueva');
  const v2 = await verificarPaqueteDeEntrega(expediente.comanda!.entrega!.ruta);
  assert.equal(v2.paquete.version, 2);
  assert.ok(v2.paquete.archivos.every(a => a.procedencia.modo !== 'copia' || !a.procedencia.activoId
    || !expediente.comanda!.tablero.activos.find(x => x.activoId === (a.procedencia as { activoId: string }).activoId)!.obsoleto), 'nada obsoleto en el paquete');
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
  assert.deepEqual(anclados(await paqueteVigente(tl.almacen)), [['rotulo-r1', 'Espresso Martini']], 'el texto nuevo está en el manifiesto');
  await aprobarPendiente(productor);
  vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'entregado');
  // El cambio de mezcla dejó obsoleta la entrega v1: la v2 entrega el máster nuevo y la v1 queda intacta.
  const carpetaEntrega = join(tl.carpeta, 'reels', REEL, 'entrega');
  assert.deepEqual(readdirSync(carpetaEntrega).sort(), ['v1', 'v2']);
  const v1 = await verificarPaqueteDeEntrega(join(carpetaEntrega, 'v1', 'entrega.json'));
  const v2 = await verificarPaqueteDeEntrega(join(carpetaEntrega, 'v2', 'entrega.json'));
  assert.deepEqual([v1.incidencias, v2.incidencias], [[], []]);
  assert.deepEqual([v1.paquete.expediente.master.sha256, v2.paquete.expediente.master.sha256], [anterior.sha256, master.sha256]);
  assert.equal((await tl.almacen.leer(REEL)).comanda!.entrega!.ruta, join(carpetaEntrega, 'v2', 'entrega.json'));
  const rotulos = (await tl.almacen.leer(REEL)).comanda!.tablero.activos.filter(a => a.procedencia.tipo === 'rotulo');
  assert.deepEqual(rotulos.map(a => [Boolean(a.obsoleto), a.estado]), [[true, 'aprobado'], [false, 'aprobado']]);
  const vigente = rotulos.find(a => !a.obsoleto)!;
  assert.equal(vigente.activoId, 'rotulo:r1:v2');
  const capas = (await tl.almacen.leer(REEL)).montajes!.find(m => m.version === 2)!.capas!;
  assert.equal(vigente.sha256, capas[0]!.sha256, 'el tablero registra el PNG de la capa que compuso el montaje');
  assert.ok(anclados(await paqueteVigente(tl.almacen)).some(([capa]) => capa === 'rotulo-r1'), 'la capa aprobada está en el máster que se entrega');
});

test('reanudar tras una muerte en mitad de la tanda continúa sin repetir cargos', async t => {
  // El proceso muere al analizar el primer bruto de la tanda: el envío ya está cobrado y el bruto descargado.
  const tl = await taller(t, { morirAlAnalizarBruto: 2 });
  await tl.productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(tl.productor);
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

for (const { nombre, revision, motivo } of [
  {
    nombre: 'el calco',
    revision: {
      fidelidad: { rasgos: [] }, cambios: [],
      similitud: { estado: 'supera_el_limite' as const, evidencia: ['15 de 15 muestras coinciden plano a plano.'] },
    },
    motivo: /supera el límite de similitud/,
  },
  {
    nombre: 'el corte con una mejora no verificada',
    revision: {
      fidelidad: { rasgos: [] },
      cambios: [{
        eje: 'edicion' as const, referencia: 'Plano fijo', propuesta: 'Un vertido', valor: 'Falta localizar el vertido.',
        evaluacion: 'neutro' as const, verificacion: { estado: 'pendiente' as const },
      }],
      similitud: { estado: 'dentro_del_limite' as const, evidencia: ['Los planos son propios.'] },
    },
    motivo: /cambios pendientes de verificar/,
  },
]) test(`R2: ${nombre} se reabre con su informe y solo acepta que se pidan cambios`, async t => {
  const tl = await taller(t, { critica: { revisionCreativa: revision } });
  await tl.productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(tl.productor);
  const v = await tl.productor.avanzarComanda(REEL);
  assert.equal(v.paso, 'parada_master');
  const reabierto = tl.reiniciado();
  const alReabrir = await reabierto.vista(REEL);
  assert.deepEqual(alReabrir.paradaPendiente, v.paradaPendiente);
  assert.deepEqual((alReabrir.paradaPendiente!.contenido as { revisionCreativa: unknown }).revisionCreativa, revision);
  await assert.rejects(reabierto.decidir(REEL, {
    tipo: 'aprobar', parada: 'master', revision: '0'.repeat(64), persona: 'Ana', via: 'terminal',
  }), { codigo: 'REVISION_OBSOLETA' });
  await assert.rejects(aprobarPendiente(reabierto), { codigo: 'FUERA_DE_PASO', message: motivo });
  const trasIntento = await reabierto.vista(REEL);
  assert.equal(trasIntento.paradas.master.estado, 'pendiente');
  assert.deepEqual(trasIntento.gasto, v.gasto);
  assert.equal(tl.etapas.entrega.llamadas, 1, 'solo el control previo a la aprobación');
  await reabierto.decidir(REEL, {
    tipo: 'rechazar', parada: 'master', revision: v.paradaPendiente!.huella, persona: 'Ana', via: 'terminal', motivo: 'Replantear los planos.',
  });
  assert.equal((await reabierto.vista(REEL)).paradas.master.rechazos.length, 1);
});

test('un escalado a Argon sin autorización queda como petición de gasto en la cola y su autorización reanuda la crítica', async t => {
  const tl = await taller(t, { critica: { argonUsd: 0.42 } });
  await tl.productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(tl.productor);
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
  const proponerConceptos = tl.etapas.direccion.proponerConceptos;
  let notaDeDireccion: string | undefined;
  tl.etapas.direccion.proponerConceptos = (entrada, contexto) => {
    notaDeDireccion = entrada.comanda.nota;
    return proponerConceptos(entrada, contexto);
  };
  await tl.productor.crearComanda(tl.entrada);
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'bloqueado');
  assert.equal(vista.peticiones[0]?.peticion.tipo, 'aclaracion');
  assert.equal(vista.bloqueo?.peticionId, vista.peticiones[0]!.id);
  const aclaracion = 'En el tramo 10, el vaso asciende dentro del cuadro.';
  vista = await tl.productor.decidir(REEL, { tipo: 'mensaje', persona: 'Ana', via: 'web', texto: aclaracion });
  assert.equal(vista.peticiones[0]!.estado, 'respondida');
  assert.equal(vista.peticiones[0]!.resolucion?.respuesta, aclaracion);
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_concepto');
  await aprobarPendiente(tl.productor);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  await tl.productor.avanzarComanda(REEL);
  assert.ok(notaDeDireccion?.startsWith(tl.entrada.nota));
  assert.ok(notaDeDireccion?.includes(aclaracion));
  assert.equal(tl.etapas.analisis.llamadas, 1);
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
  await hastaAprobarParada3(tl.productor);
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
  assert.deepEqual(paradas, CON_INVENTARIO, 'sin parada extra para la tanda');
  assert.deepEqual([tl.nano(), tl.magi()], [4, 3]);
  const tanda = (await tl.almacen.leer(REEL)).generacion!.aprobaciones.filter(a => a.parada === 'tanda');
  assert.equal(tanda.at(-1)!.estimadoUsd, 0);
  assert.ok(bitacora(tl.carpeta).some(e => e.tipo === 'tanda_aprobada_por_parada' && /sin gasto nuevo/.test(String(e.motivo))));
});

test('rechazar el lote pide otro con el motivo; rechazar el máster lo bloquea hasta cambiar la mezcla', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(tl.entrada);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  let vista = await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  vista = await tl.productor.avanzarComanda(REEL);
  await tl.productor.decidir(REEL, {
    tipo: 'rechazar', parada: 'concepto', revision: vista.paradaPendiente!.huella, persona: 'Ana', via: 'terminal', motivo: 'Quiero algo más sobrio.',
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_concepto');
  assert.equal(tl.etapas.direccion.llamadas.conceptos, 2);
  assert.equal(vista.paradas.concepto.rechazos[0]?.motivo, 'Quiero algo más sobrio.');
  await aprobarPendiente(tl.productor);
  for (let i = 0; i < 4; i++) {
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
  await hastaAprobarParada3(tl.productor);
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

test('audio sin licencia comercial no entra en el montaje: aclaración en la cola y bloqueo; con licencia y uso comercial, monta', async t => {
  const tl = await taller(t);
  const pista = join(tl.carpeta, 'musica.wav');
  await sharp({ create: { width: 2, height: 2, channels: 3, background: 'black' } }).png().toFile(pista);
  await tl.productor.crearComanda({ ...tl.entrada, mezcla: { ...tl.entrada.mezcla, audio: { pistaId: 'musica', ruta: pista } } });
  await hastaAprobarParada3(tl.productor);
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.etapas.montaje.llamadas, 0, 'no se monta audio de licencia desconocida');
  assert.match(vista.bloqueo?.motivo ?? '', /licencia/);
  const peticion = vista.peticiones.find(p => p.id === vista.bloqueo?.peticionId);
  assert.equal(peticion?.peticion.tipo, 'aclaracion');
  // Responder sin cambiar la pista no la vuelve comercial: sigue bloqueado, sin bucle.
  await tl.productor.decidir(REEL, { tipo: 'mensaje', persona: 'Ana', via: 'web', texto: 'Creo que es nuestra.' });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.etapas.montaje.llamadas, 0);
  assert.match(vista.bloqueo?.motivo ?? '', /licencia/);

  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', persona: 'Ana', via: 'web',
    cambio: { tipo: 'audio', audio: { pistaId: 'musica', ruta: pista, licencia: 'Biblioteca X, licencia 123', usoComercial: 'si' } },
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.equal(tl.etapas.montaje.llamadas, 1);
  const audio = (await paqueteVigente(tl.almacen)).audio.musica!;
  assert.deepEqual([audio.licencia, audio.usoComercial], ['Biblioteca X, licencia 123', 'si']);
});

test('una autorización de Argon pedida para el máster v1 y no usada no la consume la crítica del v2', async t => {
  const tl = await taller(t, { critica: { argonUsd: 0.42 } });
  await tl.productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(tl.productor);
  let vista = await tl.productor.avanzarComanda(REEL);
  const v1 = vista.peticiones[0]!;
  await tl.productor.decidir(REEL, { tipo: 'resolver_peticion', peticionId: v1.id, revision: v1.huella, persona: 'Ana', via: 'web', autorizar: true });
  // Antes de reanudar, cambia la mezcla: el máster v1 caduca y su autorización sin usar también.
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r1', texto: 'Clover Club' } }, persona: 'Ana', via: 'web',
  });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'critica');
  assert.equal(vista.peticiones.find(p => p.id === v1.id)!.estado, 'caducada');
  assert.deepEqual(tl.etapas.critica.autorizaciones.map(a => a.autorizado), [false, false], 'v2 no usa la autorización de v1');
  const v2 = vista.peticiones.find(p => p.id === vista.bloqueo?.peticionId)!;
  assert.notEqual(v2.id, v1.id);
  await tl.productor.decidir(REEL, { tipo: 'resolver_peticion', peticionId: v2.id, revision: v2.huella, persona: 'Ana', via: 'web', autorizar: true });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.deepEqual(tl.etapas.critica.autorizaciones.map(a => a.autorizado), [false, false, true, false], 'la nombrada reanuda con escalado, una vez');
  assert.ok((await tl.almacen.leer(REEL)).produccion!.peticionesUsadas.includes(v2.id));
});

test('un rótulo de la mezcla que el plan no sitúa bloquea el montaje con su incidencia (no se descarta en silencio)', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(tl.entrada);
  await hastaEntrega(tl.productor);
  const montajes = tl.etapas.montaje.llamadas;
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club' } }, persona: 'Ana', via: 'web',
  });
  const vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.etapas.montaje.llamadas, montajes);
  assert.match(vista.bloqueo?.motivo ?? '', /r2/);
});

async function hastaBloqueoDeRotulo(tl: Awaited<ReturnType<typeof taller>>) {
  await tl.productor.crearComanda(tl.entrada);
  await hastaEntrega(tl.productor);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club' } }, persona: 'Ana', via: 'web',
  });
  return tl.productor.avanzarComanda(REEL);
}

test('SOCI-57: el bloqueo por un rótulo sin anclar lista el rótulo y los planos donde se puede situar', async t => {
  const tl = await taller(t);
  const vista = await hastaBloqueoDeRotulo(tl);
  const sin = vista.bloqueo?.rotulosSinAnclar;
  assert.deepEqual(sin?.map(r => r.rotuloId), ['r2']);
  assert.match(sin![0]!.motivo, /no sitúa el rótulo r2/);
  assert.ok(sin![0]!.planosPosibles.length >= 1);
  assert.ok(sin![0]!.planosPosibles.every(p => p.planoId && p.tramoId));
});

test('SOCI-57: situar el rótulo en un plano desbloquea y el montaje lo ancla en ese plano', async t => {
  const tl = await taller(t);
  const bloqueada = await hastaBloqueoDeRotulo(tl);
  const plano = bloqueada.bloqueo!.rotulosSinAnclar![0]!.planosPosibles.at(-1)!;
  const montajes = tl.etapas.montaje.llamadas;
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club', planoId: plano.planoId } }, persona: 'Ana', via: 'web',
  });
  const vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.bloqueo, undefined, vista.bloqueo?.motivo);
  assert.ok(tl.etapas.montaje.llamadas > montajes, 'el montaje se hace con el rótulo anclado');
  const exp = await tl.almacen.leer(REEL);
  const paquete = PaqueteDeMontaje.parse(JSON.parse(readFileSync(join(tl.carpeta, 'reels', REEL, exp.produccion!.montaje!.paquete.ruta.replace(/^.*\/reels\/[^/]+\//, '')), 'utf8')));
  const anclado = paquete.manifest.segments.find(sg => sg.textoAnclado.some(x => x.layerId === 'rotulo-r2'));
  assert.equal(anclado?.shotId, plano.planoId);
});

test('SOCI-57: retirar el rótulo desbloquea y el reel sigue sin él; retirar uno que no existe se rechaza', async t => {
  const tl = await taller(t);
  await hastaBloqueoDeRotulo(tl);
  await assert.rejects(tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'no-existe' }, persona: 'Ana', via: 'web' }), { codigo: 'DATOS_NO_VALIDOS' });
  await tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'r2' }, persona: 'Ana', via: 'web' });
  const vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.bloqueo, undefined, vista.bloqueo?.motivo);
  assert.deepEqual(vista.mezcla.rotulos.map(r => r.rotuloId), ['r1']);
});

/** Plano de la oferta del bloqueo: con rótulos ya anclados (`ocupado`) o sin ninguno. */
const planoDelBloqueo = (vista: VistaDeComanda, ocupado: boolean) => vista.bloqueo!.rotulosSinAnclar![0]!.planosPosibles
  .find(p => ocupado ? Boolean(p.ocupadoPor?.length) : !p.ocupadoPor?.length);
/** Dos rótulos del mismo plano no se pisan: en cada segmento, los fotogramas anclados no se solapan. */
const sinSolapes = (paquete: PaqueteDeMontaje) => paquete.manifest.segments.every(sg => sg.textoAnclado.every((a, i) =>
  sg.textoAnclado.slice(i + 1).every(b => b.frameOut <= a.frameIn || b.frameIn >= a.frameOut)));

test('SOCI-57: situar un rótulo en un plano que ya lleva otro en esos fotogramas no lo superpone: sigue sin anclar y el plano lo marca', async t => {
  const tl = await taller(t);
  const bloqueada = await hastaBloqueoDeRotulo(tl);
  const ocupado = planoDelBloqueo(bloqueada, true);
  assert.ok(ocupado, 'el bloqueo marca el plano que ya lleva r1');
  assert.deepEqual(ocupado.ocupadoPor, ['r1']);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club', planoId: ocupado.planoId } }, persona: 'Ana', via: 'web',
  });
  const vista = await tl.productor.avanzarComanda(REEL);
  const sin = vista.bloqueo?.rotulosSinAnclar?.[0];
  assert.equal(sin?.rotuloId, 'r2');
  assert.match(sin!.motivo, new RegExp(`ya lleva el rótulo r1 en esos fotogramas`));
});

test('SOCI-57 (3 platos, 2 rótulos): situar r2 en un plano libre llega a parada_master con los dos rótulos y sin solapes', async t => {
  const tl = await taller(t);
  const bloqueada = await hastaBloqueoDeRotulo(tl);
  const libre = planoDelBloqueo(bloqueada, false);
  assert.ok(libre, 'hay un plano libre donde situar r2');
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club', planoId: libre.planoId } }, persona: 'Ana', via: 'web',
  });
  const vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.bloqueo, undefined, vista.bloqueo?.motivo);
  assert.equal(vista.paso, 'parada_master');
  const paquete = await paqueteVigente(tl.almacen);
  assert.deepEqual(anclados(paquete).map(([capa]) => capa).sort(), ['rotulo-r1', 'rotulo-r2']);
  assert.equal(paquete.manifest.segments.find(sg => sg.textoAnclado.some(x => x.layerId === 'rotulo-r2'))?.shotId, libre.planoId);
  assert.ok(sinSolapes(paquete));
});

test('SOCI-57 (3 platos, 2 rótulos): retirar r2 llega a parada_master con un solo r1; retirar después r1 deja el máster sin rótulos', async t => {
  const tl = await taller(t);
  await hastaBloqueoDeRotulo(tl);
  await tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'r2' }, persona: 'Ana', via: 'web' });
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.bloqueo, undefined, vista.bloqueo?.motivo);
  assert.equal(vista.paso, 'parada_master');
  assert.deepEqual(anclados(await paqueteVigente(tl.almacen)), [['rotulo-r1', 'Old Fashioned']]);

  await tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'r1' }, persona: 'Ana', via: 'web' });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.deepEqual(vista.mezcla.rotulos, []);
  assert.deepEqual(anclados(await paqueteVigente(tl.almacen)), [], 'ni el rótulo de la mezcla ni el del plan');
});

test('SOCI-57 (1 plato, 2 rótulos): el rótulo sin anclar bloquea el montaje y el único plano ya lo marca como ocupado por r1', async t => {
  const tl = await taller(t, {}, ['old-fashioned']);
  await tl.productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(tl.productor);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club' } }, persona: 'Ana', via: 'web',
  });
  const bloqueada = await tl.productor.avanzarComanda(REEL);
  const sin = bloqueada.bloqueo?.rotulosSinAnclar?.[0];
  assert.equal(sin?.rotuloId, 'r2');
  assert.ok(sin!.planosPosibles.length >= 1 && sin!.planosPosibles.every(p => p.ocupadoPor?.includes('r1')), 'sin plano libre: todos llevan r1');
  const ocupado = planoDelBloqueo(bloqueada, true)!;
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club', planoId: ocupado.planoId } }, persona: 'Ana', via: 'web',
  });
  const otra = await tl.productor.avanzarComanda(REEL);
  assert.match(otra.bloqueo?.rotulosSinAnclar?.[0]?.motivo ?? '', /ya lleva el rótulo r1/);
  assert.equal((await tl.almacen.leer(REEL)).produccion?.montaje, undefined, 'sin montaje: r2 no se superpone en silencio');
});

test('SOCI-57: retirar el rótulo que sitúa el plan tras la parada 4 lo quita del máster; uno que no existe se rechaza', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(tl.entrada);
  await hastaEntrega(tl.productor);
  assert.ok(anclados(await paqueteVigente(tl.almacen)).some(([capa]) => capa === 'rotulo-r1'), 'antes, r1 está en el máster');
  await assert.rejects(tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'no-existe' }, persona: 'Ana', via: 'web' }), { codigo: 'DATOS_NO_VALIDOS' });
  await tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'r1' }, persona: 'Ana', via: 'web' });
  const vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.deepEqual(anclados(await paqueteVigente(tl.almacen)), [], 'ni el texto de la mezcla ni el del plan vuelven al máster');
  assert.deepEqual((await tl.almacen.leer(REEL)).comanda!.mezcla.rotulosRetirados, ['r1']);
});

test('la tanda que pide más de lo aprobado en la parada 3 vuelve a enseñarla con la cifra nueva y no envía nada', async t => {
  class MagiCaro extends GeneradorVideoMagiSimulado {
    override async estimar(peticion: Parameters<GeneradorVideoMagiSimulado['estimar']>[0]) {
      return Number(((await super.estimar(peticion)) + 0.1).toFixed(4));
    }
  }
  const video = new MagiCaro();
  const tl = await taller(t, { dobles: { foto: new GeneradorFotoReelSimulado({ costeUsd: COSTE_FOTO }), video, revisor: new RevisorVisualReelSimulado() } });
  await tl.productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(tl.productor);
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_control_tanda');
  assert.equal((vista.paradaPendiente!.contenido as { estimadoTandaUsd: number }).estimadoTandaUsd, 1.74);
  assert.equal(tl.magi(), 1, 'solo el control: la tanda no se envía');
  await aprobarPendiente(tl.productor);
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_master');
  assert.equal(tl.magi(), 4);
});

test('fotogramas por encima de lo autorizado en la parada 1: petición de gasto sin gastar; denegada, sigue bloqueado', async t => {
  const tl = await taller(t, { planosPorPlato: 4 });
  await tl.productor.crearComanda(tl.entrada);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.nano(), 0);
  const peticion = vista.peticiones.find(p => p.id === vista.bloqueo?.peticionId)!;
  assert.deepEqual([peticion.peticion.tipo, peticion.peticion.taskId, peticion.origen], ['gasto', 'generacion:fotogramas', 'generacion']);
  await tl.productor.decidir(REEL, { tipo: 'resolver_peticion', peticionId: peticion.id, revision: peticion.huella, persona: 'Ana', via: 'web', autorizar: false });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.nano(), 0);
  assert.equal(vista.bloqueo?.peticionId, undefined);
  assert.match(vista.bloqueo?.motivo ?? '', /denegad/);

  async function editarYVolverAProponer(gustoManager: string) {
    const lectura = (await tl.productor.vista(REEL)).lecturaReferencia!;
    const editada = await tl.productor.decidir(REEL, {
      tipo: 'editar_lectura', revision: lectura.huella, conservarIds: [], gustoManager, persona: 'Ana', via: 'terminal',
    });
    assert.ok(esLectura(editada));
    await aprobarPendiente(tl.productor);
    await tl.productor.avanzarComanda(REEL);
    await aprobarPendiente(tl.productor);
    const v = await tl.productor.avanzarComanda(REEL);
    const peticion = v.peticiones.find(p => p.id === v.bloqueo?.peticionId);
    assert.ok(peticion);
    assert.equal(peticion.estado, 'pendiente');
    assert.equal(tl.nano(), 0);
    return peticion;
  }
  const nueva = await editarYVolverAProponer('El ritmo de la apertura.');
  assert.notEqual(nueva.id, peticion.id);
  await tl.productor.decidir(REEL, { tipo: 'resolver_peticion', peticionId: nueva.id, revision: nueva.huella, persona: 'Ana', via: 'web', autorizar: true });
  const tercera = await editarYVolverAProponer('La aparición del rótulo.');
  assert.notEqual(tercera.id, nueva.id, 'la autorización anterior no habilita gasto en una lectura nueva');
});

test('decidir o avanzar mientras otra etapa escribe el expediente devuelve un error tipado TRABAJO_EN_CURSO', { timeout: 30_000 }, async t => {
  let soltar!: () => void;
  const espera = new Promise<void>(r => { soltar = r; });
  t.after(() => soltar());
  let empezo!: () => void;
  const empezada = new Promise<void>(r => { empezo = r; });
  const tl = await taller(t, { antesDeAnalizar: async () => { empezo(); await espera; } });
  await tl.productor.crearComanda(tl.entrada);
  const avance = tl.productor.avanzarComanda(REEL);
  await empezada;
  const enCurso = (e: unknown) => e instanceof ErrorDeComanda && e.codigo === 'TRABAJO_EN_CURSO';
  await assert.rejects(tl.productor.decidir(REEL, { tipo: 'mensaje', persona: 'Ana', via: 'web', texto: 'hola' }), enCurso);
  await assert.rejects(tl.productor.avanzarComanda(REEL), enCurso);
  await assert.rejects(tl.reiniciado().decidir(REEL, { tipo: 'mensaje', persona: 'Ana', via: 'web', texto: 'hola' }), enCurso);
  soltar();
  assert.equal((await avance).paso, 'parada_concepto');
});

test('reparación real sin aplicador de tareas: devuelve null (el bucle para) en vez de volver a criticar el mismo corte', async () => {
  const tarea = { taskId: 'reparar-1' } as AgentTask;
  const entrada = { reparar: async () => assert.fail('no se monta nada') } as unknown as EntradaDeCritica;
  const reparar = repararConAplicador(undefined, entrada, () => entrada.paquete);
  assert.equal(await reparar([tarea], { ronda: 1, rutaMaster: 'm.mp4' }), null);
  assert.equal(await reparar([], { ronda: 1, rutaMaster: 'm.mp4' }), 'm.mp4', 'sin tareas: mismo corte (sin reparación posible)');
});

test('rechazar el lote conservado tras un cambio de plato descarta el replan: un concepto con el mismo id no hereda planos del anterior', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(tl.entrada);
  await hastaEntrega(tl.productor);
  const nueva = await foto(tl.carpeta, 'espresso-martini-nueva', 'black');
  await tl.productor.decidir(REEL, { tipo: 'cambiar_plato', platoId: 'espresso-martini', cambios: { foto: nueva }, persona: 'Ana', via: 'web' });
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor); // confirma el inventario
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.etapas.direccion.llamadas.conceptos, 1, 'el lote se conserva');
  await tl.productor.decidir(REEL, {
    tipo: 'rechazar', parada: 'concepto', revision: vista.paradaPendiente!.huella, persona: 'Ana', via: 'web', motivo: 'Otra idea.',
  });
  assert.equal((await tl.almacen.leer(REEL)).produccion!.replan, undefined, 'el rechazo del concepto descarta el replan');
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(tl.etapas.direccion.llamadas.conceptos, 2);
  await aprobarPendiente(tl.productor); // mismo id de concepto («contraste») en el lote nuevo
  await hastaEntrega(tl.productor);
  const plan = (await tl.almacen.leer(REEL)).produccion!.plan!.plan as { planos: { prompts: { fotograma: string } }[] };
  assert.ok(plan.planos.every(p => /encargo 2/.test(p.prompts.fotograma)), 'plan entero del concepto nuevo, sin planos del anterior');
  // Lo que la generación descartó al regenerar el plan (también de los platos sin cambio) queda obsoleto en el
  // tablero, con motivo y evento; la entrega v2 no lo copia.
  const expediente = await tl.almacen.leer(REEL);
  const descartados = new Set([
    ...expediente.generacion!.descartados!.fotogramas.map(f => f.normalizado.sha256),
    ...expediente.generacion!.descartados!.videos.flatMap(v => (v.bruto ? [v.bruto.sha256] : [])),
  ]);
  const enTablero = expediente.comanda!.tablero.activos.filter(a => descartados.has(a.sha256));
  assert.ok(enTablero.some(a => a.procedencia.platoId === 'old-fashioned'), 'también de un plato sin cambio');
  assert.ok(enTablero.every(a => a.obsoleto), JSON.stringify(enTablero.map(a => [a.activoId, a.obsoleto])));
  assert.ok(enTablero.filter(a => a.procedencia.platoId !== 'espresso-martini').every(a => /descartado por un reinicio/.test(a.obsoleto!.motivo)));
  const invalidados = bitacora(tl.carpeta).filter(e => e.tipo === 'activo_invalidado' && /descart/.test(String(e.motivo))).map(e => e.activoId);
  assert.ok(enTablero.filter(a => a.procedencia.platoId === 'old-fashioned').every(a => invalidados.includes(a.activoId)));
  const { paquete } = await verificarPaqueteDeEntrega(expediente.comanda!.entrega!.ruta);
  assert.deepEqual(paquete.excluidos, []);
  assert.ok(!paquete.archivos.some(a => descartados.has(a.sha256)), 'nada descartado en el paquete');
  assert.deepEqual(paquete.archivos.filter(a => a.tipo === 'fotograma').length, 3);
});

test('cambiar el inventario de un plato que cita el concepto conservado: el lote ya no se sostiene y se proponen conceptos nuevos', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda({ ...tl.entrada, nota: `${tl.entrada.nota} También hay Negroni.` });
  await hastaEntrega(tl.productor);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_plato', platoId: 'espresso-martini', persona: 'Ana', via: 'web',
    cambios: { nombre: 'Negroni', elementos: [{ nombre: 'Negroni', estado: 'servido en copa', recuento: 1, origen: 'NOTA' }] },
  });
  const paradas = await hastaEntrega(tl.productor);
  assert.deepEqual(paradas, CON_INVENTARIO);
  assert.equal(tl.etapas.direccion.llamadas.conceptos, 2, 'el lote que citaba Espresso Martini se descarta y se propone otro');
  assert.ok(bitacora(tl.carpeta).some(e => e.tipo === 'lote_descartado' && /Espresso Martini/.test(String(e.motivo))));
  const plan = (await tl.almacen.leer(REEL)).produccion!.plan!.plan as { planos: { prompts: { fotograma: string } }[] };
  assert.ok(plan.planos.every(p => /encargo 2/.test(p.prompts.fotograma)), 'sin replan: concepto nuevo, plan nuevo');
});

test('un error del Director al planificar no deja la comanda atascada: bloqueo con motivo y petición en la cola', async t => {
  const tl = await taller(t, { fallarPlanificar: 1 });
  await tl.productor.crearComanda(tl.entrada);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  await tl.productor.avanzarComanda(REEL);
  await aprobarPendiente(tl.productor);
  let vista = await tl.productor.avanzarComanda(REEL); // no lanza
  assert.match(vista.bloqueo?.motivo ?? '', /Director simulado: fallo al planificar/);
  const peticion = vista.peticiones.find(p => p.id === vista.bloqueo?.peticionId);
  assert.equal(peticion?.estado, 'pendiente');
  assert.equal(peticion?.peticion.tipo, 'aclaracion');
  await tl.productor.decidir(REEL, { tipo: 'mensaje', persona: 'Ana', via: 'web', texto: 'Vuelve a intentarlo.' });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'parada_fotogramas');
  assert.equal(tl.etapas.direccion.llamadas.planificar, 2);
});

test('un máster con la pista AAC en silencio no llega a la parada 4: bloqueo con el motivo de sonoridad, antes de aprobar y sin paquete', async t => {
  const tl = await taller(t, { entrega: { sonoridad: { integradoLufs: null, picoDbtp: null } } });
  await tl.productor.crearComanda(tl.entrada);
  let vista = await tl.productor.avanzarComanda(REEL);
  for (let i = 0; i < 8 && vista.paradaPendiente; i++) {
    await aprobarPendiente(tl.productor);
    vista = await tl.productor.avanzarComanda(REEL);
  }
  assert.equal(vista.paso, 'parada_master');
  assert.equal(vista.paradaPendiente, undefined, 'la parada 4 no se ofrece a la firma');
  assert.match(vista.bloqueo?.motivo ?? '', /no pasa el control de entrega antes de aprobarlo: .*mudo/);
  assert.ok(vista.bloqueo?.control, 'SOCI-60: motivo estructurado del control');
  assert.ok(vista.bloqueo.control.criterios.every(c => c.criterio && c.estado && c.detalle));
  assert.ok(vista.bloqueo.motivo.includes(vista.bloqueo.control.detalle));
  assert.equal((await tl.almacen.leer(REEL)).comanda!.entrega, undefined);
  assert.ok(!existsSync(join(tl.carpeta, 'reels', REEL, 'entrega', 'v1')), 'sin paquete');
  assert.ok(bitacora(tl.carpeta).some(e => e.tipo === 'comanda_bloqueada' && /mudo/.test(String(e.motivo))));
  const mediciones = tl.etapas.entrega.llamadas;
  assert.equal((await tl.productor.avanzarComanda(REEL)).paso, 'parada_master');
  assert.equal(tl.etapas.entrega.llamadas, mediciones, 'sigue bloqueada sin volver a medir');
});

test('un máster fuera de duración no se ofrece a la aprobación: el control mide el archivo y bloquea antes de la parada 4', async t => {
  const tl = await taller(t, { entrega: { sonda: { duracionSegundos: 11.04 } } });
  await tl.productor.crearComanda(tl.entrada);
  let vista = await tl.productor.avanzarComanda(REEL);
  for (let i = 0; i < 8 && vista.paradaPendiente; i++) {
    await aprobarPendiente(tl.productor);
    vista = await tl.productor.avanzarComanda(REEL);
  }
  assert.equal(vista.paso, 'parada_master');
  assert.equal(vista.paradaPendiente, undefined);
  assert.match(vista.bloqueo?.motivo ?? '', /control de entrega antes de aprobarlo: .*duracion: FAIL \(medido 11\.04/);
  const control = vista.bloqueo?.control;
  assert.equal(control?.motivo, 'duracion');
  assert.match(control?.detalle ?? '', /^QC de entrega · duracion: FAIL \(medido 11\.04/);
  assert.deepEqual(control?.criterios.map(c => [c.criterio, c.estado]).filter(([c]) => c === 'duracion'), [['duracion', 'FAIL']]);
  assert.equal(control?.criterios.find(c => c.criterio === 'duracion')?.medido, 11.04);
  assert.ok(!existsSync(join(tl.carpeta, 'reels', REEL, 'entrega')), 'sin paquete');
});

test('una medición del máster que falla (UNVERIFIED) antes de aprobar no atasca la comanda: el siguiente avance la reintenta y ofrece la parada 4', async t => {
  const tl = await taller(t, { entrega: { fallarMediciones: 1 } });
  await tl.productor.crearComanda(tl.entrada);
  let vista = await tl.productor.avanzarComanda(REEL);
  for (let i = 0; i < 8 && vista.paradaPendiente; i++) {
    await aprobarPendiente(tl.productor);
    vista = await tl.productor.avanzarComanda(REEL);
  }
  assert.equal(vista.paso, 'parada_master');
  assert.match(vista.bloqueo?.motivo ?? '', /UNVERIFIED/);
  assert.equal(vista.bloqueo?.reintentable, true);
  assert.equal(vista.bloqueo?.control?.criterios[0]?.estado, 'UNVERIFIED');
  assert.equal(vista.paradaPendiente, undefined);
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.bloqueo, undefined);
  assert.equal(vista.paradaPendiente?.parada, 'master', 'ahora sí se ofrece a la firma');
  assert.ok(!existsSync(join(tl.carpeta, 'reels', REEL, 'entrega')), 'aún sin paquete');
  await aprobarPendiente(tl.productor);
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paso, 'entregado');
  assert.deepEqual(readdirSync(join(tl.carpeta, 'reels', REEL, 'entrega')), ['v1']);
});

test('SOCI-55: con medios de demostración y el plan de bandas en paralelo, el máster dura lo que durationFrames y el control pasa', async t => {
  const { crearMediosDeDemostracion } = await import('../src/adaptadores/simulado/reel/mediosDeDemostracion.js');
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const cache = await mkdtemp(join(tmpdir(), 'soci55-demo-'));
  t.after(() => rm(cache, { recursive: true, force: true }));
  const tl = await taller(t, { demostracion: crearMediosDeDemostracion(cache) });
  await tl.productor.crearComanda(tl.entrada);
  let vista = await tl.productor.avanzarComanda(REEL);
  for (let i = 0; i < 8 && vista.paradaPendiente && vista.paradaPendiente.parada !== 'master'; i++) {
    await aprobarPendiente(tl.productor);
    vista = await tl.productor.avanzarComanda(REEL);
  }
  assert.equal(vista.bloqueo, undefined, vista.bloqueo?.motivo);
  assert.equal(vista.paradaPendiente?.parada, 'master', 'el control pasa y la parada 4 se ofrece');
  const exp = await tl.almacen.leer(REEL);
  const montaje = exp.produccion!.montaje!;
  const manifiesto = PaqueteDeMontaje.parse(JSON.parse(readFileSync(resolve(tl.carpeta, 'reels', REEL, montaje.paquete.ruta), 'utf8'))).manifest;
  const solapadas = manifiesto.segments.some(sg => manifiesto.segments.some(o => o !== sg && o.timelineInFrame < sg.timelineOutFrame && o.timelineOutFrame > sg.timelineInFrame));
  assert.ok(solapadas, 'el plan estándar tiene bandas que corren en paralelo');
  const { stdout } = await promisify(execFile)('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', resolve(tl.carpeta, 'reels', REEL, exp.comanda!.master!.ruta)]);
  const esperado = manifiesto.format.durationFrames / manifiesto.format.fps;
  assert.ok(Math.abs(Number(stdout) - esperado) <= 0.1, `ffprobe ${stdout.trim()} s frente a ${esperado} s del plan`);
});

test('editar cámara de un plano conserva el análisis, el concepto y las otras tomas', async t => {
  const tl = await taller(t);
  const productor = tl.productor;
  await productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(productor);
  const inicial = await productor.vista(REEL);
  assert.ok(inicial.planEditable);
  const shotId = 'espresso-martini';
  const anterior = inicial.planEditable.planos.find(plano => plano.shotId === shotId)!;
  const decision = { tipo: 'editar_plano' as const, shotId, revision: inicial.planEditable.revision,
    cambios: { camera: { ...anterior.camera, size: 'plano detalle' } }, persona: 'Ana', via: 'terminal' as const };
  const editada = await productor.decidir(REEL, decision);
  assert.equal(editada.planEditable?.planos.find(plano => plano.shotId === shotId)?.camera.size, 'plano detalle');
  assert.equal(editada.paradas.concepto.huellaVigente, inicial.paradas.concepto.huellaVigente);
  assert.equal(editada.paradas.concepto.estado, 'aprobada');
  assert.equal(editada.paradas.fotogramas.aprobacion, undefined);
  assert.equal(tl.etapas.analisis.llamadas, 1);
  assert.deepEqual(tl.etapas.direccion.llamadas, { conceptos: 1, planificar: 1 });
  for (const plano of inicial.planEditable.planos.filter(plano => plano.shotId !== shotId)) {
    assert.deepEqual(editada.planEditable?.planos.find(p => p.shotId === plano.shotId), plano);
  }
  await assert.rejects(productor.decidir(REEL, decision), { codigo: 'REVISION_OBSOLETA' });
  await productor.avanzarComanda(REEL);
  assert.equal(tl.nano(), 4);
  assert.equal(tl.etapas.analisis.llamadas, 1);
});

// --- SOCI-53 · Happy Wan en el flujo del Productor (con dobles: ninguna llamada real) -----------------------------------

class HappyWanSimulado extends GeneradorVideoMagiSimulado {
  readonly perfil = { modelo: 'happy-wan' as const, resolucion: '720p' as const, duracionControlS: 3 };
  override async estimar(peticion: Parameters<GeneradorVideoMagiSimulado['estimar']>[0]) {
    await super.estimar(peticion);
    return Number((peticion.duracion * 0.1).toFixed(4));
  }
}

test('SOCI-53: con Happy Wan el control dura 3 s, las peticiones van a 720p con el modelo y se estima a 0,10 USD/s', async t => {
  const video = new HappyWanSimulado();
  const tl = await taller(t, {
    dobles: { foto: new GeneradorFotoReelSimulado({ costeUsd: COSTE_FOTO }), video, revisor: new RevisorVisualReelSimulado() },
    costeVideo: COSTE_HAPPY_WAN_720P,
  });
  await tl.productor.crearComanda(tl.entrada);
  await hastaAprobarParada3(tl.productor);
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.gasto.estimado?.tarifas.magiUsdPorSegundo, 0.1, 'la estimación de la parada 1 usa la tarifa de Happy Wan');
  assert.equal(vista.gasto.estimado?.higgsfieldControlUsd, 0.3, 'control de 3 s a 0,10 USD/s');
  const [control] = video.envios;
  assert.deepEqual([control!.peticion.modelo, control!.peticion.modo, control!.peticion.resolucion, control!.peticion.duracion],
    ['happy-wan', 'reference-to-video', '720p', 3]);
  await aprobarPendiente(tl.productor);
  vista = await tl.productor.avanzarComanda(REEL);
  assert.ok(video.envios.length > 1, 'la tanda se envía tras aprobar');
  for (const { peticion } of video.envios) {
    assert.equal(peticion.modelo, 'happy-wan');
    assert.equal(peticion.resolucion, '720p');
    assert.equal(peticion.modo, 'reference-to-video');
    assert.ok(peticion.duracion >= 2 && peticion.duracion <= 45);
  }
  const exp = await tl.almacen.leer(REEL);
  assert.ok(exp.generacion!.videos.every(v => v.modelo === 'alibaba/happy-wan/reference-to-video'));
  assert.equal(new Set(exp.generacion!.videos.map(v => v.clave)).size, exp.generacion!.videos.length, 'una clave por plano e intento');
});

// --- SOCI-53 · fase A garantizada: 1 plano de vídeo de 75 fotogramas a 25 fps, sin multitoma ----------------------------

const planoDe = (medio: 'video' | 'foto', targetFrames: number, fps = 25) => ({ contrato: { medio, duration: { targetFrames, fps } } });

test('SOCI-53 fase A: motivosDeFaseA acepta solo 1 plano de vídeo de 75 fotogramas a 25 fps sin multitoma', () => {
  assert.deepEqual(motivosDeFaseA([planoDe('video', 75), planoDe('foto', 225)], 1), [], '3 s de clip + fotos = 12 s');
  assert.match(motivosDeFaseA([planoDe('video', 75), planoDe('foto', 20)], 1).join(' '), /debe durar 12–15 s/);
  assert.match(motivosDeFaseA([planoDe('video', 75), planoDe('video', 75), planoDe('foto', 150)], 2).join(' '), /exactamente 1 plano de vídeo/);
  assert.match(motivosDeFaseA([planoDe('foto', 20)], 0).join(' '), /exactamente 1 plano de vídeo.*trae 0/);
  assert.match(motivosDeFaseA([planoDe('video', 100), planoDe('foto', 200)], 1).join(' '), /75 fotogramas a 25 fps y el plan trae 100 a 25/);
  assert.match(motivosDeFaseA([planoDe('video', 75, 30)], 1).join(' '), /75 fotogramas a 25 fps y el plan trae 75 a 30/);
  assert.match(motivosDeFaseA([planoDe('video', 75), planoDe('foto', 225)], 2).join(' '), /multitoma/);
});

test('SOCI-53 fase A: un plan con varios planos de vídeo o de otra duración se rechaza antes de generar nada', async t => {
  const video = new HappyWanSimulado();
  const tl = await taller(t, {
    dobles: { foto: new GeneradorFotoReelSimulado({ costeUsd: COSTE_FOTO }), video, revisor: new RevisorVisualReelSimulado() },
    costeVideo: COSTE_HAPPY_WAN_720P_FASE_A,
  });
  await tl.productor.crearComanda(tl.entrada);
  const error = await hastaAprobarParada3(tl.productor).then(() => tl.productor.avanzarComanda(REEL)).then(() => undefined, (e: Error) => e);
  const rechazo = error ?? await tl.productor.avanzarComanda(REEL).then(() => undefined, (e: Error) => e);
  assert.match(rechazo?.message ?? '', /fase A del piloto Happy Wan exige exactamente 1 plano de vídeo y el plan trae 3/);
  assert.match(rechazo?.message ?? '', /75 fotogramas a 25 fps y el plan trae 150 a 25/);
  assert.equal(video.envios.length, 0, 'ningún envío de vídeo antes de cumplir la fase A');
});

test('SOCI-57: con 1 plato y 2 rótulos, retirar el que no cabe deja la comanda en parada_master con el bloqueo de duración como único bloqueo', async t => {
  const tl = await taller(t, {}, ['old-fashioned']);
  const entrada = { ...tl.entrada, nota: 'Un cóctel de la carta: Old Fashioned.',
    mezcla: { rotulos: [{ rotuloId: 'r1', texto: 'Old Fashioned' }, { rotuloId: 'r2', texto: 'Old Fashioned' }], audio: null, efectos: [] } } as typeof tl.entrada;
  await tl.productor.crearComanda(entrada);
  let vista: any;
  const avanzar = async () => {
    for (let i = 0; i < 14; i++) {
      vista = await tl.productor.avanzarComanda(REEL);
      if (vista.paso === 'entregado' || vista.bloqueo || !vista.paradaPendiente || vista.paradaPendiente.parada === 'master') break;
      await aprobarPendiente(tl.productor);
    }
  };
  await avanzar();
  assert.ok(vista.bloqueo, 'r2 no cabe y el montaje se bloquea');
  assert.deepEqual((vista.bloqueo.rotulosSinAnclar ?? []).map((r: any) => r.rotuloId), ['r2']);
  await tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'r2' }, persona: 'Ana', via: 'web' });
  await avanzar();
  assert.equal(vista.paso, 'parada_master');
  assert.ok(vista.bloqueo, 'con 1 plato el máster de 6 s no pasa el control de entrega');
  assert.match(vista.bloqueo.motivo, /duracion/);
  assert.equal((vista.bloqueo.rotulosSinAnclar ?? []).length, 0, 'ya no queda ningún bloqueo de rótulos');
});

async function hastaMasterPendiente(productor: ProductorDeReel) {
  for (let i = 0; i < 12; i++) {
    const vista = await productor.avanzarComanda(REEL);
    if (vista.paradaPendiente?.parada === 'master') return vista.paradaPendiente.huella;
    await aprobarPendiente(productor);
  }
  assert.fail('no llegó a la parada del máster');
}

test('SOCI-68: tras cambiar la mezcla con el máster listo, la capa de rótulo conservada (v1) también se aprueba y la comanda llega a entregado', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(tl.entrada);
  await hastaMasterPendiente(tl.productor);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Clover Club' } }, persona: 'Ana', via: 'terminal',
  });
  const bloqueada = await tl.productor.avanzarComanda(REEL);
  assert.match(bloqueada.bloqueo?.motivo ?? '', /sin anclar/);
  await tl.productor.decidir(REEL, { tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'r2' }, persona: 'Ana', via: 'terminal' });
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.paradaPendiente?.parada, 'master', vista.bloqueo?.motivo);
  await aprobarPendiente(tl.productor);
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal(vista.bloqueo, undefined, vista.bloqueo?.motivo);
  assert.equal(vista.paso, 'entregado');
});

for (const historico of [false, true]) {
  test(`SOCI-68: el máster v2 no aprueba su único rótulo retirado (${historico ? 'expediente anterior' : 'retirada nueva'})`, async t => {
    const tl = await taller(t);
    const { almacen, productor } = tl;
    const activos = async () => (await almacen.leer(REEL)).comanda!.tablero.activos;
    await productor.crearComanda(tl.entrada);
    const revisionAnterior = await hastaMasterPendiente(productor);
    const original = (await activos()).find(a => a.activoId === 'rotulo:r1:v1')!;
    assert.equal(original.estado, 'recomendado');
    await productor.decidir(REEL, {
      tipo: 'cambiar_mezcla', cambio: { tipo: 'quitar_rotulo', rotuloId: 'r1' }, persona: 'Ana', via: 'web',
    });
    const retirada = (await activos()).find(a => a.activoId === original.activoId);
    const vista = await productor.avanzarComanda(REEL);
    assert.equal(vista.paradaPendiente?.parada, 'master', vista.bloqueo?.motivo);
    assert.equal(vista.master?.version, 2);
    assert.deepEqual(anclados(await paqueteVigente(almacen)), []);

    if (historico) {
      const expediente = await almacen.leer(REEL);
      const tablero = expediente.comanda!.tablero;
      tablero.activos = tablero.activos.map(a => a.activoId === original.activoId ? original : a);
      await almacen.guardar(expediente);
    }
    const reanudado = tl.reiniciado();
    const antes = await almacen.leer(REEL);
    await assert.rejects(reanudado.decidir(REEL, {
      tipo: 'aprobar', parada: 'master', revision: revisionAnterior, persona: 'Ana', via: 'web',
    }), { codigo: 'REVISION_OBSOLETA' });
    assert.deepEqual(await almacen.leer(REEL), antes);
    await aprobarPendiente(reanudado);
    const despues = await activos();
    const ajenos = (lista: typeof despues) => lista.filter(a => a.activoId !== original.activoId);
    assert.deepEqual(ajenos(despues), ajenos(antes.comanda!.tablero.activos));
    const rotulo = despues.find(a => a.activoId === original.activoId)!;
    assert.equal(rotulo.estado, original.estado);
    assert.equal(rotulo.aprobacion, undefined);
    assert.ok(rotulo.obsoleto);
    if (!historico) assert.deepEqual(retirada, rotulo, 'la retirada marca el activo antes de remontar');
    assert.equal((await reanudado.avanzarComanda(REEL)).paso, 'entregado');
  });
}

test('SOCI-68: el máster v2 aprueba las capas vigentes de v1 y v2', async t => {
  const { almacen, productor, entrada } = await taller(t);
  await productor.crearComanda(entrada);
  await hastaMasterPendiente(productor);
  const rotulo = { rotuloId: 'r2', texto: 'Clover Club' };
  await productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo }, persona: 'Ana', via: 'web',
  });
  const bloqueada = await productor.avanzarComanda(REEL);
  const plano = planoDelBloqueo(bloqueada, false);
  assert.ok(plano);
  await productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { ...rotulo, planoId: plano.planoId } }, persona: 'Ana', via: 'web',
  });
  const vista = await productor.avanzarComanda(REEL);
  assert.equal(vista.paradaPendiente?.parada, 'master', vista.bloqueo?.motivo);
  assert.equal(vista.master?.version, 2);
  assert.deepEqual(anclados(await paqueteVigente(almacen)).map(([id]) => id).sort(), ['rotulo-r1', 'rotulo-r2']);
  await aprobarPendiente(productor);
  const activos = (await almacen.leer(REEL)).comanda!.tablero.activos;
  assert.deepEqual(activos.filter(a => a.procedencia.tipo === 'rotulo' && !a.obsoleto)
    .map(a => [a.activoId, a.estado, a.aprobacion?.huella]).sort(), [
    ['rotulo:r1:v1', 'aprobado', vista.paradaPendiente!.huella],
    ['rotulo:r2:v2', 'aprobado', vista.paradaPendiente!.huella],
  ]);
  assert.equal((await productor.avanzarComanda(REEL)).paso, 'entregado');
});
