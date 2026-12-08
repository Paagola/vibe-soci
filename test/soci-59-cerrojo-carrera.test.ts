/**
 * SOCI-59 · carrera entre procesos REALES por el mismo cerrojo huérfano (reproducción de Revisión): 6 procesos × 20 rondas.
 * Exigido: nunca dos dentro a la vez, nadie falla con otro error que «expediente ocupado», al menos uno entra y no quedan archivos.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const PROCESOS = 6;
const RONDAS = 20;

test(`${PROCESOS} procesos × ${RONDAS} rondas por un cerrojo huérfano: nunca dos dentro a la vez`, { timeout: 180_000 }, async t => {
  const raiz = mkdtempSync(join(tmpdir(), 'soci59-carrera-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const problemas: string[] = [];
  for (let ronda = 0; ronda < RONDAS; ronda++) {
    const carpeta = join(raiz, `r${ronda}`);
    const dir = join(carpeta, 'reels', 'r1');
    mkdirSync(dir, { recursive: true });
    const muerto = spawnSync(process.execPath, ['-e', '0']).pid!;
    writeFileSync(join(dir, '.orquestacion.lock'), JSON.stringify({ pid: muerto, inicio: Math.round(Date.now() / 1000) - 120 }));
    const log = join(carpeta, 'log.txt');
    writeFileSync(log, '');
    const barrera = Date.now() + 2500;
    await Promise.all(Array.from({ length: PROCESOS }, () => new Promise<void>(ok => {
      spawn(process.execPath, ['--import', 'tsx', 'test/fixtures/soci-59-hijo-cerrojo.mts', carpeta, 'r1', String(barrera), '400', log], { stdio: 'ignore' })
        .on('exit', () => ok());
    })));
    const lineas = readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => l.split(' '));
    const marcas = new Map<string, { i?: number; o?: number }>();
    for (const [clase, pid, instante] of lineas) if (clase === 'in' || clase === 'out') marcas.set(pid!, { ...marcas.get(pid!), [clase === 'in' ? 'i' : 'o']: Number(instante) });
    const dentro = [...marcas.values()].filter((m): m is { i: number; o: number } => !!m.i && !!m.o);
    for (let a = 0; a < dentro.length; a++) for (let b = a + 1; b < dentro.length; b++) {
      if (dentro[a]!.i < dentro[b]!.o && dentro[b]!.i < dentro[a]!.o) problemas.push(`ronda ${ronda}: dos dentro a la vez`);
    }
    if (!dentro.length) problemas.push(`ronda ${ronda}: no entró ninguno`);
    const errores = lineas.filter(l => l[0] === 'err' && l[2] !== 'TRABAJO_EN_CURSO');
    if (errores.length) problemas.push(`ronda ${ronda}: errores distintos de «ocupado»: ${errores.map(l => l[2]).join(',')}`);
    const restos = readdirSync(dir).filter(n => n.includes('lock') || n.endsWith('.tmp'));
    if (restos.length) problemas.push(`ronda ${ronda}: restos ${restos.join(',')}`);
  }
  assert.deepEqual(problemas, [], `0 rondas con problemas esperadas de ${RONDAS}`);
});
