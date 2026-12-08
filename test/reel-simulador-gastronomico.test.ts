/**
 * SOCI-58 · fase 3 (simulador): el análisis simulado de la referencia depende de la comanda. Con platos de alta cocina
 * (o con encargo) lee el fixture gastronómico ficticio; con los platos de cócteles sigue leyendo el piloto. Sin red ni gasto.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import {
  ANALISIS_DEL_PILOTO, ANALISIS_GASTRONOMICO_SIMULADO, crearEtapasSimuladas,
} from '../src/adaptadores/simulado/reel/etapasSimuladas.js';
import { GeneradorFotoReelSimulado } from '../src/adaptadores/simulado/reel/GeneradorFotoReelSimulado.js';
import { GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import { RevisorVisualReelSimulado } from '../src/adaptadores/simulado/reel/RevisorVisualReelSimulado.js';
import { crearProductorDeReel, type ProductorDeReel } from '../src/aplicacion/productor/comandaReel.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { ComandaDeEntrada } from '../src/dominio/reel/comanda.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';

const REEL = 'reel-gastronomico';
const elementos = [{ nombre: 'coliflor asada', estado: 'glaseada', recuento: 1, origen: 'NOTA' as const }];

const leerJson = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8')) as unknown;

async function fotoDe(carpeta: string, nombre: string): Promise<string> {
  const ruta = join(carpeta, 'fotos', `${nombre}.png`);
  await mkdir(join(carpeta, 'fotos'), { recursive: true });
  await sharp({ create: { width: 24, height: 40, channels: 3, background: '#d8c9a8' } }).png().toFile(ruta);
  return ruta;
}

/** Comanda con los platos dados; por defecto, la de alta cocina (coliflor) sin encargo. */
async function comandaCon(foto: string, platos: { platoId: string; nombre: string }[] = [{ platoId: 'coliflor', nombre: 'Coliflor con mantequilla de miso' }]) {
  return ComandaDeEntrada.parse({
    reelId: REEL, privacidad: 'sintetico', local: 'umbral', marca: 'Umbral de Sal 52', nota: 'Coliflor con mantequilla de miso (plato ficticio).',
    referencia: { ruta: 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4', duracionS: 12 },
    platos: platos.map(p => ({ ...p, foto, inventario: { estado: 'PROPUESTO', elementos, huella: huellaDelInventario(elementos) } })),
    mezcla: { rotulos: [{ rotuloId: 'r1', texto: 'Sal, humo y tiempo' }], audio: null, efectos: [] },
  });
}

async function taller(t: TestContext, opciones: { lectura?: 'cocteles' | 'gastronomica' } = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), 'simulador-gastronomico-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const etapas = crearEtapasSimuladas({
    almacen, carpetaDatos: carpeta, costeFotoUsd: 0.13, ...opciones,
    dobles: { foto: new GeneradorFotoReelSimulado({ costeUsd: 0.13 }), video: new GeneradorVideoMagiSimulado(), revisor: new RevisorVisualReelSimulado() },
  });
  const productor: ProductorDeReel = crearProductorDeReel({ almacen, etapas, carpetaDatos: carpeta, ahora: () => new Date('2026-12-09T10:00:00.000Z') });
  return { carpeta, almacen, etapas, productor, foto: await fotoDe(carpeta, 'coliflor') };
}

test('el fixture gastronómico parsea con el esquema de la referencia: 1 banda vertical, 3 tramos, 12 s a 25 fps', () => {
  const a = AnalisisDeReferencia.parse(leerJson(ANALISIS_GASTRONOMICO_SIMULADO));
  assert.equal(a.bandas.length, 1);
  assert.deepEqual([a.bandas[0]!.ancho, a.bandas[0]!.alto], [1080, 1920]);
  assert.deepEqual(a.tramos.map(t => [t.tIn, t.tOut]), [[0, 4.6], [4.6, 8.8], [8.8, 12]]);
  assert.deepEqual([a.fuente.duracion, a.fuente.fps], [12, 25]);
  assert.deepEqual(a.tipografia.map(x => [x.texto, x.fuenteCandidata.familia, x.color, x.bandaId]), [['Sal, humo y tiempo', 'Bodoni Moda', '#F5E8D2', 'lienzo']]);
  assert.ok(a.tipografia[0]!.tMedicion! >= 8.8, 'el rótulo se mide en el último tramo');
});

test('con platos de alta cocina, `analizar` devuelve la lectura gastronómica y no el piloto de cócteles', async t => {
  const tl = await taller(t);
  const entrada = await comandaCon(tl.foto);
  const { analisis } = await tl.etapas.analisis.analizar(entrada, {} as never);
  assert.equal(analisis.bandas.length, 1, 'una banda, no las tres del piloto');
  assert.equal(analisis.tramos.length, 3);
  assert.deepEqual(analisis.tipografia.map(x => x.texto), ['Sal, humo y tiempo']);
  assert.equal(JSON.stringify(analisis).includes('Old Fashioned'), false, 'no aparece ningún cóctel');
  assert.equal(analisis.fuente.url, 'https://example.com/referencias/umbral-de-sal-52-simulado');
});

test('con los platos de cócteles, `analizar` sigue devolviendo la lectura del piloto (automática)', async t => {
  const tl = await taller(t);
  const foto = tl.foto;
  const entrada = await comandaCon(foto, [{ platoId: 'old-fashioned', nombre: 'Old Fashioned' }]);
  const { analisis } = await tl.etapas.analisis.analizar(entrada, {} as never);
  assert.deepEqual(analisis, AnalisisDeReferencia.parse(leerJson(ANALISIS_DEL_PILOTO)));
  assert.equal(analisis.bandas.length, 3);
  assert.ok(analisis.tipografia.some(x => x.texto === 'Old Fashioned'));
});

test('la opción `lectura` manda sobre la automática; `rutaAnalisis` manda sobre todo', async t => {
  const forzada = await taller(t, { lectura: 'cocteles' });
  const { analisis: piloto } = await forzada.etapas.analisis.analizar(await comandaCon(forzada.foto), {} as never);
  assert.equal(piloto.bandas.length, 3, 'forzada a cócteles aunque el plato sea de alta cocina');

  const explicita = await taller(t);
  const ruta = join(explicita.carpeta, 'analisis-explicito.json');
  await writeFile(ruta, readFileSync(ANALISIS_GASTRONOMICO_SIMULADO, 'utf8'));
  const etapas = crearEtapasSimuladas({ almacen: explicita.almacen, carpetaDatos: explicita.carpeta, rutaAnalisis: ruta, lectura: 'cocteles' });
  const { analisis } = await etapas.analisis.analizar(await comandaCon(explicita.foto, [{ platoId: 'old-fashioned', nombre: 'Old Fashioned' }]), {} as never);
  assert.equal(analisis.tipografia[0]!.texto, 'Sal, humo y tiempo', 'la ruta explícita gana');
});

test('el recorrido del Productor simulado con alta cocina llega a la parada de lectura con la lectura gastronómica', async t => {
  const tl = await taller(t);
  await tl.productor.crearComanda(await comandaCon(tl.foto) as never);
  let vista = await tl.productor.avanzarComanda(REEL);
  assert.equal((vista.paradaPendiente?.contenido as { fase?: string }).fase, 'inventario');
  vista = await tl.productor.decidir(REEL, { tipo: 'confirmar_inventario', revision: vista.paradaPendiente!.huella, persona: 'Ana', via: 'terminal' });
  vista = await tl.productor.avanzarComanda(REEL);
  assert.equal((vista.paradaPendiente?.contenido as { fase?: string }).fase, 'lectura', vista.bloqueo?.motivo ?? '');
  const texto = JSON.stringify(vista.lecturaReferencia);
  assert.ok(texto.includes('Umbral de Sal 52'), 'las fichas de la lectura son las gastronómicas');
  assert.equal(texto.includes('Old Fashioned'), false);
  assert.equal(texto.includes('Hará'), false, 'ni la marca del piloto');
});
