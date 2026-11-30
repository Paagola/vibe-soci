/**
 * Fase 9 · interfaz · tarea 1 (ronda 1) · El análisis real acepta una referencia local: la adquiere sin red (copia con
 * SHA-256, MP4 íntegro y duración declarada, como la descarga de la Fase 4) y se la pasa al analista. FFmpeg real
 * sobre un vídeo sintético; `fetch` sustituido para comprobar que no se pide ninguna URL.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { crearEtapasReales, type DependenciasEtapasReales } from '../src/aplicacion/reel/etapasReales.js';
import type { ComandaDeEntrada } from '../src/dominio/reel/comanda.js';
import type { ContextoDeEtapa } from '../src/puertos/EtapasDelReel.js';

const sha = async (ruta: string) => createHash('sha256').update(await readFile(ruta)).digest('hex');

describe('etapas reales · análisis de una referencia local', () => {
  let carpeta: string;
  let permitida: string;
  let video: string;
  const original = globalThis.fetch;
  const pedidas: unknown[] = [];

  before(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'reel-referencia-local-'));
    permitida = join(carpeta, 'subidas');
    await mkdir(permitida, { recursive: true });
    video = join(permitida, 'referencia.mp4');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=360x640:r=25:d=2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video]);
    globalThis.fetch = (async (...a: unknown[]) => { pedidas.push(a); throw new Error('sin red en las pruebas'); }) as typeof fetch;
  });
  after(async () => {
    globalThis.fetch = original;
    await rm(carpeta, { recursive: true, force: true });
  });

  function montar() {
    const recibidas: unknown[] = [];
    const d = {
      router: { crearPresupuesto: () => ({}) },
      modelosUsd: 0,
      analista: { analizar: async (entrada: unknown) => { recibidas.push(entrada); return { analizado: true }; } },
      raicesDeReferencia: [permitida],
    } as unknown as DependenciasEtapasReales;
    return { etapas: crearEtapasReales(d), recibidas };
  }
  const contexto = (reelId: string): ContextoDeEtapa => ({
    reelId, revisionHash: 'a'.repeat(64), privacidad: 'sintetico', carpeta: join(carpeta, 'reels', reelId), gastoModelosUsd: 0, registrar: () => undefined,
  });
  const comanda = (ruta: string, duracionS: number) => ({ referencia: { ruta, duracionS } }) as ComandaDeEntrada;

  it('adquiere el archivo local con su SHA-256 y lo pasa al analista sin pedir ninguna URL', async () => {
    const { etapas, recibidas } = montar();
    const resultado = await etapas.analisis.analizar(comanda(video, 2), contexto('local'));
    assert.deepEqual(resultado, { analizado: true });
    assert.deepEqual(pedidas, []);
    assert.equal(recibidas.length, 1);
    const e = recibidas[0] as { url: string; rutaVideo: string; directorioSalida: string };
    assert.equal(e.directorioSalida, join(carpeta, 'reels', 'local', 'referencia'));
    assert.ok(e.rutaVideo.startsWith(e.directorioSalida), 'una copia propia dentro de la carpeta del reel');
    assert.equal(await sha(e.rutaVideo), await sha(video));
    assert.match(e.url, /^https:\/\/local\.invalid\/referencia\/[a-f0-9]{64}\.mp4$/, 'procedencia local, nunca resoluble');

    // Volver a analizar reutiliza la copia verificada.
    await etapas.analisis.analizar(comanda(video, 2), contexto('local'));
    assert.equal((recibidas[1] as { rutaVideo: string }).rutaVideo, e.rutaVideo);
    assert.deepEqual(pedidas, []);
  });

  it('rechaza una duración declarada que no casa (referencia truncada) sin llegar al analista', async () => {
    const { etapas, recibidas } = montar();
    await assert.rejects(etapas.analisis.analizar(comanda(video, 12.1), contexto('truncada')), /duración/);
    assert.equal(recibidas.length, 0);
  });

  it('rechaza un archivo fuera de las raíces permitidas o que no existe', async () => {
    const { etapas, recibidas } = montar();
    const fuera = join(carpeta, 'fuera.mp4');
    execFileSync('cp', [video, fuera]);
    await assert.rejects(etapas.analisis.analizar(comanda(fuera, 2), contexto('fuera')), /fuera de las carpetas/);
    await assert.rejects(etapas.analisis.analizar(comanda(join(permitida, 'no-existe.mp4'), 2), contexto('falta')), /no existe/);
    assert.equal(recibidas.length, 0);
    assert.deepEqual(pedidas, []);
  });
});
