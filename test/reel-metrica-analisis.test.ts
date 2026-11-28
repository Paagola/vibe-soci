import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';
import { puntuarAnalisisCocteles } from '../src/dominio/reel/metricaAnalisisReferencia.js';
import { pinCocteles } from './fixtures/reel-cocteles.js';

test('el análisis de referencia correcto del pin de cócteles obtiene la puntuación máxima', async () => {
  const analisis = AnalisisDeReferencia.parse(JSON.parse(await readFile(pinCocteles.analisis, 'utf8')));
  assert.equal(puntuarAnalisisCocteles(analisis).total, 10);
});

test('el error documentado del piloto («zoom sobre la bebida», «vuelve la copa») suspende', () => {
  const celda = (queSeVe: string, fondo = 'Fondo claro de mesa.') => ({ queSeVe, fondo, queHaceElSujeto: {}, queHaceElTexto: {} });
  const mal = {
    tramos: [
      { porBanda: [celda('Tres copas sobre la mesa.')] },
      { porBanda: [celda('Se ve un zoom sobre la bebida, sin más.')] },
      { porBanda: [celda('Vuelve la copa del principio.')] },
    ],
  } as unknown as AnalisisDeReferencia;
  const { total, desglose } = puntuarAnalisisCocteles(mal);
  assert.equal(desglose.sinErrorDocumentado, 0);
  assert.ok(total <= 2, `total ${total}`);
});
