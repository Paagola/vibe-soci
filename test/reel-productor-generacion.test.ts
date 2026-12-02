import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { ColaMagiFicheros } from '../src/adaptadores/ficheros/ColaMagiFicheros.js';
import {
  ProductorGeneracionReel, type EntradaGeneracionReel, type OpcionesProductorGeneracion,
} from '../src/aplicacion/reel/productorGeneracion.js';
import { GeneradorFotoReelSimulado } from '../src/adaptadores/simulado/reel/GeneradorFotoReelSimulado.js';
import { analizadorBrutoSimulado, GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import { RevisorVisualReelSimulado } from '../src/adaptadores/simulado/reel/RevisorVisualReelSimulado.js';
import { gastoDeGeneracion } from '../src/dominio/reel/generacion.js';
import type { GeneradorVideo } from '../src/puertos/GeneradorVideo.js';
import { construirPaquete, estimadoTandaPendiente } from '../src/aplicacion/productor/piezasDeComandaReel.js';
import { recortarMultitoma } from '../src/dominio/reel/multitoma.js';

const revisionHash = 'a'.repeat(64);

async function taller(t: TestContext, opciones: { perderEnvio?: boolean; fallar?: boolean; esperar?: boolean; perderConsulta?: boolean; costeFoto?: number } = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), 'fase6-productor-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const real = join(carpeta, 'real.png');
  await sharp({ create: { width: 16, height: 28, channels: 3, background: 'red' } }).png().toFile(real);
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  let reelActual = 'reel-a';
  const video = new GeneradorVideoMagiSimulado({
    cuentaId: 'cuenta-taller',
    perderEnvio: opciones.perderEnvio, perderConsulta: opciones.perderConsulta, esperar: opciones.esperar,
    ...(opciones.fallar ? { fallar: '2' } : {}),
    async alConsultar(trabajo) {
      const expediente = await almacen.leer(reelActual);
      assert.ok(expediente.generacion?.videos.some(j => j.trabajo?.requestId === trabajo.requestId), 'ID persistido antes de GET');
    },
  });
  const foto = new GeneradorFotoReelSimulado({ costeUsd: opciones.costeFoto ?? 0 });
  const revisor = new RevisorVisualReelSimulado();
  const crearProductor = (proveedor: GeneradorVideo = video, extra: Partial<OpcionesProductorGeneracion> = {}) => new ProductorGeneracionReel({
    almacen, video: proveedor, colaMagi: new ColaMagiFicheros(carpeta), carpetaDatos: carpeta, facturacionGemini: true,
    foto, revisor, analizarBruto: analizadorBrutoSimulado(), ...extra,
  });
  /** Cargos Magi (envíos) y fotogramas Nano pedidos hasta ahora. */
  const cargos = () => video.llamadas.enviar;
  const fotos = () => foto.llamadas.generar;

  async function alta(reelId: string, privacidad: 'sintetico' | 'real_cliente' = 'sintetico'): Promise<EntradaGeneracionReel> {
    await almacen.guardar({ reelId, revisionHash, privacidad, contenido: {} });
    const planos = ['p1', 'p2'].map(shotId => ({
      tramoId: shotId, bandaId: 'vertical', inicioFrame: 0, elementos: ['Copa'], rotulosAlPaso: [],
      pautaDeLuz: { modo: 'ESTUDIO' as const, lectura: 'luz', pauta: 'pauta' },
      prompts: { fotograma: 'Genera la copa', movimiento: 'Keep the cup.' },
      contrato: {
        shotId, storyFunction: 'Mostrar copa', duration: { targetFrames: 150, fps: 25 }, sourceAssets: ['real'],
        subjectIdentity: 'copa', initialState: 'Copa en la mesa', action: 'La mano sostiene la copa', finalState: 'Copa en la mesa',
        camera: { size: 'Primer plano', angle: 'Frontal', movement: 'Fija' }, lighting: { source: 'Ventana', mustPreserve: true },
        continuity: [], textSafeArea: 'Arriba', exclusions: [], acceptanceCriteria: ['Conserva la copa'], medio: 'video' as const,
        movimientoSujeto: { direccion: 'sin_desplazamiento' as const, contacto: 'La mano toca la copa', salidaCompleta: false, prohibiciones: [] },
        magiEnIngles: {
          sujeto: 'The cup', estadoInicial: 'The cup rests on the table', gestoUnico: 'The hand holds the cup',
          agarreMano: 'The hand grips the cup by its handle', estadoFinal: 'The cup remains on the table',
          camara: 'Static front view', continuidad: [], prohibiciones: [],
        },
        capas: { fondo: 'fondo', texto: [], sujeto: null },
      },
    }));
    return {
      plan: { reelId, revisionHash, conceptoId: 'c1', planos, rotulos: [], desviaciones: [], riesgo: { shotId: 'p1', motivo: 'Manos', duracionSegundos: 4 } },
      bandas: [{ id: 'vertical', ancho: 1080, alto: 1920 }],
      activos: { real: { ruta: real, etiqueta: 'Copa real' } },
      inventario: [{ nombre: 'Copa', estado: 'intacta', recuento: 1 }],
      planos: planos.map(({ contrato }) => ({
        planoId: contrato.shotId, referenciaReal: 'real',
        magi: { modo: 'image-to-video', duracion: 6, audio: false },
      })),
    };
  }

  return {
    almacen, crearProductor, video, foto, revisor, alta, cargos, fotos, trabajos: video.trabajos, peticionesFoto: foto.peticiones, carpeta,
    usarReel: (reelId: string) => { reelActual = reelId; },
  };
}

async function aprobar(productor: ProductorGeneracionReel, entrada: EntradaGeneracionReel, parada: string) {
  const estado = await productor.avanzar(entrada);
  assert.equal(estado.solicitud?.parada, parada);
  const huella = estado.solicitud!.huella;
  await assert.rejects(productor.aprobar(entrada.plan.reelId, 'b'.repeat(64), 'productora', 'terminal'), /La comanda ha cambiado/);
  await productor.aprobar(entrada.plan.reelId, huella, 'productora', 'terminal');
}

/** Cambio de plato del plano p2: otra foto real (otro archivo y SHA-256). El plano p1 no cambia. */
async function cambiarFotoDeP2(taller6: Awaited<ReturnType<typeof taller>>, entrada: EntradaGeneracionReel): Promise<EntradaGeneracionReel> {
  const ruta = join(taller6.carpeta, 'real-p2.png');
  await sharp({ create: { width: 16, height: 28, channels: 3, background: 'blue' } }).png().toFile(ruta);
  return {
    ...entrada,
    activos: { ...entrada.activos, realP2: { ruta, etiqueta: 'Copa real nueva' } },
    planos: entrada.planos.map(p => p.planoId === 'p2' ? { ...p, referenciaReal: 'realP2' } : p),
  };
}

test('Productor reanuda envío y consulta tras pérdidas sin duplicar el cargo ni saltar aprobaciones', async t => {
  const taller6 = await taller(t, { perderEnvio: true, perderConsulta: true });
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  await aprobar(productor, entrada, 'fotogramas');
  assert.deepEqual([taller6.fotos(), taller6.cargos()], [2, 0]);
  const primerIntocable = await productor.avanzar(entrada);
  assert.equal(primerIntocable.videos[0]?.trabajo?.requestId, '1');
  const reanudado = taller6.crearProductor();
  await aprobar(reanudado, entrada, 'control');
  assert.equal(taller6.trabajos.size, 1);
  await aprobar(reanudado, entrada, 'tanda');
  assert.equal(taller6.trabajos.size, 1);
  const final = await reanudado.avanzar(entrada);
  assert.equal(final.estado, 'completo');
  assert.equal(final.videos.length, 3);
  assert.equal(taller6.cargos(), 3);
  assert.equal((await reanudado.brutosParaMontaje('reel-a')).length, 2);
  assert.ok(taller6.video.envios.every(e => e.peticion.aspecto === '9:16' && e.peticion.audio === false));
});

test('multitoma: un control de 4 s se reutiliza con tres ventanas de montaje medidas a 25 fps', async t => {
  const estudio = await taller(t);
  const entrada = await estudio.alta('reel-a');
  const [base] = entrada.plan.planos;
  assert.ok(base);
  const ids = ['agarre', 'detalle', 'frente'];
  entrada.plan.planos = ids.map((shotId, i) => ({
    ...base, tramoId: shotId, inicioFrame: 25 * i, grupoMagi: 'un-gesto',
    contrato: { ...base.contrato, shotId, duration: { targetFrames: 25, fps: 25 } },
  }));
  entrada.plan.riesgo.shotId = 'detalle';
  entrada.planos = ids.map(planoId => ({ ...entrada.planos[0]!, planoId }));
  assert.equal(estimadoTandaPendiente(entrada.plan, []), 0.32);

  const bruto = join(estudio.carpeta, 'multitoma.mp4');
  await promisify(execFile)('ffmpeg', ['-nostdin', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=0x203040:s=64x96:r=25:d=1.2',
    '-f', 'lavfi', '-i', 'color=0xc0e0e0:s=64x96:r=25:d=1.44',
    '-f', 'lavfi', '-i', 'color=0x182028:s=64x96:r=25:d=1.36',
    '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0', '-c:v', 'libx264', '-threads', '1', bruto]);
  const proveedor = new GeneradorVideoMagiSimulado({ bruto: () => readFile(bruto) });
  class RevisorConEncuadre extends RevisorVisualReelSimulado {
    override async compararToma() {
      return { ...(await super.compararToma()), mismoLado: true, mismaDistancia: true, mismoPuntoDeVista: true };
    }
  }
  const productor = estudio.crearProductor(proveedor, { revisor: new RevisorConEncuadre() });
  for (const parada of ['fotogramas', 'control', 'tanda']) await aprobar(productor, entrada, parada);
  const final = await productor.avanzar(entrada);
  assert.equal(final.estado, 'completo');
  assert.equal(final.videos.length, 1);
  assert.equal(gastoDeGeneracion(final).higgsfieldUsd, 0.32);
  assert.equal(estimadoTandaPendiente(entrada.plan, final.videos), 0);
  assert.equal(proveedor.envios.length, 1);
  const { peticion } = proveedor.envios[0]!;
  assert.equal(peticion.modo, 'reference-to-video');
  assert.equal(peticion.duracion, 4);
  assert.deepEqual(peticion.fotogramas.map(f => f.etiqueta), ids);
  assert.match(peticion.prompt, /SHOT 3.*Image 3/);
  const [montaje] = await productor.brutosParaMontaje('reel-a');
  assert.ok(montaje);
  assert.deepEqual(montaje.recortes?.map(({ desde, hasta }) => [desde, hasta]), [[2, 27], [35, 60], [70, 95]]);
  const { paquete } = construirPaquete({
    plan: entrada.plan, version: 1,
    comanda: { entrada: { reelId: entrada.plan.reelId, local: 'Local de prueba' }, mezcla: { audio: null, rotulos: [], efectos: [] } },
    analisis: { bandas: [] },
    activos: montaje.recortes!.map(recorte => ({ planoId: recorte.planoId, activoId: 'bruto-compartido',
      ruta: montaje.bruto.ruta, sha256: montaje.bruto.sha256, origen: 'magi', recorte })),
  });
  assert.equal(Object.keys(paquete.activos).length, 1);
  assert.deepEqual(paquete.manifest.segments.map(s => [s.sourceInFrame, s.sourceOutFrame]), [[2, 27], [35, 60], [70, 95]]);
});

test('multitoma: exige todos los cortes y descarta intervalos sin margen de montaje', () => {
  const tomas = ['agarre', 'detalle', 'frente'].map(planoId => ({ planoId, frames: 25 }));
  assert.throws(() => recortarMultitoma(tomas, [31], 100), /se esperaban 3/);
  assert.throws(() => recortarMultitoma(tomas, [8, 39, 72], 100), /se esperaban 3/);
  assert.throws(() => recortarMultitoma(tomas, [31, 57], 100), /detalle.*necesita 25 útiles más margen/);
});

test('un fallo remoto registra importes separados y bloquea el resto de la tanda y el montaje', async t => {
  const taller6 = await taller(t, { fallar: true });
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  for (const parada of ['fotogramas', 'control', 'tanda']) await aprobar(productor, entrada, parada);
  const final = await productor.avanzar(entrada);
  assert.equal(final.estado, 'bloqueado');
  assert.equal(final.videos[1]?.estado, 'fallido');
  assert.deepEqual(final.videos[1]?.gasto, { estimadoUsd: 0.48, debitadoUsd: 0.48, reembolsadoUsd: 0.48 });
  await productor.avanzar(entrada);
  assert.equal(taller6.trabajos.size, 2);
  await assert.rejects(productor.brutosParaMontaje('reel-a'), /montaje/);
});

test('una cuenta solo tiene un Magi activo entre reels y productores independientes', async t => {
  const taller6 = await taller(t, { esperar: true });
  const entradaA = await taller6.alta('reel-a');
  const entradaB = await taller6.alta('reel-b');
  const primero = taller6.crearProductor();
  const segundo = taller6.crearProductor();
  await aprobar(primero, entradaA, 'fotogramas');
  await aprobar(segundo, entradaB, 'fotogramas');
  await primero.avanzar(entradaA);
  taller6.usarReel('reel-b');
  await segundo.avanzar(entradaB);
  assert.equal(taller6.trabajos.size, 1);
  assert.equal((await taller6.almacen.leer('reel-b')).generacion?.videos[0]?.estado, 'cotizado');
});

test('con datos reales de cliente y sin GEMINI_FACTURACION=si no se genera ninguna imagen', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a', 'real_cliente');
  const estado = await taller6.crearProductor(taller6.video, { facturacionGemini: false }).avanzar(entrada);
  assert.equal(estado.estado, 'bloqueado');
  assert.match(estado.motivo ?? '', /GEMINI_FACTURACION=si/);
  assert.deepEqual([taller6.fotos(), taller6.cargos()], [0, 0]);
  // Con facturación activada, el mismo expediente real sí genera (tras desbloquearlo con un expediente nuevo).
  const otra = await taller6.alta('reel-b', 'real_cliente');
  const conFacturacion = await taller6.crearProductor().avanzar(otra);
  assert.equal(conFacturacion.solicitud?.parada, 'fotogramas');
});

test('cada fotograma guarda original y normalizado 1080 × 1920 con SHA-256, referencias con papel, 9:16 y 2K', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a');
  const estado = await taller6.crearProductor().avanzar(entrada);
  assert.equal(estado.fotogramas.length, 2);
  for (const fotograma of estado.fotogramas) {
    assert.match(fotograma.original.sha256, /^[a-f0-9]{64}$/);
    assert.notEqual(fotograma.original.sha256, fotograma.normalizado.sha256);
    const meta = await sharp(fotograma.normalizado.ruta).metadata();
    assert.deepEqual([meta.width, meta.height], [1080, 1920]);
    assert.equal((await sharp(fotograma.original.ruta).metadata()).width, 16, 'el original se conserva tal cual');
    assert.equal(fotograma.revision.final, 'PASA');
  }
  assert.deepEqual(taller6.peticionesFoto.map(p => [p.aspectRatio, p.tamano, p.reel?.planoId, p.referencias.map(r => r.papel)]),
    [['9:16', '2K', 'p1', ['foto_real']], ['9:16', '2K', 'p2', ['foto_real']]]);
  assert.equal(estado.solicitud?.peticion.tipo, 'revision_creativa');
  assert.match(estado.solicitud?.peticion.objetivo ?? '', /control Magi de 4 s de p1, cotizado en 0.32 USD/);
});

test('sin recuperación por clave, un envío perdido pide conciliación y no se reenvía', async t => {
  const taller6 = await taller(t, { perderEnvio: true });
  const v = taller6.video;
  const sinRecuperar: GeneradorVideo = {
    cuentaId: v.cuentaId, estimar: p => v.estimar(p), enviar: (p, clave) => v.enviar(p, clave), consultar: tr => v.consultar(tr), descargar: u => v.descargar(u),
  };
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor(sinRecuperar);
  await aprobar(productor, entrada, 'fotogramas');
  const perdido = await productor.avanzar(entrada);
  assert.equal(perdido.solicitud?.parada, 'conciliacion');
  assert.equal(perdido.solicitud?.peticion.tipo, 'aclaracion');
  assert.equal(perdido.videos[0]?.estado, 'enviando');
  await productor.avanzar(entrada);
  await taller6.crearProductor(sinRecuperar).avanzar(entrada);
  assert.equal(taller6.cargos(), 1, 'ningún reenvío a ciegas');
  await assert.rejects(productor.aprobar('reel-a', perdido.solicitud!.huella, 'productora', 'terminal'), /vigente/);
  const trabajo = [...taller6.trabajos.values()][0]!;
  await productor.conciliar('reel-a', perdido.solicitud!.huella, { trabajo }, 'productora');
  const control = await productor.avanzar(entrada);
  assert.equal(control.solicitud?.parada, 'control');
  assert.equal(taller6.cargos(), 1);
  assert.deepEqual(control.videos[0]?.gasto, { estimadoUsd: 0.32, debitadoUsd: 0.32 });
});

test('un bruto que no sale por el lado declarado queda rechazado y bloquea la tanda y el montaje', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor(taller6.video, {
    analizarBruto: async () => ({ direccion: { aprobada: false, motivo: 'gira sobre sí mismo' }, fotogramas: { inicio: '', contacto: '', salida: '' } }),
  });
  await aprobar(productor, entrada, 'fotogramas');
  const estado = await productor.avanzar(entrada);
  assert.equal(estado.estado, 'bloqueado');
  assert.equal(estado.videos[0]?.estado, 'rechazado');
  assert.match(estado.videos[0]?.motivo ?? '', /gira sobre sí mismo/);
  assert.equal(estado.solicitud, undefined, 'no se pide aprobar un control rechazado');
  await assert.rejects(productor.brutosParaMontaje('reel-a'), /montaje/);
  // El turno de la cuenta queda libre para otro reel.
  const otra = await taller6.alta('reel-b');
  const segundo = taller6.crearProductor();
  await aprobar(segundo, otra, 'fotogramas');
  taller6.usarReel('reel-b');
  assert.equal((await segundo.avanzar(otra)).solicitud?.parada, 'control');
});

test('cambiar un plato regenera solo sus planos: los demás conservan fotograma, bruto, SHA-256 y gasto', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  for (const parada of ['fotogramas', 'control', 'tanda']) await aprobar(productor, entrada, parada);
  const antes = await productor.avanzar(entrada);
  assert.equal(antes.estado, 'completo');
  assert.deepEqual([taller6.fotos(), taller6.cargos()], [2, 3]);
  const nueva = await cambiarFotoDeP2(taller6, entrada);

  const reiniciado = await productor.avanzar(nueva);
  assert.equal(reiniciado.solicitud?.parada, 'fotogramas', 'las aprobaciones son por huella: se vuelve a la parada de fotogramas');
  assert.deepEqual(reiniciado.aprobaciones, []);
  assert.equal(taller6.fotos(), 3, 'solo una llamada Nano más, la de p2');
  const fotograma = (g: typeof antes, id: string) => g.fotogramas.find(f => f.planoId === id)!;
  assert.deepEqual(fotograma(reiniciado, 'p1'), fotograma(antes, 'p1'));
  assert.notEqual(fotograma(reiniciado, 'p2').original.sha256, fotograma(antes, 'p2').original.sha256);
  assert.equal(fotograma(reiniciado, 'p2').prompt, 'Genera la copa');

  for (const parada of ['fotogramas', 'control', 'tanda']) await aprobar(productor, nueva, parada);
  const final = await productor.avanzar(nueva);
  assert.equal(final.estado, 'completo');
  assert.equal(taller6.cargos(), 4, 'solo un cargo Magi más, la tanda de p2; el control de p1 y su tanda se conservan');
  const video = (g: typeof antes, clase: string, id: string) => g.videos.find(v => v.clase === clase && v.planoId === id)!;
  for (const [clase, id] of [['control', 'p1'], ['tanda', 'p1']] as const) {
    assert.deepEqual(video(final, clase, id), video(antes, clase, id));
  }
  assert.notEqual(video(final, 'tanda', 'p2').clave, video(antes, 'tanda', 'p2').clave);
  assert.notEqual(video(final, 'tanda', 'p2').bruto?.sha256, video(antes, 'tanda', 'p2').bruto?.sha256);
  assert.equal(final.videos.length, 3);
  assert.equal((await productor.brutosParaMontaje('reel-a')).length, 2);
});

test('el plan no se reinicia si se descartaría un Magi en curso; uno del plano intacto se conserva', async t => {
  const taller6 = await taller(t, { esperar: true });
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  await aprobar(productor, entrada, 'fotogramas');
  assert.equal((await productor.avanzar(entrada)).videos[0]?.estado, 'remoto');
  // p1 es el plano de mayor riesgo: cambiar su plato descartaría el control en curso (ya cobrado).
  const cambiaP1 = { ...entrada, planos: entrada.planos.map(p => p.planoId === 'p1' ? { ...p, exigirOtraToma: true } : p) };
  await assert.rejects(productor.avanzar(cambiaP1), /en curso/);
  const conservado = await productor.avanzar(await cambiarFotoDeP2(taller6, entrada));
  assert.equal(conservado.videos[0]?.estado, 'remoto');
  assert.equal(conservado.solicitud?.parada, 'fotogramas');
  assert.deepEqual([taller6.fotos(), taller6.cargos()], [3, 1]);
});

test('aprobar exige una vía humana y la guarda; una huella obsoleta usa el texto del Productor', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  const estado = await productor.avanzar(entrada);
  const huella = estado.solicitud!.huella;
  for (const via of [undefined, 'script', 'productor']) {
    await assert.rejects(productor.aprobar('reel-a', huella, 'productora', via as never), /sin vía de usuario/);
  }
  await assert.rejects(productor.aprobar('reel-a', 'b'.repeat(64), 'productora', 'web'), {
    message: 'La comanda ha cambiado. Revisa la versión vigente antes de decidir.',
  });
  const aprobado = await productor.aprobar('reel-a', huella, 'productora', 'web');
  assert.deepEqual(aprobado.aprobaciones.map(a => [a.parada, a.persona, a.via]), [['fotogramas', 'productora', 'web']]);
});

test('cada fotograma guarda el prompt efectivo enviado a Nano y cada Magi el suyo', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  await aprobar(productor, entrada, 'fotogramas');
  const estado = await productor.avanzar(entrada);
  assert.deepEqual(estado.fotogramas.map(f => f.prompt), taller6.peticionesFoto.map(p => p.prompt));
  assert.equal(estado.videos[0]?.parametros.prompt, taller6.video.envios[0]?.peticion.prompt);
});

/** Reel completo, luego cambio de plato de p2 y vuelta a la parada de fotogramas. */
async function reinicioTrasCompletar(t: TestContext) {
  const taller6 = await taller(t, { costeFoto: 0.13 });
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  for (const parada of ['fotogramas', 'control', 'tanda']) await aprobar(productor, entrada, parada);
  const antes = await productor.avanzar(entrada);
  const nueva = await cambiarFotoDeP2(taller6, entrada);
  return { taller6, productor, antes, nueva, reiniciado: await productor.avanzar(nueva) };
}

test('un reinicio selectivo guarda lo descartado con su gasto y el gasto por proveedor lo sigue contando', async t => {
  const { productor, antes, nueva, reiniciado } = await reinicioTrasCompletar(t);
  const p2Anterior = antes.videos.find(v => v.clase === 'tanda' && v.planoId === 'p2')!;
  assert.deepEqual(reiniciado.descartados?.videos.map(v => [v.clase, v.planoId, v.gasto]), [['tanda', 'p2', p2Anterior.gasto]]);
  assert.deepEqual(reiniciado.descartados?.fotogramas.map(f => [f.planoId, f.costeUsd]), [['p2', 0.13]]);
  assert.deepEqual(gastoDeGeneracion(reiniciado), { geminiUsd: 0.39, higgsfieldUsd: 1.28 }, 'lo ya cobrado no desaparece');
  for (const parada of ['fotogramas', 'control', 'tanda']) await aprobar(productor, nueva, parada);
  const final = await productor.avanzar(nueva);
  assert.equal(final.estado, 'completo');
  assert.equal(final.descartados?.videos.length, 1);
  assert.deepEqual(gastoDeGeneracion(final), { geminiUsd: 0.39, higgsfieldUsd: 1.76 });
});

test('tras un reinicio selectivo la parada de tanda pide solo el gasto nuevo y la aprobación lo guarda', async t => {
  const { productor, antes, nueva, reiniciado } = await reinicioTrasCompletar(t);
  assert.equal(antes.aprobaciones.find(a => a.parada === 'tanda')?.estimadoUsd, 0.96, 'la aprobación de tanda guarda el importe aprobado');
  assert.doesNotMatch(reiniciado.solicitud?.peticion.objetivo ?? '', /cotizado en/, 'el control conservado no se vuelve a cotizar');
  assert.match(reiniciado.solicitud?.peticion.objetivo ?? '', /control Magi de 4 s de p1 ya verificado y conservado/);
  for (const parada of ['fotogramas', 'control']) await aprobar(productor, nueva, parada);
  const tanda = await productor.avanzar(nueva);
  assert.equal(tanda.solicitud?.parada, 'tanda');
  const peticion = tanda.solicitud!.peticion;
  assert.equal(peticion.tipo === 'gasto' && peticion.estimadoUsd, 0.48, 'solo se pide aprobar lo nuevo (p2)');
  assert.match(peticion.objetivo, /1 plano nuevo \(6 s pedidos\)/);
  assert.match(peticion.objetivo, /0\.48 USD ya cobrados/);
  await productor.aprobar('reel-a', tanda.solicitud!.huella, 'productora', 'web');
  const final = await productor.avanzar(nueva);
  assert.equal(final.estado, 'completo');
  assert.equal(final.aprobaciones.find(a => a.parada === 'tanda')?.estimadoUsd, 0.48);
});
