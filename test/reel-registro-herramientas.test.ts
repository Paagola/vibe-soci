import assert from 'node:assert/strict';
import { z } from 'zod';
import { test } from 'node:test';
import { RegistroDeHerramientas, validarFirma, validarUsoComercial } from '../src/aplicacion/reel/registroDeHerramientas.js';
import { crearRegistroDeHerramientasReel } from '../src/adaptadores/video/crearRegistroDeHerramientasReel.js';
import { CatalogoDeHerramientas } from '../src/dominio/reel/catalogoDeHerramientas.js';
import { herramientasFueraDeRol } from '../src/dominio/reel/herramientasPorRol.js';

test('el registro y el orquestador reservan la descarga al analista de referencias', () => {
  const registro = new RegistroDeHerramientas();
  assert.equal(registro.autorizar('descargarReferencia', { rol: 'reference_analyst', modo: 'comercial' }).tipo, 'C');
  assert.throws(() => registro.autorizar('descargarReferencia', { rol: 'sound', modo: 'comercial' }),
    /fuera de la lista blanca de sound: descargarReferencia/);
  assert.deepEqual(herramientasFueraDeRol('sound', ['descargarReferencia', 'ffmpeg.loudnorm']), ['descargarReferencia']);
});

test('la ruta comercial bloquea herramientas y efectos sin permiso comercial', () => {
  const registro = new RegistroDeHerramientas();
  for (const id of ['onetake', 'OpenMontage', 'ghost-editor', 'Remotion', 'Shorz']) {
    const herramienta = registro.obtener(id);
    assert.notEqual(herramienta.usoComercial, 'si');
    assert.throws(() => registro.autorizar(id, { rol: herramienta.rolesPermitidos[0]!, modo: 'comercial' }),
      /uso comercial/);
  }
  for (const usoComercial of ['no', 'pendiente'] as const) {
    assert.throws(() => validarUsoComercial('comercial', { id: 'efecto-gl', usoComercial }), /efecto-gl.*uso comercial/);
    assert.doesNotThrow(() => validarUsoComercial('investigacion', { id: 'efecto-gl', usoComercial }));
  }
});

test('el registro fija los modelos de generación HTTP y limita su autorización al Productor', () => {
  const registro = new RegistroDeHerramientas();
  const generaciones = registro.listar().filter(({ tipo }) => tipo === 'G' || tipo === 'H');
  assert.deepEqual(new Set(generaciones.map(({ tipo }) => tipo)), new Set(['G', 'H']));
  for (const herramienta of generaciones) {
    assert.deepEqual(herramienta.rolesPermitidos, ['productor']);
    assert.equal(herramienta.transporte, 'http');
    assert.equal(registro.autorizar(herramienta.id, { rol: 'productor', modo: 'comercial' }).id, herramienta.id);
    assert.throws(() => registro.autorizar(herramienta.id, { rol: 'image_operator', modo: 'investigacion' }), /lista blanca/);
  }
  assert.equal(registro.obtener('nano.generar').version, 'gemini-3-pro-image');
  assert.equal(registro.obtener('magi.enviar').version, 'sand/magi-2/image-to-video');
});

test('el catálogo mantiene las opciones de la matriz y el alcance de análisis web', () => {
  const registro = new RegistroDeHerramientas();
  for (const id of ['yt-dlp', 'media-use', 'thumbnails', 'platform-export', 'MediaPipe', 'ElevenLabs', 'ACE-Step', 'Kokoro',
    'Piper', 'whisper.cpp', 'motionboard', 'product-launch-motion', 'motion-film-skill', 'website-to-hyperframes',
    'video-agent-skill/reel-editor', 'reel-editing-skills', 'Vedit', 'pitch-video']) {
    assert.ok(registro.obtener(id).version, id);
  }
  assert.equal(registro.obtener('website-to-hyperframes').condicionActivacion?.alcance, 'solo_analisis');
  assert.throws(() => registro.autorizar('Vedit', { rol: 'talking_head_editor', modo: 'investigacion', tipoDeMaterial: 'producto' }),
    /tipo de material/);
});

test('el despacho comprueba el encargo y valida sus argumentos', async () => {
  const registro = crearRegistroDeHerramientasReel();
  const contexto = { rol: 'reference_analyst', modo: 'comercial', allowedTools: ['ffprobe'] } as const;
  await assert.rejects(registro.ejecutar('descargarReferencia', {}, contexto), /no autorizada en el encargo/i);
  await assert.rejects(registro.ejecutar('ffprobe', { rutaVideo: 'video.mp4', shell: true }, contexto), /shell/);
  await assert.rejects(registro.ejecutar('ffprobe', { rutaVideo: '-version' }, contexto), /rutaVideo/);
  assert.throws(() => registro.autorizar('shell.exec', contexto), /desconocida/);
});


test('el despacho valida la salida del adaptador antes de devolverla', async () => {
  const ejecutor = validarFirma(z.strictObject({}), z.strictObject({ fps: z.number().positive() }), async () => ({ fps: -1 }));
  const registro = new RegistroDeHerramientas(new Map([['ffprobe', ejecutor]]));
  await assert.rejects(registro.ejecutar('ffprobe', {},
    { rol: 'reference_analyst', modo: 'comercial', allowedTools: ['ffprobe'] }), /fps/);
});

test('las herramientas compartidas del editor de voz solo se activan para talking-head', () => {
  const registro = new RegistroDeHerramientas();
  const contexto = { rol: 'talking_head_editor', modo: 'comercial', tipoDeMaterial: 'producto' } as const;
  assert.deepEqual(registro.paraRol(contexto), []);
  assert.throws(() => registro.autorizar('ffmpeg.trim', contexto), /tipo de material/);
  assert.ok(registro.paraRol({ ...contexto, tipoDeMaterial: 'talking-head' }).includes('ffmpeg.trim'));
});

test('el esquema exige versiones exactas y la separación de generación', () => {
  const registro = new RegistroDeHerramientas();
  assert.throws(() => CatalogoDeHerramientas.parse([{ ...registro.obtener('ffprobe'), version: '^9.0.2' }]), /versión.*fijada/i);
  assert.throws(() => CatalogoDeHerramientas.parse([
    { ...registro.obtener('nano.generar'), rolesPermitidos: ['productor', 'image_operator'] },
  ]), /solo se autoriza al Productor por HTTP/);
});
