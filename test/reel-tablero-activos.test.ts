import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ErrorDeTablero, TableroDeActivos, aprobarActivo, invalidarPorPlato, puertaDelTimeline,
  registrarActivo, rechazarActivo, sustituirActivo, verificarIntegridad,
  type EntradaDeActivo,
} from '../src/dominio/reel/tableroDeActivos.js';
import { TimelineManifest } from '../src/dominio/reel/contratos/montaje.js';

const F = '2026-11-29T10:00:00.000Z';
const H1 = 'a'.repeat(64);
const H2 = 'b'.repeat(64);
const sha = (n: number) => n.toString(16).padStart(64, '0');
const vacio: TableroDeActivos = { activos: [] };

function entrada(id: string, n: number, extra: Partial<EntradaDeActivo> = {}): EntradaDeActivo {
  return {
    activoId: id, ruta: `/x/${id}.png`, sha256: sha(n), medidas: { ancho: 1080, alto: 1920 }, licencia: 'propia',
    procedencia: { tipo: 'fotograma_nano', fuente: 'req-1', platoId: 'plato-a' }, ...extra,
  };
}
const aprobar = (t: TableroDeActivos, id: string) =>
  aprobarActivo(t, id, { persona: 'Ana', via: 'web', huella: H1, huellaVigente: H1, fecha: F }).tablero;

function manifiesto(...ids: string[]): TimelineManifest {
  return TimelineManifest.parse({
    timelineId: 'tl', format: { width: 1080, height: 1920, fps: 25, durationFrames: 100 * ids.length },
    segments: ids.map((id, i) => ({
      segmentId: `s${i}`, shotId: `p${i}`, sourceAssetId: id, sourceInFrame: 0, sourceOutFrame: 100,
      timelineInFrame: i * 100, timelineOutFrame: (i + 1) * 100, speed: 1,
      transitionIn: { id: 'corte', durationFrames: 0 }, layers: { fondo: 'f', texto: [], sujeto: null }, textoAnclado: [], approvalRef: 'ap',
    })), audioTracks: [], graphics: [], renderProfile: 'rp',
  });
}

describe('tablero de activos', () => {
  it('regla 1: sin tipo de procedencia no entra; con procedencia incompleta queda bloqueado', () => {
    assert.throws(() => registrarActivo(vacio, { ...entrada('a', 1), procedencia: { fuente: 'x' } } as never, F));
    const r = registrarActivo(vacio, entrada('a', 1, { procedencia: { tipo: 'fotograma_nano', fuente: 'req' } }), F);
    assert.equal(r.tablero.activos[0]?.estado, 'bloqueado');
  });

  it('regla 2: registra ruta, sha, fuente, fecha, medidas, licencia y estado; rechaza sha mal formado', () => {
    const a = registrarActivo(vacio, entrada('a', 1), F).tablero.activos[0]!;
    assert.deepEqual([a.ruta, a.sha256, a.fecha, a.licencia, a.estado], ['/x/a.png', sha(1), F, 'propia', 'recomendado']);
    assert.throws(() => registrarActivo(vacio, entrada('b', 2, { sha256: 'XYZ' }), F));
  });

  it('regla 2: un sha repetido con otro id es error; el alterno se pide expresamente', () => {
    const t = registrarActivo(vacio, entrada('a', 1), F).tablero;
    assert.throws(() => registrarActivo(t, entrada('b', 1), F), ErrorDeTablero);
    assert.throws(() => registrarActivo(t, entrada('a', 2), F), ErrorDeTablero);
    assert.equal(registrarActivo(t, entrada('c', 3, { alterno: true }), F).tablero.activos[1]?.estado, 'alterno');
  });

  it('regla 2: verificarIntegridad compara el sha medido', () => {
    const a = registrarActivo(vacio, entrada('a', 1), F).tablero.activos[0]!;
    assert.equal(verificarIntegridad(a, sha(1)).ok, true);
    assert.equal(verificarIntegridad(a, sha(2)).ok, false);
    assert.equal(verificarIntegridad(a, 'zz').ok, false);
  });

  it('regla 3: solo aprobado puede estar en el timeline; recomendado ⇒ bloqueo', () => {
    const t = registrarActivo(vacio, entrada('a', 1), F).tablero;
    const r = puertaDelTimeline(t, manifiesto('a'));
    assert.equal(r.ok, false);
    assert.equal(r.incidencias[0]?.activoId, 'a');
    assert.equal(puertaDelTimeline(aprobar(t, 'a'), manifiesto('a')).ok, true);
    assert.equal(puertaDelTimeline(t, manifiesto('fantasma')).ok, false);
    const rech = rechazarActivo(aprobar(t, 'a'), 'a', 'borroso', 'Ana', F).tablero;
    assert.equal(puertaDelTimeline(rech, manifiesto('a')).ok, false);
  });

  it('regla 4: aprobación sin persona o vía no humana ⇒ needs_correction; registra persona y fecha', () => {
    const t = registrarActivo(vacio, entrada('a', 1), F).tablero;
    const base = { huella: H1, huellaVigente: H1, fecha: F };
    for (const mala of [{ persona: '  ', via: 'web' }, { persona: 'Ana', via: 'agente' }]) {
      assert.throws(() => aprobarActivo(t, 'a', { ...base, ...mala }), (e: ErrorDeTablero) => e.status === 'needs_correction');
    }
    const a = aprobar(t, 'a').activos[0]!;
    assert.deepEqual([a.estado, a.aprobacion?.persona, a.aprobacion?.fecha, a.aprobacion?.via], ['aprobado', 'Ana', F, 'web']);
  });

  it('regla 5: sin licencia, o con alerta de fuente o marca de agua ⇒ bloqueado y no aprobable', () => {
    for (const extra of [{ licencia: null }, { alertas: ['marca_de_agua' as const] }, { alertas: ['fuente_ambigua' as const] }]) {
      const r = registrarActivo(vacio, entrada('a', 1, extra), F);
      assert.equal(r.tablero.activos[0]?.estado, 'bloqueado');
      assert.match(r.eventos[0]!.motivo, /bloqueado/);
      assert.throws(() => aprobar(r.tablero, 'a'), (e: ErrorDeTablero) => e.status === 'blocked');
    }
  });

  it('regla 5: sustituir nunca en silencio; relleno exige su propia aprobación', () => {
    const t = aprobar(registrarActivo(vacio, entrada('a', 1), F).tablero, 'a');
    const r = sustituirActivo(t, 'a', entrada('b', 2), 'mejor encuadre', 'Ana', F);
    assert.equal(r.tablero.activos[0]?.obsoleto?.motivo.includes('mejor encuadre'), true);
    assert.equal(r.tablero.activos[1]?.estado, 'recomendado');
    assert.equal(r.tablero.activos[1]?.aprobacion, undefined);
    assert.deepEqual(r.eventos.map((e) => e.tipo), ['activo_invalidado', 'activo_registrado']);
    assert.equal(puertaDelTimeline(r.tablero, manifiesto('b')).ok, false);
    assert.throws(() => sustituirActivo(t, 'a', entrada('a', 9), 'x', 'Ana', F), ErrorDeTablero);
    const rel = registrarActivo(vacio, entrada('r', 5, { relleno: true }), F).tablero;
    assert.equal(rel.activos[0]?.relleno, true);
    assert.equal(rel.activos[0]?.estado, 'recomendado');
  });

  it('regla 6: el cambio de plato invalida solo los activos de ese plato y sus derivados', () => {
    let t = vacio;
    t = registrarActivo(t, entrada('nano-a', 1), F).tablero;
    t = registrarActivo(t, entrada('magi-a', 2, { procedencia: { tipo: 'bruto_magi', fuente: 'r', platoId: 'plato-a' } }), F).tablero;
    t = registrarActivo(t, entrada('magi-d', 3, { procedencia: { tipo: 'bruto_magi', fuente: 'r', platoId: 'plato-z', derivadoDe: ['nano-a'] } }), F).tablero;
    t = registrarActivo(t, entrada('nano-b', 4, { procedencia: { tipo: 'fotograma_nano', fuente: 'r', platoId: 'plato-b' } }), F).tablero;
    t = registrarActivo(t, entrada('local', 5, { procedencia: { tipo: 'fuente_local', fuente: 'u', platoId: 'plato-a' } }), F).tablero;
    t = registrarActivo(t, entrada('rotulo', 6, { procedencia: { tipo: 'rotulo', fuente: 'rot-1', platoId: 'plato-a' } }), F).tablero;
    for (const id of ['nano-a', 'magi-a', 'nano-b']) t = aprobar(t, id);
    const r = invalidarPorPlato(t, 'plato-a', 'cambió la receta', F);
    const obs = r.tablero.activos.filter((a) => a.obsoleto).map((a) => a.activoId);
    assert.deepEqual(obs, ['nano-a', 'magi-a', 'magi-d']);
    assert.equal(r.eventos.length, 3);
    assert.equal(puertaDelTimeline(r.tablero, manifiesto('nano-a')).ok, false);
    assert.equal(puertaDelTimeline(r.tablero, manifiesto('nano-b')).ok, true);
    assert.throws(() => aprobar(r.tablero, 'magi-d'), (e: ErrorDeTablero) => e.status === 'blocked');
    assert.equal(invalidarPorPlato(r.tablero, 'plato-a', 'otra vez', F).eventos.length, 0);
  });

  it('regla 7: aprobación con huella anterior ⇒ needs_correction con el texto del Productor', () => {
    const t = registrarActivo(vacio, entrada('a', 1), F).tablero;
    assert.throws(
      () => aprobarActivo(t, 'a', { persona: 'Ana', via: 'web', huella: H2, huellaVigente: H1, fecha: F }),
      (e: ErrorDeTablero) => e.status === 'needs_correction' && e.message === 'La comanda ha cambiado. Revisa la versión vigente antes de decidir.',
    );
  });

  it('regla 8: cada cambio de estado e invalidación devuelve un evento con motivo y autor', () => {
    const t = registrarActivo(vacio, entrada('a', 1), F);
    assert.deepEqual(t.eventos[0], { tipo: 'activo_registrado', activoId: 'a', a: 'recomendado', motivo: 'registrado', quien: 'productor' });
    const ap = aprobarActivo(t.tablero, 'a', { persona: 'Ana', via: 'terminal', huella: H1, huellaVigente: H1, fecha: F });
    assert.deepEqual([ap.eventos[0]?.tipo, ap.eventos[0]?.de, ap.eventos[0]?.a, ap.eventos[0]?.quien], ['activo_estado', 'recomendado', 'aprobado', 'Ana']);
    const rc = rechazarActivo(ap.tablero, 'a', 'borroso', 'Ana', F);
    assert.equal(rc.eventos[0]?.motivo, 'borroso');
    assert.equal(rc.tablero.activos[0]?.aprobacion, undefined);
    assert.throws(() => rechazarActivo(t.tablero, 'a', '', 'Ana', F), ErrorDeTablero);
  });

  it('rechazo: activo rechazado o bloqueado no se aprueba', () => {
    const t = registrarActivo(vacio, entrada('a', 1), F).tablero;
    const rc = rechazarActivo(t, 'a', 'feo', 'Ana', F).tablero;
    assert.throws(() => aprobar(rc, 'a'), (e: ErrorDeTablero) => e.status === 'blocked');
  });
});
