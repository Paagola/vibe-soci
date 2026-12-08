/**
 * SOCI-58 · Encargo de reel por planos (fase 1): esquema y validación cruzada, huella, estimación por planos, planificador,
 * conformidad y recorrido completo con el Productor simulado. Sin red ni gasto.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { crearEtapasSimuladas } from '../src/adaptadores/simulado/reel/etapasSimuladas.js';
import { GeneradorFotoReelSimulado } from '../src/adaptadores/simulado/reel/GeneradorFotoReelSimulado.js';
import { GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import { RevisorVisualReelSimulado } from '../src/adaptadores/simulado/reel/RevisorVisualReelSimulado.js';
import { aplicarEncargo } from '../src/aplicacion/reel/planDeDireccion.js';
import { crearProductorDeReel, type ProductorDeReel } from '../src/aplicacion/productor/comandaReel.js';
import { contratoDelMaster, estimarGastoDeComanda } from '../src/aplicacion/productor/piezasDeComandaReel.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { ComandaDeEntrada } from '../src/dominio/reel/comanda.js';
import { conformidadDelEncargo, EncargoDeReel, incidenciasDelEncargo } from '../src/dominio/reel/encargo.js';
import { huella } from '../src/dominio/reel/huella.js';
import type { PlanDeDireccionReel } from '../src/dominio/reel/contratos/direccion.js';
import { montarReel } from '../src/aplicacion/reel/montarReel.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';
import { planificarMontaje } from '../src/dominio/reel/planDeMontaje.js';
import { COSTE_HAPPY_WAN_720P, COSTE_HAPPY_WAN_720P_FASE_A } from '../src/dominio/reel/modelosDeVideo.js';

const REEL = 'reel-encargo';
const camara = (movimiento: string) => ({ tamano: 'Primer plano', angulo: 'Cenital', movimiento });
const encargoBase = {
  duracionFinalS: 15,
  planos: [
    { planoId: 'macro', platoId: 'coliflor', duracionS: 3, camara: camara('Empuje lento'), transicionSalida: { tipo: 'corte' } },
    { planoId: 'vertido', platoId: 'coliflor', duracionS: 4, camara: camara('Desplazamiento a la derecha'),
      transicionSalida: { tipo: 'coincidencia_de_forma', forma: 'arco de la salsa' } },
    { planoId: 'tres-cuartos', platoId: 'coliflor', duracionS: 4.5, camara: { tamano: 'Plano medio', angulo: 'Tres cuartos', movimiento: 'Fija' },
      transicionSalida: { tipo: 'corte' } },
    { planoId: 'cierre', platoId: 'coliflor', duracionS: 3.5, camara: { tamano: 'Plano general', angulo: 'Frontal', movimiento: 'Fija' } },
  ],
  sonido: [
    { desdeS: 0, hastaS: 6, pistaId: 'foley', descripcion: 'Fritura y roce' },
    { desdeS: 6, hastaS: 15, pistaId: 'ambiente', gananciaDb: -3 },
  ],
  tipografia: { familia: 'Bodoni Moda', archivo: 'bodoni-moda/BodoniModa[opsz,wght].ttf', color: '#F5E8D2' },
};
const pistas = [
  { pistaId: 'foley', ruta: 'sonido/foley.wav', licencia: 'Producción propia de Society', usoComercial: 'si' },
  { pistaId: 'ambiente', ruta: 'sonido/ambiente.wav', licencia: 'Producción propia de Society', usoComercial: 'si' },
];

async function fotoDe(carpeta: string, nombre: string): Promise<string> {
  const ruta = join(carpeta, 'fotos', `${nombre}.png`);
  await mkdir(join(carpeta, 'fotos'), { recursive: true });
  await sharp({ create: { width: 24, height: 40, channels: 3, background: '#d8c9a8' } }).png().toFile(ruta);
  return ruta;
}

const elementos = [{ nombre: 'coliflor asada', estado: 'glaseada', recuento: 1, origen: 'NOTA' as const }];
const comandaCon = (foto: string, encargo?: unknown, mezcla: Record<string, unknown> = {}) => ({
  reelId: REEL, privacidad: 'sintetico', local: 'umbral', marca: 'Umbral de Sal 52', nota: 'Coliflor con mantequilla de miso (plato ficticio).',
  referencia: { ruta: 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4', duracionS: 12.1 },
  platos: [{ platoId: 'coliflor', nombre: 'Coliflor con mantequilla de miso', foto,
    inventario: { estado: 'PROPUESTO', elementos, huella: huellaDelInventario(elementos) } }],
  mezcla: { rotulos: [{ rotuloId: 'r1', texto: 'Umbral de Sal' }], audio: null, efectos: [], ...mezcla },
  ...(encargo ? { encargo } : {}),
});

test('el encargo válido se normaliza y exige coherencia: suma, plato, forma, sonido y transiciones', () => {
  const ok = EncargoDeReel.parse(encargoBase);
  assert.equal(ok.planos[0]!.medio, 'video', 'vídeo por defecto');
  assert.deepEqual(incidenciasDelEncargo(ok, ['coliflor'], ['foley', 'ambiente']), []);
  const mal = (cambio: (e: typeof encargoBase) => unknown, platos = ['coliflor'], pistasDe = ['foley', 'ambiente']) =>
    incidenciasDelEncargo(EncargoDeReel.parse(cambio(structuredClone(encargoBase))), platos, pistasDe);
  assert.match(mal(e => ({ ...e, duracionFinalS: 14 })).map(i => i.message).join(), /no coincide con la duración final/);
  assert.deepEqual(mal(e => e, ['otro'])[0]!.path, ['encargo', 'planos', 0, 'platoId']);
  assert.match(mal(e => { delete (e.planos[1]!.transicionSalida as { forma?: string }).forma; return e; }).map(i => i.message).join(), /qué forma se conserva/);
  assert.match(mal(e => { (e.planos[0]!.transicionSalida as { forma?: string }).forma = 'x'; return e; }).map(i => i.message).join(), /Solo la coincidencia de forma/);
  assert.match(mal(e => { (e.planos[3] as { transicionSalida?: unknown }).transicionSalida = { tipo: 'corte' }; return e; }).map(i => i.message).join(), /último plano/);
  // Fundido y barrido solapan segmentos y el montaje real aún no los renderiza: se rechazan al crear, con su campo.
  for (const tipo of ['fundido', 'barrido']) {
    const incidencias = mal(e => { (e.planos[2] as { transicionSalida?: unknown }).transicionSalida = { tipo, duracionFrames: 10 }; return e; });
    assert.match(incidencias.map(i => i.message).join(), /aún no se puede montar/);
    assert.deepEqual(incidencias[0]!.path, ['encargo', 'planos', 2, 'transicionSalida', 'tipo']);
  }
  assert.equal(EncargoDeReel.safeParse({ ...encargoBase, planos: [{ ...encargoBase.planos[0]!, accion: 'x'.repeat(501) }, ...encargoBase.planos.slice(1)] }).success, false, 'accion tiene tope');
  assert.equal(ComandaDeEntrada.safeParse(comandaCon('/f.png', encargoBase, { pistas: [{ pistaId: 'foley', ruta: '../../etc/passwd' }] })).success, false, 'pistas[].ruta no sale de su carpeta');
  assert.equal(ComandaDeEntrada.safeParse(comandaCon('/f.png', undefined, { audio: { pistaId: 'foley', ruta: 'sonido/../../x.wav' } })).success, false, 'audio.ruta tampoco');
  assert.match(mal(e => { e.sonido[1]!.desdeS = 5; return e; }).map(i => i.message).join(), /no pueden solaparse/);
  assert.match(mal(e => e, ['coliflor'], ['foley']).map(i => i.message).join(), /La pista ambiente no está en la mezcla/);
  assert.match(mal(e => { e.sonido[1]!.hastaS = 20; return e; }).map(i => i.message).join(), /sobrepasa la duración final/);
  assert.throws(() => EncargoDeReel.parse({ ...encargoBase, planos: [{ ...encargoBase.planos[0], duracionS: 60 }] }));
  assert.throws(() => EncargoDeReel.parse({ ...encargoBase, duracionFinalS: 20 }), /entre 12 y 15 s/);
  assert.throws(() => EncargoDeReel.parse({ ...encargoBase, duracionFinalS: 8 }), /entre 12 y 15 s/);
});

test('la comanda con encargo marca el campo concreto (path) y sin encargo conserva su huella', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'encargo-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const foto = await fotoDe(carpeta, 'coliflor');
  const error = ComandaDeEntrada.safeParse(comandaCon(foto, { ...encargoBase, duracionFinalS: 14 }, { pistas }));
  assert.equal(error.success, false);
  assert.deepEqual(error.error?.issues[0]?.path, ['encargo', 'planos']);
  const sinEncargo = ComandaDeEntrada.parse(comandaCon(foto));
  assert.equal('encargo' in sinEncargo, false, 'sin encargo no aparece la clave: la huella de las comandas anteriores no cambia');
  assert.equal('pistas' in sinEncargo.mezcla, false);
  const con = ComandaDeEntrada.parse(comandaCon(foto, encargoBase, { pistas }));
  assert.notEqual(huella(['comanda-reel', con]), huella(['comanda-reel', sinEncargo]), 'el encargo entra en la huella de entrada');
  const otro = ComandaDeEntrada.parse(comandaCon(foto, { ...encargoBase, duracionFinalS: 15, planos: encargoBase.planos.map((p, i) => i ? p : { ...p, duracionS: 3 }) }, { pistas }));
  assert.equal(huella(['comanda-reel', con]), huella(['comanda-reel', otro]), 'el mismo encargo da la misma huella');
  assert.equal(contratoDelMaster(con).duracionMinS, 14);
  assert.equal(contratoDelMaster(sinEncargo).duracionMinS, 11.1);
});

test('la estimación sale de los planos pedidos: un fotograma por plano y los segundos de cada plano en vídeo (Happy Wan 720p)', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'encargo-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const comanda = ComandaDeEntrada.parse(comandaCon(await fotoDe(carpeta, 'coliflor'), encargoBase, { pistas }));
  const analisis = {} as never; // con encargo no se lee la referencia
  const e = estimarGastoDeComanda(analisis, 0, COSTE_HAPPY_WAN_720P, comanda.encargo);
  assert.deepEqual(e.planos, [
    { planoId: 'macro', segundos: 3, usd: 0.3 }, { planoId: 'vertido', segundos: 4, usd: 0.4 },
    { planoId: 'tres-cuartos', segundos: 5, usd: 0.5 }, { planoId: 'cierre', segundos: 4, usd: 0.4 },
  ]);
  assert.equal(e.segundosTanda, 16);
  assert.equal(e.higgsfieldControlUsd, 0.3);
  assert.equal(e.higgsfieldTandaUsd, 1.6);
  assert.equal(e.fotogramas, 4);
  assert.equal(e.modelo, 'happy-wan');
  assert.match(e.nota!, /por los planos del encargo/);
  const fotos = estimarGastoDeComanda(analisis, 0, COSTE_HAPPY_WAN_720P, EncargoDeReel.parse({ ...encargoBase, planos: encargoBase.planos.map(p => ({ ...p, medio: 'foto' })) }));
  assert.equal(fotos.higgsfieldUsd, 0, 'sin planos en vídeo no hay control ni tanda');
});

test('SOCI-60 · la estimación con encargo varía con los planos (array `planos` y su nota); sin encargo la nota dice que no depende de los platos', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'encargo-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const comanda = ComandaDeEntrada.parse(comandaCon(await fotoDe(carpeta, 'coliflor'), encargoBase, { pistas }));
  const analisis = {} as never;
  const completo = estimarGastoDeComanda(analisis, 0, COSTE_HAPPY_WAN_720P, comanda.encargo);
  const menos = estimarGastoDeComanda(analisis, 0, COSTE_HAPPY_WAN_720P, { ...comanda.encargo!, planos: comanda.encargo!.planos.slice(0, 2) });
  assert.ok(Array.isArray(completo.planos) && completo.planos.length === 4 && menos.planos!.length === 2);
  assert.ok(menos.totalUsd < completo.totalUsd, 'quitar planos baja el estimado');
  assert.ok(menos.fotogramas === 2 && completo.fotogramas === 4);
  assert.ok(completo.nota && menos.nota);
  assert.equal(completo.tipo, 'estimado');
});

const borradorDe = (ids: string[], medio: 'video' | 'foto' = 'video') => ids.map((shotId, i) => ({
  tramoId: 't1', bandaId: 'b1', inicioFrame: i * 10, elementos: ['coliflor asada'],
  contrato: { shotId, medio, duration: { targetFrames: 99, fps: 25 }, camera: { size: 'x', angle: 'y', movement: 'z' }, sourceAssets: ['foto:otra'], subjectIdentity: 'otra' },
})) as never[];

const aplicar = (planos: unknown[], e: EncargoDeReel, activos: string[]) =>
  aplicarEncargo(planos as never[], e, activos) as unknown as PlanDeDireccionReel['planos'];

test('aplicarEncargo fija fotogramas, cámara, fuentes y transición, y devuelve al Director lo que no cumple', () => {
  const encargo = EncargoDeReel.parse(encargoBase);
  const activos = ['foto:coliflor', 'ref:coliflor:0', 'foto:otro'];
  const planos = aplicar(borradorDe(['cierre', 'macro', 'vertido', 'tres-cuartos']), encargo, activos);
  assert.deepEqual(planos.map(p => p.contrato.shotId), ['macro', 'vertido', 'tres-cuartos', 'cierre'], 'en el orden del encargo');
  assert.deepEqual(planos.map(p => [p.inicioFrame, p.contrato.duration.targetFrames]), [[0, 75], [75, 100], [175, 113], [288, 87]]);
  assert.deepEqual(planos[1]!.contrato.camera, { size: 'Primer plano', angle: 'Cenital', movement: 'Desplazamiento a la derecha' });
  assert.deepEqual(planos.map(p => p.contrato.sourceAssets), Array(4).fill(['foto:coliflor', 'ref:coliflor:0']), 'las mismas referencias en todos los planos del plato');
  assert.deepEqual(planos.map(p => p.transicion), [
    { tipo: 'corte', duracionFrames: 0 }, { tipo: 'coincidencia_de_forma', duracionFrames: 0, forma: 'arco de la salsa' },
    { tipo: 'corte', duracionFrames: 0 }, undefined,
  ]);
  assert.throws(() => aplicarEncargo(borradorDe(['macro', 'vertido', 'tres-cuartos']), encargo, activos), /Falta el plano cierre/);
  assert.throws(() => aplicarEncargo(borradorDe(['macro', 'vertido', 'tres-cuartos', 'cierre', 'extra']), encargo, activos), /extra no está en el encargo/);
  assert.throws(() => aplicarEncargo(borradorDe(['macro', 'vertido', 'tres-cuartos', 'cierre'], 'foto'), encargo, activos), /macro\.medio: el encargo pide vídeo/);
  assert.throws(() => aplicarEncargo(borradorDe(['macro', 'vertido', 'tres-cuartos', 'cierre']), encargo, ['foto:otro']), /no tiene foto en la comanda/);
});

test('la conformidad compara pedido y plan, con motivos en español', () => {
  const encargo = EncargoDeReel.parse(encargoBase);
  const pendiente = conformidadDelEncargo(encargo, undefined);
  assert.equal(pendiente.estado, 'pendiente');
  assert.ok(pendiente.planos.every(p => p.estado === 'pendiente' && p.plan === null));
  assert.deepEqual(pendiente.sonido, { cubiertoS: 15, huecos: [] });
  assert.deepEqual(pendiente.planos[1]!.pedido.transicion, { tipo: 'coincidencia_de_forma', duracionFrames: 0, forma: 'arco de la salsa' });
  assert.equal(pendiente.planos[3]!.pedido.transicion, null, 'el último plano no lleva transición');
  const planos = aplicar(borradorDe(['macro', 'vertido', 'tres-cuartos', 'cierre']), encargo, ['foto:coliflor']);
  const plan = { planos, rotulos: [{ spec: { familia: 'Bodoni Moda', archivo: 'bodoni-moda/BodoniModa[opsz,wght].ttf' } }] };
  const ok = conformidadDelEncargo(encargo, plan as never);
  // La coincidencia de forma se declara y se monta como corte, pero no se mide: nunca «cumple».
  assert.equal(ok.estado, 'declarada_sin_medir');
  assert.equal(ok.planos[1]!.estado, 'declarada_sin_medir');
  assert.match(ok.planos[1]!.motivo!, /no se mide/);
  assert.deepEqual(ok.planos.filter(p => p.estado === 'cumple').map(p => p.planoId), ['macro', 'tres-cuartos', 'cierre']);
  assert.deepEqual(ok.tipografia.aplicada, { familia: 'Bodoni Moda', archivo: 'bodoni-moda/BodoniModa[opsz,wght].ttf' });
  const roto = structuredClone(plan);
  roto.planos[0]!.contrato.duration.targetFrames = 100;
  roto.planos[2]!.contrato.camera.movement = 'otra';
  roto.rotulos[0]!.spec.familia = 'Lato';
  const r = conformidadDelEncargo(encargo, roto as never);
  assert.equal(r.estado, 'no_cumple');
  assert.match(r.planos[0]!.motivo!, /Dura 4 s y se pidieron 3 s/);
  assert.match(r.planos[2]!.motivo!, /cámara del plan no coincide/);
  assert.equal(r.planos[1]!.estado, 'declarada_sin_medir');
  const huecos = conformidadDelEncargo(EncargoDeReel.parse({ ...encargoBase, sonido: [{ desdeS: 2, hastaS: 5, pistaId: 'foley' }] }), undefined).sonido;
  assert.deepEqual(huecos, { cubiertoS: 3, huecos: [{ desdeS: 0, hastaS: 2 }, { desdeS: 5, hastaS: 15 }] });
});

class HappyWanSimulado extends GeneradorVideoMagiSimulado {
  readonly perfil = { modelo: 'happy-wan' as const, resolucion: '720p' as const, duracionControlS: 3 };
  override async estimar(p: { duracion: number }) { return Number((p.duracion * 0.1).toFixed(4)); }
}

async function recorrer(productor: ProductorDeReel, alParar: (vista: Awaited<ReturnType<ProductorDeReel['avanzarComanda']>>) => void = () => {}) {
  const paradas: string[] = [];
  let vista = await productor.avanzarComanda(REEL);
  for (let i = 0; i < 14 && vista.paso !== 'entregado'; i++) {
    const p = vista.paradaPendiente;
    assert.ok(p, `se detuvo sin parada en ${vista.paso}: ${vista.bloqueo?.motivo ?? ''}`);
    const fase = (p.contenido as { fase?: string }).fase;
    paradas.push(`${p.parada}${fase ? `/${fase}` : ''}`);
    alParar(vista);
    if (p.parada === 'concepto' && fase === 'inventario') await productor.decidir(REEL, { tipo: 'confirmar_inventario', revision: p.huella, persona: 'Ana', via: 'terminal' });
    else if (p.parada === 'concepto' && fase === 'lectura') await productor.decidir(REEL, { tipo: 'confirmar_lectura', revision: vista.lecturaReferencia!.huella, conservarIds: [], persona: 'Ana', via: 'terminal' });
    else {
      const conceptoId = p.parada === 'concepto' ? (p.contenido as { lote: { conceptos: { id: string }[] } }).lote.conceptos[0]!.id : undefined;
      await productor.decidir(REEL, { tipo: 'aprobar', parada: p.parada, revision: p.huella, persona: 'Ana', via: 'terminal', ...(conceptoId ? { conceptoId } : {}) });
    }
    vista = await productor.avanzarComanda(REEL);
  }
  return { vista, paradas };
}

async function taller(t: TestContext) {
  const carpeta = await mkdtemp(join(tmpdir(), 'encargo-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const video = new HappyWanSimulado();
  const etapas = crearEtapasSimuladas({
    almacen, carpetaDatos: carpeta, costeFotoUsd: 0.13, costeVideo: COSTE_HAPPY_WAN_720P,
    dobles: { foto: new GeneradorFotoReelSimulado({ costeUsd: 0.13 }), video, revisor: new RevisorVisualReelSimulado() },
  });
  const productor = crearProductorDeReel({ almacen, etapas, carpetaDatos: carpeta, ahora: () => new Date('2026-12-09T10:00:00.000Z') });
  // Los archivos de sonido deben existir al crear: relativos a la carpeta del reel.
  await mkdir(join(carpeta, 'reels', REEL, 'sonido'), { recursive: true });
  for (const n of ['foley', 'ambiente']) await writeFile(join(carpeta, 'reels', REEL, 'sonido', `${n}.wav`), 'RIFF');
  return { carpeta, almacen, etapas, video, productor, foto: await fotoDe(carpeta, 'coliflor') };
}

test('recorrido completo con encargo: 4 planos del mismo plato, 15 s, el plan refleja lo pedido y el máster cumple su contrato', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(comandaCon(tl.foto, encargoBase, { pistas }) as never);
  const inicial = await tl.productor.vista(REEL);
  assert.equal(inicial.encargo?.planos.length, 4, 'la vista devuelve el eco del encargo');
  assert.equal(inicial.conformidad?.estado, 'pendiente');
  const { vista, paradas } = await recorrer(tl.productor);
  assert.equal(vista.paso, 'entregado');
  assert.deepEqual(paradas, ['concepto/inventario', 'concepto/lectura', 'concepto/conceptos', 'fotogramas', 'control_tanda', 'master']);
  assert.equal(vista.conformidad?.estado, 'declarada_sin_medir', JSON.stringify(vista.conformidad?.planos.filter(p => p.estado !== 'cumple')));
  assert.deepEqual(vista.conformidad?.planos.filter(p => p.estado !== 'cumple').map(p => p.planoId), ['vertido']);
  assert.deepEqual(vista.conformidad!.planos.map(p => p.plan?.frames), [75, 100, 113, 87]);
  assert.equal(vista.gasto.estimado?.planos?.length, 4);
  assert.equal(vista.gasto.estimado?.modelo, 'happy-wan');
  // Una petición de vídeo por plano (más el control), todas con el modelo y la misma identidad de plato.
  const envios = tl.video.envios;
  assert.equal(envios.length, 5, 'control de 3 s y cuatro planos');
  assert.deepEqual(envios.map(e => e.peticion.duracion), [3, 3, 4, 5, 4]);
  assert.ok(envios.every(e => e.peticion.modelo === 'happy-wan' && e.peticion.resolucion === '720p' && e.peticion.audio === false));
  assert.equal(new Set(envios.map(e => e.clave)).size, 5, 'una clave de idempotencia por plano');
  // Mismas referencias en todos los planos del plato: primero el fotograma ancla (el del primer plano) y después el propio.
  assert.deepEqual(envios.map(e => e.peticion.fotogramas.map(f => f.etiqueta)), [['macro'], ['macro'], ['macro', 'vertido'], ['macro', 'tres-cuartos'], ['macro', 'cierre']]);
  assert.ok(envios.every(e => e.peticion.fotogramas[0]!.etiqueta === 'macro' && e.peticion.fotogramas[0]!.sha256 === envios[0]!.peticion.fotogramas[0]!.sha256));
  // Montaje: duración total del plan y transiciones del encargo en el paquete.
  const exp = await tl.almacen.leer(REEL);
  const paquete = JSON.parse(await readFile(exp.produccion!.montaje!.paquete.ruta, 'utf8')) as {
    manifest: { format: { durationFrames: number }; audioTracks: string[]; segments: { shotId: string; timelineInFrame: number; transitionIn: { id: string; durationFrames: number } }[] };
  };
  assert.equal(paquete.manifest.format.durationFrames, 375);
  assert.deepEqual(paquete.manifest.audioTracks, ['foley-t0', 'ambiente-t1'], 'un tramo de sonido por entrada de la mezcla');
  const mezcla = (paquete as unknown as { audio: Record<string, { inicioFrame: number; finFrame: number; gananciaDb: number; ruta: string }> }).audio;
  assert.deepEqual(Object.values(mezcla).map(a => [a.ruta, a.inicioFrame, a.finFrame, a.gananciaDb]), [['sonido/foley.wav', 0, 150, 0], ['sonido/ambiente.wav', 150, 375, -3]]);
  assert.deepEqual(vista.conformidad?.tipografia, { pedida: encargoBase.tipografia, aplicada: { familia: 'Bodoni Moda', archivo: 'bodoni-moda/BodoniModa[opsz,wght].ttf' } });
  assert.deepEqual(paquete.manifest.segments.map(s => [s.shotId, s.timelineInFrame, s.transitionIn.id, s.transitionIn.durationFrames]), [
    ['macro', 0, 'cut', 0], ['vertido', 75, 'cut', 0], ['tres-cuartos', 175, 'cut', 0], ['cierre', 288, 'cut', 0],
  ]);
  // El paquete que sale del Productor pasa por el planificador de montaje real (sin huecos ni solapes).
  const planificado = planificarMontaje(PaqueteDeMontaje.parse(paquete));
  assert.deepEqual(planificado.bandas[0]!.segmentos.map(s => [s.destino.desde, s.destino.hasta]), [[0, 75], [75, 175], [175, 288], [288, 375]]);
  // El montaje también comprueba el destino real de cada sonido: un enlace a una carpeta externa no llega a la mezcla.
  const externa = await mkdtemp(join(tmpdir(), 'externa-montaje-'));
  t.after(() => rm(externa, { recursive: true, force: true }));
  await writeFile(join(externa, 'secreto.wav'), 'RIFF');
  await symlink(externa, join(tl.carpeta, 'reels', REEL, 'sonido', 'enlace'));
  const conEnlace = structuredClone(paquete) as unknown as { audio: Record<string, { ruta: string }> };
  for (const a of Object.values(conEnlace.audio)) a.ruta = 'sonido/enlace/secreto.wav';
  await assert.rejects(montarReel(PaqueteDeMontaje.parse(conEnlace), {
    raiz: join(tl.carpeta, 'reels', REEL), salida: join(tl.carpeta, 'montaje-enlace'), version: 1, raicesDeSonido: [tl.carpeta],
  }, {} as never), /fuera de la carpeta de datos/);
});

test('el selector de tipografía ofrece las familias del catálogo con sus pesos', async () => {
  const { familiasDelCatalogo } = await import('../src/web/tipografiasDeReel.js');
  const familias = await familiasDelCatalogo(join(process.cwd(), 'recursos', 'tipografias'));
  assert.ok(familias.length > 5);
  const anybody = familias.find(f => f.familia === 'Anybody')!;
  assert.deepEqual(anybody.pesos, [100, 200, 300, 400, 500, 600, 700, 800, 900]);
  assert.ok(familias.every(f => f.familia && f.archivo && Array.isArray(f.pesos) && f.licencia));
  const bodoni = familias.find(f => f.familia === 'Bodoni Moda');
  assert.ok(bodoni, 'Bodoni Moda está en el catálogo');
});

test('cambiar el encargo tras crear la comanda es otra comanda: no reutiliza el expediente ni el plan', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(comandaCon(tl.foto, encargoBase, { pistas }) as never);
  await assert.rejects(tl.productor.crearComanda(comandaCon(tl.foto, { ...encargoBase, duracionFinalS: 15, sonido: [] }, { pistas }) as never));
});

const detalle = (re: RegExp) => (e: unknown) => re.test([(e as Error).message, ...((e as { detalles?: string[] }).detalles ?? [])].join(' '));

test('SOCI-58 revisión: al crear se rechaza lo que se descubriría después de pagar (fase A, rutas de sonido)', async t => {
  const tl = await taller(t);
  const { exigirEncargoAdmisible } = await import('../src/aplicacion/productor/piezasDeComandaReel.js');
  const entrada = ComandaDeEntrada.parse(comandaCon(tl.foto, encargoBase, { pistas }));
  await exigirEncargoAdmisible(entrada, COSTE_HAPPY_WAN_720P, tl.carpeta);
  // Fase A: un único vídeo de 3 s; 4 vídeos se rechazan con los motivos de la fase.
  await assert.rejects(exigirEncargoAdmisible(entrada, COSTE_HAPPY_WAN_720P_FASE_A, tl.carpeta), detalle(/fase A/));
  const fotosMenosUno = (duracionFinalS: number, d: number[]) => ComandaDeEntrada.parse(comandaCon(tl.foto, {
    ...encargoBase, duracionFinalS, sonido: [], planos: encargoBase.planos.map((p, i) => ({ ...p, medio: i === 3 ? 'video' : 'foto', duracionS: d[i], transicionSalida: undefined })),
  }, { pistas }));
  await exigirEncargoAdmisible(fotosMenosUno(12, [3, 3, 3, 3]), COSTE_HAPPY_WAN_720P_FASE_A, tl.carpeta);
  // 12,04 s con el vídeo en el último plano: ese plano absorbe el redondeo (76 fotogramas) y la fase A lo rechaza al crear, con su campo.
  await assert.rejects(exigirEncargoAdmisible(fotosMenosUno(12.04, [3, 3, 3, 3.04]), COSTE_HAPPY_WAN_720P_FASE_A, tl.carpeta), detalle(/encargo\.planos: .*75 fotogramas.*76/));
  await assert.rejects(exigirEncargoAdmisible(fotosMenosUno(12.04, [3, 3, 3, 3]), COSTE_HAPPY_WAN_720P_FASE_A, tl.carpeta), detalle(/encargo\.planos: .*76/));
  // Rutas de sonido: existentes, y con realpath dentro de la carpeta de datos.
  const con = (ruta: string) => ComandaDeEntrada.parse(comandaCon(tl.foto, encargoBase, { pistas: pistas.map(p => ({ ...p, ruta })) }));
  await assert.rejects(exigirEncargoAdmisible(con('/etc/hosts'), COSTE_HAPPY_WAN_720P, tl.carpeta), detalle(/fuera de la carpeta de datos/));
  await assert.rejects(exigirEncargoAdmisible(con('sonido/no-existe.wav'), COSTE_HAPPY_WAN_720P, tl.carpeta), detalle(/no existe el archivo de sonido/));
  await mkdir(join(tl.carpeta, 'subidas-reel'), { recursive: true });
  await writeFile(join(tl.carpeta, 'subidas-reel', 'a.wav'), 'RIFF');
  await exigirEncargoAdmisible(con(join(tl.carpeta, 'subidas-reel', 'a.wav')), COSTE_HAPPY_WAN_720P, tl.carpeta);
  // Un enlace simbólico dentro de los datos que apunta fuera no vale, ni absoluto ni relativo.
  const externa = await mkdtemp(join(tmpdir(), 'externa-'));
  t.after(() => rm(externa, { recursive: true, force: true }));
  await writeFile(join(externa, 'secreto.wav'), 'RIFF');
  await symlink(externa, join(tl.carpeta, 'subidas-reel', 'enlace'));
  await symlink(externa, join(tl.carpeta, 'reels', REEL, 'sonido', 'enlace'));
  await assert.rejects(exigirEncargoAdmisible(con(join(tl.carpeta, 'subidas-reel', 'enlace', 'secreto.wav')), COSTE_HAPPY_WAN_720P, tl.carpeta), detalle(/fuera de la carpeta de datos/));
  await assert.rejects(exigirEncargoAdmisible(con('sonido/enlace/secreto.wav'), COSTE_HAPPY_WAN_720P, tl.carpeta), detalle(/fuera de la carpeta de datos/));
  // Por la API del Productor la comanda con 4 vídeos y fase A tampoco se crea, ni se cambia la mezcla a un enlace externo.
  const fase = crearEtapasSimuladas({ almacen: tl.almacen, carpetaDatos: tl.carpeta, costeVideo: COSTE_HAPPY_WAN_720P_FASE_A });
  const p = crearProductorDeReel({ almacen: tl.almacen, etapas: fase, carpetaDatos: tl.carpeta });
  await assert.rejects(p.crearComanda(entrada as never), detalle(/fase A/));
  await tl.productor.crearComanda(comandaCon(tl.foto, encargoBase, { pistas }) as never);
  await assert.rejects(tl.productor.decidir(REEL, {
    tipo: 'cambiar_mezcla', via: 'web', persona: 'Ana',
    cambio: { tipo: 'audio', audio: { pistaId: 'x', ruta: join(tl.carpeta, 'subidas-reel', 'enlace', 'secreto.wav'), licencia: 'Propia', usoComercial: 'si' } },
  } as never), /fuera de la carpeta de datos/);
});

test('SOCI-58 revisión: la estimación usa los mismos fotogramas que el plan (el último plano absorbe el redondeo)', async () => {
  const { estimarGastoDeComanda } = await import('../src/aplicacion/productor/piezasDeComandaReel.js');
  const e = EncargoDeReel.parse({ ...encargoBase, duracionFinalS: 12.04, planos: encargoBase.planos.map(p => ({ ...p, duracionS: 3, transicionSalida: undefined })) });
  const est = estimarGastoDeComanda(undefined as never, 0, COSTE_HAPPY_WAN_720P, e);
  assert.deepEqual(est.planos!.map(p => p.segundos), [3, 3, 3, 4], 'el último plano dura 76 fotogramas y se cobra por segundos enteros');
});

test('SOCI-62: la parada 2 dice el modelo y la duración reales del control (Happy Wan, 3 s)', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(comandaCon(tl.foto, encargoBase, { pistas }) as never);
  const textos: string[] = [];
  await recorrer(tl.productor, v => { if (v.paradaPendiente?.parada === 'fotogramas') textos.push(JSON.stringify(v.paradaPendiente)); });
  assert.equal(textos.length, 1);
  assert.match(textos[0]!, /control Happy Wan de 3 s/);
  assert.doesNotMatch(textos[0]!, /control Magi de 4 s/);
});

test('SOCI-62: una fuente sin eje wght solo admite los pesos que declara el catálogo', async () => {
  const { familiasDelCatalogo, detallesDeTipografiaDeMarca } = await import('../src/aplicacion/reel/familiasTipograficas.js');
  const familias = await familiasDelCatalogo(join(process.cwd(), 'recursos', 'tipografias'));
  const prueba = (familia: string, archivo: string, peso?: number) => detallesDeTipografiaDeMarca({ familia, archivo, ...(peso !== undefined ? { peso } : {}) }, familias);
  assert.deepEqual(prueba('Lato', 'lato/Lato-Regular.ttf', 400), []);
  assert.deepEqual(prueba('Lato', 'lato/Lato-Bold.ttf', 700), []);
  assert.deepEqual(prueba('Lato', 'lato/Lato-Regular.ttf'), [], 'sin peso pedido, se usa el del archivo');
  const mal = prueba('Lato', 'lato/Lato-Regular.ttf', 700);
  assert.match(mal[0]!, /^encargo\.tipografia\.peso: 700 no es un peso de Lato.*admite 400/);
  assert.match(prueba('Bebas Neue', 'bebas-neue/BebasNeue-Regular.ttf', 1)[0]!, /encargo\.tipografia\.peso/);
  assert.deepEqual(prueba('Anybody', 'anybody/Anybody[wdth,wght].ttf', 500), [], 'con eje wght, múltiplos de 100 dentro del rango');
  assert.match(prueba('Anybody', 'anybody/Anybody[wdth,wght].ttf', 450)[0]!, /encargo\.tipografia\.peso/);
  assert.match(prueba('Lato', 'otra/Lato.ttf')[0]!, /no está en el catálogo/);
});

test('SOCI-62: el Productor rechaza una tipografía fuera de catálogo o con un peso no admitido, por cualquier vía', async t => {
  const tl = await taller(t);
  const con = (tipografia: unknown) => comandaCon(tl.foto, { ...encargoBase, tipografia }, { pistas }) as never;
  await assert.rejects(tl.productor.crearComanda(con({ familia: 'Comic Zorro', archivo: 'zorro.ttf' })), detalle(/encargo\.tipografia: Comic Zorro/));
  await assert.rejects(tl.productor.crearComanda(con({ familia: 'Bodoni Moda', archivo: '../../etc/passwd' })), detalle(/encargo\.tipografia/));
  await assert.rejects(tl.productor.crearComanda(con({ familia: 'Lato', archivo: 'lato/Lato-Regular.ttf', peso: 700 })), detalle(/encargo\.tipografia\.peso/));
  await assert.rejects(tl.almacen.leer(REEL), 'no se creó ningún expediente');
  await tl.productor.crearComanda(con({ familia: 'Lato', archivo: 'lato/Lato-Bold.ttf', peso: 700 }));
});
