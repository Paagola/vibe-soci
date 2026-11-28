import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { AnalizadorTemporalFFmpeg, detectarBandas } from '../src/adaptadores/video/AnalizadorTemporalFFmpeg.js';

const url = 'https://es.pinterest.com/pin/511017888998079557/';
const rutaVideo = 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4';

test('analiza el MP4 del pin con dos cortes y tres bandas, y guarda evidencia de cada celda', async t => {
  const directorioSalida = await mkdtemp(join(tmpdir(), 'analisis-temporal-'));
  t.after(() => rm(directorioSalida, { recursive: true, force: true }));
  const resultado = await new AnalizadorTemporalFFmpeg().analizar({ url, rutaVideo, directorioSalida });
  const { fuente, cortes, bandas, tramos, hoja, hojaDesplazada } = resultado;
  assert.deepEqual([fuente.ancho, fuente.alto, fuente.fps, fuente.duracion], [720, 1280, 30, 12.1]);
  assert.equal(fuente.sha256, 'b3484c5c96eb7759fe719ca01ea680bef2ac50cded52b0eb85fcd61b9b0c8c97');
  assert.deepEqual(cortes.filter(corte => !corte.bandaId).map(corte => corte.t), [5.033333, 6.566667]);
  assert.ok(cortes.some(corte => corte.bandaId === 'banda-2' && corte.t === 5.033333));
  assert.deepEqual(bandas.map(({ y, alto }) => [y, alto]), [[0, 423], [423, 433], [856, 424]]);
  assert.equal(tramos.length, 3);
  for (const tramo of tramos) {
    assert.equal(tramo.fotogramas.length, 3);
    assert.equal(tramo.evidencias.length, 3);
    for (const [i, evidencia] of tramo.evidencias.entries()) {
      assert.equal(evidencia.bandaId, bandas[i]?.id);
      assert.equal(evidencia.fotogramas.length, 3);
      for (const muestra of evidencia.fotogramas) {
        const metadatos = await sharp(muestra.rutaLocal).metadata();
        assert.equal(metadatos.height, bandas[i]?.alto);
        assert.ok(muestra.t >= tramo.tIn && muestra.t < tramo.tOut);
      }
    }
  }
  assert.equal(hoja.fotogramas.length, 31);
  assert.equal(hojaDesplazada.fotogramas.length, 30);
  assert.equal(hojaDesplazada.fotogramas[0]?.t, 0.2);
  assert.equal(hojaDesplazada.fotogramas[1]?.t, 0.6);
  assert.equal((await sharp(hoja.rutaLocal).metadata()).format, 'png');
  assert.equal((await sharp(hojaDesplazada.rutaLocal).metadata()).format, 'png');
});

test('el detector conserva el lienzo entero si no hay separaciones horizontales', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'sin-bandas-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const archivo = join(carpeta, 'lienzo.png');
  await sharp({ create: { width: 96, height: 192, channels: 3, background: '#634982' } }).png().toFile(archivo);
  assert.deepEqual(await detectarBandas([archivo, archivo, archivo], { ancho: 96, alto: 192 }), [
    { id: 'banda-1', x: 0, y: 0, ancho: 96, alto: 192 },
  ]);
});

test('analiza la pista diferida hasta su final y sondea una región parcial indicada', async t => {
  const directorioSalida = await mkdtemp(join(tmpdir(), 'referencia-pista-diferida-'));
  t.after(() => rm(directorioSalida, { recursive: true, force: true }));
  const diferido = join(directorioSalida, 'diferido.mp4');
  await promisify(execFile)('ffmpeg', [
    '-hide_banner', '-loglevel', 'error',
    '-itsoffset', '0.5', '-f', 'lavfi', '-i', 'color=black:s=96x64:r=10:d=2',
    '-f', 'lavfi', '-i', 'sine=frequency=1000:sample_rate=48000:duration=4',
    '-vf', "drawbox=w=96:h=32:color=white:t=fill:enable='gte(t,1)'",
    '-c:v', 'libx264', '-c:a', 'aac', diferido,
  ]);
  const { cortes, tramos, hoja, hojaDesplazada } = await new AnalizadorTemporalFFmpeg().analizar({
    url, rutaVideo: diferido, directorioSalida, bandas: [{ id: 'sobre', x: 0, y: 0, ancho: 96, alto: 32 }],
  });
  assert.ok(cortes.some(corte => corte.bandaId === 'sobre' && corte.t === 1), JSON.stringify(cortes));
  assert.equal(tramos[0]?.tIn, 0.5);
  assert.equal(tramos.at(-1)?.tOut, 2.5);
  assert.equal(hoja.fotogramas[0]?.t, 0.5);
  assert.equal(hojaDesplazada.fotogramas[0]?.t, 0.7);
});

test('la hoja a 2,5 fps pagina la referencia completa cuando supera 160 muestras', async t => {
  const directorioSalida = await mkdtemp(join(tmpdir(), 'referencia-paginada-'));
  t.after(() => rm(directorioSalida, { recursive: true, force: true }));
  const rutaVideo = join(directorioSalida, 'referencia-larga.mp4');
  await promisify(execFile)('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=black:s=48x64:r=5:d=65',
    '-c:v', 'libx264', rutaVideo,
  ]);
  const { hoja, hojaDesplazada } = await new AnalizadorTemporalFFmpeg().analizar({ url, rutaVideo, directorioSalida });
  assert.equal(hoja.fotogramas.length, 163);
  assert.equal(hoja.paginas.length, 4);
  assert.equal(hoja.paginas[1]?.fotogramas[0]?.t, 16.8);
  assert.equal(hojaDesplazada.paginas[1]?.fotogramas[0]?.t, 17);
  assert.equal(hojaDesplazada.fotogramas.at(-1)?.t, 64.6);
});
