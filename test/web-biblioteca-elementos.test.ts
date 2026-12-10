import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { AlmacenActivosFicheros } from '../src/adaptadores/ficheros/AlmacenActivosFicheros.js';
import { Activo } from '../src/dominio/activos.js';
import { leerConfig, RAIZ } from '../src/config.js';
import { crearEstudio } from '../src/web/estudio.js';
import { crearApp } from '../src/web/servidor.js';

async function biblioteca(t: TestContext) {
  const carpeta = await mkdtemp(join(tmpdir(), 'soci67-'));
  const config = leerConfig({ ESTUDIO_DATOS: join(carpeta, 'real'), ESTUDIO_DATOS_SIMULADO: join(carpeta, 'sim') });
  const reales = new AlmacenActivosFicheros(join(config.carpetaDatos, 'locales'));
  const datos = join(config.carpetaDatosSimulado, 'locales');
  const almacen = new AlmacenActivosFicheros(datos);
  const servidor = crearApp(crearEstudio(config, { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') })).listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise<void>(resolve => servidor.close(() => resolve()));
    await rm(carpeta, { recursive: true, force: true });
  });
  await once(servidor, 'listening');
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api/locales`;
  const plantilla = JSON.parse(await readFile(join(RAIZ, 'plantillas', 'marca.ejemplo.json'), 'utf8'));
  const pedir = async (ruta: string, datos?: unknown) => {
    const res = await fetch(base + ruta, datos === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
    });
    return { status: res.status, cuerpo: await res.json() };
  };
  for (const slug of ['bruma-ensayo', 'otro-ensayo']) {
    assert.equal((await pedir('', { marca: { ...plantilla, slug } })).status, 201);
  }
  async function activo(id: string, funcion: string, opciones: {
    local?: string; vigencia?: string; uso?: 'PUBLICABLE' | 'SOLO_PRUEBA_COMPOSICION'; original?: boolean; catalogado?: boolean;
  } = {}) {
    const localSlug = opciones.local ?? 'bruma-ensayo';
    const bytes = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#' + createHash('sha256').update(id).digest('hex').slice(0, 6) } }).png().toBuffer();
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const destino = opciones.original ? reales : almacen;
    await destino.crear(Activo.parse({
      id, localSlug, tipo: 'REAL', uso: opciones.uso ?? 'PUBLICABLE', descripcion: id, archivo: 'original.png', ancho: 4, alto: 4, sha256,
      procedencia: { ruta: 'ensayo.png', sha256, copiadoEn: '2026-12-10T00:00:00Z' },
      ...(opciones.catalogado === false ? {} : { elementoDeReel: { nombre: id, funcion, vigencia: opciones.vigencia ?? 'VIGENTE', sha256 } }),
    }), { 'original.png': bytes });
    return { id, sha256 };
  }
  return { datos, pedir, activo, catalogo: '/bruma-ensayo/elementos' };
}

test('reutiliza los tres activos aprobados en dos tramos sin sobrescribir ni crear imágenes', async t => {
  const b = await biblioteca(t);
  const seleccion = await Promise.all([b.activo('personaje', 'PERSONAJE'), b.activo('entorno', 'ENTORNO'), b.activo('plato', 'PLATO')]);
  const catalogo = await b.pedir(b.catalogo);
  assert.equal(catalogo.status, 200);
  assert.equal(catalogo.cuerpo.maximoReferencias, 3);
  assert.equal(catalogo.cuerpo.elementos.length, 3);
  const tramo = await b.pedir(b.catalogo + '/resolver', { referencias: seleccion });
  assert.equal(tramo.status, 200);
  assert.deepEqual(tramo.cuerpo.elementos.map(({ id, sha256 }: { id: string; sha256: string }) => ({ id, sha256 })), seleccion);
  assert.deepEqual(tramo.cuerpo.elementos.map(({ funcion }: { funcion: string }) => funcion), ['PERSONAJE', 'ENTORNO', 'PLATO']);
  assert.ok(tramo.cuerpo.elementos.every((e: Record<string, unknown>) => e.nombre === e.id && e.vigencia === 'VIGENTE' && !('ruta' in e)));
  assert.equal(tramo.cuerpo.elementos[0].procedencia.sha256, seleccion[0]!.sha256);
  assert.deepEqual(await b.pedir(b.catalogo + '/resolver', { referencias: seleccion }), tramo);
  assert.deepEqual((await readdir(join(b.datos, 'bruma-ensayo', 'activos'))).sort(), ['entorno', 'personaje', 'plato']);
  for (const { id, sha256 } of seleccion) {
    const bytes = await readFile(join(b.datos, 'bruma-ensayo', 'activos', id, 'original.png'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256);
  }
});

test('rechaza exceso, duplicados, cruces, bytes cambiados y activos sin aprobación vigente', async t => {
  const b = await biblioteca(t);
  const valido = await b.activo('valido', 'PLATO');
  const ajeno = await b.activo('ajeno', 'PLATO', { local: 'otro-ensayo' });
  const real = await b.activo('real', 'PLATO', { original: true });
  const retirado = await b.activo('retirado', 'ENTORNO', { vigencia: 'RETIRADO' });
  const soloPrueba = await b.activo('prueba', 'PERSONAJE', { uso: 'SOLO_PRUEBA_COMPOSICION' });
  const sinFicha = await b.activo('sin-ficha', 'PLATO', { catalogado: false });
  const resolver = async (referencias: unknown[]) => {
    const r = await b.pedir(b.catalogo + '/resolver', { referencias });
    return [r.status, r.cuerpo.error?.code];
  };
  assert.deepEqual(await resolver([valido, ajeno, retirado, soloPrueba]), [400, 'DATOS_NO_VALIDOS']);
  assert.deepEqual(await resolver([valido, valido]), [400, 'DATOS_NO_VALIDOS']);
  assert.deepEqual(await resolver([ajeno]), [404, 'ELEMENTO_NO_ENCONTRADO']);
  assert.deepEqual(await resolver([real]), [404, 'ELEMENTO_NO_ENCONTRADO']);
  assert.deepEqual(await resolver([sinFicha]), [404, 'ELEMENTO_NO_ENCONTRADO']);
  assert.deepEqual(await resolver([retirado]), [409, 'ELEMENTO_NO_VIGENTE']);
  assert.deepEqual(await resolver([soloPrueba]), [409, 'ELEMENTO_NO_VIGENTE']);
  assert.deepEqual(await resolver([{ ...valido, sha256: '0'.repeat(64) }]), [409, 'ELEMENTO_OBSOLETO']);
  await writeFile(join(b.datos, 'bruma-ensayo', 'activos', valido.id, 'original.png'), 'bytes cambiados');
  assert.deepEqual(await resolver([valido]), [409, 'ELEMENTO_OBSOLETO']);
});
