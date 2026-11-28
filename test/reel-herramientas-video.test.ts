import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import sharp from 'sharp';

const ejecutar = promisify(execFile);
let trabajo: string;
let video: string;
let blanca: string;
let negra: string;

before(async () => {
  trabajo = await mkdtemp(join(tmpdir(), 'reel-herramientas-'));
  video = join(trabajo, 'fuente ; de prueba.mp4');
  blanca = join(trabajo, 'blanca.png');
  negra = join(trabajo, 'negra.png');
  await Promise.all([
    ejecutar('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=black:s=96x64:r=10:d=2',
      '-f', 'lavfi', '-i', 'sine=frequency=1000:sample_rate=48000:duration=2',
      '-vf', "drawbox=w=96:h=32:color=white:t=fill:enable='gte(t,1)'",
      '-c:v', 'libx264', '-c:a', 'aac', '-shortest', video,
    ]),
    sharp({ create: { width: 48, height: 32, channels: 3, background: '#fff' } }).png().toFile(blanca),
    sharp({ create: { width: 48, height: 32, channels: 3, background: '#000' } }).png().toFile(negra),
  ]);
});

after(async () => {
  if (trabajo) await rm(trabajo, { recursive: true, force: true });
});

async function brillo(rutaImagen: string, x: number, y: number): Promise<number> {
  const rgb = await sharp(rutaImagen).extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer();
  return rgb[0] ?? -1;
}

const herramientas = () => import('../src/adaptadores/video/herramientasReel.js');

test('ffprobe mide el primer vídeo y su pista de audio', async () => {
  const { ffprobeAnalizar } = await herramientas();
  assert.deepEqual(await ffprobeAnalizar({ rutaVideo: video }), {
    duracionSegundos: 2, ancho: 96, alto: 64, fps: 10, codecVideo: 'h264', codecAudio: 'aac',
  });
});

test('las rutas locales rechazan protocolos y los esquemas rechazan argumentos adicionales', async () => {
  const { EntradaFfprobeAnalizar, EntradaExtraerFotogramas, EntradaDetectarCortes } = await herramientas();
  assert.equal(EntradaFfprobeAnalizar.safeParse({ rutaVideo: 'https://ejemplo.com/video.mp4' }).success, false);
  assert.equal(EntradaFfprobeAnalizar.safeParse({ rutaVideo: '-version' }).success, false);
  assert.equal(EntradaFfprobeAnalizar.safeParse({ rutaVideo: video, argumentos: ['-i', 'otro'] }).success, false);
  assert.equal(EntradaExtraerFotogramas.safeParse({
    rutaVideo: video, directorioSalida: trabajo, fps: 2, tiemposSegundos: [0],
  }).success, false);
  assert.equal(EntradaDetectarCortes.safeParse({
    rutaVideo: video, region: { x: 0, y: 0, ancho: 12, alto: 12, filtro: 'select' },
  }).success, false);
});

test('extrae el fotograma correspondiente a cada instante pedido', async () => {
  const { extraerFotogramas } = await herramientas();
  const { fotogramas } = await extraerFotogramas({ rutaVideo: video, directorioSalida: trabajo, tiemposSegundos: [0.1, 1.1] });
  assert.deepEqual(fotogramas.map((f) => f.tiempoSegundos), [0.1, 1.1]);
  assert.ok(await brillo(fotogramas[0]!.rutaImagen, 2, 2) < 15);
  assert.ok(await brillo(fotogramas[1]!.rutaImagen, 2, 2) > 240);
});

test('muestrea el fotograma visible entre marcas de tiempo y antes del final', async () => {
  const { extraerFotogramas } = await herramientas();
  const { fotogramas } = await extraerFotogramas({ rutaVideo: video, directorioSalida: trabajo, tiemposSegundos: [0.95, 1, 1.95] });
  assert.ok(await brillo(fotogramas[0]!.rutaImagen, 2, 2) < 15);
  assert.ok(await brillo(fotogramas[1]!.rutaImagen, 2, 2) > 240);
  assert.ok(await brillo(fotogramas[2]!.rutaImagen, 2, 2) > 240);
});

test('muestrea a una cadencia de 2,5 fps', async () => {
  const { extraerFotogramas } = await herramientas();
  const { fotogramas } = await extraerFotogramas({ rutaVideo: video, directorioSalida: trabajo, fps: 2.5 });
  assert.deepEqual(fotogramas.map((f) => f.tiempoSegundos), [0, 0.4, 0.8, 1.2, 1.6]);
  assert.ok(await brillo(fotogramas[2]!.rutaImagen, 2, 2) < 15);
  assert.ok(await brillo(fotogramas[3]!.rutaImagen, 2, 2) > 240);
});

test('compone una hoja PNG ordenada con rótulos de tiempo', async () => {
  const { hojaDeFotogramas } = await herramientas();
  const rutaSalida = join(trabajo, 'hoja.png');
  const hoja = await hojaDeFotogramas({
    rutaSalida, columnas: 2, anchoCelda: 96, altoCelda: 72,
    fotogramas: [{ rutaImagen: blanca, tiempoSegundos: 0 }, { rutaImagen: negra, tiempoSegundos: 1 }],
  });
  assert.deepEqual(hoja, { rutaSalida, ancho: 192, alto: 72, cantidad: 2 });
  assert.ok(await brillo(rutaSalida, 48, 20) > 240);
  assert.ok(await brillo(rutaSalida, 144, 20) < 15);
  const franjaDelRotulo = await sharp(rutaSalida)
    .extract({ left: 96, top: 50, width: 96, height: 22 }).greyscale().raw().toBuffer();
  assert.ok(franjaDelRotulo.some((valor) => valor > 200));
});

test('detecta el corte global y lo descarta fuera de la región que cambia', async () => {
  const { detectarCortes } = await herramientas();
  const { cortes } = await detectarCortes({ rutaVideo: video });
  assert.deepEqual(cortes.map((c) => c.tiempoSegundos), [1]);
  assert.ok(cortes[0]!.puntuacion > 0.28);
  const superior = await detectarCortes({ rutaVideo: video, region: { x: 0, y: 0, ancho: 96, alto: 32 } });
  assert.deepEqual(superior.cortes.map((c) => c.tiempoSegundos), [1]);
  const inferior = await detectarCortes({ rutaVideo: video, region: { x: 0, y: 32, ancho: 96, alto: 32 } });
  assert.deepEqual(inferior, { cortes: [] });
  await assert.rejects(detectarCortes({ rutaVideo: video, region: { x: 0, y: 40, ancho: 96, alto: 32 } }), /región/i);
});

test('respeta la posición de una pista de vídeo que empieza después del audio', async () => {
  const { extraerFotogramas } = await herramientas();
  const diferido = join(trabajo, 'video-diferido.mp4');
  await ejecutar('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-itsoffset', '1', '-i', video, '-i', video,
    '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', diferido,
  ]);
  const exactos = await extraerFotogramas({ rutaVideo: diferido, directorioSalida: trabajo, tiemposSegundos: [2.5] });
  assert.equal(exactos.fotogramas[0]?.tiempoSegundos, 2.5);
  assert.ok(await brillo(exactos.fotogramas[0]!.rutaImagen, 16, 16) > 200);
  const cadencia = await extraerFotogramas({ rutaVideo: diferido, directorioSalida: trabajo, fps: 1 });
  assert.deepEqual(cadencia.fotogramas.map(f => f.tiempoSegundos), [1, 2]);
  assert.ok(await brillo(cadencia.fotogramas[0]!.rutaImagen, 16, 16) < 20);
  assert.ok(await brillo(cadencia.fotogramas[1]!.rutaImagen, 16, 16) > 200);
  await assert.rejects(extraerFotogramas({
    rutaVideo: diferido, directorioSalida: trabajo, tiemposSegundos: [0.5],
  }), /fuera de la pista de vídeo/);
});

test('mide la sonoridad del audio original en LUFS y dBTP', async () => {
  const { medirSonoridad } = await herramientas();
  const medida = await medirSonoridad({ rutaVideo: video });
  assert.ok(medida.lufsIntegrados !== null && medida.lufsIntegrados > -22 && medida.lufsIntegrados < -20);
  assert.ok(medida.picoRealDbtp !== null && medida.picoRealDbtp > -18 && medida.picoRealDbtp < -15);
  assert.equal(medida.rangoSonoridadLu, 0);
  assert.ok(medida.umbralLufs !== null && medida.umbralLufs < -28);
});

const pin = 'https://www.pinterest.com/pin/123456/';
const sinAlternativa: typeof fetch = async () => new Response(null, { status: 404 });
function descargaFixture(datos: object, origen = video) {
  return async (_args: string[], directorio: string) => {
    await copyFile(origen, join(directorio, 'origen.mp4'));
    await writeFile(join(directorio, 'origen.info.json'), JSON.stringify(datos));
  };
}

test('publica un MP4 verificado y preserva destinos existentes', async () => {
  const { descargarReferencia } = await herramientas();
  const rutaSalida = join(trabajo, 'descarga.mp4');
  const deps = { ejecutarYtDlp: descargaFixture({ protocol: 'https', duration: 2 }), fetchFn: sinAlternativa };
  assert.deepEqual(await descargarReferencia({ url: pin, rutaSalida }, deps), {
    rutaSalida, duracionSegundos: 2, ancho: 96, alto: 64, fps: 10, codecVideo: 'h264', codecAudio: 'aac',
  });
  await assert.rejects(descargarReferencia({ url: pin, rutaSalida }, deps), { code: 'EEXIST' });
  assert.deepEqual(await readFile(rutaSalida), await readFile(video));
});

test('rechaza HLS truncado y limpia la descarga temporal', async () => {
  const { descargarReferencia } = await herramientas();
  const rutaSalida = join(trabajo, 'hls-corto.mp4');
  const antes = (await readdir(trabajo)).sort();
  await assert.rejects(descargarReferencia({ url: pin, rutaSalida }, {
    ejecutarYtDlp: descargaFixture({ requested_formats: [{ protocol: 'm3u8_native' }], duration: 3 }),
    fetchFn: sinAlternativa,
  }), /duración.*declarada/i);
  assert.deepEqual((await readdir(trabajo)).sort(), antes);
});

test('rechaza un HLS con vídeo truncado aunque el audio tenga la duración declarada', async () => {
  const { descargarReferencia } = await herramientas();
  const corto = join(trabajo, 'pista-video-corta.mp4');
  await ejecutar('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-i', video, '-map', '0:v:0', '-map', '0:a:0',
    '-vf', 'trim=duration=1', '-c:v', 'libx264', '-c:a', 'copy', corto,
  ]);
  await assert.rejects(descargarReferencia({ url: pin, rutaSalida: join(trabajo, 'hls-audio-completo.mp4') }, {
    ejecutarYtDlp: descargaFixture({ protocol: 'm3u8_native', duration: 2 }, corto),
    fetchFn: sinAlternativa,
  }), /duración.*pista de vídeo.*declarada/i);
});

test('rechaza discrepancias entre la duración aportada y la publicada en HLS', async () => {
  const { descargarReferencia } = await herramientas();
  await assert.rejects(descargarReferencia({
    url: pin, rutaSalida: join(trabajo, 'declaraciones-hls.mp4'), duracionDeclaradaSegundos: 2,
  }, {
    ejecutarYtDlp: descargaFixture({ protocol: 'm3u8_native', duration: 3 }), fetchFn: sinAlternativa,
  }), /duración.*declarada/i);
});

test('exige duración declarada para publicar HLS', async () => {
  const { descargarReferencia } = await herramientas();
  await assert.rejects(descargarReferencia({ url: pin, rutaSalida: join(trabajo, 'hls-sin-duracion.mp4') }, {
    ejecutarYtDlp: descargaFixture({ protocol: 'm3u8' }), fetchFn: sinAlternativa,
  }), /HLS.*duración declarada/i);
});

test('elige el MP4 de mayor resolución de los metadatos del pin solicitado', async () => {
  const { descargarReferencia } = await herramientas();
  const mayor = 'https://v1.pinimg.com/videos/grande.mp4';
  const variante = (url: string, width: number, height: number) => ({ url, width, height, duration: 2000 });
  const datos = { initialReduxState: { pins: {
    123456: { videos: { video_list: {
      V_480P: variante('https://v1.pinimg.com/videos/pequeno.mp4', 48, 32),
      V_720P: variante(mayor, 96, 64),
      V_HLS: variante('https://v1.pinimg.com/videos/escoger.m3u8', 192, 128),
    } } },
    987654: { videos: { video_list: { V_1080P: variante('https://v1.pinimg.com/videos/otro.mp4', 300, 200) } } },
  } } };
  const fetchFn: typeof fetch = async (url) => {
    if (url === pin) return new Response(`<script id="__PWS_INITIAL_PROPS__" type="application/json">${JSON.stringify(datos)}</script>`, {
      headers: { 'Content-Type': 'text/html' },
    });
    assert.equal(url, mayor);
    return new Response(await readFile(video), { headers: { 'Content-Type': 'video/mp4' } });
  };
  const rutaSalida = join(trabajo, 'alternativa.mp4');
  const resultado = await descargarReferencia({ url: pin, rutaSalida }, {
    ejecutarYtDlp: async () => { throw new Error('yt-dlp no está disponible'); }, fetchFn,
  });
  assert.equal(resultado.ancho, 96);
  assert.deepEqual(await readFile(rutaSalida), await readFile(video));
});

test('usa el MP4 de mayor resolución anunciado en VideoObject si falla yt-dlp', async () => {
  const { descargarReferencia } = await herramientas();
  const pagina = 'https://editor.example/referencia';
  const mayor = 'https://media.editor.example/grande.mp4';
  const datos = {
    '@type': 'VideoObject', duration: 'PT2S', encoding: [
      { contentUrl: '/pequeno.mp4', width: 48, height: 32 },
      { contentUrl: mayor, width: 96, height: 64 },
      { contentUrl: '/reproductor.m3u8', width: 1080, height: 1920 },
    ],
  };
  const fetchFn: typeof fetch = async url => {
    if (url === pagina) return new Response(`<script type="application/ld+json">${JSON.stringify(datos)}</script>`);
    assert.equal(url, mayor);
    return new Response(await readFile(video));
  };
  const resultado = await descargarReferencia({ url: pagina, rutaSalida: join(trabajo, 'video-object.mp4') }, {
    ejecutarYtDlp: async () => { throw new Error('Extractor sin soporte'); }, fetchFn,
  });
  assert.equal(resultado.ancho, 96);
  assert.equal(resultado.duracionSegundos, 2);
});

test('usa el VideoObject del pin cuando Pinterest entrega el índice de pins vacío', async () => {
  const { descargarReferencia } = await herramientas();
  const mp4 = 'https://v1.pinimg.com/videos/publicado-720p.mp4';
  const props = { initialReduxState: { pins: {}, resources: {} } };
  const seo = { '@type': 'VideoObject', contentUrl: mp4, width: '96 px', height: '64 px', duration: 'PT2S' };
  const fetchFn: typeof fetch = async url => {
    if (url === pin) return new Response(
      `<script id="__PWS_INITIAL_PROPS__" type="application/json">${JSON.stringify(props)}</script>`
      + `<script data-test-id="video-snippet" type="application/ld+json">${JSON.stringify(seo)}</script>`,
    );
    assert.equal(url, mp4);
    return new Response(await readFile(video));
  };
  const resultado = await descargarReferencia({ url: pin, rutaSalida: join(trabajo, 'pin-seo.mp4') }, {
    ejecutarYtDlp: async () => { throw new Error('yt-dlp no está disponible'); }, fetchFn,
  });
  assert.equal(resultado.ancho, 96);
  assert.equal(resultado.duracionSegundos, 2);
});

test('desplaza la rejilla de muestreo en fps conservando la marca temporal del original', async () => {
  const { extraerFotogramas } = await herramientas();
  const { fotogramas } = await extraerFotogramas({
    rutaVideo: video, directorioSalida: trabajo, fps: 2.5, desfaseSegundos: 0.2,
  });
  assert.deepEqual(fotogramas.map(({ tiempoSegundos }) => tiempoSegundos), [0.2, 0.6, 1, 1.4, 1.8]);
  assert.ok(await brillo(fotogramas[1]!.rutaImagen, 16, 16) < 20);
  assert.ok(await brillo(fotogramas[2]!.rutaImagen, 16, 16) > 200);
});
