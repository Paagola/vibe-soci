import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { MezcladorFFmpeg } from '../src/adaptadores/video/MezcladorFFmpeg.js';
import { PistaDeAudio } from '../src/dominio/reel/contratos/index.js';
import { evaluarSonoridad, muestrasPorFotograma } from '../src/dominio/reel/sonido.js';

const ejecutar = promisify(execFile);
let carpeta = '';
const pista = (trackId: string, ruta: string, cambios: Partial<PistaDeAudio> = {}): PistaDeAudio => ({
  trackId, ruta, tipo: 'musica', procedencia: 'Tono generado con lavfi para la prueba', autor: 'Pruebas',
  licencia: 'Propia', usoComercial: 'si', inicioFrame: 0, gananciaDb: 0, ...cambios,
});

before(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'reel-sonido-'));
  const tono = (nombre: string, filtro: string) => ejecutar('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', filtro, '-c:a', 'pcm_s16le', join(carpeta, nombre),
  ]);
  await tono('musica.wav', 'sine=frequency=440:sample_rate=44100:duration=2,volume=-24dB');
  await tono('golpe.wav', 'sine=frequency=880:sample_rate=48000:duration=0.2,volume=-12dB');
  await tono('hueco.wav', "aevalsrc='if(between(t,0.4,1.4),0,0.1*sin(2*PI*330*t))':s=48000:d=2");
});
after(() => rm(carpeta, { recursive: true, force: true }));

test('evaluarSonoridad exige −16…−14 LUFS, ±0,5 LU del objetivo y pico ≤ −1 dBTP', () => {
  assert.equal(evaluarSonoridad({ integradoLufs: -15.1, picoDbtp: -1.6 }, { integradoLufs: -15 }).cumple, true);
  assert.match(evaluarSonoridad({ integradoLufs: -13.2, picoDbtp: -1.6 }).incidencias.join(), /fuera/);
  assert.match(evaluarSonoridad({ integradoLufs: -15, picoDbtp: -0.4 }).incidencias.join(), /dBTP/);
  assert.match(evaluarSonoridad({ integradoLufs: null, picoDbtp: null }).incidencias.join(), /mudo/);
  assert.equal(muestrasPorFotograma(25), 1920);
});

test('una pista sin uso comercial o sin procedencia no entra en la mezcla', () => {
  assert.equal(PistaDeAudio.safeParse(pista('a', 'a.wav', { usoComercial: 'pendiente' })).success, false);
  assert.equal(PistaDeAudio.safeParse({ ...pista('a', 'a.wav'), procedencia: ' ' }).success, false);
});

test('la mezcla alinea al fotograma, normaliza en dos pasadas y registra la procedencia', async () => {
  const mezclador = new MezcladorFFmpeg();
  const informe = await mezclador.mezclar({
    pistas: [pista('musica', join(carpeta, 'musica.wav')), pista('golpe', join(carpeta, 'golpe.wav'), { tipo: 'sfx', inicioFrame: 10, gananciaDb: -3 })],
    fps: 25, durationFrames: 50, objetivo: { integradoLufs: -15, picoMaxDbtp: -1.5 }, destino: join(carpeta, 'mezcla.wav'),
  });
  assert.ok(informe.integradoLufs >= -15.5 && informe.integradoLufs <= -14.5, `${informe.integradoLufs} LUFS`);
  assert.ok(informe.picoDbtp <= -1, `${informe.picoDbtp} dBTP`);
  assert.equal(informe.frecuencia, 48000);
  assert.ok(Math.abs(informe.duracionSegundos - 2) <= 0.04, `${informe.duracionSegundos} s`);
  assert.deepEqual(informe.pistas.map(({ trackId, procedencia, usoComercial }) => [trackId, procedencia, usoComercial]), [
    ['musica', 'Tono generado con lavfi para la prueba', 'si'], ['golpe', 'Tono generado con lavfi para la prueba', 'si'],
  ]);
  await assert.rejects(mezclador.mezclar({ pistas: [], fps: 25, durationFrames: 50, objetivo: { integradoLufs: -15, picoMaxDbtp: -1.5 }, destino: join(carpeta, 'x.wav') }), /al menos una pista/);
});

test('SOCI-58: finFrame corta la pista en su tramo de sonido: el resto de la mezcla queda en silencio', async () => {
  const mezclador = new MezcladorFFmpeg();
  const destino = join(carpeta, 'tramo.wav');
  const informe = await mezclador.mezclar({
    pistas: [pista('musica', join(carpeta, 'musica.wav'), { finFrame: 25 })],
    fps: 25, durationFrames: 50, objetivo: { integradoLufs: -15, picoMaxDbtp: -1.5 }, destino,
  });
  assert.ok(Math.abs(informe.duracionSegundos - 2) <= 0.04, `${informe.duracionSegundos} s`);
  const silencios = await mezclador.detectarSilencios(destino, -50, 0.5);
  assert.equal(silencios.length, 1, JSON.stringify(silencios));
  assert.ok(Math.abs(silencios[0]!.inicioSegundos - 1) < 0.1, `el silencio empieza en ${silencios[0]!.inicioSegundos} s`);
  assert.equal(PistaDeAudio.safeParse({ ...pista('a', 'a.wav'), finFrame: 0 }).success, false);
});

test('detecta el silencio de una pista con un hueco', async () => {
  const silencios = await new MezcladorFFmpeg().detectarSilencios(join(carpeta, 'hueco.wav'), -50, 0.5);
  assert.equal(silencios.length, 1);
  assert.ok(Math.abs(silencios[0]!.inicioSegundos - 0.4) < 0.05 && Math.abs(silencios[0]!.finSegundos! - 1.4) < 0.05, JSON.stringify(silencios));
});

test('ffmpeg.detectarSilencios y ffmpeg.mezclar se despachan por el registro con firma validada', async () => {
  const { crearRegistroDeHerramientasReel } = await import('../src/adaptadores/video/crearRegistroDeHerramientasReel.js');
  const registro = crearRegistroDeHerramientasReel();
  const contexto = { rol: 'sound', modo: 'comercial', allowedTools: ['ffmpeg.detectarSilencios', 'ffmpeg.mezclar'] } as const;
  const { silencios } = await registro.ejecutar('ffmpeg.detectarSilencios', { rutaVideo: join(carpeta, 'hueco.wav') }, contexto) as { silencios: unknown[] };
  assert.equal(silencios.length, 1);
  const informe = await registro.ejecutar('ffmpeg.mezclar', {
    pistas: [pista('musica', join(carpeta, 'musica.wav'))], fps: 25, durationFrames: 50,
    objetivo: { integradoLufs: -15, picoMaxDbtp: -1.5 }, rutaSalida: join(carpeta, 'registro.wav'),
  }, contexto) as { integradoLufs: number };
  assert.ok(informe.integradoLufs >= -16 && informe.integradoLufs <= -14);
  await assert.rejects(registro.ejecutar('ffmpeg.mezclar', {
    pistas: [pista('musica', join(carpeta, 'musica.wav'), { usoComercial: 'no' })], fps: 25, durationFrames: 50,
    objetivo: { integradoLufs: -15, picoMaxDbtp: -1.5 }, rutaSalida: join(carpeta, 'x.wav'),
  }, contexto), /uso comercial/);
});
