/**
 * Fase 9 · interfaz · tarea 3 · El formulario «Nuevo reel»: del formulario a la `ComandaDeEntrada` (puro), la huella
 * de los inventarios completada por el servidor y la subida del vídeo de referencia a disco (sin JSON ni base64).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { RAIZ, type Config } from '../src/config.js';
import { ComandaDeEntrada } from '../src/dominio/reel/comanda.js';
import { crearEstudio } from '../src/web/estudio.js';
import { completarHuellasDeInventario } from '../src/web/rutas/reels.js';
import { crearApp } from '../src/web/servidor.js';
import { avisoDeAudio, comandaDelFormulario, idDeReel, type FormularioDeReel } from '../web/src/lib/formularioReel.js';

const REFERENCIA = 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4';

const formulario = (extra: Partial<FormularioDeReel> = {}): FormularioDeReel => ({
  local: 'hara', marca: 'Hará', privacidad: 'sintetico', nota: 'Dos cócteles de la carta.',
  referencia: { ruta: REFERENCIA, duracionS: '12,1' },
  platos: [
    { nombre: 'Old Fashioned', elementos: [{ nombre: 'vaso bajo', estado: 'con hielo en bloque', recuento: '1' }, { nombre: '', estado: '', recuento: '' }] },
    { nombre: 'Old Fashioned', elementos: [{ nombre: 'piel de naranja', estado: 'torcida', recuento: '' }] },
  ],
  rotulos: ['Old Fashioned', ' '],
  ...extra,
});

describe('formulario «Nuevo reel» → ComandaDeEntrada', () => {
  it('mapea local, referencia, platos con inventario PROPUESTO, rótulos y audio; el dominio la acepta tras la huella del servidor', () => {
    const r = comandaDelFormulario(formulario({ audio: { ruta: '/datos/subidas-reel/Pista Uno.mp3', licencia: 'Artlist', usoComercial: 'si' } }), new Date(2026, 10, 30, 9, 5, 7));
    assert.ok(r.ok, JSON.stringify(r));
    const c = r.comanda;
    assert.equal(c.reelId, 'reel-hara-20261130-090507');
    assert.deepEqual(c.referencia, { ruta: REFERENCIA, duracionS: 12.1 });
    assert.deepEqual(c.platos.map((p) => p.platoId), ['old-fashioned', 'old-fashioned-2']);
    assert.deepEqual(c.platos[0]!.inventario.elementos, [{ nombre: 'vaso bajo', estado: 'con hielo en bloque', recuento: 1, origen: 'NOTA' }]);
    assert.equal(c.platos[1]!.inventario.elementos[0]!.recuento, null);
    assert.deepEqual(c.mezcla.rotulos, [{ rotuloId: 'r1', texto: 'Old Fashioned' }]);
    assert.deepEqual(c.mezcla.audio, { pistaId: 'pista-uno', ruta: '/datos/subidas-reel/Pista Uno.mp3', licencia: 'Artlist', usoComercial: 'si' });
    assert.equal(ComandaDeEntrada.safeParse(c).success, false, 'sin huella el dominio la rechaza');
    const completa = ComandaDeEntrada.safeParse(completarHuellasDeInventario(c));
    assert.ok(completa.success, JSON.stringify(completa.error?.issues));
  });

  it('errores legibles: sin local, sin nota, duración no válida, plato sin inventario, recuento no entero, audio sin licencia', () => {
    const r = comandaDelFormulario(formulario({
      local: ' ', nota: '', referencia: { ruta: '', duracionS: 'abc' },
      platos: [{ nombre: 'X', elementos: [{ nombre: 'a', estado: 'b', recuento: '1.5' }] }, { nombre: 'Y', elementos: [] }],
      audio: { ruta: 'p.mp3', licencia: '', usoComercial: '' },
    }));
    assert.ok(!r.ok);
    assert.equal(r.errores.length, 7, r.errores.join('\n'));
    assert.match(r.errores.join('\n'), /licencia y el uso comercial/);
  });

  it('avisa del audio sin licencia o sin uso comercial «si»', () => {
    assert.match(avisoDeAudio({ ruta: 'p.mp3', licencia: '', usoComercial: '' })!, /bloquea/);
    assert.match(avisoDeAudio({ ruta: 'p.mp3', licencia: 'CC', usoComercial: 'pendiente' })!, /no monta/);
    assert.equal(avisoDeAudio({ ruta: 'p.mp3', licencia: 'CC', usoComercial: 'si' }), undefined);
    assert.equal(avisoDeAudio(undefined), undefined);
    assert.match(idDeReel('Torre de Vega', new Date(2026, 0, 2, 3, 4, 5)), /^reel-torre-de-vega-20260102-030405$/);
  });
});

describe('API web · subida y creación desde el formulario (simulado)', () => {
  let carpeta: string;
  let servidor: Server;
  let base: string;

  before(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'estudio-web-formulario-'));
    const config = {
      geminiModelo: 'x', geminiFacturacion: false, geminiTopeUsd: 1, geminiModeloImagen: 'gemini-3-pro-image',
      hfModelo: 'marketing-studio/image', hfResolucion: '2k', limiteImagenesDia: 40,
      carpetaDatos: join(carpeta, 'datos'), carpetaDatosSimulado: join(carpeta, 'datos-simulado'),
      carpetaBiblioteca: join(carpeta, 'biblioteca'), zonaHoraria: 'Europe/Madrid',
    } as Config;
    servidor = crearApp(crearEstudio(config, { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') })).listen(0, '127.0.0.1');
    await new Promise((r) => servidor.once('listening', r));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  after(async () => {
    servidor.closeAllConnections();
    await new Promise((r) => servidor.close(r));
    await rm(carpeta, { recursive: true, force: true });
  });

  const subir = (nombre: string, cuerpo: Uint8Array, cabeceras: Record<string, string> = {}) =>
    fetch(`${base}/api/reels/subidas`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Nombre-Archivo': encodeURIComponent(nombre), ...cabeceras }, body: cuerpo as unknown as BodyInit })
      .then(async (r) => ({ status: r.status, datos: (await r.json()) as Record<string, any> }));

  it('sube el MP4 de referencia a disco con su duración, y la comanda del formulario (sin huellas) crea el reel con esa referencia', async () => {
    const video = readFileSync(join(RAIZ, REFERENCIA));
    const s = await subir('mi referencia.mp4', video);
    assert.equal(s.status, 201, JSON.stringify(s.datos));
    assert.equal(s.datos.subida.clase, 'video');
    assert.equal(s.datos.subida.bytes, video.length);
    assert.ok(Math.abs(s.datos.subida.duracionS - 12.1) < 0.15, String(s.datos.subida.duracionS));
    assert.ok(s.datos.subida.ruta.startsWith(join(carpeta, 'datos-simulado', 'subidas-reel')), s.datos.subida.ruta);
    assert.deepEqual(readFileSync(s.datos.subida.ruta), video);

    const r = comandaDelFormulario(formulario({ referencia: { ruta: s.datos.subida.ruta, duracionS: String(s.datos.subida.duracionS) } }));
    assert.ok(r.ok);
    const creada = await fetch(`${base}/api/reels`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r.comanda) });
    const datos = (await creada.json()) as Record<string, any>;
    assert.equal(creada.status, 201, JSON.stringify(datos));
    const ref = await fetch(`${base}${datos.vista.medios.referencia}`);
    assert.equal(ref.status, 200);
    assert.equal((await ref.arrayBuffer()).byteLength, video.length);
  });

  it('rechaza extensiones no admitidas, un .mp4 que no es MP4, lo vacío y lo que supera el límite por Content-Length', async () => {
    assert.equal((await subir('notas.txt', Buffer.from('hola'))).status, 400);
    assert.equal((await subir('falso.mp4', Buffer.from('no soy un vídeo'))).status, 400);
    assert.equal((await subir('vacio.png', new Uint8Array())).status, 400);
    const grande = await subir('enorme.png', Buffer.alloc(11 * 1024 * 1024, 1));
    assert.equal(grande.status, 413, JSON.stringify(grande.datos));
    const foto = await subir('plato.png', Buffer.alloc(3 * 1024 * 1024, 7));
    assert.equal(foto.status, 201, 'más de 1 MB pasa: no va por el lector JSON');
    assert.equal(foto.datos.subida.bytes, 3 * 1024 * 1024);
    assert.equal(foto.datos.subida.clase, 'foto');
  });
});
