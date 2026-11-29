import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ComandaDeReel, ErrorDeComanda, PARADAS_DE_COMANDA, aplicarCambioDeMezcla, aplicarCambioDePlato, aprobacionVigente,
  aprobarParada, crearComanda, huellasDeParadas, mostrarParada, siguientePasoDeComanda,
  type HuellasDeParadas, type InsumosDeHuellas, type ParadaDeComanda,
} from '../src/dominio/reel/comanda.js';
import { ExpedienteDeReel } from '../src/dominio/reel/expediente.js';
import { huella } from '../src/dominio/reel/huella.js';
import { huella as huellaDeGeneracion } from '../src/aplicacion/reel/prepararGeneracion.js';
import { MENSAJE_HUELLA_OBSOLETA, registrarActivo, type EntradaDeActivo } from '../src/dominio/reel/tableroDeActivos.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import type { ElementoDelInventario } from '../src/dominio/brief.js';
import type { EffectRecipe } from '../src/dominio/reel/contratos/montaje.js';

const F = '2026-11-29T10:00:00.000Z';
const F2 = '2026-11-29T11:00:00.000Z';
const sha = (n: number) => n.toString(16).padStart(64, '0');

const chuleton: ElementoDelInventario[] = [
  { nombre: 'chuletón', estado: 'a la brasa', recuento: 1, origen: 'NOTA' },
  { nombre: 'pimientos', estado: 'asados', recuento: null, origen: 'FOTO' },
];
const confirmado = (elementos: ElementoDelInventario[]) => ({
  estado: 'CONFIRMADO' as const, elementos, huella: huellaDelInventario(elementos), confirmadoEn: F, confirmadoPor: { via: 'web' as const },
});

function nueva(mezcla: Record<string, unknown> = { rotulos: [{ rotuloId: 'r1', texto: 'Chuletón a la brasa' }], audio: { pistaId: 'pista-1' }, efectos: [] }): ComandaDeReel {
  return crearComanda({
    reelId: 'reel-1', privacidad: 'sintetico', local: 'torre-de-vega', marca: 'Torre de Vega',
    nota: 'Chuletón a la brasa con pimientos asados y tarta de queso.',
    referencia: { ruta: 'referencias/ref.mp4', duracionS: 14 },
    platos: [
      { platoId: 'chuleton', nombre: 'Chuletón', inventario: confirmado(chuleton), foto: 'fotos/chuleton.jpg' },
      { platoId: 'postre', nombre: 'Tarta de queso', inventario: confirmado([{ nombre: 'tarta de queso', estado: 'horneada', recuento: 1, origen: 'NOTA' }]) },
    ],
    mezcla,
  });
}

const INSUMOS: InsumosDeHuellas = {
  analisis: sha(1), huellaDelLote: sha(2), gastoEstimadoUsd: 3.2, solicitudFotogramas: sha(3), shaFotogramas: [sha(4)],
  solicitudControl: sha(5), estimadoTandaUsd: 4.8, shaBrutos: [sha(6)], shaMaster: sha(7), huellaInforme: sha(8),
};

const hs = (c: ComandaDeReel) => huellasDeParadas(c, INSUMOS);

const decision = (h: HuellasDeParadas, p: ParadaDeComanda, extra: Record<string, unknown> = {}) =>
  ({ huella: h[p], persona: 'Ana', via: 'web' as const, fecha: F, ...(p === 'concepto' ? { conceptoId: 'c2' } : {}), ...extra });

/** Muestra y aprueba las paradas en orden hasta `hasta` (incluida). */
function aprobarHasta(c: ComandaDeReel, hasta: ParadaDeComanda, insumos = INSUMOS): ComandaDeReel {
  let actual = c;
  for (const p of PARADAS_DE_COMANDA) {
    const h = huellasDeParadas(actual, insumos);
    if (aprobacionVigente(actual, p, h)) continue;
    actual = mostrarParada(actual, p, h, { resumen: p }, F).comanda;
    actual = aprobarParada(actual, p, decision(h, p), h).comanda;
    if (p === hasta) break;
  }
  return actual;
}

const conMaster = (c: ComandaDeReel): ComandaDeReel => ComandaDeReel.parse({
  ...c, master: { ruta: 'master/v1.mp4', sha256: sha(7) }, informeCriticos: { ruta: 'criticos/v1.json', sha256: sha(8) },
});

function codigo(fn: () => unknown, esperado: string, mensaje?: string | RegExp) {
  assert.throws(fn, (e: unknown) => {
    assert.ok(e instanceof ErrorDeComanda, String(e));
    assert.equal(e.codigo, esperado);
    if (typeof mensaje === 'string') assert.equal(e.message, mensaje);
    else if (mensaje) assert.match(e.message, mensaje);
    return true;
  });
}

const activo = (id: string, n: number, platoId: string, tipo: 'fotograma_nano' | 'bruto_magi', derivadoDe?: string[]): EntradaDeActivo => ({
  activoId: id, ruta: `/x/${id}`, sha256: sha(100 + n), medidas: { ancho: 1080, alto: 1920 }, licencia: 'propia',
  procedencia: { tipo, fuente: `req-${n}`, platoId, planoId: `plano-${platoId}`, ...(derivadoDe ? { derivadoDe } : {}) },
});

describe('comanda del reel: contrato', () => {
  it('crearComanda copia la mezcla inicial y arranca en análisis con las cuatro paradas vacías', () => {
    const c = nueva();
    assert.equal(c.paso, 'analisis');
    assert.deepEqual(c.mezcla, c.entrada.mezcla);
    assert.deepEqual(Object.keys(c.paradas), ['concepto', 'fotogramas', 'control_tanda', 'master']);
    assert.deepEqual(c.paradas.master.rechazos, []);
    assert.deepEqual(c.tablero, { activos: [] });
    assert.equal(c.versionMaster, 0);
  });

  it('el expediente admite comanda opcional (los antiguos siguen valiendo)', () => {
    const base = { reelId: 'reel-1', revisionHash: sha(9), privacidad: 'sintetico', contenido: {} };
    assert.equal(ExpedienteDeReel.parse(base).comanda, undefined);
    const conComanda = ExpedienteDeReel.parse({ ...base, comanda: nueva() });
    assert.equal(conComanda.comanda?.entrada.reelId, 'reel-1');
  });

  it('la cola única de peticiones guarda una petición de gasto de la crítica (escalado a Argon)', () => {
    const c = ComandaDeReel.parse({
      ...nueva(),
      peticiones: [{ id: 'p1', origen: 'critica', peticion: { tipo: 'gasto', objetivo: 'Escalar a Argon', estimadoUsd: 0.4, taskId: 't1' } }],
    });
    assert.equal(c.peticiones[0]?.estado, 'pendiente');
    assert.throws(() => ComandaDeReel.parse({ ...c, peticiones: [...c.peticiones, c.peticiones[0]] }), /única/);
  });

  it('la huella canónica vive en el dominio y la generación la reexporta (un solo algoritmo)', () => {
    assert.equal(huellaDeGeneracion, huella);
    assert.equal(huella({ b: 1, a: [2, 3] }), huella({ a: [2, 3], b: 1 }));
  });
});

describe('comanda del reel: huellas encadenadas', () => {
  it('la huella de los fotogramas incluye la aprobación del concepto (concepto elegido)', () => {
    const c = nueva();
    const aprobada = aprobarHasta(c, 'concepto');
    assert.equal(hs(aprobada).concepto, hs(c).concepto);
    assert.notEqual(hs(aprobada).fotogramas, hs(c).fotogramas);
  });

  it('las cuatro huellas son distintas y deterministas', () => {
    const h = huellasDeParadas(nueva(), INSUMOS);
    assert.equal(new Set(Object.values(h)).size, 4);
    assert.deepEqual(huellasDeParadas(nueva(), { ...INSUMOS }), h);
  });

  it('caducar una parada caduca las descendientes y solo esas', () => {
    const h = huellasDeParadas(nueva(), INSUMOS);
    const otroAnalisis = huellasDeParadas(nueva(), { ...INSUMOS, analisis: sha(11) });
    for (const p of PARADAS_DE_COMANDA) assert.notEqual(otroAnalisis[p], h[p], p);
    const otroControl = huellasDeParadas(nueva(), { ...INSUMOS, solicitudControl: sha(15) });
    assert.equal(otroControl.concepto, h.concepto);
    assert.equal(otroControl.fotogramas, h.fotogramas);
    assert.notEqual(otroControl.control_tanda, h.control_tanda);
    assert.notEqual(otroControl.master, h.master);
  });

  it('una aprobación vale solo para la huella vigente; al caducar la 1, la 2 deja de estar vigente', () => {
    const c = aprobarHasta(nueva(), 'fotogramas');
    const h = huellasDeParadas(c, INSUMOS);
    assert.ok(aprobacionVigente(c, 'concepto', h));
    assert.ok(aprobacionVigente(c, 'fotogramas', h));
    const h2 = huellasDeParadas(c, { ...INSUMOS, huellaDelLote: sha(12) });
    assert.equal(aprobacionVigente(c, 'concepto', h2), undefined);
    assert.equal(aprobacionVigente(c, 'fotogramas', h2), undefined);
  });

  it('la mezcla solo entra en la huella del máster', () => {
    const c = nueva();
    const otra = ComandaDeReel.parse({ ...c, mezcla: { ...c.mezcla, audio: { pistaId: 'pista-2' } } });
    const [a, b] = [huellasDeParadas(c, INSUMOS), huellasDeParadas(otra, INSUMOS)];
    assert.deepEqual([b.concepto, b.fotogramas, b.control_tanda], [a.concepto, a.fotogramas, a.control_tanda]);
    assert.notEqual(b.master, a.master);
  });

  it('las desviaciones aceptadas entran en la huella del máster', () => {
    const c = nueva();
    const otra = ComandaDeReel.parse({ ...c, desviacionesAceptadas: [{ tramo: 't1', banda: 'b1', motivo: 'Luz cálida pedida', anula: ['luz'] }] });
    assert.notEqual(huellasDeParadas(otra, INSUMOS).master, huellasDeParadas(c, INSUMOS).master);
  });
});

describe('comanda del reel: aprobación de paradas', () => {
  it('vía ausente o no humana: CONFIRMACIÓN RECHAZADA', () => {
    const h = huellasDeParadas(nueva(), INSUMOS);
    const c = mostrarParada(nueva(), 'concepto', h, undefined, F).comanda;
    codigo(() => aprobarParada(c, 'concepto', decision(h, 'concepto', { via: undefined }), h), 'SIN_VIA', 'CONFIRMACIÓN RECHAZADA: sin vía de usuario.');
    codigo(() => aprobarParada(c, 'concepto', decision(h, 'concepto', { via: 'script' }), h), 'SIN_VIA', 'CONFIRMACIÓN RECHAZADA: sin vía de usuario.');
  });

  it('huella obsoleta: REVISION_OBSOLETA con el mismo texto del Productor de posts', () => {
    const h = huellasDeParadas(nueva(), INSUMOS);
    const c = mostrarParada(nueva(), 'concepto', h, undefined, F).comanda;
    const vigentes = huellasDeParadas(c, { ...INSUMOS, gastoEstimadoUsd: 9 });
    codigo(() => aprobarParada(c, 'concepto', decision(h, 'concepto'), vigentes), 'REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
    codigo(() => aprobarParada(c, 'concepto', decision(vigentes, 'concepto'), vigentes), 'REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  });

  it('aprobar la parada 2 sin la 1 vigente queda bloqueado; una parada ya aprobada o no mostrada está fuera de paso', () => {
    const c = nueva();
    const h = huellasDeParadas(c, INSUMOS);
    codigo(() => aprobarParada(c, 'fotogramas', decision(h, 'fotogramas'), h), 'FUERA_DE_PASO', /concepto/);
    codigo(() => mostrarParada(c, 'fotogramas', h, undefined, F), 'FUERA_DE_PASO', /concepto/);
    codigo(() => aprobarParada(c, 'concepto', decision(h, 'concepto'), h), 'FUERA_DE_PASO', /no está pendiente/);
    const aprobada = aprobarHasta(c, 'concepto');
    codigo(() => aprobarParada(aprobada, 'concepto', decision(h, 'concepto'), h), 'FUERA_DE_PASO', /ya está aprobada/);
  });

  it('el concepto exige conceptoId y confirma los inventarios con la vía; registra la aprobación en la bitácora', () => {
    const h = huellasDeParadas(nueva(), INSUMOS);
    const c = mostrarParada(nueva(), 'concepto', h, { conceptos: ['c1', 'c2'] }, F).comanda;
    codigo(() => aprobarParada(c, 'concepto', { ...decision(h, 'concepto'), conceptoId: undefined }, h), 'FALTA_CONCEPTO');
    const r = aprobarParada(c, 'concepto', decision(h, 'concepto', { via: 'terminal', fecha: F2 }), h);
    assert.deepEqual(r.comanda.paradas.concepto.aprobacion, { huella: h.concepto, persona: 'Ana', via: 'terminal', fecha: F2, conceptoId: 'c2' });
    for (const plato of r.comanda.entrada.platos) {
      assert.equal(plato.inventario.estado, 'CONFIRMADO');
      assert.deepEqual(plato.inventario.confirmadoPor, { via: 'terminal' });
      assert.equal(plato.inventario.confirmadoEn, F2);
    }
    assert.equal(huellasDeParadas(r.comanda, INSUMOS).concepto, h.concepto, 'confirmar no cambia la huella aprobada');
    assert.equal(r.comanda.paso, 'generacion');
    assert.deepEqual(r.eventos.map((e) => [e.tipo, e.quien, e.registro]), [['parada_aprobada', 'usuario', 'CONFIRMACION']]);
  });
});

describe('comanda del reel: invalidación selectiva', () => {
  function avanzada(): ComandaDeReel {
    let c = nueva();
    for (const e of [
      activo('f-chu', 1, 'chuleton', 'fotograma_nano'), activo('b-chu', 2, 'chuleton', 'bruto_magi', ['f-chu']),
      activo('f-pos', 3, 'postre', 'fotograma_nano'), activo('b-pos', 4, 'postre', 'bruto_magi', ['f-pos']),
    ]) c = { ...c, tablero: registrarActivo(c.tablero, e, F).tablero };
    return aprobarHasta(conMaster(c), 'master');
  }

  it('cambio de plato: caducan las cuatro huellas, sus fotogramas y brutos, el máster y todas las aprobaciones', () => {
    const c = avanzada();
    const antes = huellasDeParadas(c, INSUMOS);
    const nuevos = [...chuleton, { nombre: 'chimichurri', estado: 'en salsera', recuento: 1, origen: 'NOTA' as const }];
    const r = aplicarCambioDePlato(c, 'chuleton', { elementos: nuevos }, F2);
    const despues = huellasDeParadas(r.comanda, INSUMOS);
    for (const p of PARADAS_DE_COMANDA) {
      assert.notEqual(despues[p], antes[p], p);
      assert.equal(r.comanda.paradas[p].aprobacion, undefined, p);
      assert.equal(aprobacionVigente(r.comanda, p, despues), undefined, p);
    }
    assert.deepEqual(r.invalidado, {
      platoId: 'chuleton', planos: ['plano-chuleton'], activos: ['f-chu', 'b-chu'], paradas: ['concepto', 'fotogramas', 'control_tanda', 'master'],
    });
    const obsoletos = r.comanda.tablero.activos.filter((a) => a.obsoleto).map((a) => a.activoId);
    assert.deepEqual(obsoletos, ['f-chu', 'b-chu']);
    assert.ok(r.comanda.master?.obsoleto);
    assert.ok(r.comanda.informeCriticos?.obsoleto);
    assert.equal(r.comanda.versionMaster, c.versionMaster + 1);
    assert.equal(r.comanda.paso, 'direccion');
    assert.ok(r.eventos.some((e) => e.tipo === 'activo_invalidado' && e.activoId === 'b-chu'));
    assert.ok(r.eventos.some((e) => e.tipo === 'aprobacion_invalidada' && e.parada === 'master'));
  });

  it('un elemento nuevo del inventario queda sin confirmar y bloquea la generación hasta la parada 1', () => {
    const c = avanzada();
    const nuevos = [...chuleton, { nombre: 'chimichurri', estado: 'en salsera', recuento: 1, origen: 'NOTA' as const }];
    const r = aplicarCambioDePlato(c, 'chuleton', { elementos: nuevos }, F2);
    assert.deepEqual(r.inventario, { anadidos: ['chimichurri'], quitados: [], cambiados: [] });
    const plato = r.comanda.entrada.platos.find((p) => p.platoId === 'chuleton')!;
    assert.equal(plato.inventario.estado, 'PROPUESTO');
    assert.equal(plato.inventario.huella, huellaDelInventario(nuevos));
    const h = huellasDeParadas(r.comanda, INSUMOS);
    assert.equal(siguientePasoDeComanda(r.comanda, h), 'direccion');
    codigo(() => mostrarParada(r.comanda, 'fotogramas', h, undefined, F2), 'FUERA_DE_PASO');
    const reconfirmada = aprobarHasta(r.comanda, 'concepto');
    assert.equal(reconfirmada.entrada.platos.find((p) => p.platoId === 'chuleton')!.inventario.estado, 'CONFIRMADO');
    assert.equal(siguientePasoDeComanda(reconfirmada, hs(reconfirmada)), 'generacion');
  });

  it('un plato desconocido o un cambio vacío se rechazan', () => {
    codigo(() => aplicarCambioDePlato(nueva(), 'nada', { nombre: 'x' }, F), 'PLATO_DESCONOCIDO');
    codigo(() => aplicarCambioDePlato(nueva(), 'chuleton', {}, F), 'DATOS_NO_VALIDOS');
  });

  it('cambio de mezcla (rótulo): solo cambia la huella del máster; conserva fotogramas, brutos y aprobaciones 1-3', () => {
    const c = avanzada();
    const antes = huellasDeParadas(c, INSUMOS);
    const r = aplicarCambioDeMezcla(c, { tipo: 'rotulo', rotulo: { rotuloId: 'r1', texto: 'Chuletón con pimientos asados' } }, F2);
    const despues = huellasDeParadas(r.comanda, INSUMOS);
    assert.deepEqual([despues.concepto, despues.fotogramas, despues.control_tanda], [antes.concepto, antes.fotogramas, antes.control_tanda]);
    assert.notEqual(despues.master, antes.master);
    for (const p of ['concepto', 'fotogramas', 'control_tanda'] as const) assert.ok(aprobacionVigente(r.comanda, p, despues), p);
    assert.equal(r.comanda.paradas.master.aprobacion, undefined);
    assert.deepEqual(r.comanda.tablero, c.tablero);
    assert.deepEqual(r.comanda.entrada, c.entrada);
    assert.ok(r.comanda.master?.obsoleto);
    assert.ok(r.comanda.informeCriticos?.obsoleto);
    assert.deepEqual(r.invalidado, { paradas: ['master'] });
    assert.equal(r.comanda.mezcla.rotulos[0]?.texto, 'Chuletón con pimientos asados');
    assert.equal(r.comanda.paso, 'montaje');
    assert.equal(siguientePasoDeComanda(r.comanda, despues), 'montaje');
  });

  it('cambio de audio: mismo alcance que el rótulo', () => {
    const c = avanzada();
    const r = aplicarCambioDeMezcla(c, { tipo: 'audio', audio: { pistaId: 'pista-2', gananciaDb: -3 } }, F2);
    const [a, b] = [huellasDeParadas(c, INSUMOS), huellasDeParadas(r.comanda, INSUMOS)];
    assert.equal(b.control_tanda, a.control_tanda);
    assert.notEqual(b.master, a.master);
    assert.deepEqual(r.comanda.mezcla.audio, { pistaId: 'pista-2', gananciaDb: -3 });
  });

  it('un rótulo con un reclamo no confirmado se rechaza y la comanda no cambia', () => {
    const c = avanzada();
    codigo(() => aplicarCambioDeMezcla(c, { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'El mejor chuletón de Madrid' } }, F2), 'RECLAMO_NO_CONFIRMADO', /afirmación comercial/);
    codigo(() => aplicarCambioDeMezcla(c, { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Chuletón 45 €' } }, F2), 'RECLAMO_NO_CONFIRMADO', /precio/);
    codigo(() => aplicarCambioDeMezcla(c, { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'Tataki de chuletón' } }, F2), 'RECLAMO_NO_CONFIRMADO', /tataki/);
  });

  const efecto = (params: EffectRecipe['params'], extra: Partial<EffectRecipe> = {}): EffectRecipe => ({
    effectId: 'gl-transitions/DirectionalWipe', version: 'e7afea9', params, frameIn: 100, frameOut: 112, easing: 'ease-in-out',
    region: 'lienzo_completo', layerPriority: 0, license: 'MIT (gre)', purpose: 'Barre hacia el plato siguiente.',
    fallback: { effectId: 'xfade', version: '1.0.0' }, previewRef: 'preview/wipe.mp4', ...extra,
  });

  it('un efecto fuera del catálogo o con parámetros fuera de rango se rechaza', () => {
    const c = avanzada();
    codigo(() => aplicarCambioDeMezcla(c, { tipo: 'efecto', efecto: efecto({}, { effectId: 'glitch-gratis', version: '9' }) }, F2), 'EFECTO_NO_VALIDO', /lista blanca/);
    codigo(() => aplicarCambioDeMezcla(c, { tipo: 'efecto', efecto: efecto({ smoothness: 3 }) }, F2), 'EFECTO_NO_VALIDO', /smoothness/);
  });

  it('un efecto válido o su cambio de intensidad produce revisión nueva solo del máster', () => {
    const c = avanzada();
    const r1 = aplicarCambioDeMezcla(c, { tipo: 'efecto', efecto: efecto({ smoothness: 0.3 }) }, F2);
    const r2 = aplicarCambioDeMezcla(r1.comanda, { tipo: 'efecto', indice: 0, efecto: efecto({ smoothness: 0.6 }) }, F2);
    assert.equal(r2.comanda.mezcla.efectos.length, 1);
    const [h1, h2] = [huellasDeParadas(r1.comanda, INSUMOS), huellasDeParadas(r2.comanda, INSUMOS)];
    assert.notEqual(h2.master, h1.master);
    assert.equal(h2.control_tanda, h1.control_tanda);
    codigo(() => aplicarCambioDeMezcla(r1.comanda, { tipo: 'efecto', indice: 4, efecto: efecto({}) }, F2), 'DATOS_NO_VALIDOS');
  });
});

describe('comanda del reel: parada del máster y mezcla inicial', () => {
  const tres = () => aprobarHasta(nueva(), 'control_tanda');

  it('sin máster o sin informe vigentes, la parada 4 está fuera de paso', () => {
    const c = tres();
    codigo(() => mostrarParada(c, 'master', hs(c), undefined, F), 'FUERA_DE_PASO', /máster/);
    const soloMaster = ComandaDeReel.parse({ ...c, master: { ruta: 'm.mp4', sha256: sha(7) } });
    codigo(() => mostrarParada(soloMaster, 'master', hs(soloMaster), undefined, F), 'FUERA_DE_PASO', /informe/);
  });

  it('caso 1: tras un cambio de mezcla, el máster obsoleto no se puede mostrar ni aprobar aunque su sha dé una huella válida', () => {
    const c = conMaster(tres());
    const mostrada = mostrarParada(c, 'master', hs(c), undefined, F).comanda;
    const r = aplicarCambioDeMezcla(mostrada, { tipo: 'audio', audio: { pistaId: 'pista-2' } }, F2);
    assert.equal(r.comanda.paradas.master.huellaMostrada, undefined);
    const h = hs(r.comanda);
    codigo(() => mostrarParada(r.comanda, 'master', h, undefined, F2), 'FUERA_DE_PASO', /máster/);
    const forzada = { ...r.comanda, paradas: { ...r.comanda.paradas, master: { ...r.comanda.paradas.master, huellaMostrada: h.master } } };
    codigo(() => aprobarParada(forzada, 'master', decision(h, 'master'), h), 'FUERA_DE_PASO', /máster/);
  });

  it('caso 2: cambiar la mezcla y volver a la anterior no resucita la parada mostrada', () => {
    const c = conMaster(tres());
    const mostrada = mostrarParada(c, 'master', hs(c), undefined, F).comanda;
    const ida = aplicarCambioDeMezcla(mostrada, { tipo: 'audio', audio: { pistaId: 'pista-2' } }, F2).comanda;
    const vuelta = aplicarCambioDeMezcla(ida, { tipo: 'audio', audio: { pistaId: 'pista-1' } }, F2).comanda;
    const h = hs(vuelta);
    assert.equal(h.master, hs(mostrada).master);
    assert.equal(vuelta.paradas.master.huellaMostrada, undefined);
    assert.equal(siguientePasoDeComanda(vuelta, h), 'montaje');
    codigo(() => aprobarParada(vuelta, 'master', decision(h, 'master'), h), 'FUERA_DE_PASO');
  });

  it('un cambio de plato borra la huella mostrada de las cuatro paradas', () => {
    const c = aprobarHasta(conMaster(nueva()), 'master');
    const r = aplicarCambioDePlato(c, 'postre', { nombre: 'Tarta de queso al horno' }, F2);
    for (const p of PARADAS_DE_COMANDA) assert.equal(r.comanda.paradas[p].huellaMostrada, undefined, p);
  });

  it('la mezcla inicial pasa por el mismo cotejo de rótulos y el mismo catálogo de efectos', () => {
    codigo(() => nueva({ rotulos: [{ rotuloId: 'r1', texto: 'El mejor chuletón de Madrid' }] }), 'RECLAMO_NO_CONFIRMADO', /afirmación comercial/);
    const fuera = {
      effectId: 'glitch-gratis', version: '9', params: {}, frameIn: 0, frameOut: 10, easing: 'lineal', region: 'lienzo_completo',
      layerPriority: 0, license: 'x', purpose: 'x', fallback: { effectId: 'xfade', version: '1.0.0' }, previewRef: 'p',
    };
    codigo(() => nueva({ efectos: [fuera] }), 'EFECTO_NO_VALIDO', /lista blanca/);
  });
});

describe('comanda del reel: siguiente paso y reanudación', () => {
  it('decide el paso según las aprobaciones vigentes y reanuda desde una comanda guardada', () => {
    const c = nueva();
    const h = huellasDeParadas(c, INSUMOS);
    assert.equal(siguientePasoDeComanda(c, h), 'analisis');
    assert.equal(siguientePasoDeComanda({ ...c, paso: 'direccion' }, h), 'direccion');
    assert.equal(siguientePasoDeComanda(mostrarParada(c, 'concepto', h, undefined, F).comanda, h), 'parada_concepto');
    const dos = aprobarHasta(c, 'fotogramas');
    assert.equal(siguientePasoDeComanda(dos, hs(dos)), 'generacion');
    const guardada = ComandaDeReel.parse(JSON.parse(JSON.stringify(dos)));
    assert.equal(siguientePasoDeComanda(guardada, hs(guardada)), 'generacion');
    assert.equal(siguientePasoDeComanda(mostrarParada(guardada, 'control_tanda', hs(guardada), undefined, F).comanda, hs(guardada)), 'parada_control_tanda');
    const tres = aprobarHasta(c, 'control_tanda');
    assert.equal(siguientePasoDeComanda(tres, hs(tres)), 'generacion');
    assert.equal(siguientePasoDeComanda({ ...tres, paso: 'montaje' }, hs(tres)), 'montaje');
    const conM = ComandaDeReel.parse({ ...tres, paso: 'montaje', master: { ruta: 'm.mp4', sha256: sha(7) } });
    assert.equal(siguientePasoDeComanda(conM, hs(conM)), 'critica');
    const conInforme = conMaster({ ...tres, paso: 'critica' });
    assert.equal(siguientePasoDeComanda(conInforme, hs(conInforme)), 'parada_master');
    const cuatro = aprobarHasta(conInforme, 'master');
    assert.equal(cuatro.paso, 'entrega');
    assert.equal(siguientePasoDeComanda(cuatro, hs(cuatro)), 'entrega');
    const entregada = ComandaDeReel.parse({ ...cuatro, entrega: { ruta: 'entrega/reel-1', sha256: sha(20) } });
    assert.equal(siguientePasoDeComanda(entregada, hs(entregada)), 'entregado');
    assert.equal(siguientePasoDeComanda({ ...entregada, paso: 'bloqueado' }, hs(entregada)), 'bloqueado');
  });

  it('mostrar una parada anota la huella mostrada y el contenido', () => {
    const c = nueva();
    const h = huellasDeParadas(c, INSUMOS);
    const r = mostrarParada(c, 'concepto', h, { conceptos: ['c1'] }, F);
    assert.equal(r.comanda.paradas.concepto.huellaMostrada, h.concepto);
    assert.deepEqual(r.comanda.paradas.concepto.contenido, { conceptos: ['c1'] });
    assert.equal(r.comanda.paso, 'parada_concepto');
    assert.deepEqual(r.eventos.map((e) => [e.tipo, e.quien, e.registro, e.huella]), [['parada_mostrada', 'productor', 'PARADA', h.concepto]]);
  });
});
