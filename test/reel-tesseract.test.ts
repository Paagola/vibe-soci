import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { detectarBinario } from '../src/adaptadores/video/binarios.js';
import { ProyectoTesseract } from '../src/adaptadores/video/ProyectoTesseract.js';
import type { RepresentacionEditable } from '../src/puertos/EditorDeProyecto.js';

const ejecutar = promisify(execFile);
const fuente = new URL('../recursos/tipografias/montserrat/Montserrat[wght].ttf', import.meta.url).pathname;
let carpeta = '';

before(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'reel-tsrct-'));
  const lavfi = (nombre: string, filtro: string, extra: string[]) => ejecutar('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', filtro, ...extra, join(carpeta, nombre)]);
  await lavfi('fondo.mp4', 'testsrc2=s=320x240:r=25:d=0.4', ['-pix_fmt', 'yuv420p']);
  await lavfi('mate.mp4', 'color=c=white:s=320x240:r=25:d=0.4', ['-pix_fmt', 'yuv420p']);
  await lavfi('mezcla.wav', 'sine=d=0.4', []);
});
after(() => rm(carpeta, { recursive: true, force: true }));

test('sin tsrct en la máquina la detección lo dice y no rompe', async () => {
  const estado = await new ProyectoTesseract({ carpetas: [join(carpeta, 'nada')] }).disponible();
  assert.equal(estado.disponible, false);
  assert.match(estado.motivo!, /tsrct no está instalado/);
});

test('detecta tsrct cuando el binario existe y responde a --version', async () => {
  const bin = join(carpeta, 'bin');
  await ejecutar('mkdir', [bin]);
  await writeFile(join(bin, 'tsrct'), '#!/bin/sh\necho "tsrct 0.8.0"\n');
  await chmod(join(bin, 'tsrct'), 0o755);
  const estado = await detectarBinario('tsrct', [bin]);
  assert.deepEqual([estado.disponible, estado.version], [true, 'tsrct 0.8.0']);
});

test('empaqueta un .tsrct con capas nativas fondo / texto / sujeto, medios y fuentes', async () => {
  const representacion: RepresentacionEditable = {
    timelineId: 'prueba', formato: { width: 320, height: 240, fps: 25, durationFrames: 10 },
    capas: [
      { tipo: 'video', nombre: 'seg · fondo', ruta: join(carpeta, 'fondo.mp4'), region: { x: 0, y: 0, ancho: 320, alto: 240 }, desdeFrame: 0, hastaFrame: 10 },
      {
        tipo: 'texto', nombre: 'seg · rotulo', texto: 'Clover Club', familia: 'Montserrat', rutaFuente: fuente, ejes: { wght: 400 },
        cuerpoPx: 45, color: '#FFFFFF', x: 138, lineaDeBase: 433, desdeFrame: 0, hastaFrame: 10,
      },
      { tipo: 'video', nombre: 'seg · sujeto', ruta: join(carpeta, 'fondo.mp4'), mate: join(carpeta, 'mate.mp4'), region: { x: 0, y: 0, ancho: 320, alto: 240 }, desdeFrame: 0, hastaFrame: 10 },
      { tipo: 'audio', nombre: 'mezcla', ruta: join(carpeta, 'mezcla.wav'), desdeFrame: 0, hastaFrame: 10 },
    ],
  };
  const destino = join(carpeta, 'proyecto.tsrct');
  const proyecto = await new ProyectoTesseract({ ahora: () => new Date('2026-11-28T00:00:00Z') }).empaquetar(representacion, destino);
  assert.equal(proyecto.reaperturaVerificada, false);
  const { stdout: lista } = await ejecutar('unzip', ['-Z1', destino]);
  const nombres = lista.trim().split('\n');
  assert.ok(nombres.includes('project.json') && nombres.includes('metadata.json'));
  assert.ok(nombres.some(n => n.endsWith('/Montserrat[wght].ttf')) && nombres.some(n => n.endsWith('.mov')));
  const { stdout: project } = await ejecutar('unzip', ['-p', destino, 'project.json']);
  const { stdout: metadata } = await ejecutar('unzip', ['-p', destino, 'metadata.json']);
  const capas = (JSON.parse(project) as { composition: { layers: { type: string; name: string; sourceText?: { text: string; fontFamily: string }; transform?: { position: number[] } }[] } }).composition.layers;
  assert.deepEqual(capas.map(({ type }) => type), ['Audio', 'Video', 'Text', 'Video'], 'del frente al fondo: sujeto sobre texto sobre fondo');
  const texto = capas.find(({ type }) => type === 'Text')!;
  assert.deepEqual([texto.sourceText!.text, texto.sourceText!.fontFamily, texto.transform!.position], ['Clover Club', 'Montserrat', [138, 433]]);
  const meta = JSON.parse(metadata) as { project: { byteLength: number }; assets: Record<string, { kind: string }> };
  assert.equal(meta.project.byteLength, Buffer.byteLength(project));
  assert.ok(Object.values(meta.assets).some(({ kind }) => kind === 'font'));
  await assert.rejects(new ProyectoTesseract().empaquetar(representacion, destino), /EEXIST/);
});
