import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/index.js';

const raiz = new URL('../', import.meta.url);
const rutaAnalisis = new URL('diseno/reel/piloto-cocteles/referencia/analisis.json', raiz);

function leerAnalisis(): AnalisisDeReferencia {
  assert.ok(existsSync(rutaAnalisis), 'el análisis del pin debe estar guardado en el repositorio');
  return AnalisisDeReferencia.parse(JSON.parse(readFileSync(rutaAnalisis, 'utf8')));
}

test('valida el análisis real del pin y conserva las mediciones y la evidencia local', async () => {
  const analisis = leerAnalisis();
  const { fuente } = analisis;

  assert.deepEqual([fuente.ancho, fuente.alto, fuente.fps, fuente.duracion], [720, 1280, 30, 12.1]);
  assert.equal(fuente.url, 'https://es.pinterest.com/pin/511017888998079557/');
  assert.equal(fuente.sha256, createHash('sha256').update(readFileSync(new URL(fuente.rutaLocal, raiz))).digest('hex'));
  assert.deepEqual(analisis.cortes.map(({ t }) => t), [5.03, 6.57]);
  assert.deepEqual(analisis.tramos.map(({ tIn, tOut }) => [tIn, tOut]), [[0, 5.03], [5.03, 6.57], [6.57, 12.1]]);
  assert.deepEqual(analisis.tipografia.map(({ texto, cajaDeTinta, alturaVersalPx, xInicio, lineaDeBase }) =>
    [texto, cajaDeTinta.ancho, cajaDeTinta.alto, alturaVersalPx, xInicio, lineaDeBase]), [
    ['Hará // joyful', 181, 31, 21, 94, 289],
    ['Old Fashioned', 214, 22, 21, 315, 305],
    ['Espresso Martini', 243, 27, 21, 107, 274],
  ]);
  assert.deepEqual(analisis.tramos[0]?.porBanda.map(({ queHaceElSujeto }) =>
    [queHaceElSujeto.direccion, queHaceElSujeto.saleDeCuadro]), [['izquierda', false], ['derecha', false], ['izquierda', true]]);

  const fotogramas = analisis.tramos.flatMap(({ fotogramas }) => fotogramas);
  assert.equal(fotogramas.length, 9);
  assert.equal(new Set(fotogramas.map(({ rutaLocal }) => rutaLocal)).size, 9);
  for (const { rutaLocal } of fotogramas) {
    const bytes = readFileSync(new URL(rutaLocal, raiz));
    const { width, height } = await sharp(bytes).metadata();
    assert.deepEqual([width, height], [fuente.ancho, fuente.alto], rutaLocal);
  }
});

test('rechaza un tramo sin fotogramas, con solo dos o con evidencia repetida o desordenada', () => {
  const sinFotogramas = leerAnalisis();
  Reflect.deleteProperty(sinFotogramas.tramos[1]!, 'fotogramas');
  assert.equal(AnalisisDeReferencia.safeParse(sinFotogramas).success, false);

  const sinLosTres = leerAnalisis();
  sinLosTres.tramos[1]!.fotogramas.pop();
  assert.equal(AnalisisDeReferencia.safeParse(sinLosTres).success, false);

  const fotogramasRepetidos = leerAnalisis();
  const [inicio, mitad] = fotogramasRepetidos.tramos[1]!.fotogramas;
  mitad.rutaLocal = inicio.rutaLocal;
  assert.equal(AnalisisDeReferencia.safeParse(fotogramasRepetidos).success, false);

  const fotogramasDesordenados = leerAnalisis();
  fotogramasDesordenados.tramos[1]!.fotogramas.reverse();
  assert.equal(AnalisisDeReferencia.safeParse(fotogramasDesordenados).success, false);
});

test('rechaza un tramo sin el análisis de cada banda o con una descripción insuficiente', () => {
  const sinBanda = leerAnalisis();
  sinBanda.tramos[1]!.porBanda.pop();
  assert.equal(AnalisisDeReferencia.safeParse(sinBanda).success, false);

  const conBandaDuplicada = leerAnalisis();
  const [primera, segunda] = conBandaDuplicada.tramos[1]!.porBanda;
  segunda!.bandaId = primera!.bandaId;
  assert.equal(AnalisisDeReferencia.safeParse(conBandaDuplicada).success, false);

  const sinDescripcionSuficiente = leerAnalisis();
  sinDescripcionSuficiente.tramos[1]!.porBanda[0]!.queSeVe = 'Macro';
  assert.equal(AnalisisDeReferencia.safeParse(sinDescripcionSuficiente).success, false);
});

test('conserva la aptitud de posts y las señales de plantilla y tarjeta final', () => {
  const analisis = leerAnalisis();
  const banda = analisis.tramos[1]!.porBanda[0]!;
  const aptitud = { tipo: 'MARCA_DE_AGUA' as const, problemas: ['Marca sobreimpresa'], plantilla: true, tarjetaFinal: true };
  analisis.tramos[1]!.porBanda[0] = { ...banda, aptitud };
  assert.deepEqual(AnalisisDeReferencia.parse(analisis).tramos[1]!.porBanda[0]!.aptitud, aptitud);
});

test('requiere lectura fotográfica en las fichas de cada banda', () => {
  const analisis = leerAnalisis();
  Reflect.deleteProperty(analisis.tramos[1]!.porBanda[0]!.ficha, 'lecturaFotografica');
  assert.equal(AnalisisDeReferencia.safeParse(analisis).success, false);
});

test('rechaza decisiones y mediciones con referencias a bandas o tramos inexistentes', () => {
  const analisis = leerAnalisis();
  analisis.tipografia[0]!.bandaId = 'banda-inexistente';
  analisis.decisiones[0]!.tramoId = 'tramo-inexistente';
  analisis.decisiones[0]!.bandaId = 'otra-banda-inexistente';
  const resultado = AnalisisDeReferencia.safeParse(analisis);
  assert.equal(resultado.success, false);
  if (!resultado.success) {
    assert.deepEqual(resultado.error.issues.map(issue => issue.path), [
      ['tipografia', 0, 'bandaId'], ['decisiones', 0, 'tramoId'], ['decisiones', 0, 'bandaId'],
    ]);
  }
});
