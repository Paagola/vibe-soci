import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { medirTexto, SalidaMedirTexto } from '../src/adaptadores/imagen/medirTexto.js';
import { emparejarFuente } from '../src/adaptadores/compositor/emparejarFuente.js';
import { crearRegistroDeHerramientasReel } from '../src/adaptadores/video/crearRegistroDeHerramientasReel.js';
import { extraerFotogramas } from '../src/adaptadores/video/herramientasReel.js';

import { pinCocteles, rotulosCocteles } from './fixtures/reel-cocteles.js';

test('mide caja de tinta, versal, base y color en coordenadas del original', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'texto-medido-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const rutaImagen = join(carpeta, 'texto.png');
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50" fill="#000"/><path fill="#fefcfa" d="M12 11h8v19h-8zM24 18h14v17H24zM41 10h1v1h-1z"/><rect x="40" y="24" width="6" height="7" fill="#ff0000"/></svg>');
  await sharp(svg).png().toFile(rutaImagen);
  const registro = crearRegistroDeHerramientasReel();
  const resultado = SalidaMedirTexto.parse(await registro.ejecutar('medirTexto', {
    rutaImagen, region: { x: 9, y: 8, ancho: 42, alto: 32 },
    regionVersal: { x: 10, y: 9, ancho: 11, alto: 23 }, color: '#FFFFFF', umbral: 200,
  }, { rol: 'reference_analyst', modo: 'comercial', allowedTools: ['medirTexto'] }));
  assert.deepEqual(resultado.cajaDeTinta, { x: 12, y: 11, ancho: 26, alto: 24 });
  assert.equal(resultado.alturaVersalPx, 19);
  assert.equal(resultado.lineaDeBase, 30);
  assert.equal(resultado.color, '#FEFCFA');
});

test('los tres rótulos medidos en el MP4 seleccionan Montserrat, aproximadamente a 30 px y 400', async t => {
  const directorioSalida = await mkdtemp(join(tmpdir(), 'tipo-pin-'));
  t.after(() => rm(directorioSalida, { recursive: true, force: true }));
  const { fotogramas: [fotograma] } = await extraerFotogramas({ rutaVideo: pinCocteles.rutaVideo, directorioSalida, tiemposSegundos: [5] });
  const medidos = await Promise.all(rotulosCocteles.map(async ({ texto, region, regionVersal }) => ({
    texto, medida: await medirTexto({ region, regionVersal, rutaImagen: fotograma!.rutaImagen }),
  })));
  for (const [i, { medida }] of medidos.entries()) {
    assert.ok(Math.abs(medida.cajaDeTinta.ancho - [181, 214, 243][i]!) <= 1);
    assert.ok(Math.abs(medida.alturaVersalPx - 21) <= 2);
  }
  const resultado = await emparejarFuente({ rotulos: medidos });
  assert.equal(resultado.familia, 'Montserrat');
  assert.ok(Math.abs(resultado.cuerpoPx - 30) <= 1, JSON.stringify(resultado));
  assert.equal(resultado.peso, 400, JSON.stringify(resultado));
  assert.ok(resultado.errorDeAnchoPct <= 3, JSON.stringify(resultado));
  assert.equal(resultado.rotulos.length, 3);
  await assert.rejects(emparejarFuente({ rotulos: [medidos[0]!] }), /at least 2|mínimo.*dos/i);
});

test('sin recorte de versal estima la base común en lugar de usar el descendente inicial', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'texto-descendente-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const rutaImagen = join(carpeta, 'texto.png');
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="45"><rect width="50" height="45"/><path fill="#fff" d="M6 12h3v3H6zM6 17h3v19H6zM18 10h3v20h-3zM28 10h3v20h-3zM21 19h7v3h-7z"/></svg>');
  await sharp(svg).png().toFile(rutaImagen);
  const medida = await medirTexto({ rutaImagen, region: { x: 2, y: 6, ancho: 36, alto: 33 } });
  assert.equal(medida.alturaVersalPx, 20);
  assert.equal(medida.lineaDeBase, 30);
  assert.equal(medida.cajaDeTinta.alto, 26);
});
