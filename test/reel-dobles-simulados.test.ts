import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { TARIFA_MAGI_USD_POR_SEGUNDO } from '../src/adaptadores/higgsfield/GeneradorVideoMagi.js';
import { GeneradorFotoReelSimulado } from '../src/adaptadores/simulado/reel/GeneradorFotoReelSimulado.js';
import { analizadorBrutoSimulado, GeneradorVideoMagiSimulado } from '../src/adaptadores/simulado/reel/GeneradorVideoMagiSimulado.js';
import type { PeticionVideo } from '../src/puertos/GeneradorVideo.js';

test('los dobles del reel son deterministas, gratis, sin red y cuentan sus llamadas', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'dobles-reel-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = (() => { throw new Error('sin red en los dobles'); }) as typeof fetch;
  t.after(() => { globalThis.fetch = fetchOriginal; });
  const ref = join(carpeta, 'real.png');
  await sharp({ create: { width: 4, height: 4, channels: 3, background: 'red' } }).png().toFile(ref);

  const pedir = (prompt: string) => ({ id: 'r/p1', prompt, referencias: [{ ruta: ref, etiqueta: 'real' }], aspectRatio: '9:16', tamano: '2K' as const });
  const [a, b] = [new GeneradorFotoReelSimulado(), new GeneradorFotoReelSimulado()];
  const fa = await a.generar(pedir('Genera la copa'));
  assert.deepEqual(fa.bytes, (await b.generar(pedir('Genera la copa'))).bytes);
  assert.notDeepEqual(fa.bytes, (await b.generar(pedir('Otra copa'))).bytes);
  assert.deepEqual([fa.costeUsd, fa.tier, a.llamadas.generar, b.llamadas.generar], [0, 'SIMULADO', 1, 2]);
  assert.ok((await a.estimarUsd(pedir('Genera la copa'))) > 0);

  const magi = new GeneradorVideoMagiSimulado({ fallar: '2' });
  const peticion: PeticionVideo = {
    modo: 'image-to-video', aspecto: '9:16', resolucion: '1080p', duracion: 6, audio: false, prompt: 'p',
    fotogramas: [{ ruta: ref, sha256: 'a'.repeat(64), etiqueta: 'p1' }],
  };
  assert.equal(await magi.estimar(peticion), Number((6 * TARIFA_MAGI_USD_POR_SEGUNDO).toFixed(4)));
  const uno = await magi.enviar(peticion, 'c'.repeat(64));
  await assert.rejects(magi.enviar(peticion, 'c'.repeat(64)), /no se reenvía/);
  const dos = await magi.enviar(peticion, 'd'.repeat(64));
  const listo = await magi.consultar(uno);
  assert.equal(listo.estado, 'completado');
  assert.deepEqual(await magi.consultar(dos), { estado: 'fallido', motivo: 'Fallo remoto (simulado)', debitadoUsd: 0.48, reembolsadoUsd: 0.48 });
  if (listo.estado !== 'completado') return;
  assert.deepEqual(await magi.descargar(listo.urlVideo), await new GeneradorVideoMagiSimulado().descargar(listo.urlVideo));
  assert.deepEqual(magi.llamadas, { estimar: 1, enviar: 3, recuperar: 0, consultar: 2, descargar: 1 });

  const analisis = await analizadorBrutoSimulado()({
    archivo: 'bruto.mp4', carpetaFotogramas: join(carpeta, 'muestras'), contrato: {} as never, duracionSegundos: 6,
  });
  assert.equal(analisis.direccion.aprobada, true);
  assert.equal((await sharp(analisis.fotogramas.salida).metadata()).format, 'png');
});
