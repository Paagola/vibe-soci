import assert from 'node:assert/strict';
import { appendFileSync, chmodSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { z } from 'zod';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { CacheDeAnalisisReel } from '../src/adaptadores/ficheros/CacheDeAnalisisReel.js';
import { crearAnalistaDeReferenciasReel } from '../src/adaptadores/gemini/crearAnalistaDeReferenciasReel.js';
import { crearEtapasSimuladas, ANALISIS_DEL_PILOTO } from '../src/adaptadores/simulado/reel/etapasSimuladas.js';
import { mediosPlanificadorReel } from '../src/adaptadores/video/mediosPlanificadorReel.js';
import { medirSenalesPlanificadorReel } from '../src/adaptadores/video/senalesPlanificadorReel.js';
import { crearProductorDeReel, type ProductorDeReel } from '../src/aplicacion/productor/comandaReel.js';
import { vistaDePlanificacion } from '../src/aplicacion/productor/planificacionDeComanda.js';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { crearDirectorCreativoReel } from '../src/aplicacion/reel/directorCreativo.js';
import { Marca } from '../src/dominio/modelos.js';
import { dirigirSoci49 } from './fixtures/soci-49-direccion.js';
import { crearEtapaDeAnalisisReel, crearEtapaDeDireccionReel } from '../src/aplicacion/reel/etapasReales.js';
import { ModelRouter } from '../src/aplicacion/reel/modelRouter.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';
import { calcularCosteGemini } from '../src/dominio/reel/tarifasGemini.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { FalloDeModelo, type ProveedorDeModelos, type ResultadoDeModelo } from '../src/puertos/ProveedorDeModelos.js';

const modelo = 'gemini-4-hydrogen';
const fecha = new Date('2026-12-06T12:00:00Z');
const textura = "nullsrc=s=180x320:r=25:d=2,geq=lum='125+30*sin(X/5+Y/9)+28*cos(Y/6-X/11)+21*sin(X/8-Y/4)':cb=128:cr=128";
const vision = { maxPasadasDetalle: 1, topeDetalleUsd: 0.05, medir: medirSenalesPlanificadorReel, medios: mediosPlanificadorReel };

function clip(ruta: string, fundido: boolean) {
  const filtro = fundido ? '[0:v][1:v]xfade=transition=fade:duration=1:offset=1' : '[0:v][1:v]concat=n=2:v=1:a=0';
  execFileSync('ffmpeg', ['-v', 'error', '-filter_complex_threads', '1', '-f', 'lavfi', '-i', textura, '-f', 'lavfi', '-i',
    `${textura},negate`, '-filter_complex', filtro, '-an', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-threads:v', '1', ruta]);
}

async function expediente(productor: ProductorDeReel, entrada: Parameters<ProductorDeReel['crearComanda']>[0]) {
  const humana = { persona: 'Ana', via: 'terminal' as const };
  const id = entrada.reelId;
  await productor.crearComanda(entrada);
  const analisis = await productor.avanzarComanda(id);
  await productor.decidir(id, { ...humana, tipo: 'confirmar_lectura', revision: analisis.lecturaReferencia!.huella, conservarIds: [] });
  const conceptos = await productor.avanzarComanda(id);
  assert.ok(conceptos.paradaPendiente, conceptos.bloqueo?.motivo ?? conceptos.paso);
  await productor.decidir(id, { ...humana, tipo: 'aprobar', parada: 'concepto',
    revision: conceptos.paradaPendiente!.huella, conceptoId: 'demostracion' });
  const plan = await productor.avanzarComanda(id);
  assert.ok(plan.planEditable, plan.bloqueo?.motivo ?? plan.paso);
  return plan;
}

async function montar(t: TestContext, fundido: boolean, prueba?: 'json' | 'cotejo' | 'rechazo' | 'caida-detalle' | 'rechazo-detalle' | 'caida-local' | 'entre-escrituras',
  carpetaExistente?: string) {
  const carpeta = carpetaExistente ?? await mkdtemp(join(tmpdir(), 'soci49-'));
  if (!carpetaExistente) t.after(() => rm(carpeta, { recursive: true, force: true }));
  const video = join(carpeta, 'sintetico.mp4');
  const referencia = AnalisisDeReferencia.parse(JSON.parse(await readFile(ANALISIS_DEL_PILOTO, 'utf8')));
  const { ficha, aptitud, ...banda } = referencia.tramos[0]!.porBanda[0]!;
  const { esquema: _esquema, analizadaPor: _por, analizadaEn: _en, paleta: _paleta, tipografia, ...resto } = ficha;
  const lectura = { aptitud, cambioRespectoAlAnterior: 'El plano utiliza la misma banda del lienzo.',
    ficha: { ...resto, relacionesGraficas: ficha.relacionesGraficas ?? [], rolesPaleta: ['Fondo'], tipografia: tipografia.map(({ rol, clasificacion }) => ({ rol, clasificacion })) } };
  let caidas = 0;
  const traza: { fase: string; fps: number[]; imagenes: number; segundos: number; entrada: number; salida: number; ms: number }[] = [];
  const celdasDe = (datos: { celdas?: { tramoId?: string; bandaId?: string; tramo?: { id: string }; banda?: { id: string } }[] }) =>
    datos.celdas!.map(c => ({ ...banda, tramoId: c.tramoId ?? c.tramo?.id, bandaId: c.bandaId ?? c.banda?.id, decisiones: [],
      fotogramas: ['inicio', 'mitad', 'final'].map(id => ({ ...lectura, id })) }));
  const proveedor: ProveedorDeModelos = {
    async ejecutar<T>(tarea: Parameters<ProveedorDeModelos['ejecutar']>[0], ctx: Parameters<ProveedorDeModelos['ejecutar']>[1], esquema: z.ZodType<T>): Promise<ResultadoDeModelo<T>> {
      const datos = ctx.datos as { tramos: { id: string; tIn: number; tOut: number }[]; bandas: { id: string }[];
        celdas?: { tramoId?: string; bandaId?: string; tramo?: { id: string }; banda?: { id: string } }[]; artefacto?: unknown };
      const fps = (ctx.medios ?? []).flatMap(m => m.videoMetadata ? [m.videoMetadata.fps] : []);
      const imagenes = (ctx.medios ?? []).filter(m => m.mimeType.startsWith('image/')).length;
      const segundos = (ctx.medios ?? []).reduce((s, m) => s + (m.segundosVideo ?? 0), 0);
      const entrada = Math.round(JSON.stringify(datos).length / 4) + imagenes * 80 + Math.round(segundos * 320);
      const detalle = tarea.taskId === 'referencia:detalle';
      const primeraDelDetalle = detalle && !traza.some(l => l.fase === 'referencia:detalle') && caidas === 0;
      await ctx.reservarGeneracion?.(detalle && (prueba === 'caida-detalle' || (primeraDelDetalle && (prueba === 'caida-local' || prueba === 'entre-escrituras'))) ? 8_880 : ctx.tokensEntradaEstimados ?? entrada,
        (tarea.generacion?.maxOutputTokens ?? 1000) + (tarea.generacion?.margenThinkingTokens ?? 0));
      if (primeraDelDetalle && prueba === 'entre-escrituras') {
        // La carpeta de la caché deja de admitir escrituras: la reserva se anota, la marca `.enviado` no llega a escribirse.
        const cache = join(carpeta, 'cache-0.05');
        chmodSync(join(cache, readdirSync(cache)[0]!), 0o500);
        caidas++;
      }
      await ctx.antesDeGenerar?.();
      if (primeraDelDetalle && prueba === 'caida-local') {
        // Caída local: la petición salió y no volvió respuesta (la reserva y la marca quedan abiertas; sin cargo conocido).
        caidas++;
        throw new Error('conexión cortada sin respuesta');
      }
      if (detalle && prueba === 'caida-detalle') {
        appendFileSync(join(carpeta, 'consumo-del-doble.log'), '0.03\n');
        process.exit(42);
      }
      let respuesta: unknown;
      if (tarea.taskId === 'referencia:video') {
        respuesta = {
          tramos: datos.tramos.map(tramo => ({ tramoId: tramo.id, encuadre: 'Plano general', angulo: 'Frontal',
            elementos: ['Textura'], capas: ['Fondo'], efectoOTransicion: fundido ? 'Fundido posible' : 'Corte',
            funcionNarrativa: 'Presentar el contraste de la textura', evidencia: [{ segundo: tramo.tIn, observacion: 'La textura ocupa el lienzo' }],
            inferencias: [], incognitas: [] })),
          celdas: datos.tramos.flatMap(tramo => datos.bandas.map(({ id }) =>
            ({ ...banda, tramoId: tramo.id, bandaId: id, decisiones: [], ...lectura }))),
          contradicciones: prueba === 'cotejo' ? [{ tramoId: datos.tramos[0]!.id, bandaId: datos.bandas[0]!.id,
            t: datos.tramos[0]!.tIn, detalle: 'La ficha contradice el fondo visible.' }] : [],
          dudas: fundido ? [{ tramoId: datos.tramos[0]!.id, tIn: 1, tOut: 1.8, tipo: 'fundido', cambiaMontaje: true, motivo: 'Revisar el inicio del encadenado' }] : [],
        };
      } else if (tarea.taskId === 'referencia:reparacion') {
        respuesta = datos.artefacto;
      } else if (tarea.taskId === 'referencia:detalle') {
        respuesta = { aclaraciones: [{ indice: 0, segundo: 1.3, observacion: 'Las dos texturas se superponen gradualmente.', resuelta: true }] };
      } else if (tarea.taskId.startsWith('director:')) {
        respuesta = dirigirSoci49(tarea, datos, fundido ? 3 : 4);
      } else {
        respuesta = tarea.taskId === 'referencia:cotejo' ? { contradicciones: [] } : { celdas: celdasDe(datos) };
      }
      const salida = Math.ceil(JSON.stringify(respuesta).length / 4);
      traza.push({ fase: tarea.taskId, fps, imagenes, segundos, entrada, salida, ms: 1 });
      if (detalle && prueba === 'rechazo-detalle' && traza.filter(l => l.fase === 'referencia:detalle').length === 1) {
        throw new FalloDeModelo('HTTP 429 detalle sin generación', { rechazadoSinGenerar: true });
      }
      if (prueba === 'rechazo' && tarea.taskId === 'referencia:video' && traza.length === 1) {
        throw new FalloDeModelo('HTTP 429 sin generación', { rechazadoSinGenerar: true });
      }
      if (prueba === 'json' && tarea.taskId === 'referencia:video') {
        throw new FalloDeModelo('JSON inválido simulado', { artefacto: respuesta,
          uso: { model: modelo, inputTokens: entrada, outputTokens: salida, usd: 0 } }, 'formato');
      }
      const usd = detalle && prueba === 'rechazo-detalle' ? 0.018
        : carpetaExistente && tarea.taskId === 'referencia:video' ? 0.01 : 0;
      return { status: 'completed', artifactRefs: [], evidence: [], issues: [], confidence: 1, salida: esquema.parse(respuesta),
        durationMs: 1, usage: { model: modelo, inputTokens: entrada, outputTokens: salida, usd } };
    },
  };
  if (!existsSync(video)) clip(video, fundido);
  const foto = join(carpeta, 'plato.png');
  if (!existsSync(foto)) await sharp({ create: { width: 40, height: 60, channels: 3, background: '#885555' } }).png().toFile(foto);
  const elementos = [{ nombre: 'Copa Bruma', estado: 'Servida', recuento: 1, origen: 'NOTA' as const }];
  const entrada = (reelId: string, ruta = video) => ({ reelId, privacidad: 'sintetico' as const, local: 'bruma', marca: 'Bruma',
    nota: 'Presentar Copa Bruma con un contraste de textura.', referencia: { ruta, duracionS: fundido ? 3 : 4 },
    platos: [{ platoId: 'copa-bruma', nombre: 'Copa Bruma', foto, inventario: { estado: 'CONFIRMADO' as const, elementos,
      huella: huellaDelInventario(elementos), confirmadoEn: fecha.toISOString(), confirmadoPor: { via: 'terminal' as const } } }],
    mezcla: { rotulos: [], audio: null, efectos: [] } });
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const router = new ModelRouter({ hydrogen: proveedor, neon: proveedor, argon: proveedor }, { facturacion: true, topeUsdReel: 1, ahora: () => fecha });
  const crear = async (nativo: boolean, tope = 0.05, cache = `cache-${tope}`) => {
    const original = await crearAnalistaDeReferenciasReel({ router, biblioteca: { familias: async () => [] },
      ...(nativo ? { visionNativa: { ...vision, topeDetalleUsd: tope } } : {}) });
    const analista = nativo ? new CacheDeAnalisisReel(join(carpeta, cache), original) : original;
    const etapas = crearEtapasSimuladas({ almacen, carpetaDatos: carpeta });
    etapas.analisis = { ...crearEtapaDeAnalisisReel({ analista, router, raicesDeReferencia: [carpeta] }), llamadas: 0 };
    etapas.direccion = { ...crearEtapaDeDireccionReel({
      router, director: crearDirectorCreativoReel({ router, catalogo: new CatalogoTipografico('recursos/tipografias'), recetas: [] }),
      marcaDelLocal: async () => Marca.parse({ slug: 'bruma', nombre: 'Bruma', ciudad: 'Madrid', tonos: ['editorial'] }),
    }), llamadas: { conceptos: 0, planificar: 0 } };
    return crearProductorDeReel({ etapas, almacen, carpetaDatos: carpeta });
  };
  return { carpeta, video, traza, entrada, almacen, crear };
}

for (const fundido of [false, true]) {
  test(`SOCI-49 · recorrido de ${fundido ? 'fundido ambiguo' : 'corte seco'}, antes y después`, async t => {
    const o = await montar(t, fundido);
    const anterior = await o.crear(false);
    const antes = await expediente(anterior, o.entrada('antes'));
    assert.ok(antes.planEditable);
    const llamadasAntes = o.traza.splice(0);
    const posterior = await o.crear(true);
    const despues = await expediente(posterior, o.entrada('despues'));
    assert.ok(despues.planEditable);
    assert.deepEqual(despues.planEditable.planos, antes.planEditable.planos);
    assert.deepEqual(despues.planEditable.planos.map(p => p.funcionNarrativa), ['Gancho de Copa Bruma', 'Progresión de Copa Bruma', 'Cierre de Copa Bruma']);
    assert.ok(despues.planEditable.planos.every(p => p.adaptacionDeReferencia?.mejora && p.adaptacionDeReferencia.recurso));
    const llamadasDespues = o.traza.splice(0);
    const direccion = ['director:conceptos', 'director:escaleta', 'director:planos'];
    assert.deepEqual(llamadasDespues.map(l => l.fase), [...(fundido ? ['referencia:video', 'referencia:detalle'] : ['referencia:video']), ...direccion]);
    assert.equal(llamadasDespues[0]?.fps[0], 4);
    if (fundido) {
      assert.ok(llamadasDespues[0]?.fps.includes(24), JSON.stringify(llamadasDespues));
      assert.ok(llamadasDespues[1]?.fps.every(fps => fps === 24));
    }
    assert.deepEqual(despues.planificacion?.dudas, []);
    const copia = join(o.carpeta, 'misma-referencia.mp4');
    await copyFile(o.video, copia);
    const reabierto = await o.crear(true);
    const repetida = await expediente(reabierto, { ...o.entrada('repetida', copia), nota: 'Un brief distinto para Copa Bruma.' });
    assert.ok(repetida.planEditable);
    assert.equal(repetida.planificacion?.fases[0]?.registrado?.llamadas, 0);
    assert.deepEqual(o.traza.splice(0).map(l => l.fase), direccion);
    const plano = repetida.planEditable.planos[0]!;
    await assert.rejects(reabierto.decidir('repetida', { tipo: 'editar_plano', revision: repetida.planEditable.revision,
      shotId: plano.shotId, cambios: { frames: 250 }, persona: 'Ana', via: 'terminal' }), /duración del máster/);
    const editada = await reabierto.decidir('repetida', { tipo: 'editar_plano', revision: repetida.planEditable.revision,
      shotId: plano.shotId, cambios: { camera: { ...plano.camera, angle: 'Lateral' }, frames: plano.frames - 10, antesDe: null }, persona: 'Ana', via: 'terminal' });
    assert.equal(editada.planEditable?.planos.at(-1)?.frames, plano.frames - 10);
    assert.deepEqual(editada.planEditable?.planos.map(p => p.shotId), ['toma-2', 'toma-3', 'toma-1']);
    assert.equal(o.traza.length, 0);
    const nuevoBrief = await reabierto.decidir('repetida', { tipo: 'editar_brief', revision: editada.paradas.concepto.huellaVigente,
      nota: 'Una apertura distinta para Copa Bruma.', persona: 'Ana', via: 'terminal' });
    assert.equal(nuevoBrief.paradas.concepto.aprobacion, undefined);
    assert.equal(nuevoBrief.planEditable, undefined);
    const nuevaDireccion = await reabierto.avanzarComanda('repetida');
    assert.equal(nuevaDireccion.paradaPendiente?.parada, 'concepto');
    assert.deepEqual(o.traza.splice(0).map(l => l.fase), ['director:conceptos']);
    if (fundido) {
      const sinDetalle = await o.crear(true, 0);
      const limitada = await expediente(sinDetalle, o.entrada('limite'));
      assert.equal(limitada.planificacion?.dudas?.length, 1);
      assert.deepEqual(o.traza.map(c => c.fase), ['referencia:video', ...direccion]);
    }
    const traza = (llamadas: typeof llamadasAntes) => llamadas.map(l => ({
      ...l, costeCalculadoDeFixtureUsd: calcularCosteGemini(modelo, fecha, { entrada: l.entrada, salida: l.salida }),
    }));
    const expAntes = await o.almacen.leer('antes');
    const vistaAntes = vistaDePlanificacion(expAntes.produccion?.analisis?.resultado, await o.almacen.eventosDePlanificacion('antes'));
    assert.equal(vistaAntes, undefined, 'la vista anterior no tenía previsión por fase');
    console.log(JSON.stringify({ caso: fundido ? 'fundido' : 'corte', antes: traza(llamadasAntes), despues: traza(llamadasDespues),
      fases: despues.planificacion?.fases, planos: despues.planEditable.planos }));
  });
}

test('la caché conserva la lectura al recuperar un detalle ya enviado', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci49-reanuda-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const rutaVideo = join(carpeta, 'propio.mp4');
  await writeFile(rutaVideo, 'contenido ficticio para identificar la caché');
  const analisis = AnalisisDeReferencia.parse(JSON.parse(await readFile(ANALISIS_DEL_PILOTO, 'utf8')));
  const hoja = { rutaLocal: rutaVideo, fotogramas: [], paginas: [] };
  const llamadas: string[] = [];
  const { PresupuestoDeModelos } = await import('../src/aplicacion/reel/modelRouter.js');
  const contexto = { reelId: 'interrumpida', revisionHash: 'a'.repeat(64), privacidad: 'sintetico' as const,
    presupuesto: new PresupuestoDeModelos(1) };
  const peticion = { url: 'https://local.invalid/referencia.mp4', rutaVideo, directorioSalida: carpeta };
  const analista: ConstructorParameters<typeof CacheDeAnalisisReel>[1] = {
    async analizar(_entrada, ctx) {
      await ctx.continuacion!('referencia:video', z.number(), async registrar => {
        await registrar();
        llamadas.push('video');
        return 42;
      });
      const detalle = await ctx.continuacion!('referencia:detalle', z.number(), async registrar => {
        await registrar();
        llamadas.push('detalle');
        throw new Error('proceso interrumpido');
      });
      assert.equal(detalle, 15);
      return { analisis, hojas: { hoja, hojaDesplazada: hoja }, fichasPorCelda: [],
        cotejo: { estado: 'coincide', contradicciones: [], tramosSinMuestra: [] } };
    },
  };
  await assert.rejects(new CacheDeAnalisisReel(carpeta, analista).analizar(peticion, contexto), /proceso interrumpido/);
  await assert.rejects(new CacheDeAnalisisReel(carpeta, analista).analizar(peticion, contexto), /respuesta no quedó disponible/);
  const clave = (await readdir(carpeta, { withFileTypes: true })).find(entrada => entrada.isDirectory())!.name;
  await writeFile(join(carpeta, clave, 'referencia-detalle.json'), JSON.stringify({ salida: 15 }));
  const recuperado = await new CacheDeAnalisisReel(carpeta, analista).analizar(peticion, contexto);
  assert.equal(recuperado.analisis.fuente.rutaLocal, rutaVideo);
  assert.deepEqual(llamadas, ['video', 'detalle']);
});

test('SOCI-49 · salida abrupta: conserva la reserva y detiene el detalle sin respuesta', async t => {
  const id = 'interrumpida';
  const carpetaHija = process.env.SOCI49_CARPETA_CAIDA;
  if (carpetaHija) {
    const o = await montar(t, true, 'caida-detalle', carpetaHija);
    const productor = await o.crear(true);
    await productor.crearComanda(o.entrada(id));
    await productor.avanzarComanda(id);
    assert.fail('El doble debía salir después del detalle');
  }
  const carpeta = await mkdtemp(join(tmpdir(), 'soci49-caida-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const hijo = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap',
    '--test-name-pattern=^SOCI-49 · salida abrupta:', fileURLToPath(import.meta.url)], {
    env: { ...env, SOCI49_CARPETA_CAIDA: carpeta }, encoding: 'utf8', timeout: 90_000,
  });
  assert.match(hijo.stdout, /exitCode: 42/, [hijo.stdout, hijo.stderr, hijo.error].join('\n'));
  assert.equal(await readFile(join(carpeta, 'consumo-del-doble.log'), 'utf8'), '0.03\n');
  const bloqueo = join(carpeta, 'reels', id, '.orquestacion.lock');
  // El hijo del fixture ya terminó. Preservamos su cerrojo para simular una reapertura operativa.
  await rename(bloqueo, join(carpeta, 'bloqueo-del-hijo'));
  const o = await montar(t, true, undefined, carpeta);
  for (const tope of [0.05, 0]) {
    const productor = await o.crear(true, tope, 'cache-0.05');
    const vista = await productor.avanzarComanda(id);
    const detalle = vista.planificacion?.fases.find(f => f.fase === 'detalle');
    assert.deepEqual({ paso: vista.paso, lectura: !!vista.lecturaReferencia, estimadoDetalle: detalle?.estimadoUsd },
      { paso: 'bloqueado', lectura: false, estimadoDetalle: 0.03 });
    assert.match(vista.bloqueo?.motivo ?? '', /respuesta no quedó disponible/);
    assert.equal(detalle?.previsto?.llamadas, 1);
    assert.equal(detalle?.registrado, undefined);
    assert.equal(vista.gasto.gemini.modelosUsd, 0.01, 'la reserva no se presenta como un gasto confirmado');
  }
  const saldo = await o.almacen.conExpediente(id, async sesion => ({
    cargos: await sesion.gastoRegistradoUsd(), reservas: await sesion.reservasDeModeloUsd?.(),
  }));
  assert.deepEqual(saldo, { cargos: 0.01, reservas: 0.03 });
  assert.deepEqual(o.traza, []);
});

test('SOCI-49 · la caché compartida reevalúa solo el detalle omitido por un tope cero', async t => {
  const o = await montar(t, true);
  const cache = 'compartida';
  const limitada = await expediente(await o.crear(true, 0, cache), o.entrada('detalle-sin-margen'));
  assert.equal(limitada.planificacion?.dudas?.length, 1);
  assert.deepEqual(o.traza.splice(0).filter(l => l.fase.startsWith('referencia:')).map(l => l.fase), ['referencia:video']);
  const conMargen = await expediente(await o.crear(true, 0.05, cache), o.entrada('detalle-con-margen'));
  assert.deepEqual({
    dudas: conMargen.planificacion?.dudas,
    envios: o.traza.filter(l => l.fase.startsWith('referencia:')).map(l => l.fase),
  }, { dudas: [], envios: ['referencia:detalle'] });
});

test('SOCI-49 · detalle: un rechazo confirmado libera la reserva y una respuesta liquida el cargo real', async t => {
  const o = await montar(t, true, 'rechazo-detalle');
  const limitados = await expediente(await o.crear(true), o.entrada('detalle-rechazado'));
  assert.equal(limitados.planificacion?.dudas?.length, 1);
  const saldo = (id: string) => o.almacen.conExpediente(id, async sesion => ({
    cargos: await sesion.gastoRegistradoUsd(), reservas: await sesion.reservasDeModeloUsd?.(),
  }));
  assert.deepEqual(await saldo('detalle-rechazado'), { cargos: 0, reservas: 0 });
  const recuperados = await expediente(await o.crear(true), o.entrada('detalle-recuperado'));
  assert.deepEqual(recuperados.planificacion?.dudas, []);
  assert.deepEqual(await saldo('detalle-recuperado'), { cargos: 0.018, reservas: 0 });
  assert.deepEqual(o.traza.filter(l => l.fase.startsWith('referencia:')).map(l => l.fase),
    ['referencia:video', 'referencia:detalle', 'referencia:detalle']);
});

test('repara la respuesta de referencia sin reenviar vídeo y guarda el resultado', async t => {
  const o = await montar(t, false, 'json');
  const productor = await o.crear(true);
  await expediente(productor, o.entrada('reparada'));
  const analisis = o.traza.filter(l => l.fase.startsWith('referencia:'));
  assert.deepEqual(analisis.map(l => [l.fase, l.segundos > 0]), [['referencia:video', true], ['referencia:reparacion', false]]);
  o.traza.length = 0;
  await expediente(await o.crear(true), o.entrada('cache-reparada'));
  assert.ok(o.traza.every(l => l.fase.startsWith('director:')));
});

test('una contradicción localizada del análisis nativo exige decisión humana', async t => {
  const o = await montar(t, false, 'cotejo');
  const productor = await o.crear(true);
  await productor.crearComanda(o.entrada('contradiccion'));
  const vista = await productor.avanzarComanda('contradiccion');
  assert.equal(vista.paso, 'bloqueado');
  assert.match(vista.bloqueo?.motivo ?? '', /1 contradicciones/);
  assert.deepEqual(o.traza.map(c => c.fase), ['referencia:video']);
});

test('un rechazo confirmado permite reanudar la misma referencia al recuperar la cuota', async t => {
  const o = await montar(t, false, 'rechazo');
  const productor = await o.crear(true);
  await productor.crearComanda(o.entrada('intento'));
  await assert.rejects(productor.avanzarComanda('intento'), /429 sin generación/);
  const reabierto = await o.crear(true);
  const vista = await reabierto.avanzarComanda('intento');
  assert.ok(vista.lecturaReferencia);
  assert.deepEqual(o.traza.map(c => c.fase), ['referencia:video', 'referencia:video']);
});

test('la ventana de texto pequeño limita sus offsets al MP4 codificado y usa alta resolución', async t => {
  const o = await montar(t, false);
  const [base, texto, fundido] = await mediosPlanificadorReel(o.video, true, [
    { inicio: 0.1, fin: 0.41, tipo: 'texto', region: { x: 5, y: 5, ancho: 31, alto: 9 } },
    { inicio: 1, fin: 1.31, tipo: 'fundido' },
  ]);
  assert.deepEqual(base?.videoMetadata, { fps: 4 });
  assert.equal(base?.mediaResolution, undefined);
  assert.equal(fundido?.mediaResolution, undefined);
  assert.deepEqual(texto?.mediaResolution, { level: 'MEDIA_RESOLUTION_HIGH' });
  assert.equal(texto?.videoMetadata?.fps, 24);
  const offset = Number(texto?.videoMetadata?.endOffset?.replace(/s$/, ''));
  assert.ok(offset > 0 && offset <= (texto?.segundosVideo ?? 0));
});

// --- SOCI-59 · liquidar o liberar la reserva de gasto tras una caída ---

const persona = { persona: 'Ana', via: 'terminal' as const };

/** Una comanda con la reserva del detalle abierta tras una caída local, ya bloqueada por ella. */
async function bloqueadaPorReserva(t: TestContext) {
  const o = await montar(t, true, 'caida-local');
  const productor = await o.crear(true);
  const id = 'reserva';
  await productor.crearComanda(o.entrada(id));
  await productor.avanzarComanda(id).catch(() => undefined);
  const vista = await productor.avanzarComanda(id);
  return { ...o, productor, id, vista };
}
const fasesEnviadas = (o: { traza: { fase: string }[] }) => o.traza.map(l => l.fase).filter(f => f.startsWith('referencia:'));

test('SOCI-59 · el bloqueo por reserva abierta explica qué comprobar y el gasto la muestra marcada, sin presentarla como cargo', async t => {
  const { vista, almacen, id } = await bloqueadaPorReserva(t);
  assert.equal(vista.paso, 'bloqueado');
  assert.match(vista.bloqueo?.motivo ?? '', /respuesta no quedó disponible/);
  assert.match(vista.bloqueo?.motivo ?? '', /panel de uso y facturación de Gemini/);
  assert.match(vista.bloqueo?.motivo ?? '', /referencia:detalle \(reservada por 0\.03 USD/);
  assert.match(vista.bloqueo?.motivo ?? '', /«cobrada».*«no cobrada»/);
  assert.equal(vista.bloqueo?.reservaIds?.length, 1);
  assert.equal(vista.bloqueo?.repetirUsd, 0.03, 'SOCI-64: lo que continuar volverá a pedir (tope estimado)');
  assert.equal(vista.gasto.gemini.reservas?.repetirUsd, 0.03);
  assert.equal(vista.gasto.gemini.reservas?.detalle.find(r => r.taskId === 'referencia:video')?.repetirUsd, undefined, 'lo ya liquidado por el proveedor no se repite');
  assert.equal(vista.gasto.gemini.modelosUsd, 0, 'sin cargo confirmado');
  assert.deepEqual([vista.gasto.gemini.reservas?.abiertasUsd, vista.gasto.gemini.reservas?.liquidadasUsd, vista.gasto.gemini.comprometidoUsd], [0.03, 0, 0.03]);
  assert.deepEqual(vista.gasto.gemini.reservas?.detalle.map(r => [r.taskId, r.estado, r.decision]), [['referencia:video', 'liquidada', undefined], ['referencia:detalle', 'abierta', undefined]]);
  assert.equal(await almacen.conExpediente(id, s => s.reservasDeModeloUsd!()), 0.03);
});

test('SOCI-59 · «cobrada»: se liquida por el importe indicado, queda quién/cuándo/importe y la comanda reanuda sin repetir el análisis', async t => {
  const o = await bloqueadaPorReserva(t);
  const { productor, id, vista } = o;
  const reservaId = vista.bloqueo!.reservaIds![0]!;
  // Rechazos: el importe no puede superar lo reservado ni ser 0, y «no cobrada» no lleva importe; una reserva ajena no existe.
  await assert.rejects(productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada', importeUsd: 0.04 }), /no superar lo reservado/);
  await assert.rejects(productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada', importeUsd: 0 }), /mayor que 0/);
  // SOCI-64: un importe que se redondea a 0 con la precisión del registro tampoco liquida «cobrada».
  await assert.rejects(productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada', importeUsd: 0.0000000001 }),
    (e: unknown) => (e as { codigo?: string }).codigo === 'DATOS_NO_VALIDOS' && /precisión del registro/.test((e as Error).message));
  await assert.rejects(productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'no_cobrada', importeUsd: 0.01 }), /no lleva importe/);
  await assert.rejects(productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada', reservaId: 'otra' }), /no está abierta/);
  await assert.rejects(productor.decidir(id, { persona: 'Ana', via: 'ninguna' as never, tipo: 'resolver_reserva', resultado: 'cobrada' }), /vía/i);
  assert.equal((await productor.avanzarComanda(id)).paso, 'bloqueado', 'los rechazos no cambian nada');
  const marcas = () => readdirSync(join(o.carpeta, 'cache-0.05'), { recursive: true }).filter(f => String(f).endsWith('referencia-detalle.enviado')).length;
  assert.equal(marcas(), 1);
  const resuelta = await productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada', reservaId, importeUsd: 0.02 });
  assert.equal(resuelta.bloqueo, undefined);
  assert.equal(resuelta.paso, 'analisis');
  assert.equal(marcas(), 0, 'la marca de envío se retira para poder reanudar');
  assert.equal(resuelta.gasto.gemini.reservas?.detalle.find(r => r.reservaId === reservaId)?.repetirUsd, 0.03, 'SOCI-64: la reserva resuelta indica lo que se repedirá');
  assert.equal(resuelta.gasto.gemini.reservas?.repetirUsd, 0.03);
  assert.equal(resuelta.gasto.gemini.modelosUsd, 0.02, 'lo cobrado cuenta como gasto confirmado');
  assert.deepEqual([resuelta.gasto.gemini.reservas?.abiertasUsd, resuelta.gasto.gemini.reservas?.liquidadasUsd], [0, 0.02]);
  const decision = resuelta.gasto.gemini.reservas?.detalle.find(r => r.reservaId === reservaId)?.decision;
  assert.deepEqual({ ...decision, fecha: typeof decision?.fecha }, { resultado: 'cobrada', persona: 'Ana', via: 'terminal', importeUsd: 0.02, fecha: 'string' });
  const eventos = await o.almacen.eventosDePlanificacion!(id) as { tipo: string; resultado?: string; persona?: string; importeUsd?: number }[];
  assert.deepEqual(eventos.filter(e => e.tipo === 'reserva_resuelta').map(e => [e.persona, e.resultado, e.importeUsd]), [['Ana', 'cobrada', 0.02]]);
  // Reanuda: no repite el vídeo de la referencia; solo vuelve a pedir el detalle que se perdió (bajo el tope).
  o.traza.length = 0;
  const siguiente = await productor.avanzarComanda(id);
  assert.notEqual(siguiente.paso, 'bloqueado', siguiente.bloqueo?.motivo);
  assert.deepEqual(fasesEnviadas(o), ['referencia:detalle']);
  assert.equal(siguiente.gasto.gemini.reservas?.abiertasUsd, 0);
  assert.equal(siguiente.gasto.gemini.reservas?.repetirUsd, undefined, 'SOCI-64: ya se repitió; nada pendiente de repetir');
  await assert.rejects(productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada' }), /ninguna reserva de gasto abierta/);
});

test('SOCI-59 · «no cobrada»: se libera sin cargo y la comanda reanuda', async t => {
  const o = await bloqueadaPorReserva(t);
  const resuelta = await o.productor.decidir(o.id, { ...persona, tipo: 'resolver_reserva', resultado: 'no_cobrada' });
  assert.equal(resuelta.bloqueo, undefined);
  assert.equal(resuelta.paso, 'analisis');
  assert.deepEqual([resuelta.gasto.gemini.modelosUsd, resuelta.gasto.gemini.reservas?.abiertasUsd, resuelta.gasto.gemini.reservas?.liquidadasUsd], [0, 0, 0]);
  const liberada = resuelta.gasto.gemini.reservas?.detalle.find(r => r.taskId === 'referencia:detalle')?.decision;
  assert.deepEqual([liberada?.resultado, liberada?.importeUsd, liberada?.persona], ['no_cobrada', 0, 'Ana']);
  assert.equal(await o.almacen.conExpediente(o.id, s => s.reservasDeModeloUsd!()), 0);
  o.traza.length = 0;
  const plan = await expedienteDesde(o.productor, o.id);
  assert.ok(plan.planEditable, plan.bloqueo?.motivo ?? plan.paso);
  assert.deepEqual(fasesEnviadas(o), ['referencia:detalle'], 'solo el detalle perdido; el vídeo de la referencia no se repite');
});

test('SOCI-59 · sin reserva abierta la acción se rechaza', async t => {
  const o = await montar(t, false);
  const productor = await o.crear(true);
  await productor.crearComanda(o.entrada('limpia'));
  await assert.rejects(productor.decidir('limpia', { ...persona, tipo: 'resolver_reserva', resultado: 'no_cobrada' }), /ninguna reserva de gasto abierta/);
});

test('SOCI-59 · caída entre la reserva y la marca: la reserva queda abierta y contada, no se envía nada y una persona la libera', async t => {
  const o = await montar(t, true, 'entre-escrituras');
  const productor = await o.crear(true);
  const id = 'entre';
  await productor.crearComanda(o.entrada(id));
  await productor.avanzarComanda(id).catch(() => undefined);
  const cache = join(o.carpeta, 'cache-0.05');
  chmodSync(join(cache, readdirSync(cache)[0]!), 0o700);
  assert.deepEqual(fasesEnviadas(o), ['referencia:video'], 'el detalle no salió: la caída fue antes de enviar');
  assert.equal(readdirSync(cache, { recursive: true }).some(f => String(f).endsWith('referencia-detalle.enviado')), false, 'no hay marca');
  // La reserva se escribió primero: el importe cuenta (por si se hubiera enviado) y hay algo que resolver.
  assert.equal(await o.almacen.conExpediente(id, s => s.reservasDeModeloUsd!()), 0.03);
  const huerfana = (await o.almacen.eventosDePlanificacion!(id) as { tipo: string; taskId?: string }[]).filter(e => e.tipo === 'reserva_modelo' && e.taskId === 'referencia:detalle');
  assert.equal(huerfana.length, 1);
  const vista = await productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'no_cobrada' });
  assert.deepEqual([vista.gasto.gemini.reservas?.abiertasUsd, vista.gasto.gemini.comprometidoUsd], [0, 0]);
  assert.equal(await o.almacen.conExpediente(id, s => s.reservasDeModeloUsd!()), 0);
});

async function expedienteDesde(productor: ProductorDeReel, id: string) {
  const humana = { persona: 'Ana', via: 'terminal' as const };
  const analisis = await productor.avanzarComanda(id);
  if (analisis.lecturaReferencia) await productor.decidir(id, { ...humana, tipo: 'confirmar_lectura', revision: analisis.lecturaReferencia.huella, conservarIds: [] });
  const conceptos = await productor.avanzarComanda(id);
  await productor.decidir(id, { ...humana, tipo: 'aprobar', parada: 'concepto', revision: conceptos.paradaPendiente!.huella, conceptoId: 'demostracion' });
  return productor.avanzarComanda(id);
}

test('SOCI-59 · caída real: el cerrojo huérfano del proceso muerto se retira solo y la reserva se resuelve sin tocar archivos', async t => {
  const id = 'caida-real';
  const carpetaHija = process.env.SOCI59_CARPETA_CAIDA;
  if (carpetaHija) {
    const o = await montar(t, true, 'caida-detalle', carpetaHija);
    const productor = await o.crear(true);
    await productor.crearComanda(o.entrada(id));
    await productor.avanzarComanda(id);
    assert.fail('El doble debía salir después del detalle');
  }
  const carpeta = await mkdtemp(join(tmpdir(), 'soci59-caida-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const hijo = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap',
    '--test-name-pattern=^SOCI-59 · caída real:', fileURLToPath(import.meta.url)], {
    env: { ...env, SOCI59_CARPETA_CAIDA: carpeta }, encoding: 'utf8', timeout: 90_000,
  });
  assert.match(hijo.stdout, /exitCode: 42/, [hijo.stdout, hijo.stderr, hijo.error].join('\n'));
  const cerrojo = join(carpeta, 'reels', id, '.orquestacion.lock');
  // Sin renombrarlo: el cerrojo con el pid del proceso muerto sigue ahí, tal como queda tras una caída real.
  const { pid } = JSON.parse(await readFile(cerrojo, 'utf8')) as { pid: number };
  assert.throws(() => process.kill(pid, 0), /ESRCH/, 'el dueño del cerrojo ya no existe');
  const o = await montar(t, true, undefined, carpeta);
  const productor = await o.crear(true, 0.05, 'cache-0.05');
  const vista = await productor.avanzarComanda(id);
  assert.equal(vista.paso, 'bloqueado');
  assert.equal(vista.gasto.gemini.reservas?.abiertasUsd, 0.03);
  const resuelta = await productor.decidir(id, { ...persona, tipo: 'resolver_reserva', resultado: 'no_cobrada' });
  assert.equal(resuelta.bloqueo, undefined);
  assert.equal(resuelta.gasto.gemini.reservas?.abiertasUsd, 0);
  assert.deepEqual(o.traza, [], 'no se envió nada para llegar hasta aquí');
});

test('SOCI-59 · caída entre retirar la marca y cerrar la reserva: la reserva sigue abierta y se puede resolver otra vez', async t => {
  const o = await bloqueadaPorReserva(t);
  const bitacora = join(o.carpeta, 'reels', o.id, 'bitacora.jsonl');
  const marca = () => readdirSync(join(o.carpeta, 'cache-0.05'), { recursive: true }).filter(f => String(f).endsWith('referencia-detalle.enviado')).length;
  assert.equal(marca(), 1);
  // La bitácora deja de aceptar escrituras justo después de retirar la marca: el proceso «cae» antes de cerrar la reserva.
  chmodSync(bitacora, 0o400);
  await assert.rejects(o.productor.decidir(o.id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada', importeUsd: 0.02 }));
  chmodSync(bitacora, 0o600);
  assert.equal(marca(), 0, 'la marca ya se retiró');
  assert.equal(await o.almacen.conExpediente(o.id, s => s.reservasDeModeloUsd!()), 0.03, 'la reserva sigue abierta y contada');
  const resuelta = await o.productor.decidir(o.id, { ...persona, tipo: 'resolver_reserva', resultado: 'cobrada', importeUsd: 0.02 });
  assert.equal(resuelta.bloqueo, undefined);
  assert.deepEqual([resuelta.gasto.gemini.modelosUsd, resuelta.gasto.gemini.reservas?.abiertasUsd], [0.02, 0]);
});

test('SOCI-64 · los importes de reservas usan la precisión del registro en toda la vista y la suma cuadra con el detalle (dos reservas)', async () => {
  const { importesDeReservas } = await import('../src/aplicacion/productor/comandaReel.js');
  const reservas = [
    { reservaId: 'a', taskId: 'referencia:detalle', estimadoUsd: 0.0220605, estado: 'abierta' as const, repetirUsd: 0.0220605 },
    { reservaId: 'b', taskId: 'referencia:cotejo', estimadoUsd: 0.03, estado: 'abierta' as const, repetirUsd: 0.03 },
    { reservaId: 'c', taskId: 'referencia:video', estimadoUsd: 0.01, estado: 'liquidada' as const, cargoUsd: 0.012345679 },
  ];
  const t = importesDeReservas(reservas, 0.012345679);
  assert.equal(t.abiertasUsd, 0.0520605, 'no 0,0521');
  assert.equal(t.repetirUsd, 0.0520605);
  assert.equal(t.liquidadasUsd, 0.012345679);
  assert.equal(t.comprometidoUsd, 0.0644061790);
  const { redondearUsd } = await import('../src/aplicacion/reel/presupuestoDeModelos.js');
  assert.equal(t.abiertasUsd, redondearUsd(reservas.filter(r => r.estado === 'abierta').reduce((s, r) => s + r.estimadoUsd, 0)), 'cuadra con el detalle');
});
