import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import type { CriticaComparada, PlanAnotado } from '../src/dominio/reel/criticaComparada.js';
import {
  aplicarTechos, claveDeTecho, compararLuz, esEquivalente, EvidenciaComparada, type EvidenciaDeRotulo, type EvidenciaDeTramo,
  type MedidaDeBanda, puntuarMovimiento, puntuarTrayectoria, rejillaEsperada, techosDeEvidencia, UMBRAL_RIGIDEZ,
} from '../src/dominio/reel/evidenciaComparada.js';

const luzBase = (media: number, hex = '#806040'): MedidaDeBanda['luz'] => ({
  muestras: [0.1, 0.5, 0.9].map(t => ({ t, media, p10: Math.max(0, media - 30), p90: Math.min(255, media + 30) })),
  paleta: [{ hex, peso: 1 }],
  fraccionNegra: 0,
});

const banda = (over: Partial<MedidaDeBanda> = {}): MedidaDeBanda => ({
  movimiento: { direccion: 'izquierda', desplazamientoRel: -0.4, saleDeCuadro: true, energiaMedia: 0.04, rigidez: 0.85, duplicado: null, duplicadoDe: null },
  videoReal: { residuoLocal: 5, esVideoReal: true },
  luz: luzBase(80),
  ...over,
});

function tramo(over: Partial<EvidenciaDeTramo> = {}): EvidenciaDeTramo {
  const referencia = over.referencia === undefined ? banda() : over.referencia;
  const master = over.master === undefined ? banda() : over.master;
  const puntuacion = referencia && master ? puntuarMovimiento(referencia.movimiento, master.movimiento) : null;
  return {
    tramo: 'arrastre', banda: 'clover-club', tramoMaster: 'apertura', bandaReferencia: 'superior', segmentId: 'clover-club.apertura',
    tiempo: { referencia: { tIn: 0, tOut: 5.03 }, master: { tIn: 0, tOut: 4.6 } },
    fotogramas: [11, 57, 103],
    referencia, master,
    puntuacionMovimiento: puntuacion,
    puntuacionTrayectoria: referencia && master ? puntuarTrayectoria(referencia.movimiento, master.movimiento) : null,
    equivalente: referencia && master ? esEquivalente(referencia, master) : false,
    accionReferencia: 'Arrastra la copa por el pie hasta el borde izquierdo',
    luz: referencia && master ? compararLuz(referencia.luz, master.luz) : null,
    ...over,
  };
}

function rotulo(over: Partial<EvidenciaDeRotulo> = {}): EvidenciaDeRotulo {
  return {
    id: 'clover-club.apertura', texto: 'Clover Club', banda: 'clover-club', tramos: ['arrastre'], segmentId: 'clover-club.apertura',
    tipografia: {
      caja: { x: 141, y: 400, ancho: 272, alto: 33 }, alturaVersalPx: 32, anchoEsperadoPx: 271.5, alturaVersalEsperadaPx: 31.5,
      errorAnchoPct: 0.2, conforme: true, origenEsperado: 'modelo_fuente',
      fuenteEsperada: { familia: 'Montserrat', peso: 400, cuerpoPx: 45 }, fotogramas: [80, 90],
    },
    capas: [],
    ...over,
  };
}

const evidencia = (tramos: EvidenciaDeTramo[], rotulos: EvidenciaDeRotulo[] = []): EvidenciaComparada => EvidenciaComparada.parse({
  referencia: { ruta: 'ref.mp4' }, master: { ruta: 'master.mp4', fps: 25 },
  esperados: tramos.map(t => ({ tramo: t.tramo, banda: t.banda })),
  tramos, rotulos,
});

const sinPlan: PlanAnotado = { desviacionesAnotadas: [] };
const techoDe = (r: ReturnType<typeof techosDeEvidencia>, tramoId = 'arrastre', bandaId = 'clover-club') =>
  r.techos.find(t => t.tramo === tramoId && t.banda === bandaId)!;

describe('puntuarMovimiento', () => {
  test('misma dirección, misma salida y amplitud parecida ⇒ ≥ 8,5', () => {
    const m = banda().movimiento;
    assert.equal(puntuarMovimiento(m, m), 10);
    assert.ok(puntuarMovimiento(m, { ...m, desplazamientoRel: -0.3 }) >= 8.5);
  });
  test('dirección contraria pesa más que la salida, y esta más que la amplitud', () => {
    const m = banda().movimiento;
    const contraria = puntuarMovimiento(m, { ...m, direccion: 'derecha', desplazamientoRel: 0.4 });
    const sinSalida = puntuarMovimiento(m, { ...m, saleDeCuadro: false });
    const corta = puntuarMovimiento(m, { ...m, desplazamientoRel: -0.2 });
    assert.ok(contraria < sinSalida && sinSalida < corta, `${contraria} ${sinSalida} ${corta}`);
    assert.ok(contraria < 6.5);
  });
  test('recorte rígido frente a referencia no rígida ⇒ ≤ 5; duplicado ⇒ ≤ 2', () => {
    const m = banda().movimiento;
    assert.ok(puntuarMovimiento(m, { ...m, rigidez: UMBRAL_RIGIDEZ }) <= 5);
    assert.equal(puntuarMovimiento({ ...m, rigidez: UMBRAL_RIGIDEZ }, { ...m, rigidez: UMBRAL_RIGIDEZ }), 10);
    assert.ok(puntuarMovimiento(m, { ...m, duplicadoDe: 'clover-club', duplicado: { banda: 'clover-club', distancia: 0, espejo: false } }) <= 2);
  });

  test('sin desplazamiento en ambos: la amplitud compara la energía', () => {
    const quieto = { direccion: 'ninguna' as const, desplazamientoRel: 0.01, saleDeCuadro: false, energiaMedia: 0.01, rigidez: null, duplicado: null, duplicadoDe: null };
    assert.equal(puntuarMovimiento(quieto, quieto), 10);
    assert.ok(puntuarMovimiento(quieto, { ...quieto, energiaMedia: 0.1 }) < 8.5);
  });
});

describe('esEquivalente y claveDeTecho', () => {
  test('equivalente = vídeo real ∧ trayectoria (dirección y amplitud) ≥ 8,5 ∧ sin duplicado; la salida de cuadro no decide', () => {
    const real = banda();
    const m = real.movimiento;
    const fija = banda({ videoReal: { residuoLocal: 0.2, esVideoReal: false } });
    assert.equal(esEquivalente(real, real), true);
    assert.equal(esEquivalente(real, fija), false);
    assert.equal(esEquivalente(real, banda({ movimiento: { ...m, direccion: 'derecha', desplazamientoRel: 0.4 } })), false);
    assert.equal(esEquivalente(real, banda({ movimiento: { ...m, desplazamientoRel: -0.1 } })), false, 'amplitud 0,25');
    const sinSalida = banda({ movimiento: { ...m, saleDeCuadro: false } });
    assert.equal(esEquivalente(real, sinSalida), true);
    assert.ok(puntuarMovimiento(m, sinSalida.movimiento) < 8.5, 'la salida sigue penalizando el movimiento');
    assert.equal(puntuarTrayectoria(m, sinSalida.movimiento), 10);
    const copia = banda({ movimiento: { ...m, duplicado: { banda: 'clover-club', distancia: 0.01, espejo: false }, duplicadoDe: 'clover-club' } });
    assert.equal(esEquivalente(real, copia), false);
  });
  test('claveDeTecho: tramo de la referencia y banda del máster', () => {
    assert.equal(claveDeTecho('elaboracion', 'old-fashioned'), claveDeTecho('elaboracion', 'old-fashioned'));
    assert.notEqual(claveDeTecho('elaboracion', 'old-fashioned'), claveDeTecho('old-fashioned', 'elaboracion'));
  });
});

describe('compararLuz', () => {
  test('misma luz ⇒ no supera; banda oscura frente a clara ⇒ supera', () => {
    assert.equal(compararLuz(luzBase(80), luzBase(82)).supera, false);
    const r = compararLuz(luzBase(25, '#151010'), luzBase(150, '#c09060'));
    assert.equal(r.supera, true);
    assert.ok(r.distanciaLuminancia > 0.3 && r.distanciaPaleta > 0.2, JSON.stringify(r));
  });
});

describe('techosDeEvidencia', () => {
  test('evidencia conforme ⇒ techos 10 y sin incidencias', () => {
    const r = techosDeEvidencia(evidencia([tramo()]), sinPlan);
    assert.deepEqual(techoDe(r), { tramo: 'arrastre', banda: 'clover-club', calidad: 10, parecido: 10, motivos: [] });
    assert.deepEqual(r.incidencias, []);
  });

  test('no equivalente (imagen fija donde la referencia es vídeo) ⇒ parecido ≤ 3, calidad ≤ 5, incidencia image_operator con la acción', () => {
    const r = techosDeEvidencia(evidencia([tramo({ master: banda({ videoReal: { residuoLocal: 0.1, esVideoReal: false } }) })]), sinPlan);
    const t = techoDe(r);
    assert.ok(t.parecido <= 3 && t.calidad <= 5, JSON.stringify(t));
    const inc = r.incidencias.filter(i => i.responsable === 'image_operator');
    assert.equal(inc.length, 1);
    assert.equal(inc[0]!.gravedad, 'mayor');
    assert.equal(inc[0]!.capa, 'sujeto');
    assert.equal(inc[0]!.segmentId, 'clover-club.apertura');
    assert.match(inc[0]!.reparacion, /generar clip Magi 2 con la acción de la referencia/i);
    assert.match(inc[0]!.reparacion, /Arrastra la copa por el pie/);
    assert.match(inc[0]!.reparacion, /solo para clover-club\.apertura/i);
    assert.doesNotMatch(inc[0]!.reparacion, /reel entero/i);
    assert.deepEqual(inc[0]!.fotogramas, [11, 57, 103]);
  });

  test('referencia quieta y no vídeo: equivale si el movimiento se parece, aunque el máster sea imagen fija', () => {
    const quieto = { direccion: 'ninguna' as const, desplazamientoRel: 0, saleDeCuadro: false, energiaMedia: 0.001, rigidez: null, duplicado: null, duplicadoDe: null };
    const fija = banda({ videoReal: { residuoLocal: 0.1, esVideoReal: false }, movimiento: quieto });
    const r = techosDeEvidencia(evidencia([tramo({ referencia: fija, master: fija })]), sinPlan);
    assert.equal(techoDe(r).parecido, 10);
    assert.equal(r.incidencias.length, 0);
  });

  test('vídeo real con acción distinta de la referencia ⇒ no equivalente: image_operator además de motion_director', () => {
    const m = banda().movimiento;
    const t = tramo({ master: banda({ movimiento: { ...m, direccion: 'derecha', desplazamientoRel: 0.4 } }) });
    assert.equal(t.equivalente, false);
    const r = techosDeEvidencia(evidencia([t]), sinPlan);
    assert.ok(techoDe(r).parecido <= 3 && techoDe(r).calidad <= 5);
    assert.equal(r.incidencias.filter(i => i.responsable === 'image_operator').length, 1);
    assert.equal(r.incidencias.filter(i => i.responsable === 'motion_director').length, 1);
  });

  test('sujeto rígido (recorte animado) ⇒ incidencia motion_director «el sujeto no es un recorte animado»', () => {
    const m = banda().movimiento;
    const t = tramo({ master: banda({ movimiento: { ...m, rigidez: UMBRAL_RIGIDEZ + 0.01 } }) });
    const r = techosDeEvidencia(evidencia([t]), sinPlan);
    const inc = r.incidencias.filter(i => i.responsable === 'motion_director');
    assert.equal(inc.length, 1);
    assert.match(inc[0]!.reparacion, /el sujeto no es un recorte animado/);
    assert.equal(inc[0]!.capa, 'sujeto');
  });

  test('sujeto duplicado de otra banda ⇒ movimiento ≤ 2 e incidencia mayor image_operator que nombra la banda de origen', () => {
    const m = banda().movimiento;
    const t = tramo({
      banda: 'espresso-martini', segmentId: 'espresso-martini.apertura',
      master: banda({ movimiento: { ...m, duplicado: { banda: 'clover-club', distancia: 0.01, espejo: false }, duplicadoDe: 'clover-club' } }),
    });
    assert.ok(t.puntuacionMovimiento! <= 2);
    const r = techosDeEvidencia(evidencia([t]), sinPlan);
    const inc = r.incidencias.filter(i => i.responsable === 'image_operator');
    assert.ok(inc.some(i => /clover-club/.test(i.reparacion) && i.gravedad === 'mayor' && i.capa === 'sujeto'), JSON.stringify(inc));
  });

  test('movimiento < 8,5 ⇒ parecido ≤ puntuación; incidencia motion_director siempre mayor (desviación no anotada)', () => {
    const m = banda().movimiento;
    const contraria = tramo({ master: banda({ movimiento: { ...m, direccion: 'derecha', desplazamientoRel: 0.4 } }) });
    const r = techosDeEvidencia(evidencia([contraria]), sinPlan);
    assert.ok(contraria.puntuacionMovimiento! < 6);
    assert.equal(techoDe(r).parecido, contraria.puntuacionMovimiento);
    const inc = r.incidencias.find(i => i.responsable === 'motion_director')!;
    assert.equal(inc.gravedad, 'mayor');
    assert.equal(inc.capa, 'sujeto');

    const corta = tramo({ master: banda({ movimiento: { ...m, saleDeCuadro: false, desplazamientoRel: -0.38 } }) });
    assert.ok(corta.puntuacionMovimiento! >= 6 && corta.puntuacionMovimiento! < 8.5, String(corta.puntuacionMovimiento));
    const r2 = techosDeEvidencia(evidencia([corta]), sinPlan);
    assert.equal(r2.incidencias.find(i => i.responsable === 'motion_director')!.gravedad, 'mayor', 'entre 6 y 8,5 también es mayor');
  });

  test('error tipográfico > 3 % ⇒ calidad ≤ 6 en las bandas del rótulo; incidencia editor/texto con la fuente medida', () => {
    const t1 = tramo();
    const t2 = tramo({ tramo: 'elaboracion', tramoMaster: 'detalle', segmentId: 'clover-club.detalle' });
    const otra = tramo({ banda: 'old-fashioned', bandaReferencia: 'central', segmentId: 'old-fashioned.apertura' });
    const malo = rotulo({
      tramos: ['arrastre', 'elaboracion'], segmentId: undefined,
      tipografia: { ...rotulo().tipografia, caja: { x: 142, y: 400, ancho: 236, alto: 30 }, errorAnchoPct: 13.1, conforme: false },
    });
    const r = techosDeEvidencia(evidencia([t1, t2, otra], [malo]), sinPlan);
    assert.ok(techoDe(r).calidad <= 6);
    assert.ok(techoDe(r, 'elaboracion').calidad <= 6);
    assert.equal(techoDe(r, 'arrastre', 'old-fashioned').calidad, 10);
    const inc = r.incidencias.filter(i => i.responsable === 'editor' && i.capa === 'texto');
    assert.equal(inc.length, 2);
    assert.ok(inc.every(i => i.gravedad === 'mayor' && /Montserrat/.test(i.reparacion) && /45/.test(i.reparacion)));
  });

  test('rótulo en un tramo sin evidencia de tramo ⇒ celda UNVERIFIED y ninguna incidencia con tiempo/fotogramas inventados', () => {
    const malo = rotulo({ tramos: ['servicio'], segmentId: undefined, tipografia: { ...rotulo().tipografia, errorAnchoPct: 20, conforme: false } });
    const r = techosDeEvidencia(evidencia([tramo()], [malo]), sinPlan);
    const t = techoDe(r, 'servicio');
    assert.equal(t.calidad, 0);
    assert.equal(t.parecido, 0);
    assert.ok(t.motivos.some(m => m.includes('UNVERIFIED')));
    assert.equal(r.incidencias.length, 0);
  });

  test('tinta sin medir (errorAnchoPct nulo) ⇒ calidad 0 UNVERIFIED, sin incidencia', () => {
    const sinTinta = rotulo({ tipografia: { ...rotulo().tipografia, caja: null, alturaVersalPx: null, errorAnchoPct: null, conforme: false } });
    const r = techosDeEvidencia(evidencia([tramo()], [sinTinta]), sinPlan);
    assert.equal(techoDe(r).calidad, 0);
    assert.equal(r.incidencias.length, 0);
  });

  test('rótulo delante del sujeto donde la referencia lo tapa ⇒ calidad y parecido ≤ 5; incidencia editor/texto con máscara', () => {
    const delante = rotulo({
      capas: [{ tramo: 'arrastre', banda: 'clover-club', segmentId: 'clover-club.apertura', tiempo: '1.20-2.40', fotogramas: [30, 32, 34], fraccionVisibleMin: 1, rotuloDelante: true, referenciaDelante: false }],
    });
    const r = techosDeEvidencia(evidencia([tramo()], [delante]), sinPlan);
    const t = techoDe(r);
    assert.ok(t.calidad <= 5 && t.parecido <= 5, JSON.stringify(t));
    const inc = r.incidencias.find(i => i.capa === 'texto')!;
    assert.equal(inc.responsable, 'editor');
    assert.equal(inc.gravedad, 'mayor');
    assert.match(inc.reparacion, /máscara del sujeto y rótulo detrás/);
    assert.deepEqual(inc.fotogramas, [30, 32, 34]);
  });

  test('rótulo delante igual que en la referencia ⇒ sin techo', () => {
    const igual = rotulo({
      capas: [{ tramo: 'arrastre', banda: 'clover-club', tiempo: '1.20-2.40', fotogramas: [30], fraccionVisibleMin: 1, rotuloDelante: true, referenciaDelante: true }],
    });
    const r = techosDeEvidencia(evidencia([tramo()], [igual]), sinPlan);
    assert.equal(techoDe(r).calidad, 10);
    assert.equal(r.incidencias.length, 0);
  });

  test('luz distinta sin anotar ⇒ parecido ≤ 5 e incidencia desviacion_no_anotada', () => {
    const oscura = tramo({ referencia: banda({ luz: luzBase(25, '#151010') }), master: banda({ luz: luzBase(150, '#c09060') }) });
    const r = techosDeEvidencia(evidencia([oscura]), sinPlan);
    assert.ok(techoDe(r).parecido <= 5);
    const inc = r.incidencias.filter(i => i.origen === 'desviacion_no_anotada');
    assert.equal(inc.length, 1);
    assert.equal(inc[0]!.gravedad, 'mayor');
    assert.equal(inc[0]!.tramo, 'arrastre');
    assert.equal(inc[0]!.banda, 'clover-club');
  });

  test('luz distinta anotada en el plan ⇒ sin incidencia y sin techo de parecido por esa regla', () => {
    const oscura = tramo({ referencia: banda({ luz: luzBase(25, '#151010') }), master: banda({ luz: luzBase(150, '#c09060') }) });
    const plan: PlanAnotado = { desviacionesAnotadas: [{ tramo: 'arrastre', banda: 'clover-club', descripcion: 'Tramo 2 distinto: zoom sobre foto Nano.', motivo: 'Decisión anotada del README.', anula: ['luz'] }] };
    const r = techosDeEvidencia(evidencia([oscura]), plan);
    assert.equal(techoDe(r).parecido, 10);
    assert.equal(r.incidencias.length, 0);
  });

  test('sin evidencia de un tramo/banda esperado ⇒ techo 0 con UNVERIFIED', () => {
    const ev = EvidenciaComparada.parse({
      ...evidencia([tramo()]), esperados: [{ tramo: 'arrastre', banda: 'clover-club' }, { tramo: 'servicio', banda: 'clover-club' }],
    });
    const r = techosDeEvidencia(ev, sinPlan);
    const t = techoDe(r, 'servicio');
    assert.equal(t.calidad, 0);
    assert.equal(t.parecido, 0);
    assert.ok(t.motivos.some(m => m.includes('UNVERIFIED')));
    const sinMedida = techosDeEvidencia(evidencia([tramo({ master: null, puntuacionMovimiento: null, luz: null })]), sinPlan);
    assert.equal(techoDe(sinMedida).parecido, 0);
  });
});

describe('techosDeEvidencia · desviación anotada (ruling tarea 8)', () => {
  // Dos celdas con el mismo máster defectuoso en todo: imagen fija, otra dirección, recorte rígido, sujeto duplicado, luz
  // distinta, tipografía con 21 % de error y rótulo delante. Solo la de clover-club está anotada en el plan.
  const ref = banda({ luz: luzBase(25, '#151010') });
  const m = banda().movimiento;
  const malo = banda({
    videoReal: { residuoLocal: 0.2, esVideoReal: false },
    movimiento: { ...m, direccion: 'derecha', desplazamientoRel: 0.4, saleDeCuadro: false, rigidez: 0.99,
      duplicado: { banda: 'espresso-martini', distancia: 0.01, espejo: false }, duplicadoDe: 'espresso-martini' },
    luz: luzBase(150, '#c09060'),
  });
  const celda = (b: string, bandaReferencia: string) =>
    tramo({ banda: b, bandaReferencia, segmentId: `${b}.apertura`, referencia: ref, master: malo });
  const rotuloMalo = (b: string) => rotulo({
    id: `${b}.apertura`, banda: b, segmentId: `${b}.apertura`,
    tipografia: { ...rotulo().tipografia, errorAnchoPct: 21, conforme: false },
    capas: [{ tramo: 'arrastre', banda: b, segmentId: `${b}.apertura`, tiempo: '1.20-2.40', fotogramas: [30, 32, 34], fraccionVisibleMin: 1, rotuloDelante: true, referenciaDelante: false }],
  });
  const ev = EvidenciaComparada.parse({
    ...evidencia([celda('clover-club', 'superior'), celda('old-fashioned', 'central')], [rotuloMalo('clover-club'), rotuloMalo('old-fashioned')]),
    esperados: [{ tramo: 'arrastre', banda: 'clover-club' }, { tramo: 'arrastre', banda: 'old-fashioned' }, { tramo: 'servicio', banda: 'clover-club' }],
  });
  const MOTIVO = 'Decisión del README: el tramo se mantiene distinto del original hasta generar clips Magi 2 nuevos.';
  const plan: PlanAnotado = { desviacionesAnotadas: [
    { tramo: 'arrastre', banda: 'clover-club', descripcion: 'Toma distinta de la referencia.', motivo: MOTIVO, anula: ['video', 'movimiento', 'luz'] },
    { tramo: 'servicio', banda: 'clover-club', descripcion: 'Tramo sin medir.', motivo: MOTIVO, anula: ['video', 'movimiento', 'luz'] },
  ] };
  const reglasDeReferencia = (i: { responsable: string; capa?: string; origen: string }) =>
    i.responsable === 'image_operator' || i.responsable === 'motion_director' || i.origen === 'desviacion_no_anotada';

  test('sin plan, las dos celdas reciben las reglas 1, 2 y 5 (control)', () => {
    const r = techosDeEvidencia(ev, sinPlan);
    for (const b of ['clover-club', 'old-fashioned']) {
      const inc = r.incidencias.filter(i => i.banda === b && i.tramo === 'arrastre');
      assert.ok(inc.some(i => i.responsable === 'image_operator' && /Magi 2 con la acción/.test(i.reparacion)), `${b}: regla 1`);
      assert.ok(inc.some(i => i.responsable === 'image_operator' && /reutiliza/.test(i.reparacion)), `${b}: duplicado`);
      assert.ok(inc.some(i => i.responsable === 'motion_director' && /rigidez/.test(i.reparacion)), `${b}: rigidez`);
      assert.ok(inc.some(i => i.origen === 'desviacion_no_anotada'), `${b}: regla 5`);
      assert.ok(techoDe(r, 'arrastre', b).parecido <= 3);
    }
  });

  test('la anotación con anula [video, movimiento, luz] anula 1, 2 y 5 solo en su celda y deja el motivo en techo.motivos', () => {
    const r = techosDeEvidencia(ev, plan);
    const anotada = r.incidencias.filter(i => i.banda === 'clover-club' && i.tramo === 'arrastre');
    assert.deepEqual(anotada.filter(reglasDeReferencia), []);
    const t = techoDe(r, 'arrastre', 'clover-club');
    assert.ok(t.motivos.some(x => x.includes(MOTIVO)), JSON.stringify(t.motivos));
    assert.ok(t.motivos.every(x => !/Sin vídeo real|Movimiento del sujeto|Luz\/paleta/.test(x)), JSON.stringify(t.motivos));
    // La otra celda, con el mismo máster y sin anotación, conserva todo.
    const otra = r.incidencias.filter(i => i.banda === 'old-fashioned');
    assert.ok(otra.some(i => i.responsable === 'image_operator' && /Magi 2 con la acción/.test(i.reparacion)));
    assert.ok(otra.some(i => i.responsable === 'image_operator' && /reutiliza/.test(i.reparacion)));
    assert.ok(otra.some(i => i.responsable === 'motion_director'));
    assert.ok(otra.some(i => i.origen === 'desviacion_no_anotada'));
    assert.ok(techoDe(r, 'arrastre', 'old-fashioned').parecido <= 3);
  });

  test('la anotación no anula tipografía (3), capas (4) ni UNVERIFIED (6)', () => {
    const r = techosDeEvidencia(ev, plan);
    const anotada = r.incidencias.filter(i => i.banda === 'clover-club' && i.tramo === 'arrastre');
    assert.ok(anotada.some(i => i.responsable === 'editor' && i.capa === 'texto' && /error 21 %/.test(i.reparacion)), 'regla 3');
    assert.ok(anotada.some(i => i.responsable === 'editor' && i.capa === 'texto' && /Separar capas/.test(i.reparacion)), 'regla 4');
    const t = techoDe(r, 'arrastre', 'clover-club');
    assert.equal(t.calidad, 5, 'capas ⇒ calidad ≤ 5; tipografía ⇒ ≤ 6');
    assert.equal(t.parecido, 5, 'capas ⇒ parecido ≤ 5');
    const sinMedir = techoDe(r, 'servicio', 'clover-club');
    assert.equal(sinMedir.calidad, 0);
    assert.equal(sinMedir.parecido, 0);
    assert.ok(sinMedir.motivos.some(x => x.includes('UNVERIFIED')));
  });

  const soloCelda = (anula: PlanAnotado['desviacionesAnotadas'][number]['anula']) => {
    const r = techosDeEvidencia(ev, { desviacionesAnotadas: [{ tramo: 'arrastre', banda: 'clover-club', descripcion: 'Luz de la barra.', motivo: MOTIVO, anula }] });
    return { r, inc: r.incidencias.filter(i => i.banda === 'clover-club' && i.tramo === 'arrastre') };
  };

  test('anotación con anula [luz]: anula la regla 5 pero no el movimiento (2) ni la equivalencia (1)', () => {
    const { r, inc } = soloCelda(['luz']);
    assert.ok(!inc.some(i => i.origen === 'desviacion_no_anotada'), 'regla 5 anulada');
    assert.ok(inc.some(i => i.responsable === 'image_operator' && /Magi 2 con la acción/.test(i.reparacion)), 'regla 1 sigue');
    assert.ok(inc.some(i => i.responsable === 'image_operator' && /reutiliza/.test(i.reparacion)), 'duplicado sigue');
    assert.ok(inc.some(i => i.responsable === 'motion_director' && /rigidez/.test(i.reparacion)), 'rigidez sigue');
    const t = techoDe(r, 'arrastre', 'clover-club');
    assert.ok(t.parecido <= 3, JSON.stringify(t));
    assert.ok(t.motivos.some(x => x.includes(MOTIVO) && /Sin techos de luz en esta celda/.test(x)), JSON.stringify(t.motivos));
    assert.ok(!t.motivos.some(x => /^Luz\/paleta/.test(x)));
  });

  test('anotación con anula [movimiento]: anula rigidez, duplicado y movimiento; no la equivalencia ni la luz', () => {
    const { inc } = soloCelda(['movimiento']);
    assert.ok(!inc.some(i => i.responsable === 'motion_director'), 'movimiento y rigidez anulados');
    assert.ok(!inc.some(i => /reutiliza/.test(i.reparacion)), 'duplicado anulado');
    assert.ok(inc.some(i => i.responsable === 'image_operator' && /Magi 2 con la acción/.test(i.reparacion)), 'regla 1 sigue');
    assert.ok(inc.some(i => i.origen === 'desviacion_no_anotada'), 'regla 5 sigue');
  });

  test('anotación con anula [video]: anula solo la no equivalencia', () => {
    const { inc } = soloCelda(['video']);
    assert.ok(!inc.some(i => /Magi 2 con la acción/.test(i.reparacion)), 'regla 1 anulada');
    assert.ok(inc.some(i => i.responsable === 'motion_director' && /rigidez/.test(i.reparacion)), 'rigidez sigue');
    assert.ok(inc.some(i => i.origen === 'desviacion_no_anotada'), 'regla 5 sigue');
  });
});

describe('aplicarTechos', () => {
  const critica = (): CriticaComparada => ({
    critico: 'fidelidad',
    puntuaciones: [
      { tramo: 'arrastre', banda: 'clover-club', calidad: 9.2, parecido: 9.2 },
      { tramo: 'arrastre', banda: 'old-fashioned', calidad: 9.2, parecido: 9.2 },
    ],
    incidencias: [],
  });
  const otra = () => tramo({ banda: 'old-fashioned', bandaReferencia: 'central', segmentId: 'old-fashioned.apertura' });

  test('baja un 9,2 simulado a su techo y añade las incidencias de evidencia', () => {
    const delante = rotulo({
      capas: [{ tramo: 'arrastre', banda: 'clover-club', tiempo: '1.20-2.40', fotogramas: [30], fraccionVisibleMin: 1, rotuloDelante: true, referenciaDelante: false }],
    });
    const techos = techosDeEvidencia(evidencia([tramo(), otra()], [delante]), sinPlan);
    const r = aplicarTechos(critica(), techos);
    assert.deepEqual(r.puntuaciones[0], { tramo: 'arrastre', banda: 'clover-club', calidad: 5, parecido: 5 });
    assert.deepEqual(r.puntuaciones[1], { tramo: 'arrastre', banda: 'old-fashioned', calidad: 9.2, parecido: 9.2 });
    assert.equal(r.incidencias.length, 1);
    assert.equal(r.critico, 'fidelidad');
  });

  test('no duplica incidencias ya presentes y respeta una nota del modelo menor que el techo', () => {
    const delante = rotulo({
      capas: [{ tramo: 'arrastre', banda: 'clover-club', tiempo: '1.20-2.40', fotogramas: [30], fraccionVisibleMin: 1, rotuloDelante: true, referenciaDelante: false }],
    });
    const techos = techosDeEvidencia(evidencia([tramo(), otra()], [delante]), sinPlan);
    const base = critica();
    base.puntuaciones[0]!.calidad = 3;
    const una = aplicarTechos(base, techos);
    const dos = aplicarTechos(una, techos);
    assert.equal(dos.incidencias.length, 1);
    assert.equal(dos.puntuaciones[0]!.calidad, 3);
  });

  test('puntuación de un tramo/banda sin techo ⇒ 0 (UNVERIFIED)', () => {
    const techos = techosDeEvidencia(evidencia([tramo()]), sinPlan);
    const r = aplicarTechos(critica(), techos);
    assert.equal(r.puntuaciones[1]!.calidad, 0);
    assert.equal(r.puntuaciones[1]!.parecido, 0);
  });
});

describe('aceptación sobre el fixture real de cócteles (sin vídeo)', () => {
  const datos = JSON.parse(readFileSync(new URL('fixtures/reel/cocteles-evidencia.json', import.meta.url), 'utf8')) as { v2: unknown; v3: unknown };
  const [v2, v3] = [EvidenciaComparada.parse(datos.v2), EvidenciaComparada.parse(datos.v3)];
  const criticaSimulada = (ev: EvidenciaComparada): CriticaComparada => ({
    critico: 'fidelidad', puntuaciones: ev.esperados.map(e => ({ ...e, calidad: 9.2, parecido: 9.2 })), incidencias: [],
  });
  const celda = (ev: EvidenciaComparada, tramo: string, banda: string) => ev.tramos.find(t => t.tramo === tramo && t.banda === banda)!;
  const esTipografia = (i: { reparacion: string }) => /^Componer «/.test(i.reparacion);
  const esCapas = (i: { reparacion: string }) => /máscara del sujeto y rótulo detrás/.test(i.reparacion);
  const esNoEquivalente = (i: { reparacion: string }) => /Generar clip Magi 2 con la acción de la referencia/.test(i.reparacion);

  test('v2 suspende con las incidencias del piloto', () => {
    const techos = techosDeEvidencia(v2, sinPlan);
    const critica = aplicarTechos(criticaSimulada(v2), techos);
    const nota = (tramo: string, banda: string) => critica.puntuaciones.find(p => p.tramo === tramo && p.banda === banda)!;
    const conRotulo = new Set(v2.rotulos.flatMap(r => r.tramos.map(t => `${t}/${r.banda}`)));
    // La revisión pedía calidad ≤ 5 en toda celda con rótulo. Medido: la apertura de clover y old-fashioned es equivalente y solo
    // la limita la tipografía, cuyo techo es 6 (brief de la tarea 5); el resto de celdas queda en 5. Se asierta lo que dan las reglas.
    for (const p of critica.puntuaciones) {
      if (!conRotulo.has(`${p.tramo}/${p.banda}`)) continue;
      const tope = p.tramo === 'arrastre' && p.banda !== 'espresso-martini' ? 6 : 5;
      assert.ok(p.calidad <= tope, `calidad ${p.calidad} en ${p.tramo}/${p.banda}`);
    }
    assert.ok(nota('arrastre', 'espresso-martini').parecido <= 2);
    for (const banda of ['clover-club', 'old-fashioned', 'espresso-martini']) {
      assert.ok(celda(v2, 'arrastre', banda).puntuacionMovimiento! < 8.5, banda);
    }
    const inc = critica.incidencias;
    assert.ok(inc.some(i => i.responsable === 'editor' && i.capa === 'texto' && esTipografia(i)));
    assert.ok(inc.some(i => i.responsable === 'editor' && i.capa === 'texto' && esCapas(i)));
    assert.ok(inc.some(i => i.origen === 'desviacion_no_anotada'));
    for (const tramo of ['elaboracion', 'servicio']) assert.ok(inc.some(i => i.tramo === tramo && esNoEquivalente(i)), tramo);
    assert.deepEqual(inc.filter(i => !i.segmentId), [], 'toda incidencia apunta a un segmento');
  });

  test('v3: sin incidencias de tipografía ni de capas', () => {
    const inc = techosDeEvidencia(v3, sinPlan).incidencias;
    assert.equal(inc.filter(esTipografia).length, 0);
    assert.equal(inc.filter(esCapas).length, 0);
  });

  test('equivalencia del v2: apertura de clover y old-fashioned sí; espresso (duplicado), elaboración y servicio no', () => {
    assert.equal(celda(v2, 'arrastre', 'clover-club').equivalente, true);
    assert.equal(celda(v2, 'arrastre', 'old-fashioned').equivalente, true);
    assert.equal(celda(v2, 'arrastre', 'espresso-martini').equivalente, false);
    for (const t of v2.tramos.filter(t => t.tramo !== 'arrastre')) assert.equal(t.equivalente, false, `${t.tramo}/${t.banda}`);
  });

  // Márgenes medidos (ronda 1): v2 arrastre espresso↔clover 0,033 frente al umbral 0,035 (6 %); v2 old↔espresso 0,043;
  // pareja más próxima de la referencia 0,071 (superior↔inferior, arrastre); v3, 0,084. Si cambian la decodificación o el
  // muestreo, estas pruebas avisan antes de que el detector cambie de veredicto en silencio.
  test('detector de duplicados fijado: v2 espresso ← clover; v2 old-fashioned, v3 y referencia sin duplicado', () => {
    assert.equal(celda(v2, 'arrastre', 'espresso-martini').master!.movimiento.duplicadoDe, 'clover-club');
    assert.ok(v2.tramos.filter(t => t.banda === 'old-fashioned').every(t => t.master!.movimiento.duplicadoDe === null));
    assert.ok(v3.tramos.every(t => t.master!.movimiento.duplicadoDe === null));
    assert.ok([...v2.tramos, ...v3.tramos].every(t => t.referencia!.movimiento.duplicadoDe === null));
  });
});

describe('rejillaEsperada (análisis de la referencia × máster, por orden)', () => {
  const referencia = {
    tramos: [{ id: 'arrastre' }, { id: 'elaboracion' }, { id: 'servicio' }],
    bandas: [{ id: 'superior' }, { id: 'central' }, { id: 'inferior' }],
  };
  const bandasMaster = [{ id: 'clover-club' }, { id: 'old-fashioned' }, { id: 'espresso-martini' }];

  test('máster completo ⇒ 9 celdas con el tramo de la referencia y la banda del máster, sin faltantes ni sobrantes', () => {
    const r = rejillaEsperada(referencia, { tramos: [{ id: 'apertura' }, { id: 'detalle' }, { id: 'cierre' }], bandas: bandasMaster });
    assert.equal(r.esperados.length, 9);
    assert.deepEqual(r.esperados[0], { tramo: 'arrastre', banda: 'clover-club' });
    assert.deepEqual(r.faltantes, []);
    assert.deepEqual(r.sobrantes, []);
    assert.ok(r.pares.every(p => p.tm && p.bm));
  });

  test('máster con un tramo menos ⇒ esperados = tramos × bandas y el tramo sin equivalente queda en faltantes', () => {
    const r = rejillaEsperada(referencia, { tramos: [{ id: 'apertura' }, { id: 'detalle' }], bandas: bandasMaster });
    assert.equal(r.esperados.length, referencia.tramos.length * referencia.bandas.length);
    assert.deepEqual(r.faltantes, bandasMaster.map(b => ({ tramo: 'servicio', banda: b.id })));
    assert.deepEqual(r.sobrantes, []);
  });

  test('máster con una banda menos ⇒ la celda sigue esperada (con el id de banda de la referencia) y faltante', () => {
    const r = rejillaEsperada(referencia, { tramos: [{ id: 'apertura' }, { id: 'detalle' }, { id: 'cierre' }], bandas: bandasMaster.slice(0, 2) });
    assert.equal(r.esperados.length, 9);
    assert.deepEqual(r.faltantes, referencia.tramos.map(t => ({ tramo: t.id, banda: 'inferior' })));
    assert.ok(r.esperados.some(e => e.tramo === 'servicio' && e.banda === 'inferior'));
  });

  test('máster con un tramo que la referencia no tiene ⇒ sobrantes, sin romper', () => {
    const r = rejillaEsperada(referencia, { tramos: [{ id: 'apertura' }, { id: 'detalle' }, { id: 'cierre' }, { id: 'coda' }], bandas: bandasMaster });
    assert.equal(r.esperados.length, 9);
    assert.deepEqual(r.faltantes, []);
    assert.deepEqual(r.sobrantes, bandasMaster.map(b => ({ tramo: 'coda', banda: b.id })));
  });

  test('la celda faltante no tiene evidencia ⇒ techo 0 UNVERIFIED; EvidenciaComparada admite faltantes/sobrantes y su ausencia', () => {
    const r = rejillaEsperada(referencia, { tramos: [{ id: 'apertura' }, { id: 'detalle' }], bandas: bandasMaster });
    const medidos = r.pares.filter(p => p.tm && p.bm).map(p => tramo({
      tramo: p.tr.id, banda: p.bm!.id, tramoMaster: p.tm!.id, bandaReferencia: p.br.id, segmentId: `${p.bm!.id}.${p.tm!.id}`,
    }));
    const ev = EvidenciaComparada.parse({ ...evidencia(medidos), esperados: r.esperados, faltantes: r.faltantes, sobrantes: r.sobrantes });
    assert.deepEqual(ev.faltantes, r.faltantes);
    const techos = techosDeEvidencia(ev, sinPlan);
    assert.equal(techos.techos.length, 9);
    for (const { tramo: t, banda: b } of r.faltantes) {
      const techo = techoDe(techos, t, b);
      assert.equal(techo.calidad, 0);
      assert.equal(techo.parecido, 0);
      assert.ok(techo.motivos.some(m => m.includes('UNVERIFIED')));
    }
    assert.equal(techoDe(techos, 'arrastre', 'clover-club').parecido, 10);
    // Compatibilidad: una evidencia sin faltantes (como el fixture de cócteles) sigue siendo válida.
    assert.equal(EvidenciaComparada.parse(evidencia(medidos)).faltantes, undefined);
  });
});
