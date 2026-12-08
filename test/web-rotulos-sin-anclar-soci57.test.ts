/** SOCI-57 · Parte pura de la interfaz de rótulos sin anclar. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { avisoEnSeccionDeRotulos, etiquetaDeControl, candidatosDeFoco, cuerpoDeSituar, etiquetaDePlano, planoElegidoLibre, rotulosSinAnclarDe } from '../web/src/lib/lienzoReel.js';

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

  it('SOCI-61 · el foco vuelve al mismo control del mismo rótulo y, si no, a su equivalente', () => {
    assert.deepEqual(candidatosDeFoco({ control: 'situar', rotuloId: 'r2' }), [
      '[data-foco="situar:r2"]', '[data-foco="plano:r2"]', '[data-foco="quitar:r2"]',
      '[data-foco^="situar:"]', '[data-foco^="plano:"]', '[data-foco^="quitar:"]',
    ]);
    assert.equal(candidatosDeFoco({ control: 'quitar', rotuloId: 'r1' })[0], '[data-foco="quitar:r1"]');
    assert.equal(candidatosDeFoco({ control: 'quitar', rotuloId: 'r1' })[3], '[data-foco^="quitar:"]');
  });

  it('SOCI-61 · el aviso flotante no se anuncia si la sección de rótulos ya lo hace', () => {
    const r = { rotuloId: 'r2', motivo: 'x', planosPosibles: [] };
    assert.equal(avisoEnSeccionDeRotulos({ bloqueo: { motivo: 'x', fecha: 'f', rotulosSinAnclar: [r] } }), true);
    assert.equal(avisoEnSeccionDeRotulos({ bloqueo: { motivo: 'x', fecha: 'f', rotulosSinAnclar: [] } }), false);
    assert.equal(avisoEnSeccionDeRotulos({}), false);
    assert.equal(avisoEnSeccionDeRotulos(undefined), false);
  });
});

it('SOCI-61: el rótulo del control sale del vídeo real, sin 4 s fijo', () => {
  const n = { 'magi-2': 'Magi 2', 'happy-wan': 'Happy Wan' };
  assert.deepEqual(etiquetaDeControl({ modelo: 'happy-wan', duracionS: 3 }, undefined, n), { largo: 'Clip de control de 3 s · Happy Wan', corto: 'Control 3 s · Happy Wan' });
  assert.deepEqual(etiquetaDeControl({ modelo: 'magi-2', duracionS: 4 }, undefined, n), { largo: 'Clip de control de 4 s · Magi 2', corto: 'Control 4 s · Magi 2' });
  // Registro sin modelo = Magi 2; el modelo del gasto no se mezcla cuando hay vídeo.
  assert.equal(etiquetaDeControl({ duracionS: 4 }, 'happy-wan', n).corto, 'Control 4 s · Magi 2');
  // Sin vídeo: respaldo del gasto, o sin modelo ni número.
  assert.equal(etiquetaDeControl(undefined, 'happy-wan', n).largo, 'Clip de control · Happy Wan');
  assert.deepEqual(etiquetaDeControl(undefined), { largo: 'Clip de control', corto: 'Control' });
});

it('SOCI-61: tras un error de la API de decidir() también se pide recolocar el foco', () => {
  const fuente = readFileSync(new URL('../web/src/components/reel/rotulosSinAnclar.tsx', import.meta.url), 'utf8');
  const usar = fuente.slice(fuente.indexOf('const usar ='), fuente.indexOf('};', fuente.indexOf('const usar =')));
  assert.match(usar, /decidir\(/);
  assert.match(usar, /then\(\(\) => setVolverA\(\{ control, rotuloId \}\)\)/, 'setVolverA no depende del resultado ok');
  assert.doesNotMatch(usar, /if \(ok\)/);
});
