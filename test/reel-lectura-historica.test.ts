import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { crearEtapasSimuladas } from '../src/adaptadores/simulado/reel/etapasSimuladas.js';
import { crearProductorDeReel } from '../src/aplicacion/productor/comandaReel.js';
import { ConceptosDeReel } from '../src/dominio/reel/contratos/conceptos.js';

test('SOCI-4: al sustituir Espresso Martini por Negroni en una comanda de c44c84f, el lote nuevo espera la lectura', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci4-lectura-historica-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const reelId = 'historico-soci4';
  // Expediente simulado emitido por c44c84f después de aprobar «contraste» y avanzar a fotogramas.
  await cp(new URL('./fixtures/reel/expediente-cocteles-c44c84f/', import.meta.url), carpeta, { recursive: true });
  const directorioDelReel = join(carpeta, 'reels', reelId);
  const archivo = join(directorioDelReel, 'expediente.json');
  const contenido = await readFile(archivo, 'utf8');
  await writeFile(archivo, contenido.replaceAll('__CARPETA_DATOS__', () => JSON.stringify(carpeta).slice(1, -1)));
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const etapas = crearEtapasSimuladas({ almacen, carpetaDatos: carpeta });
  const productor = crearProductorDeReel({ almacen, etapas, carpetaDatos: carpeta });
  const humana = { persona: 'QA Society', via: 'terminal' } as const;

  const historica = await productor.avanzarComanda(reelId);
  assert.equal(historica.paradas.concepto.estado, 'aprobada');
  assert.equal(historica.paradaPendiente?.parada, 'fotogramas');
  assert.equal(historica.lecturaReferencia, undefined);
  assert.equal(etapas.direccion.llamadas.conceptos, 0);

  await productor.decidir(reelId, {
    tipo: 'cambiar_plato', platoId: 'espresso-martini', ...humana,
    cambios: { nombre: 'Negroni', elementos: [{ nombre: 'Negroni', estado: 'servido en copa', recuento: 1, origen: 'NOTA' }] },
  });
  const inventario = (await productor.avanzarComanda(reelId)).paradaPendiente;
  assert.ok(inventario);
  assert.equal((inventario.contenido as { fase?: string }).fase, 'inventario');
  await productor.decidir(reelId, { tipo: 'confirmar_inventario', revision: inventario.huella, ...humana });

  const vista = await productor.avanzarComanda(reelId);
  const fase = (vista.paradaPendiente?.contenido as { fase?: string } | undefined)?.fase;
  const bitacora = await readFile(join(directorioDelReel, 'bitacora.jsonl'), 'utf8');
  assert.match(bitacora, /"tipo":"lote_descartado".*Espresso Martini/);
  t.diagnostic(`Fase después del cotejo: ${fase}. Llamadas de propuesta: ${etapas.direccion.llamadas.conceptos}.`);
  assert.equal(vista.paradaPendiente?.parada, 'concepto');
  assert.equal(fase, 'lectura', 'el lote de reemplazo espera la confirmación de la lectura');
  assert.equal(etapas.direccion.llamadas.conceptos, 0);
  const lectura = (await productor.vista(reelId)).lecturaReferencia;
  assert.ok(lectura);
  assert.equal(lectura.confirmada, false);

  const conservarIds = ['revelado-por-capas', 'montaje-en-bandas'];
  await productor.decidir(reelId, { tipo: 'confirmar_lectura', revision: lectura.huella, conservarIds, ...humana });
  const nueva = await productor.avanzarComanda(reelId);
  const pendiente = nueva.paradaPendiente?.contenido as { fase?: string; lote?: { conceptos?: unknown } } | undefined;
  assert.equal(pendiente?.fase, 'conceptos');
  assert.equal(etapas.direccion.llamadas.conceptos, 1);
  const { conceptos } = ConceptosDeReel.parse({ conceptos: pendiente.lote?.conceptos });
  for (const concepto of conceptos) {
    assert.deepEqual(new Set(concepto.conserva), new Set(conservarIds));
    assert.ok(concepto.cambia?.length);
    assert.ok(concepto.porQueCambia);
    assert.ok(concepto.fuenteInventario.includes('Negroni'));
  }
});
