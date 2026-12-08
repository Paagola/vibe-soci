/**
 * SOCI-59 · el cerrojo de escritura de un expediente que dejó un proceso caído se retira solo; el de un proceso vivo bloquea,
 * y si no se puede decidir el error dice qué archivo retirar y qué comprobar antes.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { AlmacenExpedientesReelFicheros, contenidoDelCerrojo } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { ExpedienteOcupado } from '../src/puertos/AlmacenExpedientesReel.js';

async function taller(t: TestContext) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci59-cerrojo-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const dir = join(carpeta, 'reels', 'r1');
  await mkdir(dir, { recursive: true });
  const cerrojo = join(dir, '.orquestacion.lock');
  const abrir = () => almacen.conExpediente('r1', async () => 'dentro');
  return { almacen, dir, cerrojo, abrir };
}
/** Un pid que ya no existe: el de un proceso que acaba de terminar. */
const pidMuerto = () => spawnSync(process.execPath, ['-e', '0']).pid!;

test('un cerrojo con un pid muerto se retira solo y la sesión entra; no queda ningún archivo apartado', async t => {
  const { cerrojo, dir, abrir } = await taller(t);
  for (const contenido of [JSON.stringify({ pid: pidMuerto(), inicio: Math.round(Date.now() / 1000) - 60 }), String(pidMuerto())]) {
    await writeFile(cerrojo, contenido);
    assert.equal(await abrir(), 'dentro');
    assert.deepEqual((await readdir(dir)).filter(n => n.includes('lock')), [], 'ni el cerrojo ni el apartado');
  }
});

test('un pid vivo que no es el del cerrojo (pid reutilizado) también se considera huérfano', async t => {
  const { cerrojo, abrir } = await taller(t);
  await writeFile(cerrojo, JSON.stringify({ pid: process.ppid, inicio: 1 }));
  assert.equal(await abrir(), 'dentro');
});

test('un cerrojo de un proceso vivo sigue bloqueando: el propio proceso y otro con el mismo arranque', async t => {
  const { cerrojo, almacen } = await taller(t);
  // Sesión abierta en este proceso: el cerrojo es de un proceso vivo (con su hora de arranque).
  await almacen.conExpediente('r1', async () => {
    await assert.rejects(almacen.conExpediente('r1', async () => 'no'), (e: unknown) => e instanceof ExpedienteOcupado && e.codigo === 'TRABAJO_EN_CURSO');
    assert.deepEqual(JSON.parse(await readFile(cerrojo, 'utf8')), JSON.parse(contenidoDelCerrojo()));
  });
  // Un proceso ajeno vivo con su arranque real (`ps`): bloquea.
  const hijo = (await import('node:child_process')).spawn(process.execPath, ['-e', 'setTimeout(()=>{},20000)']);
  t.after(() => hijo.kill());
  const { stdout } = await (await import('node:util')).promisify((await import('node:child_process')).execFile)('ps', ['-o', 'lstart=', '-p', String(hijo.pid)], { env: { ...process.env, LC_ALL: 'C' } });
  await writeFile(cerrojo, JSON.stringify({ pid: hijo.pid, inicio: Math.round(Date.parse(stdout.trim()) / 1000) }));
  await assert.rejects(almacen.conExpediente('r1', async () => 'no'), (e: unknown) => e instanceof ExpedienteOcupado && !/retira el archivo/.test(e.message));
  assert.match(await readFile(cerrojo, 'utf8'), /pid/, 'el cerrojo ajeno sigue en su sitio');
});

test('si no se puede decidir con seguridad, sigue bloqueando y el 409 dice qué archivo retirar y qué comprobar', async t => {
  const { cerrojo, abrir } = await taller(t);
  for (const contenido of ['', 'basura', String(process.ppid)]) {
    await writeFile(cerrojo, contenido);
    await assert.rejects(abrir(), (e: unknown) => {
      assert.ok(e instanceof ExpedienteOcupado);
      assert.equal(e.codigo, 'TRABAJO_EN_CURSO');
      assert.ok(e.message.includes(`retira el archivo ${cerrojo}`), e.message);
      assert.match(e.message, /No se puede saber si el cerrojo es de un proceso vivo/);
      return true;
    }, `contenido «${contenido}»`);
    assert.equal(await readFile(cerrojo, 'utf8'), contenido, 'no se toca');
  }
});
