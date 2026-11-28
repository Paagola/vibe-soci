import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { CriticaComparada, PlanAnotado } from '../src/dominio/reel/criticaComparada.js';
import {
  aplicarTechos, compararLuz, EvidenciaComparada, type EvidenciaDeRotulo, type EvidenciaDeTramo, type MedidaDeBanda,
  puntuarMovimiento, techosDeEvidencia,
} from '../src/dominio/reel/evidenciaComparada.js';

const luzBase = (media: number, hex = '#806040'): MedidaDeBanda['luz'] => ({
  muestras: [0.1, 0.5, 0.9].map(t => ({ t, media, p10: Math.max(0, media - 30), p90: Math.min(255, media + 30) })),
  paleta: [{ hex, peso: 1 }],
  fraccionNegra: 0,
});

const banda = (over: Partial<MedidaDeBanda> = {}): MedidaDeBanda => ({
  movimiento: { direccion: 'izquierda', desplazamientoRel: -0.4, saleDeCuadro: true, energiaMedia: 0.04 },
  videoReal: { residuoLocal: 5, esVideoReal: true },
  luz: luzBase(80),
  ...over,
});

function tramo(over: Partial<EvidenciaDeTramo> = {}): EvidenciaDeTramo {
  const referencia = over.referencia ?? banda();
  const master = over.master ?? banda();
  return {
    tramo: 'arrastre', banda: 'clover-club', tramoMaster: 'apertura', bandaReferencia: 'superior', segmentId: 'clover-club.apertura',
    tiempo: { referencia: { tIn: 0, tOut: 5.03 }, master: { tIn: 0, tOut: 4.6 } },
    fotogramas: [11, 57, 103],
    referencia, master,
    puntuacionMovimiento: referencia && master ? puntuarMovimiento(referencia.movimiento, master.movimiento) : null,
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
  test('sin desplazamiento en ambos: la amplitud compara la energía', () => {
    const quieto = { direccion: 'ninguna' as const, desplazamientoRel: 0.01, saleDeCuadro: false, energiaMedia: 0.01 };
    assert.equal(puntuarMovimiento(quieto, quieto), 10);
    assert.ok(puntuarMovimiento(quieto, { ...quieto, energiaMedia: 0.1 }) < 8.5);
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

  test('imagen fija donde la referencia es vídeo ⇒ parecido ≤ 3, calidad ≤ 5, incidencia image_operator del segmento', () => {
    const r = techosDeEvidencia(evidencia([tramo({ master: banda({ videoReal: { residuoLocal: 0.1, esVideoReal: false } }) })]), sinPlan);
    const t = techoDe(r);
    assert.ok(t.parecido <= 3 && t.calidad <= 5, JSON.stringify(t));
    const inc = r.incidencias.filter(i => i.responsable === 'image_operator');
    assert.equal(inc.length, 1);
    assert.equal(inc[0]!.gravedad, 'mayor');
    assert.equal(inc[0]!.capa, 'sujeto');
    assert.equal(inc[0]!.segmentId, 'clover-club.apertura');
    assert.match(inc[0]!.reparacion, /generar clip Magi 2 real para clover-club\.apertura/i);
    assert.doesNotMatch(inc[0]!.reparacion, /reel entero/i);
    assert.deepEqual(inc[0]!.fotogramas, [11, 57, 103]);
  });

  test('imagen fija donde la referencia tampoco es vídeo ⇒ sin techo por esa regla', () => {
    const fija = banda({ videoReal: { residuoLocal: 0.1, esVideoReal: false } });
    const r = techosDeEvidencia(evidencia([tramo({ referencia: fija, master: fija })]), sinPlan);
    assert.equal(techoDe(r).parecido, 10);
    assert.equal(r.incidencias.length, 0);
  });

  test('movimiento < 8,5 ⇒ parecido ≤ puntuación; incidencia motion_director (mayor si < 6, menor si no)', () => {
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
    assert.equal(r2.incidencias.find(i => i.responsable === 'motion_director')!.gravedad, 'menor');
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

  test('un rótulo conforme fuera de la rejilla esperada no crea techo (seguiría UNVERIFIED en aplicarTechos)', () => {
    const r = techosDeEvidencia(evidencia([tramo()], [rotulo({ tramos: ['servicio'] })]), sinPlan);
    assert.equal(r.techos.some(t => t.tramo === 'servicio'), false);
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
    const plan: PlanAnotado = { desviacionesAnotadas: [{ tramo: 'arrastre', banda: 'clover-club', descripcion: 'Tramo 2 distinto: zoom sobre foto Nano.' }] };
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
