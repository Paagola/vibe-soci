/**
 * Fase 9 · tarea 7 · Paquete de entrega del reel y registro de gasto por proveedor, con dobles (sin FFmpeg ni red).
 * El expediente sale del Productor con las etapas simuladas hasta la parada 4 aprobada (sin avanzar a la entrega):
 * fotogramas, brutos, tablero, crítica y aprobaciones reales del flujo. Las puertas se prueban llamando a
 * `entregarReel` con dobles del `VerificadorDeMaster`.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as esperar } from 'node:timers/promises';
import sharp from 'sharp';
import type { z } from 'zod';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { crearEtapasSimuladas } from '../src/adaptadores/simulado/reel/etapasSimuladas.js';
import { crearProductorDeReel, type ProductorDeReel, type VistaDeComanda } from '../src/aplicacion/productor/comandaReel.js';
import { entregarReel, leerPaqueteDeEntrega, verificarPaqueteDeEntrega, type ResultadoDeEntrega } from '../src/aplicacion/reel/entregarReel.js';
import { identidadDeArchivo } from '../src/aplicacion/reel/prepararGeneracion.js';
import { leerConfig, RAIZ } from '../src/config.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import type { ComandaDeEntrada } from '../src/dominio/reel/comanda.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';
import { PaqueteDeEntrega, RegistroDeGastoReel, registroDeGastoReel } from '../src/dominio/reel/entrega.js';
import { ExpedienteDeReel } from '../src/dominio/reel/expediente.js';
import type { GeneracionDeReel } from '../src/dominio/reel/generacion.js';
import type { EtapaDeEntrega } from '../src/puertos/EtapasDelReel.js';
import { crearEstudio } from '../src/web/estudio.js';
import { crearApp } from '../src/web/servidor.js';
import { accionDeAvance, type VistaDeReelWeb } from '../web/src/lib/lienzoReel.js';

const REEL = 'reel-entrega';
const PLATOS = [
  { platoId: 'old-fashioned', nombre: 'Old Fashioned', color: 'orange' },
  { platoId: 'espresso-martini', nombre: 'Espresso Martini', color: 'brown' },
  { platoId: 'clover-club', nombre: 'Clover Club', color: 'pink' },
] as const;
const COSTE_FOTO = 0.13;
const CRITERIOS = ['dimensiones', 'fps', 'codec_video', 'pix_fmt', 'codec_audio', 'frecuencia_audio', 'faststart', 'duracion', 'duracion_plan', 'lufs', 'dbtp', 'tamano'];
const MAGI_USD = 0.32 + 3 * 6 * 0.08;

async function taller(t: TestContext, opciones: Partial<Parameters<typeof crearEtapasSimuladas>[0]> = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), 'fase9-entrega-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const etapas = crearEtapasSimuladas({ almacen, carpetaDatos: carpeta, costeFotoUsd: COSTE_FOTO, ...opciones });
  const productor = crearProductorDeReel({ almacen, etapas, carpetaDatos: carpeta, ahora: () => new Date('2026-11-30T10:00:00.000Z') });
  await mkdir(join(carpeta, 'fotos'), { recursive: true });
  const platos = [];
  for (const p of PLATOS) {
    const foto = join(carpeta, 'fotos', `${p.platoId}.png`);
    await sharp({ create: { width: 24, height: 40, channels: 3, background: p.color } }).png().toFile(foto);
    const elementos = [{ nombre: p.nombre, estado: 'servido en copa', recuento: 1, origen: 'NOTA' as const }];
    platos.push({ platoId: p.platoId, nombre: p.nombre, foto, inventario: { estado: 'PROPUESTO' as const, elementos, huella: huellaDelInventario(elementos) } });
  }
  const entrada: z.input<typeof ComandaDeEntrada> = {
    reelId: REEL, privacidad: 'sintetico', local: 'hara', marca: 'Hará',
    nota: 'Tres cócteles de la carta: Old Fashioned, Espresso Martini y Clover Club.',
    referencia: { ruta: 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4', duracionS: 12.1 },
    platos, mezcla: { rotulos: [{ rotuloId: 'r1', texto: 'Old Fashioned' }], audio: null, efectos: [] },
  };
  await productor.crearComanda(entrada);
  const carpetaReel = join(carpeta, 'reels', REEL);
  const llamadas = () => almacen.conExpediente(REEL, s => s.llamadasDeModelo());
  const entregar = async (etapa: EtapaDeEntrega = etapas.entrega, expediente?: ExpedienteDeReel, version?: number): Promise<ResultadoDeEntrega> =>
    entregarReel({ expediente: expediente ?? await almacen.leer(REEL), llamadasDeModelo: await llamadas(), carpetaReel, ...(version ? { version } : {}) },
      etapa, { ahora: () => new Date('2026-11-30T12:00:00.000Z') });
  return { carpeta, carpetaReel, almacen, etapas, productor, entregar };
}

/** Aprueba por la terminal la parada pendiente con la huella que se enseñó. */
async function aprobarPendiente(productor: ProductorDeReel): Promise<VistaDeComanda> {
  const { paradaPendiente: p, lecturaReferencia } = await productor.vista(REEL);
  assert.ok(p, 'sin parada pendiente');
  if ((p.contenido as { fase?: string }).fase === 'inventario') {
    return productor.decidir(REEL, { tipo: 'confirmar_inventario', revision: p.huella, persona: 'Ana', via: 'terminal' });
  }
  if ((p.contenido as { fase?: string }).fase === 'lectura') {
    return productor.decidir(REEL, { tipo: 'confirmar_lectura', revision: lecturaReferencia!.huella, conservarIds: [], persona: 'Ana', via: 'terminal' });
  }
  const conceptoId = p.parada === 'concepto' ? (p.contenido as { lote: { conceptos: { id: string }[] } }).lote.conceptos[1]!.id : undefined;
  return productor.decidir(REEL, { tipo: 'aprobar', parada: p.parada, revision: p.huella, persona: 'Ana', via: 'terminal', ...(conceptoId ? { conceptoId } : {}) });
}

/** Avanza y aprueba hasta dejar aprobada la parada 4, sin avanzar a la entrega. */
async function hastaAprobarMaster(productor: ProductorDeReel): Promise<void> {
  for (let i = 0; i < 8; i++) {
    const vista = await productor.avanzarComanda(REEL);
    assert.ok(vista.paradaPendiente, `se detuvo sin parada en ${vista.paso}: ${vista.bloqueo?.motivo ?? ''}`);
    const despues = await aprobarPendiente(productor);
    if (vista.paradaPendiente.parada === 'master') {
      assert.equal(despues.paso, 'entrega');
      return;
    }
  }
  assert.fail('no llegó a la parada 4');
}

const carpetasDeEntrega = async (carpetaReel: string) => readdir(join(carpetaReel, 'entrega')).catch(() => [] as string[]);

function bloqueado(r: ResultadoDeEntrega, patron: RegExp): void {
  assert.equal(r.estado, 'bloqueado', 'la entrega debía bloquearse');
  if (r.estado === 'bloqueado') assert.ok(r.motivos.some(m => patron.test(m)), `ningún motivo casa con ${patron}: ${r.motivos.join(' · ')}`);
}

test('el paquete de entrega copia y verifica cada archivo y su manifiesto lo enlaza al expediente', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  // Llamadas a modelos anotadas por el router en la bitácora (las etapas simuladas no llaman a ninguno).
  await tl.almacen.conExpediente(REEL, async s => {
    s.registrar({ tipo: 'llamada_modelo', taskId: 'direccion-1', reelId: REEL, agente: 'director', modelo: 'gemini-neon', intento: 1, estimadoUsd: 0.03, cargoUsd: 0.02 } as { tipo: string });
    s.registrar({ tipo: 'llamada_modelo', taskId: 'arbitraje-r1', reelId: REEL, agente: 'arbiter', modelo: 'gemini-argon', intento: 1, estimadoUsd: 0.05, cargoUsd: 0.05 } as { tipo: string });
  });
  const expediente = await tl.almacen.leer(REEL);
  const comanda = expediente.comanda!;

  const r = await tl.entregar();
  assert.equal(r.estado, 'entregado', r.estado === 'bloqueado' ? r.motivos.join(' · ') : '');
  if (r.estado !== 'entregado') return;
  assert.equal(r.version, 1);
  assert.equal(r.carpeta, join(tl.carpetaReel, 'entrega', 'v1'));
  const paquete = PaqueteDeEntrega.parse(JSON.parse(await readFile(join(r.carpeta, 'entrega.json'), 'utf8')));
  assert.deepEqual(paquete, r.paquete);
  assert.deepEqual(r.referencia, await identidadDeArchivo(join(r.carpeta, 'entrega.json')));

  // Enlace al expediente: máster, paquete de montaje, informe de críticos y la aprobación vigente de la parada 4.
  assert.equal(paquete.reelId, REEL);
  assert.equal(paquete.expediente.revisionHash, expediente.revisionHash);
  assert.deepEqual(paquete.expediente.master, { ruta: comanda.master!.ruta, sha256: comanda.master!.sha256 });
  assert.deepEqual(paquete.expediente.informeCriticos, { ruta: comanda.informeCriticos!.ruta, sha256: comanda.informeCriticos!.sha256 });
  assert.deepEqual(paquete.expediente.paqueteMontaje, expediente.produccion!.montaje!.paquete);
  const aprobacion = comanda.paradas.master.aprobacion!;
  assert.deepEqual(paquete.expediente.aprobacionMaster, { persona: aprobacion.persona, via: aprobacion.via, fecha: aprobacion.fecha, huella: aprobacion.huella });
  assert.deepEqual(paquete.editable, { estado: 'sin_editable', motivo: 'Montaje simulado: no hay proyecto editable.' });
  assert.equal(paquete.validacion.valido, true);
  assert.deepEqual([paquete.validacion.sonda.ancho, paquete.validacion.sonda.alto, paquete.validacion.sonda.fps], [1080, 1920, 25]);
  // QC de entrega (skill qc-de-entrega): cada criterio del perfil consta, medido, y pasa.
  assert.deepEqual(paquete.validacion.criterios.map(c => c.criterio), CRITERIOS);
  assert.ok(paquete.validacion.criterios.every(c => c.estado === 'pasa' && c.medido !== null), JSON.stringify(paquete.validacion.criterios));
  const duracion = paquete.validacion.criterios.find(c => c.criterio === 'duracion')!.medido as number;
  assert.ok(duracion >= 12 && duracion <= 15, `el máster simulado dura ${duracion} s`);

  // Cada archivo del manifiesto existe con su SHA-256; las copias coinciden con el original del expediente o del tablero.
  for (const a of paquete.archivos) {
    const { sha256 } = await identidadDeArchivo(join(r.carpeta, a.ruta));
    assert.equal(sha256, a.sha256, a.ruta);
    if (a.procedencia.modo === 'copia') assert.equal(a.procedencia.sha256Origen, a.sha256, `${a.ruta}: copia verificada`);
  }
  const deTipo = (tipo: string) => paquete.archivos.filter(a => a.tipo === tipo);
  assert.deepEqual(deTipo('master').map(a => [a.ruta, a.sha256]), [['master.mp4', comanda.master!.sha256]]);
  assert.deepEqual(deTipo('portada').map(a => [a.ruta, a.procedencia.modo]), [['portada.jpg', 'derivado']]);
  const aprobados = (tipo: string) => comanda.tablero.activos.filter(a => a.procedencia.tipo === tipo && a.estado === 'aprobado' && !a.obsoleto);
  assert.deepEqual(deTipo('fotograma').map(a => a.procedencia.modo === 'copia' && a.procedencia.activoId).sort(), aprobados('fotograma_nano').map(a => a.activoId).sort());
  assert.deepEqual(deTipo('bruto').map(a => a.procedencia.modo === 'copia' && a.procedencia.activoId).sort(), aprobados('bruto_magi').map(a => a.activoId).sort());
  assert.equal(deTipo('fotograma').length, 3);
  assert.equal(deTipo('bruto').length, 4, 'control y tanda');
  assert.ok(deTipo('fotograma').every(a => a.ruta.startsWith('fotogramas/')) && deTipo('bruto').every(a => a.ruta.startsWith('brutos/')));
  // Las capas de rótulo son las que compuso el montaje: copia verificada, con el SHA-256 registrado y el del tablero.
  const registro = expediente.montajes!.find(m => m.master.sha256 === comanda.master!.sha256)!;
  assert.equal(registro.capas?.length, 1);
  assert.deepEqual(deTipo('rotulo').map(a => [a.ruta.startsWith('rotulos/'), a.procedencia.modo, a.sha256]), [[true, 'copia', registro.capas![0]!.sha256]]);
  assert.equal(aprobados('rotulo')[0]!.sha256, registro.capas![0]!.sha256, 'el tablero registra el PNG compuesto');
  for (const tipo of ['timeline', 'prompts', 'efectos', 'criticos', 'gasto']) assert.equal(deTipo(tipo).length, 1, tipo);

  // Contenidos: timeline, prompts efectivos, efectos, críticos y gasto.
  const json = async (nombre: string) => JSON.parse(await readFile(join(r.carpeta, nombre), 'utf8')) as Record<string, unknown>;
  const montaje = JSON.parse(await readFile(expediente.produccion!.montaje!.paquete.ruta, 'utf8')) as { manifest: unknown; efectos: Record<string, unknown> };
  assert.deepEqual(await json('timeline.json'), montaje.manifest);
  assert.deepEqual(await json('efectos.json'), Object.values(montaje.efectos));
  const prompts = await json('prompts.json') as { nano: { planoId: string; prompt: string; archivo: string }[]; magi: { planoId: string; clase: string; prompt: string; archivo: string }[] };
  assert.equal(prompts.nano.length, 3);
  for (const n of prompts.nano) assert.equal(n.prompt, expediente.generacion!.fotogramas.find(f => f.planoId === n.planoId)!.prompt);
  assert.deepEqual(prompts.magi.map(m => m.clase).sort(), ['control', 'tanda', 'tanda', 'tanda']);
  for (const m of prompts.magi) assert.ok(m.prompt.length > 0 && deTipo('bruto').some(a => a.ruta === m.archivo), m.archivo);
  const criticos = await json('criticos.json') as {
    informes: { fidelidad: { reviewerRole: string }; editorial: { reviewerRole: string } }; desviacionesAceptadas: unknown[];
    validador: { critica: { valido: boolean }; entrega: { valido: boolean } };
  };
  assert.deepEqual([criticos.informes.fidelidad.reviewerRole, criticos.informes.editorial.reviewerRole], ['visual_fidelity', 'editorial_social']);
  assert.deepEqual(criticos.desviacionesAceptadas, comanda.desviacionesAceptadas);
  assert.deepEqual([criticos.validador.critica.valido, criticos.validador.entrega.valido], [true, true]);

  const gasto = RegistroDeGastoReel.parse(await json('gasto.json'));
  assert.deepEqual(gasto.gemini.modelos, [
    { agente: 'director', taskId: 'direccion-1', modelo: 'gemini-neon', usd: 0.02 },
    { agente: 'arbiter', taskId: 'arbitraje-r1', modelo: 'gemini-argon', usd: 0.05 },
  ]);
  assert.equal(gasto.gemini.imagenes.length, 3);
  assert.equal(gasto.gemini.totalUsd, Number((3 * COSTE_FOTO + 0.07).toFixed(4)));
  assert.equal(gasto.higgsfield.magi.length, 4);
  assert.equal(gasto.higgsfield.totalUsd, Number(MAGI_USD.toFixed(4)));
  assert.equal(gasto.totalUsd, Number((gasto.gemini.totalUsd + gasto.higgsfield.totalUsd).toFixed(4)));
  assert.deepEqual(paquete.gasto, { geminiUsd: gasto.gemini.totalUsd, higgsfieldUsd: gasto.higgsfield.totalUsd, totalUsd: gasto.totalUsd });
  const vista = await tl.productor.vista(REEL);
  // Las mismas fuentes que la vista del Productor (que anota el gasto en modelos al guardar la siguiente etapa).
  assert.deepEqual([gasto.gemini.totalUsd, gasto.higgsfield.totalUsd], [Number((vista.gasto.gemini.imagenesUsd + 0.07).toFixed(4)), vista.gasto.higgsfield.totalUsd]);

  // Lectura para la CLI y la web, y verificación de los archivos contra el manifiesto.
  assert.deepEqual(await leerPaqueteDeEntrega(join(r.carpeta, 'entrega.json')), paquete);
  assert.deepEqual((await verificarPaqueteDeEntrega(join(r.carpeta, 'entrega.json'))).incidencias, []);
  await writeFile(join(r.carpeta, 'gasto.json'), '{}\n');
  assert.match((await verificarPaqueteDeEntrega(join(r.carpeta, 'entrega.json'))).incidencias.join(' '), /gasto\.json/);
});

test('la carpeta de una versión de entrega nunca se sobrescribe', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const v1 = await tl.entregar();
  assert.equal(v1.estado, 'entregado');
  const antes = await readFile(join(tl.carpetaReel, 'entrega', 'v1', 'entrega.json'), 'utf8');
  await assert.rejects(tl.entregar(undefined, undefined, 1), /no se sobrescribe/);
  assert.equal(await readFile(join(tl.carpetaReel, 'entrega', 'v1', 'entrega.json'), 'utf8'), antes, 'v1 intacta');
  const v2 = await tl.entregar();
  assert.equal(v2.estado === 'entregado' && v2.version, 2, 'sin versión pedida, la siguiente libre');
});

test('puerta: con la parada 4 caducada no hay paquete', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r1', texto: 'Clover Club' } }, persona: 'Ana', via: 'terminal',
  });
  bloqueado(await tl.entregar(), /parada 4/);
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
});

test('puerta: un activo del timeline sin aprobar en el tablero impide la entrega', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const expediente = await tl.almacen.leer(REEL);
  const comanda = expediente.comanda!;
  const tanda = comanda.tablero.activos.find(a => a.activoId.startsWith('bruto:tanda:'))!;
  const activos = comanda.tablero.activos.map(a => {
    if (a.activoId !== tanda.activoId) return a;
    const { aprobacion: _aprobacion, ...resto } = a;
    return { ...resto, estado: 'recomendado' as const };
  });
  bloqueado(await tl.entregar(undefined, { ...expediente, comanda: { ...comanda, tablero: { activos } } }), new RegExp(`${tanda.activoId}.*no aprobado`));
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
});

test('puerta: un máster que no cumple el formato no se entrega', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const base = tl.etapas.entrega;
  const invalido: EtapaDeEntrega = {
    ...base,
    verificador: {
      sondear: async ruta => ({ ...(await base.verificador.sondear(ruta)), ancho: 720, alto: 1280, codecVideo: 'hevc' }),
      medirSonoridad: ruta => base.verificador.medirSonoridad(ruta),
    },
  };
  const r = await tl.entregar(invalido);
  bloqueado(r, /720x1280/);
  bloqueado(r, /hevc/);
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
});

test('puerta: un máster con pista AAC en silencio se bloquea por sonoridad (§12.1)', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const base = tl.etapas.entrega;
  const mudo: EtapaDeEntrega = {
    ...base, verificador: { sondear: ruta => base.verificador.sondear(ruta), medirSonoridad: async () => ({ integradoLufs: null, picoDbtp: null }) },
  };
  bloqueado(await tl.entregar(mudo), /lufs.*audio mudo/);
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
});

test('puerta: un original que ya no coincide con su SHA-256 del tablero no se copia', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const expediente = await tl.almacen.leer(REEL);
  const fotograma = expediente.comanda!.tablero.activos.find(a => a.procedencia.tipo === 'fotograma_nano')!;
  await writeFile(fotograma.ruta, 'manipulado');
  bloqueado(await tl.entregar(), new RegExp(`${fotograma.activoId}.*SHA-256`));
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
  assert.ok(!existsSync(join(tl.carpetaReel, 'entrega', 'v1')));
});

test('el registro de gasto separa Gemini e Higgsfield e informa lo descartado con su cargo', () => {
  const foto = (planoId: string, costeUsd: number) => ({ planoId, modelo: 'gemini-3-pro-image', costeUsd });
  const magi = (planoId: string, clase: 'control' | 'tanda', estado: string, gasto: object) => ({
    clave: (planoId + clase).padEnd(64, '0').replace(/[^a-f0-9]/g, 'a').slice(0, 64), planoId, clase, estado, gasto,
  });
  const generacion = {
    fotogramas: [foto('a', 0.13), foto('b', 0.13)],
    videos: [
      magi('a', 'control', 'verificado', { estimadoUsd: 0.32, debitadoUsd: 0.32 }),
      magi('a', 'tanda', 'verificado', { estimadoUsd: 0.48, debitadoUsd: 0.5, reembolsadoUsd: 0.1 }),
      magi('b', 'tanda', 'cotizado', { estimadoUsd: 0.48 }),
    ],
    descartados: { fotogramas: [foto('b', 0.13)], videos: [magi('b', 'tanda', 'verificado', { estimadoUsd: 0.48 })] },
  } as unknown as Pick<GeneracionDeReel, 'fotogramas' | 'videos' | 'descartados'>;
  const gasto = registroDeGastoReel(generacion, [
    { agente: 'director', taskId: 'plan-1', modelo: 'gemini-neon', usd: 0.02 }, { agente: 'visual_fidelity', modelo: 'gemini-hydrogen', usd: 0.01 },
  ]);
  assert.deepEqual(gasto.gemini.imagenes.map(i => [i.planoId, i.usd, i.descartado]), [['a', 0.13, false], ['b', 0.13, false], ['b', 0.13, true]]);
  assert.equal(gasto.gemini.totalUsd, 0.42);
  assert.deepEqual(gasto.higgsfield.magi.map(m => [m.planoId, m.clase, m.netoUsd, m.descartado]), [
    ['a', 'control', 0.32, false], ['a', 'tanda', 0.4, false], ['b', 'tanda', 0.48, true],
  ], 'lo solo cotizado no se cobra; lo descartado se informa');
  assert.deepEqual([gasto.higgsfield.magi[1]!.debitadoUsd, gasto.higgsfield.magi[1]!.reembolsadoUsd], [0.5, 0.1]);
  assert.equal(gasto.higgsfield.totalUsd, 1.2);
  assert.equal(gasto.totalUsd, 1.62);
  assert.deepEqual(registroDeGastoReel(undefined, []), {
    gemini: { imagenes: [], modelos: [], totalUsd: 0 }, higgsfield: { magi: [], totalUsd: 0 }, totalUsd: 0,
  });
});

/** Etapa simulada con la inspección del contenedor cambiada. */
function conInspeccion(base: EtapaDeEntrega, cambio: Partial<Awaited<ReturnType<EtapaDeEntrega['inspeccionar']>>> | Error): EtapaDeEntrega {
  return {
    ...base,
    inspeccionar: async ruta => {
      if (cambio instanceof Error) throw cambio;
      return { ...(await base.inspeccionar(ruta)), ...cambio };
    },
  };
}

test('QC de entrega: pix_fmt, 48 kHz, faststart, duración y tamaño fuera de perfil son FAIL y no hay paquete', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const base = tl.etapas.entrega;
  const casos: [EtapaDeEntrega, RegExp][] = [
    [conInspeccion(base, { pixFmt: 'yuv444p' }), /pix_fmt.*FAIL.*yuv444p/],
    [conInspeccion(base, { frecuenciaAudioHz: 44100 }), /frecuencia_audio.*FAIL.*44100/],
    [conInspeccion(base, { faststart: false }), /faststart.*FAIL/],
    [conInspeccion(base, { fpsReal: 50 }), /fps.*FAIL/],
    [conInspeccion(base, { bytes: 5 * 1024 ** 3 }), /tamano.*FAIL/],
    [{ ...base, verificador: { ...base.verificador, sondear: async ruta => ({ ...(await base.verificador.sondear(ruta)), duracionSegundos: 9 }) } }, /· duracion: FAIL \(medido 9;/],
  ];
  for (const [etapa, patron] of casos) {
    const r = await tl.entregar(etapa);
    bloqueado(r, patron);
    assert.equal(r.estado === 'bloqueado' && r.reintentable, false, `${patron}: un FAIL no se reintenta solo`);
  }
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
});

test('QC de entrega: una medición que no se pudo hacer es UNVERIFIED, sin paquete y reintentable', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const base = tl.etapas.entrega;
  for (const etapa of [
    conInspeccion(base, new Error('ffprobe devolvió una salida vacía')),
    { ...base, verificador: { ...base.verificador, sondear: async () => { throw new Error('ffprobe devolvió una salida vacía'); } } },
  ]) {
    const r = await tl.entregar(etapa);
    bloqueado(r, /UNVERIFIED.*ffprobe devolvió una salida vacía/);
    assert.equal(r.estado === 'bloqueado' && r.reintentable, true);
  }
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
  assert.equal((await tl.entregar()).estado, 'entregado', 'con la medición correcta, entrega');
});

test('un registro de montaje sin capas de rótulo no se entrega: la entrega no las vuelve a dibujar', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const expediente = await tl.almacen.leer(REEL);
  const montajes = expediente.montajes!.map(({ capas: _capas, ...m }) => m);
  bloqueado(await tl.entregar(undefined, { ...expediente, montajes }), /capas de rótulo/);
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
});

test('cobertura: un timeline que usa un bruto descartado por la generación no se entrega', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const expediente = await tl.almacen.leer(REEL);
  const gen = expediente.generacion!;
  const tanda = gen.videos.find(v => v.clase === 'tanda')!;
  const sinTanda = {
    ...expediente,
    generacion: { ...gen, videos: gen.videos.filter(v => v !== tanda), descartados: { fotogramas: [], videos: [tanda] } },
  };
  bloqueado(await tl.entregar(undefined, sinTanda), new RegExp(`timeline.*bruto:tanda:${tanda.planoId}`));
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
});

test('la entrega exige máster, informe y paquete del montaje aprobado aunque las copias anteriores conserven sus hashes', async t => {
  const tl = await taller(t);
  await hastaAprobarMaster(tl.productor);
  const v1 = await tl.almacen.leer(REEL);
  await tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r1', texto: 'Clover Club' } },
    persona: 'Ana', via: 'terminal',
  });
  assert.equal((await tl.productor.avanzarComanda(REEL)).paso, 'parada_master');
  await aprobarPendiente(tl.productor);
  const v2 = await tl.almacen.leer(REEL);
  const comanda = v2.comanda!;
  const produccion = v2.produccion!;
  assert.equal(comanda.versionMaster, 2);

  const casos = [
    { nombre: 'informe v1', cambio: { comanda: { ...comanda, informeCriticos: v1.comanda!.informeCriticos } }, motivo: /informe de críticos.*aprobación/ },
    { nombre: 'máster v1', cambio: { comanda: { ...comanda, master: v1.comanda!.master } }, motivo: /máster.*aprobación/ },
    { nombre: 'montaje v1', cambio: { produccion: { ...produccion, montaje: v1.produccion!.montaje } }, motivo: /montaje v1.*v2/ },
    {
      nombre: 'paquete v1 con versión de montaje v2',
      cambio: { produccion: { ...produccion, montaje: { ...produccion.montaje!, paquete: v1.produccion!.montaje!.paquete } } },
      motivo: /paquete de montaje.*registro.*v2/,
    },
  ];
  for (const { nombre, cambio, motivo } of casos) {
    await t.test(nombre, async () => {
      const expediente = ExpedienteDeReel.parse({ ...v2, ...cambio });
      const resultado = await tl.entregar(undefined, expediente);
      bloqueado(resultado, motivo);
      assert.equal(resultado.estado === 'bloqueado' && resultado.reintentable, false);
      assert.ok(!existsSync(join(tl.carpetaReel, 'entrega')));
    });
  }
  const resultado = await tl.entregar();
  assert.equal(resultado.estado, 'entregado');
  assert.equal(resultado.paquete.expediente.versionMaster, 2);
  const { incidencias } = await verificarPaqueteDeEntrega(resultado.referencia.ruta);
  assert.deepEqual(incidencias, []);
});

test('la entrega reanuda el bloqueo histórico del inserto documental aprobado y conserva sus bytes y procedencia', async t => {
  const tl = await taller(t, { enFoto: ['clover-club'] });
  const planificar = tl.etapas.direccion.planificar.bind(tl.etapas.direccion);
  tl.etapas.direccion.planificar = async (...args) => ({ ...await planificar(...args), montajeCompacto: true });
  const revisor = tl.etapas.dobles.revisor;
  const revisar = revisor.comprobarElementos.bind(revisor);
  revisor.comprobarElementos = async (fotos, lista) => {
    const respuesta = await revisar(fotos, lista);
    return fotos.generada.includes('/fotogramas/clover-club/')
      ? { ...respuesta, anadidos: ['Objeto añadido solo en este doble'] } : respuesta;
  };
  await hastaAprobarMaster(tl.productor);
  const exp = await tl.almacen.leer(REEL);
  const activos = exp.comanda!.tablero.activos;
  const documental = activos.find(a => a.procedencia.fuente === 'composicion-documental');
  assert.ok(documental);
  assert.equal(documental.procedencia.tipo, 'fuente_local');
  assert.equal(documental.estado, 'aprobado');
  const montaje = PaqueteDeMontaje.parse(JSON.parse(await readFile(exp.produccion!.montaje!.paquete.ruta, 'utf8')));
  const segmento = montaje.manifest.segments.find(s => s.sourceAssetId === documental.activoId);
  assert.ok(segmento);
  const gen = exp.generacion!;
  const inserto = gen.fotogramas.find(f => f.normalizado.sha256 === documental.sha256)!;
  const descartados = gen.descartados!;
  assert.ok(descartados.fotogramas.some(f => f.planoId === inserto.planoId));

  const historico = {
    parada: 'master' as const, fecha: '2026-11-30T10:00:00.000Z',
    motivo: `No se puede entregar: timeline: el segmento ${segmento.segmentId} usa ${documental.activoId}, que no se copia al paquete`,
  };
  const productor = crearProductorDeReel({ almacen: tl.almacen, etapas: tl.etapas, carpetaDatos: tl.carpeta });
  const estudio = crearEstudio(leerConfig({
    ESTUDIO_DATOS: join(tl.carpeta, 'real'), ESTUDIO_DATOS_SIMULADO: tl.carpeta, ESTUDIO_BIBLIOTECA: join(tl.carpeta, 'biblioteca'),
  }), { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') });
  estudio.reels = () => ({ productor, almacen: tl.almacen, carpetaDatos: tl.carpeta, simulado: true });
  const servidor = crearApp(estudio).listen(0, '127.0.0.1');
  t.after(() => {
    servidor.closeAllConnections();
    return new Promise<void>(res => servidor.close(() => res()));
  });
  await new Promise<void>(res => servidor.once('listening', res));
  const url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api/reels/${REEL}`;

  async function vistaWeb(): Promise<VistaDeReelWeb> {
    const r = await fetch(url);
    assert.equal(r.status, 200);
    return (await r.json() as { vista: VistaDeReelWeb }).vista;
  }

  async function instantanea(): Promise<VistaDeReelWeb> {
    const control = new AbortController();
    try {
      const r = await fetch(`${url}/eventos`, { signal: AbortSignal.any([control.signal, AbortSignal.timeout(5_000)]) });
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type') ?? '', /text\/event-stream/);
      const lector = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let texto = '';
      while (!texto.includes('\n\n')) {
        const { value, done } = await lector.read();
        assert.ok(!done, 'la conexión se cerró antes de la instantánea');
        texto += value;
      }
      const bloque = texto.slice(0, texto.indexOf('\n\n'));
      assert.ok(bloque.startsWith('data: '));
      return JSON.parse(bloque.slice('data: '.length)) as VistaDeReelWeb;
    } finally {
      control.abort();
    }
  }

  async function avanzarWeb(): Promise<VistaDeReelWeb> {
    const r = await fetch(`${url}/avanzar`, { method: 'POST' });
    assert.equal(r.status, 202);
    await r.json();
    for (let i = 0; i < 250; i++) {
      const v = await vistaWeb();
      if (!v.trabajo.avanzando) {
        assert.equal(v.trabajo.error, undefined);
        return v;
      }
      await esperar(20);
    }
    return assert.fail('el avance web no terminó');
  }

  async function reabrir(expediente: ExpedienteDeReel, bloqueo = historico) {
    await tl.almacen.conExpediente(REEL, s => s.guardar({
      ...expediente, produccion: { ...expediente.produccion!, bloqueo },
    }));
  }

  await t.test('si el inserto está descartado, impide la entrega', async () => {
    const sinInserto = {
      ...exp,
      generacion: {
        ...gen, fotogramas: gen.fotogramas.filter(f => f !== inserto),
        descartados: { ...descartados, fotogramas: [...descartados.fotogramas, inserto] },
      },
    };
    bloqueado(await tl.entregar(undefined, sinInserto), new RegExp(`timeline.*${documental.activoId}.*descartado`));
    await reabrir(sinInserto);
    assert.equal(accionDeAvance(await vistaWeb()), undefined);
    const vista = await productor.avanzarComanda(REEL);
    assert.ok(vista.bloqueo);
    assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
  });

  await t.test('si el inserto perdió su integridad, la entrega guarda el bloqueo actual y no vuelve a medir', async () => {
    const original = await readFile(documental.ruta);
    await writeFile(documental.ruta, 'original alterado');
    try {
      await reabrir(exp);
      const vista = await productor.avanzarComanda(REEL);
      assert.match(vista.bloqueo?.motivo ?? '', /el original no coincide con su SHA-256 del tablero/);
      assert.equal(accionDeAvance(await vistaWeb()), undefined);
      assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
      const mediciones = tl.etapas.entrega.llamadas;
      assert.deepEqual((await productor.avanzarComanda(REEL)).bloqueo, vista.bloqueo);
      assert.equal(tl.etapas.entrega.llamadas, mediciones);
    } finally {
      await writeFile(documental.ruta, original);
    }
  });

  await t.test('un motivo adicional o un segmento distinto conservan el bloqueo sin medir', async () => {
    const otros = [
      `${historico.motivo} · QC de entrega · lufs: FAIL`,
      historico.motivo.replace(`segmento ${segmento.segmentId} usa`, 'segmento otro-segmento usa'),
    ];
    const mediciones = tl.etapas.entrega.llamadas;
    for (const motivo of otros) {
      const bloqueo = { ...historico, motivo };
      await reabrir(exp, bloqueo);
      assert.equal(accionDeAvance(await vistaWeb()), undefined);
      assert.deepEqual((await productor.avanzarComanda(REEL)).bloqueo, bloqueo);
      assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
      assert.equal(tl.etapas.entrega.llamadas, mediciones);
    }
  });

  await t.test('una aprobación de máster caducada mantiene el bloqueo y el gasto sin medir', async () => {
    const produccion = exp.produccion!;
    await reabrir({ ...exp, produccion: { ...produccion, insumos: { ...produccion.insumos, shaMaster: 'f'.repeat(64) } } });
    const previa = await productor.vista(REEL);
    assert.equal(accionDeAvance(await vistaWeb()), undefined);
    const mediciones = tl.etapas.entrega.llamadas;
    const vista = await productor.avanzarComanda(REEL);
    assert.equal(vista.paradas.master.estado, 'caducada');
    assert.deepEqual(vista.bloqueo, historico);
    assert.deepEqual(vista.gasto, previa.gasto);
    assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), []);
    assert.equal(tl.etapas.entrega.llamadas, mediciones);
  });

  await t.test('si queda un cambio pendiente, el GET no ofrece reintentar', async () => {
    const cambiosPendientes = [{
      platoId: 'old-fashioned', cambios: { nombre: 'Otro nombre' }, persona: 'Ana', via: 'web' as const, fecha: historico.fecha,
    }];
    await reabrir({ ...exp, produccion: { ...exp.produccion!, cambiosPendientes } });
    const v = await vistaWeb();
    assert.equal(v.paso, 'entrega');
    assert.deepEqual(v.bloqueo, historico);
    assert.equal(accionDeAvance(v), undefined);
  });

  await reabrir(exp);
  const rutaExpediente = join(tl.carpetaReel, 'expediente.json');
  const estadoAntes = await readFile(rutaExpediente, 'utf8');
  const identidadAntes = await stat(rutaExpediente);
  const rutaBitacora = join(tl.carpetaReel, 'bitacora.jsonl');
  const bitacoraAntes = await readFile(rutaBitacora, 'utf8');
  const antes = await vistaWeb();
  const inicial = await instantanea();
  const reconexion = await instantanea();
  for (const v of [antes, inicial, reconexion]) {
    assert.equal(v.paso, 'entrega');
    assert.equal(v.paradaPendiente, undefined);
    assert.equal(accionDeAvance(v), 'Reintentar');
    assert.deepEqual(v.bloqueo, { ...historico, reintentable: true });
  }
  assert.equal(await readFile(rutaExpediente, 'utf8'), estadoAntes);
  const identidadDespues = await stat(rutaExpediente);
  assert.equal(identidadDespues.mtimeMs, identidadAntes.mtimeMs);
  assert.equal(identidadDespues.ino, identidadAntes.ino);
  assert.equal(await readFile(rutaBitacora, 'utf8'), bitacoraAntes);
  const vista = await avanzarWeb();
  assert.equal(vista.paso, 'entregado', vista.bloqueo?.motivo);
  assert.equal(vista.bloqueo, undefined);
  assert.deepEqual(vista.paradas, antes.paradas);
  assert.deepEqual(vista.gasto, antes.gasto);
  const persistido = await tl.almacen.leer(REEL);
  assert.equal(persistido.produccion!.bloqueo, undefined);
  assert.deepEqual(persistido.generacion, gen);
  const entrega = persistido.comanda!.entrega!;
  assert.equal((await avanzarWeb()).paso, 'entregado');
  assert.deepEqual(await carpetasDeEntrega(tl.carpetaReel), ['v1']);
  const eventosNuevos = (await readFile(rutaBitacora, 'utf8')).slice(bitacoraAntes.length).trim().split('\n').map(l => JSON.parse(l));
  assert.deepEqual(eventosNuevos.map(e => e.tipo), ['entrega']);
  assert.equal(eventosNuevos[0].sha256, entrega.sha256);
  const { paquete, incidencias } = await verificarPaqueteDeEntrega(entrega.ruta);
  assert.deepEqual(incidencias, []);
  const archivo = paquete.archivos.find(a => a.sha256 === documental.sha256);
  assert.ok(archivo);
  const bytes = await readFile(documental.ruta);
  assert.equal(archivo.tipo, 'fotograma');
  assert.equal(archivo.bytes, bytes.length);
  assert.deepEqual(await readFile(join(tl.carpetaReel, 'entrega', 'v1', archivo.ruta)), bytes);
  assert.deepEqual(archivo.procedencia, {
    modo: 'copia', origen: documental.ruta, sha256Origen: documental.sha256, activoId: documental.activoId,
    platoId: documental.procedencia.platoId, planoId: documental.procedencia.planoId,
  });
  const noCopiados = [
    ...activos.filter(a => a.procedencia.tipo === 'fuente_local' && a !== documental).map(a => a.sha256),
    ...descartados.fotogramas.map(a => a.normalizado.sha256),
  ];
  assert.ok(!paquete.archivos.some(a => noCopiados.includes(a.sha256)));
  const prompts = JSON.parse(await readFile(join(tl.carpetaReel, 'entrega', 'v1', 'prompts.json'), 'utf8'));
  assert.ok(!prompts.nano.some((a: { activoId: string }) => a.activoId === documental.activoId));
});
