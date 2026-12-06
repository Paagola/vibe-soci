import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { crearRegistroDeHerramientasReel } from '../src/adaptadores/video/crearRegistroDeHerramientasReel.js';
import { generarHojaComparada, generarPreviewMovil } from '../src/adaptadores/video/hojaComparada.js';
import { sondearVideo } from '../src/adaptadores/video/procesosVideo.js';

const ejecutar = promisify(execFile);
let dir = '';
let referencia = '';
let master = '';

async function clip(ruta: string, color: string, tam: string, fps: number) {
  await ejecutar('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=${tam}:r=${fps}:d=2`,
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
    '-shortest', ruta,
  ]);
}

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'hoja-comparada-'));
  referencia = join(dir, 'ref.mp4');
  master = join(dir, 'master.mp4');
  await clip(referencia, 'red', '360x640', 30);
  await clip(master, 'blue', '540x960', 25);
});
after(() => rm(dir, { recursive: true, force: true }));

test('la hoja comparada indexa celdas por tramo, banda y punto', async () => {
  const rutaSalida = join(dir, 'comparada.png');
  const r = await generarHojaComparada({
    rutaReferencia: referencia, rutaMaster: master, rutaSalida,
    tramos: [
      { id: 't1', referencia: { tIn: 0, tOut: 1 }, master: { tIn: 0, tOut: 0.8 } },
      { id: 't2', referencia: { tIn: 1, tOut: 2 }, master: { tIn: 0.8, tOut: 2 } },
    ],
    bandas: [
      { id: 'sup', referencia: { y: 0, alto: 213 }, master: { y: 0, alto: 320 } },
      { id: 'med', referencia: { y: 213, alto: 214 }, master: { y: 320, alto: 320 } },
      { id: 'inf', referencia: { y: 427, alto: 213 }, master: { y: 640, alto: 320 } },
    ],
    anchoCelda: 120,
  });
  assert.equal(r.celdas.length, 18);
  const c = r.celdas.find(x => x.tramoId === 't2' && x.bandaId === 'med' && x.punto === 0.5)!;
  assert.ok(Math.abs(c.tReferencia - 1.5) < 1e-9);
  assert.ok(Math.abs(c.tMaster - 1.4) < 1e-9);
  assert.equal(c.fotogramaMaster, 35);
  const meta = await sharp(rutaSalida).metadata();
  assert.equal(meta.width, r.ancho);
  assert.equal(meta.height, r.alto);
  for (const x of r.celdas) {
    assert.ok(x.master.x + x.master.ancho <= r.ancho && x.master.y + x.master.alto <= r.alto);
    assert.ok(x.referencia.x + x.referencia.ancho <= x.master.x);
  }
  const centro = async (rect: { x: number; y: number; ancho: number; alto: number }) => {
    const { data } = await sharp(rutaSalida).extract({
      left: rect.x + Math.floor(rect.ancho / 2), top: rect.y + Math.floor(rect.alto / 2), width: 1, height: 1,
    }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return [...data];
  };
  const [rr, , rb] = await centro(c.referencia);
  assert.ok(rr! > 200 && rb! < 60);
  const [mr, , mb] = await centro(c.master);
  assert.ok(mb! > 200 && mr! < 60);
  const indice = JSON.parse(await readFile(join(dir, 'comparada.json'), 'utf8'));
  assert.equal(indice.celdas.length, 18);
  assert.deepEqual(indice.celdas, r.celdas);
});

test('el preview móvil mide 360x640 con h264 y aac y genera hoja', async () => {
  const rutaSalida = join(dir, 'preview.mp4');
  const rutaHoja = join(dir, 'preview-hoja.png');
  const r = await generarPreviewMovil({ rutaMaster: master, rutaSalida, rutaHoja, fotogramasHoja: 6 });
  assert.equal(r.ancho, 360);
  assert.equal(r.alto, 640);
  assert.ok(r.duracionS > 1.5);
  const info = await sondearVideo(rutaSalida);
  assert.equal(info.metadata.codecVideo, 'h264');
  assert.equal(info.metadata.codecAudio, 'aac');
  await access(rutaHoja);
});

test('el registro expone ambas herramientas y rechaza puntos fuera de [0,1]', async () => {
  const registro = crearRegistroDeHerramientasReel();
  const contexto = { rol: 'visual_fidelity', modo: 'comercial', allowedTools: ['ffmpeg.hojaComparada', 'ffmpeg.previewMovil'] } as const;
  for (const id of ['ffmpeg.hojaComparada', 'ffmpeg.previewMovil']) {
    assert.equal(registro.autorizar(id, contexto).tipo, 'C');
    assert.ok(registro.obtener(id).rolesPermitidos.includes('arbiter'));
  }
  await assert.rejects(registro.ejecutar('ffmpeg.hojaComparada', {
    rutaReferencia: referencia, rutaMaster: master, rutaSalida: join(dir, 'x.png'), puntos: [1.5],
    tramos: [{ id: 't', referencia: { tIn: 0, tOut: 1 }, master: { tIn: 0, tOut: 1 } }],
    bandas: [{ id: 'b', referencia: { y: 0, alto: 10 }, master: { y: 0, alto: 10 } }],
  }, contexto), /puntos/);
});

const unaBanda = [{ id: 'b', referencia: { y: 0, alto: 100 }, master: { y: 0, alto: 100 } }];
const tramo = (id: string) => ({ id, referencia: { tIn: 0, tOut: 1 }, master: { tIn: 0, tOut: 1 } });

test('rechaza tramos×puntos por encima del límite antes de sondear', async () => {
  await assert.rejects(generarHojaComparada({
    rutaReferencia: join(dir, 'no-existe.mp4'), rutaMaster: master, rutaSalida: join(dir, 'lim.png'),
    tramos: Array.from({ length: 40 }, (_, i) => tramo(`t${i}`)), bandas: unaBanda, puntos: [0, 0.2, 0.4, 0.6, 0.8],
  }), /supera el límite de 160/);
});

test('acepta el ancho de celda mínimo y rechaza bandas fuera del vídeo', async () => {
  const r = await generarHojaComparada({
    rutaReferencia: referencia, rutaMaster: master, rutaSalida: join(dir, 'min.png'),
    tramos: [tramo('t')], bandas: unaBanda, puntos: [0.5], anchoCelda: 120,
  });
  assert.equal(r.celdas.length, 1);
  await assert.rejects(generarHojaComparada({
    rutaReferencia: referencia, rutaMaster: master, rutaSalida: join(dir, 'fuera.png'),
    tramos: [tramo('t')], bandas: [{ id: 'x', referencia: { y: 600, alto: 100 }, master: { y: 0, alto: 100 } }],
  }), /excede el alto de la referencia/);
  await assert.rejects(generarPreviewMovil({ rutaMaster: master, rutaSalida: join(dir, 'imp.mp4'), ancho: 361 }), /ancho/);
});
