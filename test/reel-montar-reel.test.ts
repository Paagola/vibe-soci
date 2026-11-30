import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../src/adaptadores/compositor/MotorTexto.js';
import { LectorSimulado } from '../src/adaptadores/simulado/LectorSimulado.js';
import { MezcladorFFmpeg } from '../src/adaptadores/video/MezcladorFFmpeg.js';
import { huellaDeArchivo, MontadorFFmpeg } from '../src/adaptadores/video/MontadorFFmpeg.js';
import { ProyectoTesseract } from '../src/adaptadores/video/ProyectoTesseract.js';
import { RenderizadorDeRotulos } from '../src/adaptadores/video/rotulosRGBA.js';
import { verificadorFFmpeg } from '../src/adaptadores/video/verificacionMaster.js';
import { anotarMontaje, huellaDelPaquete, montarReel, type DependenciasMontarReel } from '../src/aplicacion/reel/montarReel.js';
import type { PaqueteDeMontaje } from '../src/dominio/reel/contratos/index.js';
import type { ExpedienteDeReel } from '../src/dominio/reel/expediente.js';
import type { RegistroDeMontaje } from '../src/dominio/reel/registroMontaje.js';
import { crearMontajeSintetico } from './fixtures/reel-montaje-sintetico.js';

const carpetaTipografias = new URL('../recursos/tipografias', import.meta.url).pathname;
const catalogo = new CatalogoTipografico(carpetaTipografias);
const rotulos = new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo);
const dependencias = (lector = new LectorSimulado()): DependenciasMontarReel => ({
  montador: new MontadorFFmpeg({ rotulos, carpetaTipografias }), mezclador: new MezcladorFFmpeg(),
  editor: new ProyectoTesseract({ carpetas: [] }), lector, verificador: verificadorFFmpeg, carpetaTipografias,
});

let carpeta = '';
let paquete: PaqueteDeMontaje;
let v1: RegistroDeMontaje;
let llamadasDeRed = 0;
const fetchOriginal = globalThis.fetch;

before(async () => {
  // Cualquier llamada a Nano Banana Pro (Gemini API) o Magi 2 (Higgsfield API) pasa por fetch: aquí queda contada y bloqueada.
  globalThis.fetch = (async () => { llamadasDeRed++; throw new Error('Red bloqueada en el montaje'); }) as typeof fetch;
  ({ carpeta, paquete } = await crearMontajeSintetico());
  v1 = await montarReel(paquete, { raiz: carpeta, salida: join(carpeta, 'v1'), version: 1 }, dependencias());
});
after(async () => {
  globalThis.fetch = fetchOriginal;
  await rm(carpeta, { recursive: true, force: true });
});

test('el montaje entrega corte limpio, máster, preview y audio verificados, sin editable explícito', () => {
  assert.deepEqual(v1.incidencias, []);
  assert.equal(v1.cumple, true);
  for (const sonda of [v1.corteLimpio.sonda, v1.master.sonda]) {
    assert.deepEqual([sonda.ancho, sonda.alto, sonda.fps, sonda.fotogramas, sonda.codecVideo, sonda.codecAudio], [1080, 1920, 25, 30, 'h264', 'aac']);
  }
  assert.notEqual(v1.corteLimpio.sha256, v1.master.sha256);
  const { integradoLufs, picoDbtp } = v1.audio!.master;
  assert.ok(integradoLufs! >= -16 && integradoLufs! <= -14, `${integradoLufs} LUFS`);
  assert.ok(picoDbtp! <= -1, `${picoDbtp} dBTP`);
  assert.equal(v1.audio!.pistas[0]!.procedencia, 'Tono lavfi de la prueba');
  assert.equal(v1.editable.estado, 'sin_editable');
  assert.match(v1.editable.estado === 'sin_editable' ? v1.editable.motivo : '', /FFmpeg.*tsrct/);
  assert.deepEqual(v1.gastoGeneracion, { llamadasNanoBanana: 0, llamadasMagi: 0, usd: 0 });
});

test('el montaje conserva las capas RGBA que compone (rótulos y gráficos) con su SHA-256', async () => {
  assert.deepEqual(v1.capas?.map(c => c.ref).sort(), ['abajo.cierre/rotulo-abajo', 'arriba.apertura/rotulo-arriba', 'arriba.detalle/rotulo-arriba', 'titulo']);
  for (const capa of v1.capas!) {
    assert.equal(await huellaDeArchivo(capa.ruta), capa.sha256, capa.ref);
    const { channels, hasAlpha } = await sharp(capa.ruta).metadata();
    assert.deepEqual([channels, hasAlpha], [4, true], capa.ref);
  }
});

test('cada rótulo pasa OCR y medida de tinta en su peor fotograma', () => {
  const verificados = v1.rotulos.filter(({ coincide }) => coincide);
  assert.deepEqual(new Set(verificados.map(({ texto }) => texto)), new Set(['HHHHHHHH', 'Hola']));
  for (const rotulo of verificados) {
    assert.ok(rotulo.peorFotograma !== null && rotulo.contraste! > 1);
    assert.ok(rotulo.desvioTintaPx !== undefined && rotulo.desvioTintaPx <= 3, `${rotulo.ref}: ${rotulo.desvioTintaPx}`);
  }
});

test('cambiar solo un rótulo da un máster nuevo y válido sin ninguna llamada de generación', async () => {
  const cambiado = structuredClone(paquete);
  cambiado.manifest.segments[3]!.textoAnclado[0]!.texto = 'NNNNNNNN';
  const lector = new LectorSimulado();
  const v2 = await montarReel(cambiado, { raiz: carpeta, salida: join(carpeta, 'v2'), version: 2 }, dependencias(lector));
  assert.equal(llamadasDeRed, 0, 'ni Nano Banana Pro ni Magi 2');
  assert.equal(v2.cumple, true, v2.incidencias.join(' '));
  assert.notEqual(v2.paqueteSha256, v1.paqueteSha256);
  assert.notEqual(v2.master.sha256, v1.master.sha256);
  assert.ok(lector.lecturas.includes('NNNNNNNN'));
  assert.equal(await huellaDeArchivo(v1.master.ruta), v1.master.sha256, 'el máster anterior queda intacto');
  assert.equal(huellaDelPaquete(paquete), v1.paqueteSha256, 'el manifiesto de origen no se toca');
});

test('un rótulo ilegible para el OCR deja el montaje como no conforme', async () => {
  const v3 = await montarReel(paquete, { raiz: carpeta, salida: join(carpeta, 'v3'), version: 3 }, dependencias(new LectorSimulado(() => ['xxxx'])));
  assert.equal(v3.cumple, false);
  assert.ok(v3.incidencias.some(texto => /HHHHHHHH/.test(texto)));
});

test('no sobrescribe una versión existente y anota el montaje en el expediente', async () => {
  const audioAntes = await huellaDeArchivo(v1.audio!.ruta);
  await assert.rejects(montarReel(paquete, { raiz: carpeta, salida: join(carpeta, 'v1'), version: 1 }, dependencias()), /no se sobrescribe/);
  assert.equal(await huellaDeArchivo(v1.audio!.ruta), audioAntes, 'la mezcla anterior sigue intacta');
  const json = JSON.parse(await readFile(join(carpeta, 'v1', 'montaje-v1.json'), 'utf8')) as RegistroDeMontaje;
  assert.equal(json.master.sha256, v1.master.sha256);
  let expediente = { reelId: 'sintetico', revisionHash: 'a'.repeat(64), privacidad: 'sintetico', contenido: {} } as unknown as ExpedienteDeReel;
  const almacen = {
    leer: async () => expediente, guardar: async (e: ExpedienteDeReel) => { expediente = e; },
    conExpediente: async <T>(_id: string, f: (s: never) => Promise<T>) => f({
      leer: async () => expediente, guardar: async (e: ExpedienteDeReel) => { expediente = e; }, gastoRegistradoUsd: async () => 0, registrar: () => undefined,
    } as never),
  };
  await anotarMontaje(almacen as never, 'sintetico', v1);
  assert.equal(expediente.montajes?.[0]?.paqueteSha256, v1.paqueteSha256);
});
