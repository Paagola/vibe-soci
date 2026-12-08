/** SOCI-57 · Parte pura de la interfaz de rótulos sin anclar. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { etiquetaDePlano, rotulosSinAnclarDe } from '../web/src/lib/lienzoReel.js';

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
});
