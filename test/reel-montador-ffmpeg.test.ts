import assert from 'node:assert/strict';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../src/adaptadores/compositor/MotorTexto.js';
import { MezcladorFFmpeg } from '../src/adaptadores/video/MezcladorFFmpeg.js';
import { MontadorFFmpeg, sondearMaster } from '../src/adaptadores/video/MontadorFFmpeg.js';
import { RenderizadorDeRotulos } from '../src/adaptadores/video/rotulosRGBA.js';
import { planificarMontaje, type PlanDeMontaje } from '../src/dominio/reel/planDeMontaje.js';
import type { Segmentador } from '../src/puertos/Foto.js';
import type { Composicion, CorteLimpio } from '../src/puertos/MontadorDeVideo.js';
import { blancos, crearMontajeSintetico, fotogramaRgb, rojos } from './fixtures/reel-montaje-sintetico.js';

const catalogo = new CatalogoTipografico(new URL('../recursos/tipografias', import.meta.url).pathname);
const montador = new MontadorFFmpeg({ rotulos: new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo), carpetaTipografias: new URL('../recursos/tipografias', import.meta.url).pathname });
let carpeta = '';
let plan: PlanDeMontaje;
let corte: CorteLimpio;
let master: Composicion;
const W = 1080;
// Caja de texto de la banda superior (rótulo HHHHHHHH a 120 px, base 600) y la misma en la inferior.
const texto = (y0: number) => ({ x0: 160, y0: y0 + 520, x1: 900, y1: y0 + 598 });

before(async () => {
  const sintetico = await crearMontajeSintetico();
  carpeta = sintetico.carpeta;
  plan = planificarMontaje(sintetico.paquete);
  const audio = join(carpeta, 'mezcla.wav');
  await new MezcladorFFmpeg().mezclar({
    pistas: plan.audio.map(pista => ({ ...pista, ruta: join(carpeta, pista.ruta) })),
    fps: 25, durationFrames: 30, objetivo: plan.sonoridad, destino: audio,
  });
  await mkdir(join(carpeta, 'trabajo'));
  corte = await montador.corteLimpio(plan, { destino: join(carpeta, 'corte-limpio.mp4'), trabajo: join(carpeta, 'trabajo'), raiz: carpeta, audio });
  master = await montador.componer(corte, { destino: join(carpeta, 'master.mp4'), perfil: 'master', audio });
});
after(() => rm(carpeta, { recursive: true, force: true }));

test('el corte limpio sale primero, con el formato del manifiesto y sin rótulos', async () => {
  const sonda = await sondearMaster(corte.ruta);
  assert.deepEqual([sonda.ancho, sonda.alto, sonda.fps, sonda.fotogramas, sonda.audio], [1080, 1920, 25, 30, true]);
  const fotograma = await fotogramaRgb(corte.ruta, 25);
  assert.equal(blancos(fotograma, W, texto(0)), 0, 'el corte limpio no lleva texto');
  assert.equal(corte.segmentos.size, 4);
  assert.match(corte.sha256, /^[a-f0-9]{64}$/);
});

test('una foto Nano cubre un inserto breve con un acercamiento de edición', async () => {
  const ruta = join(carpeta, 'foto-inserto.png');
  const marca = await sharp({ create: { width: 18, height: 40, channels: 3, background: '#ffffff' } }).png().toBuffer();
  await sharp({ create: { width: 160, height: 280, channels: 3, background: '#203040' } })
    .composite([{ input: marca, left: 18, top: 100 }]).png().toFile(ruta);
  const original = plan.bandas[0]!.segmentos[0]!;
  const inserto: PlanDeMontaje = {
    ...plan, formato: { width: 160, height: 280, fps: 25, durationFrames: 12 }, audio: [], graficos: [],
    bandas: [{ bandaId: 'lienzo', region: { x: 0, y: 0, ancho: 160, alto: 280 }, segmentos: [{
      ...original, bandaId: 'lienzo', foto: true, origen: { assetId: 'foto', ruta, desde: 0, hasta: 12 },
      destino: { desde: 0, hasta: 12 }, duracion: 12, sujeto: null, rotulos: [], capas: ['fondo'],
    }] }],
  };
  const render = await montador.corteLimpio(inserto, {
    destino: join(carpeta, 'inserto.mp4'), trabajo: join(carpeta, 'trabajo'), raiz: carpeta, audio: join(carpeta, 'mezcla.wav'),
  });
  assert.equal((await sondearMaster(render.ruta)).fotogramas, 12);
  assert.notDeepEqual(await fotogramaRgb(render.ruta, 0), await fotogramaRgb(render.ruta, 11));
});

test('el máster valida 1080 × 1920, 25 fps, duración exacta y audio AAC', async () => {
  const sonda = await sondearMaster(master.ruta);
  assert.deepEqual([sonda.ancho, sonda.alto, sonda.fps, sonda.fotogramas, sonda.codecVideo, sonda.codecAudio], [1080, 1920, 25, 30, 'h264', 'aac']);
  assert.ok(Math.abs(sonda.duracionSegundos - 1.2) < 0.05, `${sonda.duracionSegundos}`);
  assert.notEqual(master.sha256, corte.sha256);
});

test('el rótulo se revela columna a columna detrás del borde del sujeto que sale por la izquierda', async () => {
  // Fotograma 12: la caja ocupa x≈558–754 de la banda; el borde acumulado deja ver solo lo que ya ha barrido.
  const fotograma = await fotogramaRgb(master.ruta, 12);
  assert.equal(blancos(fotograma, W, { x0: 160, y0: 520, x1: 540, y1: 598 }), 0, 'aún oculto a la izquierda del sujeto');
  assert.ok(blancos(fotograma, W, { x0: 790, y0: 520, x1: 900, y1: 598 }) > 0.1, 'ya revelado tras el borde');
});

test('las capas quedan fondo / texto / sujeto: la caja tapa el rótulo entero', async () => {
  // Fotograma 20 de la banda inferior: rótulo entero y la caja invertida en x≈718–914.
  const fotograma = await fotogramaRgb(master.ruta, 20);
  const bajoLaCaja = { x0: 735, y0: 960 + 530, x1: 895, y1: 960 + 590 };
  assert.ok(rojos(fotograma, W, bajoLaCaja) > 0.9, 'el sujeto queda delante');
  assert.ok(blancos(fotograma, W, bajoLaCaja) < 0.01, 'el texto no asoma sobre el sujeto');
  assert.ok(blancos(fotograma, W, { x0: 160, y0: 960 + 520, x1: 700, y1: 960 + 598 }) > 0.1, 'el texto se ve fuera del sujeto');
});

test('el detalle lleva el rótulo directo y el título del catálogo entra con fundido', async () => {
  const antes = await fotogramaRgb(master.ruta, 15);
  const despues = await fotogramaRgb(master.ruta, 27);
  assert.ok(blancos(despues, W, texto(0)) > 0.1);
  const titulo = { x0: 300, y0: 940, x1: 500, y1: 998 };
  assert.equal(blancos(antes, W, titulo), 0);
  assert.ok(blancos(despues, W, titulo) > 0.05);
});

test('el expediente de la composición registra efectos aplicados y rótulos con su intervalo legible', () => {
  const efectos = Object.fromEntries(master.efectos.map(efecto => [efecto.ref, efecto.aplicado.effectId]));
  assert.deepEqual(efectos, { 'abajo.cierre': 'xfade', titulo: 'titulo-fundido' });
  const cierre = master.rotulos.find(({ ref }) => ref === 'abajo.cierre/rotulo-abajo')!;
  // Fuera quedan el xfade (10–14), el fundido de salida (25–29) y los fotogramas en que la caja pisa la tinta (hasta el 23).
  assert.deepEqual(cierre.legible, { desde: 24, hasta: 25 });
  const revelado = master.rotulos.find(({ ref }) => ref === 'arriba.apertura/rotulo-arriba')!;
  assert.ok(revelado.legible === null || revelado.legible.desde > 12);
  assert.equal(master.capas.filter(({ mate }) => mate).length, 2);
});

test('con cámara en movimiento la máscara llega del Segmentador y el revelado se mantiene', async () => {
  const sintetico = await crearMontajeSintetico();
  const { deteccion, sentidoDeSalida, suavePx } = sintetico.paquete.mascaras['mate-izquierda']!;
  sintetico.paquete.mascaras['mate-izquierda'] = { metodo: 'segmentador', deteccion, sentidoDeSalida, suavePx };
  let llamadas = 0;
  const segmentador: Segmentador = {
    metodo: 'UMBRAL',
    async mascara(ruta) {
      llamadas++;
      const { data, info } = await sharp(ruta).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const salida = Buffer.alloc(info.width * info.height);
      for (let i = 0; i < salida.length; i++) if (data[i * 3]! > 150 && data[i * 3 + 1]! < 100) salida[i] = 255;
      return sharp(salida, { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
    },
  };
  const conSegmentador = new MontadorFFmpeg({ rotulos: new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo), carpetaTipografias: '', segmentador });
  try {
    await mkdir(join(sintetico.carpeta, 'trabajo'));
    const limpio = await conSegmentador.corteLimpio(planificarMontaje(sintetico.paquete), { destino: join(sintetico.carpeta, 'c.mp4'), trabajo: join(sintetico.carpeta, 'trabajo'), raiz: sintetico.carpeta });
    const compuesto = await conSegmentador.componer(limpio, { destino: join(sintetico.carpeta, 'm.mp4'), perfil: 'master' });
    assert.equal(llamadas, 20, 'una máscara por fotograma del segmento');
    const fotograma = await fotogramaRgb(compuesto.ruta, 12);
    assert.equal(blancos(fotograma, W, { x0: 160, y0: 520, x1: 540, y1: 598 }), 0);
    assert.ok(blancos(fotograma, W, { x0: 790, y0: 520, x1: 900, y1: 598 }) > 0.1);
  } finally {
    await rm(sintetico.carpeta, { recursive: true, force: true });
  }
});
