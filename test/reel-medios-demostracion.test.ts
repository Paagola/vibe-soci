/**
 * Fase 9 · interfaz · tarea 2 (ronda 1) · Medios de demostración del modo simulado del servidor: clips MP4 reales a
 * partir de los fotogramas simulados, máster encadenado y portada, con FFmpeg local (sin red ni gasto) y en caché.
 * Las pruebas del Productor siguen con los dobles de bytes; esto solo lo enciende `arrancar.ts`.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { crearMediosDeDemostracion } from '../src/adaptadores/simulado/reel/mediosDeDemostracion.js';

const ejecutar = promisify(execFile);
async function sondear(ruta: string) {
  const { stdout } = await ejecutar('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,width,height:format=duration', '-of', 'json', ruta]);
  return JSON.parse(stdout) as { streams: { codec_name: string; codec_type: string; width?: number; height?: number }[]; format: { duration: string } };
}

describe('medios de demostración del modo simulado', () => {
  let carpeta: string;
  let imagen: string;
  before(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'reel-demostracion-'));
    imagen = join(carpeta, 'fotograma.png');
    await sharp({ create: { width: 320, height: 200, channels: 3, background: '#c8701e' } }).png().toFile(imagen);
  });
  after(() => rm(carpeta, { recursive: true, force: true }));

  it('un clip es un MP4 H.264 vertical de la duración pedida, y se reutiliza de la caché', async () => {
    const medios = crearMediosDeDemostracion(join(carpeta, 'cache'));
    const bytes = await medios.clip(imagen, 4);
    const ruta = join(carpeta, 'clip.mp4');
    await (await import('node:fs/promises')).writeFile(ruta, bytes);
    const s = await sondear(ruta);
    const video = s.streams.find((x) => x.codec_type === 'video')!;
    assert.equal(video.codec_name, 'h264');
    assert.ok(video.height! > video.width!, 'vertical');
    assert.ok(Math.abs(Number(s.format.duration) - 4) < 0.3, s.format.duration);
    const antes = await readdir(join(carpeta, 'cache'));
    assert.deepEqual(await medios.clip(imagen, 4), bytes);
    assert.deepEqual(await readdir(join(carpeta, 'cache')), antes, 'la segunda vez no genera otro');
  });

  it('el máster encadena los clips y la portada es un JPEG de un cuadro del máster', async () => {
    const medios = crearMediosDeDemostracion(join(carpeta, 'cache'));
    const clips = [join(carpeta, 'a.mp4'), join(carpeta, 'b.mp4')];
    const fs = await import('node:fs/promises');
    for (const c of clips) await fs.writeFile(c, await medios.clip(imagen, 4));
    const master = join(carpeta, 'master.mp4');
    await medios.master(clips, master);
    const s = await sondear(master);
    assert.equal(s.streams.find((x) => x.codec_type === 'video')?.codec_name, 'h264');
    assert.ok(Math.abs(Number(s.format.duration) - 8) < 0.5, s.format.duration);
    const portada = join(carpeta, 'portada.jpg');
    await medios.portada(master, 1, portada);
    const cabecera = (await readFile(portada)).subarray(0, 3);
    assert.deepEqual([...cabecera], [0xff, 0xd8, 0xff]);
    // Nunca se sobrescribe un máster existente (como el montaje real).
    await assert.rejects(medios.master(clips, master));
  });
});
