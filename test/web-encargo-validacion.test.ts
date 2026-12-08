/**
 * SOCI-58 (revisión) · La comanda con encargo se valida al crear, antes de gastar: tipografía fuera del catálogo o con ruta,
 * transición que el montaje no renderiza y ruta de sonido que sale de su carpeta dan 400 con el campo concreto.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import sharp from 'sharp';
import { RAIZ, type Config } from '../src/config.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { crearEstudio } from '../src/web/estudio.js';
import { crearApp } from '../src/web/servidor.js';

const camara = { tamano: 'Primer plano', angulo: 'Cenital', movimiento: 'Fija' };
const encargo = (extra: Record<string, unknown> = {}, planos: Record<string, unknown>[] = []) => ({
  duracionFinalS: 12,
  planos: [
    { planoId: 'a', platoId: 'coliflor', duracionS: 6, camara, ...(planos[0] ?? {}) },
    { planoId: 'b', platoId: 'coliflor', duracionS: 6, camara },
  ],
  ...extra,
});

describe('API web · validación del encargo al crear', () => {
  let carpeta: string;
  let servidor: Server;
  let base: string;
  let plato: unknown;
  const crear = async (reelId: string, enc: unknown, mezcla: Record<string, unknown> = {}) => {
    const r = await fetch(`${base}/api/reels`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reelId, privacidad: 'sintetico', local: 'umbral', marca: 'Umbral', nota: 'Coliflor ficticia.',
        referencia: { ruta: 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4', duracionS: 12.1 },
        platos: [plato], mezcla: { rotulos: [], audio: null, efectos: [], ...mezcla }, encargo: enc,
      }),
    });
    return { status: r.status, texto: await r.text() };
  };

  before(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'estudio-web-encargo-'));
    const fotos = join(carpeta, 'datos-simulado', 'fotos');
    await mkdir(fotos, { recursive: true });
    const foto = join(fotos, 'coliflor.png');
    await sharp({ create: { width: 24, height: 40, channels: 3, background: 'white' } }).png().toFile(foto);
    const elementos = [{ nombre: 'coliflor', estado: 'asada', recuento: 1, origen: 'NOTA' as const }];
    plato = { platoId: 'coliflor', nombre: 'Coliflor', foto, inventario: { estado: 'PROPUESTO', elementos, huella: huellaDelInventario(elementos) } };
    const estudio = crearEstudio({
      geminiModelo: 'x', geminiFacturacion: false, geminiTopeUsd: 1, geminiModeloImagen: 'gemini-3-pro-image', hfModelo: 'marketing-studio/image',
      hfResolucion: '2k', limiteImagenesDia: 40, carpetaDatos: join(carpeta, 'datos'), carpetaDatosSimulado: join(carpeta, 'datos-simulado'),
      carpetaBiblioteca: join(carpeta, 'biblioteca'), zonaHoraria: 'Europe/Madrid',
    } as Config, { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') });
    servidor = crearApp(estudio).listen(0, '127.0.0.1');
    await new Promise(r => servidor.once('listening', r));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  after(async () => {
    servidor.closeAllConnections();
    await new Promise(r => servidor.close(r));
    await rm(carpeta, { recursive: true, force: true });
  });

  it('una tipografía de marca del catálogo se acepta; fuera del catálogo o con ruta, 400', async () => {
    const buena = await crear('enc-ok', encargo({ tipografia: { familia: 'Bodoni Moda', archivo: 'bodoni-moda/BodoniModa[opsz,wght].ttf' } }));
    assert.equal(buena.status, 201, buena.texto);
    const fuera = await crear('enc-t1', encargo({ tipografia: { familia: 'Comic Zorro', archivo: 'zorro.ttf' } }));
    assert.equal(fuera.status, 400, fuera.texto);
    assert.match(fuera.texto, /encargo\.tipografia/);
    const ruta = await crear('enc-t2', encargo({ tipografia: { familia: 'Bodoni Moda', archivo: '../../etc/passwd' } }));
    assert.equal(ruta.status, 400, ruta.texto);
  });

  it('fundido, ruta de sonido fuera de su carpeta y acción desmesurada se rechazan con su campo', async () => {
    const fundido = await crear('enc-f', encargo({}, [{ transicionSalida: { tipo: 'fundido' } }]));
    assert.equal(fundido.status, 400, fundido.texto);
    assert.match(fundido.texto, /aún no se puede montar/);
    const sonido = await crear('enc-s', encargo({ sonido: [{ desdeS: 0, hastaS: 12, pistaId: 'p' }] }), { pistas: [{ pistaId: 'p', ruta: '../../x.wav', licencia: 'Propia', usoComercial: 'si' }] });
    assert.equal(sonido.status, 400, sonido.texto);
    const absoluta = await crear('enc-s2', encargo({ sonido: [{ desdeS: 0, hastaS: 12, pistaId: 'p' }] }), { pistas: [{ pistaId: 'p', ruta: '/etc/passwd', licencia: 'Propia', usoComercial: 'si' }] });
    assert.equal(absoluta.status, 400, absoluta.texto);
    // Enlace simbólico dentro de los datos que apunta fuera: 400, y un archivo inexistente también.
    const externa = await mkdtemp(join(tmpdir(), 'externa-web-'));
    await writeFile(join(externa, 's.wav'), 'RIFF');
    const subidas = join(carpeta, 'datos-simulado', 'subidas-reel');
    await mkdir(subidas, { recursive: true });
    await symlink(externa, join(subidas, 'enlace'));
    const pista = (ruta: string) => ({ pistas: [{ pistaId: 'p', ruta, licencia: 'Propia', usoComercial: 'si' }] });
    const tramo = { sonido: [{ desdeS: 0, hastaS: 12, pistaId: 'p' }] };
    const enlace = await crear('enc-e', encargo(tramo), pista(join(subidas, 'enlace', 's.wav')));
    assert.equal(enlace.status, 400, enlace.texto);
    assert.match(enlace.texto, /fuera de la carpeta de datos/);
    const noExiste = await crear('enc-n', encargo(tramo), pista(join(subidas, 'no-existe.wav')));
    assert.equal(noExiste.status, 400, noExiste.texto);
    assert.match(noExiste.texto, /no existe el archivo de sonido/);
    await rm(externa, { recursive: true, force: true });
    const accion = await crear('enc-a', encargo({}, [{ accion: 'x'.repeat(5000) }]));
    assert.equal(accion.status, 400, accion.texto);
  });
});
