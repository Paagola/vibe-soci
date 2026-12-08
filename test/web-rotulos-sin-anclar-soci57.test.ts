/** SOCI-57 · Parte pura de la interfaz de rótulos sin anclar. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cuerpoDeSituar, etiquetaDePlano, planoElegidoLibre, rotulosSinAnclarDe } from '../web/src/lib/lienzoReel.js';

describe('SOCI-57 · rótulos sin anclar en la web', () => {
  it('lee la lista del bloqueo y devuelve vacío si no hay', () => {
    const r = { rotuloId: 'r2', motivo: 'sin plano', planosPosibles: [{ planoId: 's1', tramoId: 't1' }] };
    assert.deepEqual(rotulosSinAnclarDe({ bloqueo: { motivo: 'x', fecha: 'f', rotulosSinAnclar: [r] } }), [r]);
    assert.deepEqual(rotulosSinAnclarDe({ bloqueo: { motivo: 'x', fecha: 'f' } }), []);
    assert.deepEqual(rotulosSinAnclarDe({}), []);
  });
  it('explica por qué un plano no está disponible', () => {
    assert.equal(etiquetaDePlano({ planoId: 's1', tramoId: 't1', bandaId: 'centro' }), 's1 · t1 · banda centro');
    assert.equal(etiquetaDePlano({ planoId: 's2', tramoId: 't2', ocupadoPor: ['r1'] }), 's2 · t2 (no disponible: lo ocupa r1)');
  });
  it('«Situar» reenvía el rótulo completo de la mezcla con el plano, sin perder frames, caja ni tipografía', () => {
    const r = { rotuloId: 'r2', motivo: 'sin plano', planosPosibles: [{ planoId: 's1', tramoId: 't1' }] };
    const actual = { rotuloId: 'r2', texto: 'Reservas', caja: { x: 1, y: 2, w: 3, h: 4 }, frameIn: 10, frameOut: 90, typographyRef: 'bodoni' };
    assert.deepEqual(cuerpoDeSituar(r, actual, 's1'), { tipo: 'rotulo', rotulo: { ...actual, planoId: 's1' } });
    assert.deepEqual(cuerpoDeSituar(r, undefined, 's1'), { tipo: 'rotulo', rotulo: { rotuloId: 'r2', texto: 'r2', planoId: 's1' } });
  });
  it('el plano elegido solo vale si sigue libre; si no, el primer libre o ninguno', () => {
    const r = { rotuloId: 'r2', motivo: 'x', planosPosibles: [{ planoId: 's1', tramoId: 't1', ocupadoPor: ['r1'] }, { planoId: 's2', tramoId: 't2' }, { planoId: 's3', tramoId: 't3' }] };
    assert.equal(planoElegidoLibre(r, 's3'), 's3');
    assert.equal(planoElegidoLibre(r, 's1'), 's2');
    assert.equal(planoElegidoLibre(r, ''), 's2');
    assert.equal(planoElegidoLibre({ ...r, planosPosibles: [r.planosPosibles[0]!] }, 's1'), '');
  });
});
