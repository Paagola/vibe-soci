import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CATALOGO_DE_EFECTOS, CatalogoDeEfectos, EntradaDeEfecto, leerCatalogo, resolverEfecto,
} from '../src/dominio/reel/catalogoDeEfectos.js';
import type { EffectRecipe } from '../src/dominio/reel/contratos/index.js';

const receta = (cambios: Partial<EffectRecipe> = {}): EffectRecipe => ({
  effectId: 'gl-transitions/DirectionalWipe', version: 'e7afea9', params: {},
  frameIn: 100, frameOut: 112, easing: 'ease-in-out', region: 'lienzo_completo', layerPriority: 0,
  license: 'MIT (gre)', purpose: 'Barre hacia el plato siguiente.',
  fallback: { effectId: 'xfade', version: '1.0.0' }, previewRef: 'preview/wipe.mp4', ...cambios,
});

test('el catálogo arranca con cut, xfade, un GL Transition y un título GSAP, todos con uso comercial', () => {
  const ids = CATALOGO_DE_EFECTOS.listar().map(({ effectId }) => effectId);
  for (const id of ['cut', 'xfade', 'gl-transitions/DirectionalWipe', 'titulo-gsap/subida', 'titulo-fundido']) {
    assert.ok(ids.includes(id), id);
  }
  for (const entrada of CATALOGO_DE_EFECTOS.listar()) assert.equal(entrada.licencia.usoComercial, 'si', entrada.effectId);
});

test('el GL Transition sale de efectos-candidatos.json con su licencia y valores por defecto', () => {
  const wipe = CATALOGO_DE_EFECTOS.obtener('gl-transitions/DirectionalWipe', 'e7afea9');
  assert.match(wipe.licencia.nombre, /^MIT/);
  assert.equal(wipe.motor, 'hyperframes');
  assert.deepEqual(wipe.parametros.parse({}), { direction: [1, -1], smoothness: 0.5 });
});

test('cada efecto que no es nativo de FFmpeg termina en una alternativa FFmpeg', () => {
  for (const entrada of CATALOGO_DE_EFECTOS.listar()) {
    const cadena = CATALOGO_DE_EFECTOS.cadenaDeAlternativas(entrada.effectId, entrada.version);
    assert.equal(cadena.at(-1)!.motor, 'ffmpeg', entrada.effectId);
    assert.equal(cadena[0], entrada);
  }
});

test('el catálogo rechaza una entrada sin uso comercial o con alternativa que no existe', () => {
  const base = CATALOGO_DE_EFECTOS.obtener('xfade', '1.0.0');
  const pendiente: EntradaDeEfecto = { ...base, effectId: 'otro', licencia: { ...base.licencia, usoComercial: 'pendiente' } };
  assert.throws(() => new CatalogoDeEfectos([...CATALOGO_DE_EFECTOS.listar(), pendiente]), /uso comercial/);
  const huerfana: EntradaDeEfecto = { ...base, effectId: 'huerfana', alternativa: { effectId: 'nada', version: '1.0.0' } };
  assert.throws(() => new CatalogoDeEfectos([...CATALOGO_DE_EFECTOS.listar(), huerfana]), /alternativa/);
});

test('resolverEfecto valida parámetros, rango y alternativa declarada', () => {
  const resuelto = resolverEfecto(receta({ params: { smoothness: 0.2 } }));
  assert.deepEqual(resuelto.params, { direction: [1, -1], smoothness: 0.2 });
  assert.equal(resuelto.entrada.effectId, 'gl-transitions/DirectionalWipe');
  assert.throws(() => resolverEfecto(receta({ params: { smoothness: 3 } })), /smoothness/);
  assert.throws(() => resolverEfecto(receta({ params: { ruido: 1 } })), /ruido/);
  assert.throws(() => resolverEfecto(receta({ effectId: 'local_ripple' })), /lista blanca/);
  assert.throws(() => resolverEfecto(receta({ fallback: { effectId: 'cut', version: '1.0.0' } })), /alternativa/);
  assert.throws(() => resolverEfecto(receta({ purpose: ' ' })), /purpose/);
});

test('la alternativa traduce los parámetros a su propio esquema', () => {
  const resuelto = resolverEfecto(receta({ params: { direction: [-1, 0] } }));
  const alternativa = resuelto.alternativa();
  assert.equal(alternativa?.entrada.effectId, 'xfade');
  assert.deepEqual(alternativa?.params, { transicion: 'wiperight' });
});

test('efectos.leerCatalogo devuelve efectos, licencias y esquemas serializables', async () => {
  const { efectos, licencias, esquemas } = await leerCatalogo({ effectId: 'xfade' });
  assert.deepEqual(efectos.map(({ effectId }) => effectId), ['xfade']);
  assert.equal(licencias[0]!.usoComercial, 'si');
  assert.equal(typeof esquemas['xfade@1.0.0'], 'object');
  JSON.stringify({ efectos, licencias, esquemas });
});

test('el registro despacha efectos.leerCatalogo al motion designer y lo niega fuera de su encargo', async () => {
  const { crearRegistroDeHerramientasReel } = await import('../src/adaptadores/video/crearRegistroDeHerramientasReel.js');
  const registro = crearRegistroDeHerramientasReel();
  const contexto = { rol: 'motion_designer', modo: 'comercial', allowedTools: ['efectos.leerCatalogo'] } as const;
  const salida = await registro.ejecutar('efectos.leerCatalogo', { effectId: 'cut' }, contexto) as { efectos: { effectId: string }[] };
  assert.deepEqual(salida.efectos.map(({ effectId }) => effectId), ['cut']);
  await assert.rejects(registro.ejecutar('efectos.leerCatalogo', {}, { ...contexto, allowedTools: [] }), /no autorizada/i);
  await assert.rejects(registro.ejecutar('ffmpeg.mezclar', {}, { rol: 'motion_designer', modo: 'comercial', allowedTools: ['ffmpeg.mezclar'] }), /lista blanca de motion_designer/);
});
