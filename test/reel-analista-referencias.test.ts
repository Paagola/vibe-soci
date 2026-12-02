import assert from 'node:assert/strict';
import { PERFILES_DE_GENERACION } from '../src/aplicacion/reel/perfilesDeGeneracion.js';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { BibliotecaDeReferenciasFicheros } from '../src/adaptadores/ficheros/BibliotecaDeReferenciasFicheros.js';
import { crearAnalistaDeReferenciasReel } from '../src/adaptadores/gemini/crearAnalistaDeReferenciasReel.js';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import { AnalizadorTemporalFFmpeg } from '../src/adaptadores/video/AnalizadorTemporalFFmpeg.js';
import { ModelRouter } from '../src/aplicacion/reel/modelRouter.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';
import type { PreparacionTemporal } from '../src/puertos/AnalizadorTemporal.js';
import { pinCocteles, rotulosCocteles } from './fixtures/reel-cocteles.js';

let directorioSalida: string;
let preparado: PreparacionTemporal;
let fixture: AnalisisDeReferencia;
const ahora = () => new Date('2026-11-27T17:00:00Z');

before(async () => {
  directorioSalida = await mkdtemp(join(tmpdir(), 'analista-cocteles-'));
  const { url, rutaVideo } = pinCocteles;
  [preparado, fixture] = await Promise.all([
    new AnalizadorTemporalFFmpeg().analizar({ url, rutaVideo, directorioSalida }),
    readFile(pinCocteles.analisis, 'utf8').then(texto => AnalisisDeReferencia.parse(JSON.parse(texto))),
  ]);
});
after(async () => { if (directorioSalida) await rm(directorioSalida, { recursive: true, force: true }); });

function respuestas(incorrecta = false) {
  return fixture.tramos.flatMap((tramo, i) => tramo.porBanda.map((celda, j) => {
    const { ficha, aptitud, bandaId, ...observacion } = celda;
    const { esquema, analizadaPor, analizadaEn, paleta, tipografia, ...fichaVisual } = ficha;
    const cambioRespectoAlAnterior = 'Se cotejan las posiciones y el fondo con la muestra anterior.';
    return {
      tramoId: `tramo-${i + 1}`, bandaId: `banda-${j + 1}`, ...observacion, decisiones: [],
      ...(incorrecta && i === 1 && j === 0 ? { queSeVe: 'Se ve un zoom sobre la bebida sin ningún cambio de decorado.' } : {}),
      ...(incorrecta && i === 2 && j === 2 ? { queSeVe: 'Vuelve la copa y todo permanece igual que al comienzo del vídeo.' } : {}),
      fotogramas: ['inicio', 'mitad', 'final'].map(id => ({
        id, aptitud, cambioRespectoAlAnterior,
        ficha: { ...fichaVisual, relacionesGraficas: fichaVisual.relacionesGraficas ?? [], tipografia: tipografia.map(({ rol, clasificacion }) => ({ rol, clasificacion })), rolesPaleta: ['Fondo', 'Sujeto'] },
      })),
    };
  }));
}

const solicitud = { url: pinCocteles.url, rutaVideo: pinCocteles.rutaVideo, rotulos: rotulosCocteles };

async function configurar(salidas: unknown[]) {
  const modelo = new ProveedorModeloSimulado('gemini-4-hydrogen', salidas.map(salida => ({ salida })));
  const inactivo = new ProveedorModeloSimulado('otro-perfil', []);
  const router = new ModelRouter({ hydrogen: modelo, neon: inactivo, argon: inactivo }, { facturacion: true, topeUsdReel: 1, ahora });
  const analista = await crearAnalistaDeReferenciasReel({
    router, ahora, temporal: { analizar: async () => preparado },
    biblioteca: new BibliotecaDeReferenciasFicheros('conocimiento/referencias', 'biblioteca/referencias'),
  });
  const contexto = {
    reelId: 'cocteles', revisionHash: 'a'.repeat(64), privacidad: 'anonimizado' as const,
    presupuesto: router.crearPresupuesto(0, () => {}),
  };
  return { modelo, inactivo, analizar: () => analista.analizar({ ...solicitud, directorioSalida }, contexto) };
}

function lotes(incorrecta = false) {
  const celdas = respuestas(incorrecta);
  return [{ celdas: celdas.slice(0, 6) }, { celdas: celdas.slice(6) }];
}

test('Hydrogen agrupa las celdas y coteja con la hoja desplazada en una llamada independiente', async () => {
  const { modelo, inactivo, analizar } = await configurar([...lotes(), { contradicciones: [] }]);
  const { analisis, fichasPorCelda, cotejo } = await analizar();
  assert.equal(cotejo.estado, 'coincide');
  assert.equal(fichasPorCelda.length, 9);
  assert.ok(fichasPorCelda.every(celda => celda.fotogramas.length === 3));
  assert.equal(inactivo.llamadas.length, 0);
  assert.equal(modelo.llamadas.length, 3);
  const [primeraLlamada, segundaLlamada] = modelo.llamadas;
  assert.ok(primeraLlamada && segundaLlamada);
  assert.equal(primeraLlamada.contexto.medios?.length, 20);
  assert.equal(segundaLlamada.contexto.medios?.length, 13);
  const { celdas } = segundaLlamada.contexto.datos as { celdas: Array<{
    muestras: Array<{ adjunto: number }>;
    muestraAnteriorAlTramo: { adjunto: number };
    contextoDeEncuadre: { t: number; adjunto: number };
  }> };
  assert.deepEqual(celdas[0]?.muestras.map(muestra => muestra.adjunto), [1, 2, 3]);
  assert.equal(celdas[0]?.muestraAnteriorAlTramo.adjunto, 4);
  assert.deepEqual(celdas[1]?.muestras.map(muestra => muestra.adjunto), [5, 6, 7]);
  assert.deepEqual(celdas.map(celda => celda.contextoDeEncuadre),
    celdas.map(() => ({ t: preparado.tramos[2]!.fotogramas[1].t, adjunto: 13 })));
  assert.ok(modelo.llamadas.every(llamada => llamada.tarea.modelPolicy.maxEscalation === 'hydrogen'));
  assert.equal(modelo.llamadas.at(-1)?.contexto.medios?.length, 1);
  assert.ok(primeraLlamada.tarea.generacion!.maxOutputTokens > segundaLlamada.tarea.generacion!.maxOutputTokens);
  assert.deepEqual(modelo.llamadas.at(-1)?.tarea.generacion, PERFILES_DE_GENERACION.cotejo);
  assert.ok(analisis.tipografia.every(rotulo => rotulo.tMedicion !== undefined));
  assert.match(analisis.tramos[1]!.porBanda[0]!.queSeVe, /rodaja.*espuma/i);
  assert.match(analisis.tramos[1]!.porBanda[0]!.fondo, /negro/i);
  assert.match(analisis.tramos[2]!.porBanda[2]!.queSeVe, /chorro cae/i);
  assert.match(analisis.tramos[2]!.porBanda[2]!.fondo, /cuchara/i);
  assert.doesNotMatch(JSON.stringify(analisis.tramos), /zoom sobre la bebida|vuelve la copa/i);
  assert.ok(analisis.tipografia.every(rotulo => rotulo.fuenteCandidata.familia === 'Montserrat' && rotulo.fuenteCandidata.errorDeAnchoPct <= 3));
  const primera = analisis.tramos[0]!.porBanda[0]!.ficha;
  assert.equal(primera.tipografia[0]!.escala, analisis.tipografia[0]!.alturaVersalPx / analisis.bandas[0]!.alto * 100);
  assert.match(JSON.stringify(modelo.llamadas[0]!.contexto.datos), /lecturaFotografica|FAMILIAS/);
});

test('el cotejo conserva la evidencia y marca las lecturas erróneas de los tramos 2 y 3', async () => {
  const contradicciones = [
    { tramoId: 'tramo-2', bandaId: 'banda-1', t: 5.4, detalle: 'Se depositan cítricos con pinzas; cambia el fondo y el encuadre.' },
    { tramoId: 'tramo-3', bandaId: 'banda-3', t: 7, detalle: 'Sobre el nuevo fondo se vierte líquido sobre la crema.' },
  ];
  const { analizar } = await configurar([...lotes(true), { contradicciones }]);
  const salida = await analizar();
  assert.equal(salida.cotejo.estado, 'contradicciones');
  assert.deepEqual(salida.cotejo.contradicciones, contradicciones);
  assert.match(salida.analisis.tramos[1]!.porBanda[0]!.queSeVe, /zoom sobre la bebida/);
  assert.match(salida.analisis.tramos[2]!.porBanda[2]!.queSeVe, /vuelve la copa/i);
});

test('un resultado no puede citar un fotograma que no se adjuntó', async () => {
  const lote = lotes()[0]!;
  const celda = lote.celdas[0]!;
  const mal = { ...celda, fotogramas: [celda.fotogramas[0], celda.fotogramas[0], celda.fotogramas[2]] };
  const salida = { celdas: [mal, ...lote.celdas.slice(1)] };
  const { analizar } = await configurar([salida, salida]);
  await assert.rejects(analizar(), /evidencia|fotograma/i);
});

test('el analista rechaza un lote con una celda repetida aunque tenga la longitud correcta', async () => {
  const celdas = lotes()[0]!.celdas;
  const salida = { celdas: [celdas[0], celdas[0], ...celdas.slice(2)] };
  const { analizar } = await configurar([salida, salida]);
  await assert.rejects(analizar(), /celda|evidencia/i);
});
