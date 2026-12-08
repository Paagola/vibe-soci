/**
 * SOCI-61 · La vista del reel dice el modelo y la duración reales de cada vídeo (`medios.videos[]`), para que la web rotule
 * «Clip de control de 4 s · Magi 2» o «… de 3 s · Happy Wan» sin inventar el dato.
 */
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import type { VistaDeComanda } from '../src/aplicacion/productor/comandaReel.js';
import { mediosDelReel, type CitasDelReel } from '../src/web/mediosDeReel.js';

const carpeta = resolve('/tmp/soci61-medios/reels/r1');
const citas = (...rutas: string[]) => ({ carpeta, raices: [], citadas: new Set(rutas.map(r => resolve(r))), paquete: undefined } as unknown as CitasDelReel);
const registro = (planoId: string, clase: 'control' | 'tanda', duracion: number, modelo?: 'magi-2' | 'happy-wan') => ({
  planoId, clase, estado: 'verificado', bruto: { ruta: join(carpeta, 'brutos', `${planoId}.mp4`) },
  parametros: { ...(modelo ? { modelo } : {}), duracion },
});
const medios = (videos: unknown[]) => mediosDelReel(
  { reelId: 'r1', generacion: { videos } } as never, {} as VistaDeComanda,
  citas(...(videos as { bruto: { ruta: string } }[]).map(v => v.bruto.ruta)),
);

test('Magi 2: el control dice «magi-2» y 4 s; un registro anterior sin modelo cuenta como Magi 2', () => {
  const m = medios([registro('a', 'control', 4, 'magi-2'), registro('b', 'control', 4)]);
  assert.deepEqual(m.videos.map(v => [v.planoId, v.modelo, v.duracionS]), [['a', 'magi-2', 4], ['b', 'magi-2', 4]]);
});

test('Happy Wan: el control dice «happy-wan» y 3 s, y la tanda sus segundos reales', () => {
  const m = medios([registro('a', 'control', 3, 'happy-wan'), registro('b', 'tanda', 6, 'happy-wan')]);
  assert.deepEqual(m.videos.map(v => [v.clase, v.modelo, v.duracionS]), [['control', 'happy-wan', 3], ['tanda', 'happy-wan', 6]]);
  assert.match(m.videos[0]!.url, /^\/api\/reels\/r1\/medios\//);
});
