import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { medirSenalesPlanificadorReel } from '../src/adaptadores/video/senalesPlanificadorReel.js';

const textura = "nullsrc=s=288x288:r=16:d=1,geq=lum='125+30*sin(X/5+Y/9)+28*cos(Y/6-X/11)+21*sin(X/8-Y/4)':cb=128:cr=128";

async function generar(t: TestContext, entradas: string[], filtros: string[]): Promise<string> {
  const carpeta = await mkdtemp(join(tmpdir(), 'senales-reel-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const ruta = join(carpeta, 'sintetico.mp4');
  execFileSync('ffmpeg', [
    '-v', 'error', '-filter_complex_threads', '1', ...entradas, ...filtros,
    '-an', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-threads:v', '1', ruta,
  ]);
  return ruta;
}

test('mide fundido, negro y congelación hasta el final sin modificar los tramos', async t => {
  const ruta = await generar(t, ['-f', 'lavfi', '-i', textura], [
    '-vf', 'tpad=stop_mode=clone:stop_duration=3,fade=t=out:st=1:d=1',
  ]);
  const tramos = Object.freeze([Object.freeze({ id: 'muestra', tIn: 0, tOut: 1 })]);
  const { ventanas, camara } = await medirSenalesPlanificadorReel(ruta, tramos);
  const fundido = ventanas.find(v => v.tipo === 'fundido');
  assert.ok(fundido && Math.abs(fundido.inicio - 1) <= 0.25 && Math.abs(fundido.fin - 2) <= 0.25, JSON.stringify(ventanas));
  for (const tipo of ['negro', 'congelado']) {
    assert.ok(ventanas.some(v => v.tipo === tipo && v.inicio >= 1.75 && v.inicio <= 2.25 && Math.abs(v.fin - 4) <= 0.125), JSON.stringify(ventanas));
  }
  assert.deepEqual(camara.map(c => [c.tramoId, c.movimiento]), [['muestra', 'estatica']]);
});

test('distingue el zoom global de un fundido', async t => {
  for (const [zoom, esperado] of [['1+0.006*on', 'zoom_in'], ['1.25-0.006*on', 'zoom_out']]) {
    const ruta = await generar(t, ['-f', 'lavfi', '-i', textura], [
      '-vf', `trim=end_frame=1,zoompan=z='${zoom}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=40:s=288x288:fps=16`,
    ]);
    const { camara, ventanas } = await medirSenalesPlanificadorReel(ruta, [{ id: 'zoom', tIn: 0, tOut: 2.5 }]);
    assert.deepEqual(camara.map(c => [c.tramoId, c.movimiento]), [['zoom', esperado]]);
    assert.ok(!ventanas.some(v => v.tipo === 'fundido'), JSON.stringify(ventanas));
  }
});

test('mide un desplazamiento global de la ventana de cámara', async t => {
  const ruta = await generar(t, ['-f', 'lavfi', '-i', textura.replace('d=1', 'd=2.5')], [
    '-vf', "crop=192:192:x='18+20*t':y=48",
  ]);
  const { camara, ventanas } = await medirSenalesPlanificadorReel(ruta, [{ id: 'paneo', tIn: 0, tOut: 2.5 }]);
  assert.equal(camara[0]?.movimiento, 'desplazamiento');
  assert.ok(!ventanas.some(v => v.tipo === 'fundido'), JSON.stringify(ventanas));
});

test('detecta el encadenado de dos imágenes y descarta el corte seco', async t => {
  const entrada = textura.replace('d=1', 'd=2');
  const fuentes = ['-f', 'lavfi', '-i', entrada, '-f', 'lavfi', '-i', `${entrada},negate`];
  const encadenado = await generar(t, fuentes, ['-filter_complex', '[0:v][1:v]xfade=transition=fade:duration=1:offset=1']);
  const corte = await generar(t, fuentes, ['-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0']);
  const { ventanas } = await medirSenalesPlanificadorReel(encadenado, []);
  assert.ok(ventanas.some(v => v.tipo === 'fundido' && Math.abs(v.inicio - 1) <= 0.25 && Math.abs(v.fin - 2) <= 0.25), JSON.stringify(ventanas));
  assert.ok(!(await medirSenalesPlanificadorReel(corte, [])).ventanas.some(v => v.tipo === 'fundido'));
});

test('separa movimiento local de cámara y se abstiene cuando el fondo carece de textura', async t => {
  const sprite = ['-f', 'lavfi', '-i', 'testsrc2=s=50x50:r=16:d=2.5'];
  const filtros = ['-filter_complex', "[0:v][1:v]overlay=x='40+60*t':y=113:shortest=1"];
  const fondo = ['-f', 'lavfi', '-i', textura.replace('d=1', 'd=2.5')];
  const liso = ['-f', 'lavfi', '-i', 'color=gray:s=288x288:r=16:d=2.5'];
  const tramo = [{ id: 'sujeto', tIn: 0, tOut: 2.5 }];
  const conTextura = await generar(t, [...fondo, ...sprite], filtros);
  const sinTextura = await generar(t, [...liso, ...sprite], filtros);
  assert.equal((await medirSenalesPlanificadorReel(conTextura, tramo)).camara[0]?.movimiento, 'estatica');
  assert.equal((await medirSenalesPlanificadorReel(sinTextura, tramo)).camara[0]?.movimiento, 'incierto');
});
