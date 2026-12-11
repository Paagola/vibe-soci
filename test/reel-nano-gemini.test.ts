/**
 * Fase 6 · fotogramas de reel por la vía Gemini de posts (GeneradorFotoGemini), con fetch falso: sin red ni gasto.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { GeneradorFotoGemini } from '../src/adaptadores/gemini/GeneradorFotoGemini.js';
import { MAX_REFERENCIAS_NANO } from '../src/adaptadores/gemini/imagenGemini.js';
import { leerConfig, RAIZ } from '../src/config.js';
import type { PeticionFoto } from '../src/puertos/Foto.js';

const FOTO = join(RAIZ, 'plantillas', 'fotos', 'gamba-roja-de-palamos.png');

async function preparar(modelo = 'gemini-3-pro-image') {
  const carpeta = await mkdtemp(join(tmpdir(), 'reel-nano-'));
  const png = (await sharp({ create: { width: 18, height: 32, channels: 3, background: '#335' } }).png().toBuffer()).toString('base64');
  const cuerpos: Array<{ url: string; cuerpo: Record<string, unknown> }> = [];
  const fetchFalso = (async (url: string | URL, init?: RequestInit) => {
    cuerpos.push({ url: String(url), cuerpo: JSON.parse(String(init?.body)) as Record<string, unknown> });
    if (String(url).endsWith(':countTokens')) return Response.json({ totalTokens: 1500 });
    return Response.json({
      modelVersion: modelo,
      candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'image/png', data: png } }] } }],
      usageMetadata: { promptTokenCount: 2060, candidatesTokenCount: 1120, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }] },
    });
  }) as typeof fetch;
  const generador = new GeneradorFotoGemini({
    apiKey: 'k', modelo, facturacion: true, topeUsd: 5, carpetaDatos: carpeta, origen: 'reel:prueba', fetch: fetchFalso,
  });
  return { carpeta, cuerpos, generador };
}

const peticion = (n: number): PeticionFoto => ({
  id: 'reel-a/p1', prompt: 'Fotograma inicial.', aspectRatio: '9:16', tamano: '2K', reel: { reelId: 'reel-a', planoId: 'p1' },
  referencias: Array.from({ length: n }, (_, i) => ({ ruta: FOTO, etiqueta: `Referencia ${i + 1}`, papel: i === 0 ? 'foto_real' : 'sujeto' })),
});

test('Nano Banana Pro recibe hasta 14 referencias ordenadas con su papel, 9:16 y 2K, y apunta reelId y planoId', async t => {
  const { carpeta, cuerpos, generador } = await preparar();
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  await generador.generar(peticion(MAX_REFERENCIAS_NANO));
  const generacion = cuerpos.find(c => c.url.endsWith(':generateContent'))!;
  assert.match(generacion.url, /\/gemini-3-pro-image:generateContent$/);
  assert.deepEqual((generacion.cuerpo.generationConfig as { imageConfig: unknown }).imageConfig, { aspectRatio: '9:16', imageSize: '2K' });
  const partes = (generacion.cuerpo.contents as Array<{ parts: Array<{ text?: string }> }>)[0]!.parts;
  const etiquetas = partes.flatMap(p => p.text?.startsWith('@image') ? [p.text] : []);
  assert.equal(etiquetas.length, 14);
  assert.equal(etiquetas[0], '@image1 (foto_real): Referencia 1:');
  assert.equal(etiquetas[13], '@image14 (sujeto): Referencia 14:');
  const lineas = (await readFile(join(carpeta, 'gasto', 'gemini.jsonl'), 'utf8')).trim().split('\n').map(l => JSON.parse(l));
  assert.deepEqual(lineas.map(l => [l.estado, l.reelId, l.planoId]), [['ENVIADO', 'reel-a', 'p1'], ['COMPLETADO', 'reel-a', 'p1']]);
});

test('Nano Banana 3 se configura para las tomas de reel y calcula su coste con la tarifa publicada', async t => {
  const modelo = 'gemini-nano-banana-3';
  const config = leerConfig({ GEMINI_MODELO_IMAGEN_REEL: modelo });
  assert.equal(config.geminiModeloImagen, 'gemini-3-pro-image');
  assert.equal(config.geminiModeloImagenReel, modelo);
  const { carpeta, cuerpos, generador } = await preparar(config.geminiModeloImagenReel);
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  assert.equal(await generador.estimarUsd(peticion(1)), (2060 * 1.5 + 2000 * 7.5 + 1680 * 30) / 1e6);
  const foto = await generador.generar(peticion(1));
  assert.equal(foto.modelo, modelo);
  assert.match(cuerpos.at(-1)!.url, /\/gemini-nano-banana-3:generateContent$/);
  assert.equal(foto.costeUsd, (2060 * 1.5 + 1120 * 30) / 1e6);
});

test('con 15 referencias se rechaza antes de contar tokens o gastar', async t => {
  const { carpeta, cuerpos, generador } = await preparar();
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  await assert.rejects(generador.generar(peticion(15)), /14 referencias/);
  assert.equal(cuerpos.length, 0);
});
