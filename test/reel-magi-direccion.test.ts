import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { analizarBrutoMagi } from '../src/adaptadores/video/analizarBrutoMagi.js';
import { compilarPromptMagi } from '../src/aplicacion/reel/promptMagi.js';
import type { ShotContract } from '../src/dominio/reel/contratos/plano.js';

const contrato: ShotContract = {
  shotId: 'prueba-magi', storyFunction: 'Revela el fondo.',
  duration: { targetFrames: 192, fps: 24 },
  sourceAssets: ['foto-inicial'], subjectIdentity: 'copa',
  initialState: 'La copa está en el centro.', action: 'Retira la copa hacia la derecha.',
  finalState: 'El fondo queda vacío.',
  camera: { size: 'primer plano', angle: 'frontal', movement: 'fija' },
  lighting: { source: 'ventana', mustPreserve: true },
  continuity: [], textSafeArea: 'Centro', exclusions: [], acceptanceCriteria: ['Copa fuera de cuadro.'], medio: 'video',
  movimientoSujeto: {
    direccion: 'derecha', contacto: 'Agarra la base.', contactoFrame: 48,
    salidaCompleta: true, antesDelFrame: 156, prohibiciones: ['no gira'],
  },
  magiEnIngles: {
    sujeto: 'the same stemmed glass', estadoInicial: 'The glass is in the center',
    gestoUnico: 'Slide the glass smoothly', agarreMano: 'Hold the glass by its base',
    estadoFinal: 'The background is empty', camara: 'Locked frontal close-up',
    continuidad: ['Preserve the same shadows'], prohibiciones: ['Do not tilt the glass'],
  },
  capas: { fondo: 'fondo', texto: [], sujeto: { assetRef: 'copa', mascaraRef: 'mate' } },
};

test('Magi recibe instrucciones en inglés y escala el plazo de salida para el control de cuatro segundos', () => {
  const prompt = compilarPromptMagi(contrato, 4);
  for (const regla of [
    'the same stemmed glass', 'Slide the glass smoothly', 'Hold the glass by its base',
    'screen right', 'before 3.25 seconds', 'never rotated', 'The background is empty', 'no text',
    'Do not tilt the glass',
  ]) assert.ok(prompt.includes(regla), regla);
  assert.doesNotMatch(prompt, /Retira|copa|ventana/);
});

test('Magi requiere una descripción inglesa aprobable y rechaza salidas sin borde de pantalla', () => {
  const { magiEnIngles: _ausente, ...legado } = contrato;
  assert.throws(() => compilarPromptMagi(legado, 4), /ingl[eé]s/i);
  assert.throws(() => compilarPromptMagi({
    ...contrato, movimientoSujeto: { ...contrato.movimientoSujeto, direccion: 'hacia_camara' },
  }, 4), /borde/i);
});

type Escena = 'derecha' | 'izquierda' | 'giro' | 'centro' | 'borde';
const ancho = 160;
const alto = 90;
const fps = 8;
const ejecutar = promisify(execFile);

async function clip(carpeta: string, escena: Escena): Promise<string> {
  const fuente = join(carpeta, 'fuente');
  await mkdir(fuente);
  for (let n = 0; n < 4 * fps; n++) {
    const t = n / fps;
    const centroX = escena === 'derecha' ? 68 + 34 * t
      : escena === 'izquierda' ? 92 - 42 * t : escena === 'borde' ? Math.min(156, 68 + 34 * t) : 80;
    const angulo = escena === 'giro' ? t * Math.PI / 2 : 0;
    const pixeles = Buffer.alloc(ancho * alto * 3, 20);
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const u = (x - centroX) * Math.cos(angulo) + (y - 45) * Math.sin(angulo);
        const v = -(x - centroX) * Math.sin(angulo) + (y - 45) * Math.cos(angulo);
        if (Math.abs(u) <= 12 && Math.abs(v) <= 7) pixeles.fill(230, (y * ancho + x) * 3, (y * ancho + x) * 3 + 3);
      }
    }
    const nombre = 'imagen-' + String(n).padStart(3, '0') + '.png';
    await sharp(pixeles, { raw: { width: ancho, height: alto, channels: 3 } }).png().toFile(join(fuente, nombre));
  }
  const salida = join(carpeta, 'bruto.mp4');
  await ejecutar('ffmpeg', [
    '-v', 'error', '-nostdin', '-framerate', String(fps), '-i', join(fuente, 'imagen-%03d.png'),
    '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', salida,
  ]);
  return salida;
}

for (const [escena, aprobada, motivo] of [
  ['derecha', true, /sale antes de 3\.25 s/], ['izquierda', false, /no se desplaza hacia screen right/],
  ['giro', false, /sigue en cuadro/], ['centro', false, /No se detecta el sujeto en movimiento/],
  ['borde', false, /sigue en cuadro/],
] as const) {
  test('El mate por diferencia ' + (aprobada ? 'aprueba ' : 'rechaza ') + escena, async t => {
    const carpeta = await mkdtemp(join(tmpdir(), 'detector-magi-'));
    t.after(() => rm(carpeta, { recursive: true, force: true }));
    const archivo = await clip(carpeta, escena);
    const resultado = await analizarBrutoMagi({ archivo, carpetaFotogramas: carpeta, contrato, duracionSegundos: 4 });
    assert.equal(resultado.direccion.aprobada, aprobada, resultado.direccion.motivo);
    assert.match(resultado.direccion.motivo, motivo);
    if (aprobada) {
      const stats = await sharp(resultado.fotogramas.salida).stats();
      assert.ok(stats.channels[0]!.max < 30, 'El fotograma de salida tiene el fondo vacío.');
      const contacto = await sharp(resultado.fotogramas.contacto).extract({ left: 100, top: 44, width: 4, height: 3 }).stats();
      assert.ok(contacto.channels[0]!.max > 100, 'El fotograma de contacto corresponde a 1 s.');
    }
  });
}

test('Una salida correcta posterior al plazo no pasa el detector', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'detector-magi-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const archivo = await clip(carpeta, 'derecha');
  const salidaTemprana = {
    ...contrato, movimientoSujeto: { ...contrato.movimientoSujeto, antesDelFrame: 96 },
  };
  const resultado = await analizarBrutoMagi({ archivo, carpetaFotogramas: carpeta, contrato: salidaTemprana, duracionSegundos: 4 });
  assert.equal(resultado.direccion.aprobada, false);
  assert.match(resultado.direccion.motivo, /sigue en cuadro a 2 s; debía salir antes de 2 s/);
  assert.ok(resultado.muestras.length >= 8, 'muestrea cada 0,5 s');
});

test('Un plano que mantiene al sujeto también entrega inicio, contacto y final', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'detector-magi-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const archivo = await clip(carpeta, 'centro');
  const sinSalida = {
    ...contrato, movimientoSujeto: { direccion: 'sin_desplazamiento' as const, contacto: 'Sin contacto.',
      contactoFrame: 0, salidaCompleta: false, prohibiciones: [] },
  };
  const resultado = await analizarBrutoMagi({ archivo, carpetaFotogramas: carpeta, contrato: sinSalida, duracionSegundos: 4 });
  assert.equal(resultado.direccion.aprobada, true, resultado.direccion.motivo);
  for (const imagen of Object.values(resultado.fotogramas)) assert.equal((await sharp(imagen).metadata()).width, ancho);
});
