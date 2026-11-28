import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import sharp from 'sharp';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../src/adaptadores/compositor/MotorTexto.js';
import { RenderizadorDeRotulos } from '../src/adaptadores/video/rotulosRGBA.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/index.js';
import { contrasteDeRotulo, elegirPeorFotograma } from '../src/dominio/reel/legibilidad.js';

const carpeta = new URL('../diseno/reel/piloto-cocteles/montaje-v3/', import.meta.url);
const paquete = PaqueteDeMontaje.parse(JSON.parse(readFileSync(new URL('paquete-montaje.json', carpeta), 'utf8')));
const catalogo = new CatalogoTipografico(new URL('../recursos/tipografias', import.meta.url).pathname);
const renderizador = new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo);

async function alfa(png: Buffer | string) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const canal = new Uint8Array(info.width * info.height);
  for (let i = 0; i < canal.length; i++) canal[i] = data[i * 4 + 3]!;
  return { canal, ancho: info.width, alto: info.height };
}

function caja(canal: Uint8Array, ancho: number, umbral = 128) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  canal.forEach((a, i) => {
    if (a < umbral) return;
    const x = i % ancho; const y = Math.floor(i / ancho);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  });
  return { x0, y0, x1, y1 };
}

test('la capa RGBA de MotorTexto coincide al píxel con los rótulos del v3', async () => {
  const spec = paquete.tipografias['rotulo-detalle']!;
  for (const [bandaId, texto] of [['clover-club', 'Clover Club'], ['old-fashioned', 'Old Fashioned'], ['espresso-martini', 'Espresso Martini']] as const) {
    const { x, lineaDeBase } = spec.posicionPorBanda.find(posicion => posicion.bandaId === bandaId)!;
    const capa = await renderizador.capa({ spec, texto, x, lineaDeBase, ancho: 1080, alto: 640 });
    const nuestro = await alfa(capa.png);
    const piloto = await alfa(new URL(`rotulo-${bandaId}.png`, carpeta).pathname);
    assert.deepEqual([nuestro.ancho, nuestro.alto], [piloto.ancho, piloto.alto]);
    assert.deepEqual(caja(nuestro.canal, 1080), caja(piloto.canal, 1080), bandaId);
    let diferencia = 0;
    nuestro.canal.forEach((a, i) => { diferencia += Math.abs(a - piloto.canal[i]!); });
    assert.ok(diferencia / nuestro.canal.length < 0.5, `${bandaId}: diferencia media de alfa ${diferencia / nuestro.canal.length}`);
    assert.ok(capa.tinta.x0 >= x && capa.tinta.y0 < lineaDeBase - 30, 'la tinta empieza tras la pluma y sube desde la base');
  }
});

test('la pregunta con degradado coincide con pregunta.png del v3', async () => {
  const spec = paquete.tipografias['rotulo-pregunta']!;
  const capa = await renderizador.capa({
    spec, texto: '¿Cuál pides?', x: 138, lineaDeBase: 1840, ancho: 1080, alto: 1920,
    degradado: { desdeY: 1620, hastaY: 1920, opacidad: 0.65 },
  });
  const nuestro = await alfa(capa.png);
  const piloto = await alfa(new URL('pregunta.png', carpeta).pathname);
  let diferencia = 0;
  nuestro.canal.forEach((a, i) => { diferencia += Math.abs(a - piloto.canal[i]!); });
  assert.ok(diferencia / nuestro.canal.length < 0.5, `diferencia media ${diferencia / nuestro.canal.length}`);
});

test('la fuente se resuelve por archivo del catálogo y una ajena se rechaza', () => {
  const spec = paquete.tipografias['rotulo-detalle']!;
  assert.equal(renderizador.idDeFuente(spec), 'montserrat');
  assert.throws(() => renderizador.idDeFuente({ ...spec, archivo: 'otra/Inventada.ttf' }), /catálogo/);
});

test('el peor fotograma es el de menor contraste entre la tinta y su fondo', () => {
  const tinta = new Uint8Array([255, 0, 0, 0]);
  const fotograma = (fondo: number) => new Uint8Array([255, 255, 255, fondo, fondo, fondo, fondo, fondo, fondo, fondo, fondo, fondo]);
  const oscuro = contrasteDeRotulo(fotograma(10), tinta, [255, 255, 255]);
  const claro = contrasteDeRotulo(fotograma(230), tinta, [255, 255, 255]);
  assert.ok(oscuro > 15 && claro < 1.5, `${oscuro} ${claro}`);
  const peor = elegirPeorFotograma([{ frame: 3, rgb: fotograma(10) }, { frame: 9, rgb: fotograma(230) }], tinta, '#FFFFFF');
  assert.equal(peor.frame, 9);
});
