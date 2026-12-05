import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as pausa } from 'node:timers/promises';
import { sondearVideo } from '../src/adaptadores/video/procesosVideo.js';

const jsonValido = JSON.stringify({
  streams: [{ index: 0, codec_type: 'video', codec_name: 'h264', width: 360, height: 640, avg_frame_rate: '25/1' }],
  format: { format_name: 'mov,mp4', duration: '2', tags: { major_brand: 'isom' } },
});

type Respuesta = {
  stdout?: string; stderr?: string; codigo?: number; senal?: 'SIGTERM';
  alVencer?: { stdout?: string; ignora?: boolean };
};
const esperarTiempoReal = pausa;

async function ffprobeDePrueba(t: TestContext, respuestas: Respuesta[]) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci48-ffprobe-'));
  const pathAnterior = process.env.PATH;
  t.after(async () => {
    if (pathAnterior === undefined) delete process.env.PATH;
    else process.env.PATH = pathAnterior;
    await rm(carpeta, { recursive: true, force: true });
  });
  const archivo = join(carpeta, 'video.mp4');
  const llamadas = join(carpeta, 'llamadas');
  const estado = join(carpeta, 'estado');
  await writeFile(archivo, 'entrada del doble');
  await writeFile(llamadas, '');
  await writeFile(estado, '');
  await writeFile(join(carpeta, 'ffprobe'), `#!/usr/bin/env node
const fs = require('node:fs');
const llamadas = ${JSON.stringify(llamadas)};
const estado = ${JSON.stringify(estado)};
const respuestas = ${JSON.stringify(respuestas)};
const i = fs.readFileSync(llamadas, 'utf8').length;
fs.appendFileSync(llamadas, '+');
const respuesta = respuestas[i];
if (!respuesta) throw new Error('Llamada de FFprobe inesperada');
if (respuesta.stdout) fs.writeSync(1, respuesta.stdout);
if (respuesta.stderr) fs.writeSync(2, respuesta.stderr);
process.exitCode = respuesta.codigo ?? 0;
if (respuesta.senal) process.kill(process.pid, respuesta.senal);
if (respuesta.alVencer) {
  // El doble tiene su propio límite por si falla el arnés o la escalada.
  const sinSenal = setTimeout(() => process.exit(98), 12_000);
  process.on('SIGTERM', () => {
    clearTimeout(sinSenal);
    if (respuesta.alVencer.ignora) {
      fs.writeSync(2, 'SIGTERM recibido\\n');
      setTimeout(() => process.exit(97), 3_000);
      fs.writeFileSync(estado, 'SIGTERM');
      return;
    }
    fs.writeSync(1, respuesta.alVencer.stdout);
    process.exit();
  });
  fs.writeFileSync(estado, 'listo');
}
`, { mode: 0o700 });
  process.env.PATH = [carpeta, pathAnterior].filter(Boolean).join(delimiter);
  async function esperarEstado(esperado: string) {
    const limite = performance.now() + 10_000;
    do {
      if (await readFile(estado, 'utf8') === esperado) return;
      await esperarTiempoReal(10);
    } while (performance.now() < limite);
    assert.fail(`El doble de FFprobe no alcanzó el estado ${esperado}`);
  }
  return { archivo, llamadas: async () => (await readFile(llamadas, 'utf8')).length, esperarEstado };
}

test('FFprobe: reintenta una vez cuando sale con éxito pero sin salida ni diagnóstico', async t => {
  const { archivo, llamadas } = await ffprobeDePrueba(t, [{}, { stdout: jsonValido }]);
  const info = await sondearVideo(archivo);
  assert.equal(info.metadata.duracionSegundos, 2);
  assert.equal(info.metadata.fps, 25);
  assert.equal(await llamadas(), 2);
});

test('FFprobe: dos salidas vacías terminan con un error que identifica el sondeo', async t => {
  const { archivo, llamadas } = await ffprobeDePrueba(t, [{}, {}]);
  await assert.rejects(sondearVideo(archivo), /FFprobe.*salida vacía.*2 intentos.*código 0.*sin señal.*stderr vacío/i);
  assert.equal(await llamadas(), 2);
});

test('FFprobe: la salida vacía con stderr conserva el diagnóstico y no se reintenta', async t => {
  const { archivo, llamadas } = await ffprobeDePrueba(t, [{ stderr: 'error de lectura' }]);
  await assert.rejects(sondearVideo(archivo), /FFprobe.*salida vacía.*error de lectura/i);
  assert.equal(await llamadas(), 1);
});

test('FFprobe: informa de un JSON malformado y conserva el error de análisis', async t => {
  const { archivo, llamadas } = await ffprobeDePrueba(t, [{ stdout: '{"streams":[' }]);
  await assert.rejects(sondearVideo(archivo), (error: unknown) =>
    error instanceof Error && /FFprobe.*JSON inválido.*12 bytes/i.test(error.message) && error.cause instanceof SyntaxError);
  assert.equal(await llamadas(), 1);
});

test('FFprobe: un código de error mantiene stdout y stderr aunque stdout parezca válido', async t => {
  const { archivo, llamadas } = await ffprobeDePrueba(t, [{ stdout: jsonValido, stderr: 'Invalid data', codigo: 1 }]);
  await assert.rejects(sondearVideo(archivo), { code: 1, signal: null, stdout: jsonValido, stderr: 'Invalid data' });
  assert.equal(await llamadas(), 1);
});

test('FFprobe: una señal de terminación no se convierte en una salida vacía recuperable', async t => {
  const { archivo, llamadas } = await ffprobeDePrueba(t, [{ stderr: 'terminado', senal: 'SIGTERM' }]);
  await assert.rejects(sondearVideo(archivo), { code: null, signal: 'SIGTERM', stdout: '', stderr: 'terminado' });
  assert.equal(await llamadas(), 1);
});

test('FFprobe: al vencer el plazo mantiene abierto stdout hasta recoger el JSON', async t => {
  const { archivo, llamadas, esperarEstado } = await ffprobeDePrueba(t, [{
    stdout: jsonValido.slice(0, 20),
    alVencer: { stdout: jsonValido.slice(20) },
  }]);
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const [info] = await Promise.all([
    sondearVideo(archivo),
    esperarEstado('listo').then(() => t.mock.timers.tick(30_000)),
  ]);
  assert.equal(info.metadata.duracionSegundos, 2);
  assert.equal(await llamadas(), 1);
});

test('FFprobe: escala a SIGKILL tras el plazo si el hijo ignora SIGTERM', async t => {
  const { archivo, llamadas, esperarEstado } = await ffprobeDePrueba(t, [{
    stdout: '{"streams":[',
    stderr: 'diagnóstico antes del plazo\n',
    alVencer: { ignora: true },
  }]);
  t.mock.timers.enable({ apis: ['setTimeout'] });

  await Promise.all([
    assert.rejects(sondearVideo(archivo), {
      code: null, signal: 'SIGKILL', stdout: '{"streams":[',
      stderr: 'diagnóstico antes del plazo\nSIGTERM recibido\n',
    }),
    (async () => {
      await esperarEstado('listo');
      t.mock.timers.tick(30_000);
      await esperarEstado('SIGTERM');
      t.mock.timers.tick(1_000);
    })(),
  ]);
  assert.equal(await llamadas(), 1);
});
