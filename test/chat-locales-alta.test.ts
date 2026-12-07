/**
 * SOCI-54: el local dado de alta desde el chat tiene que aparecer en el selector de «Nuevo reel»
 * (`/api/chat/locales`), también con el estudio en modo simulado, donde el alta escribe en datos-simulado/.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { RAIZ, type Config } from '../src/config.js';
import { crearEstudio } from '../src/web/estudio.js';
import { crearServicioChat } from '../src/web/chat.js';

const configDe = (carpeta: string): Config =>
  ({
    geminiModelo: 'x', geminiFacturacion: false, geminiTopeUsd: 1, geminiModeloImagen: 'gemini-3-pro-image',
    hfModelo: 'marketing-studio/image', hfResolucion: '2k', limiteImagenesDia: 40,
    carpetaDatos: join(carpeta, 'datos'), carpetaDatosSimulado: join(carpeta, 'datos-simulado'),
    carpetaBiblioteca: join(carpeta, 'biblioteca'), zonaHoraria: 'Europe/Madrid',
  }) as Config;

describe('alta de un local → selector del chat', () => {
  for (const simulado of [true, false]) {
    it(`el local recién dado de alta aparece en /api/chat/locales (${simulado ? 'simulado' : 'real'})`, async () => {
      const carpeta = await mkdtemp(join(tmpdir(), 'soci54-'));
      const nombre = `Alta Selector ${simulado ? 'S' : 'R'}${Date.now()}`;
      const slug = nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      try {
        const config = configDe(carpeta);
        const estudio = crearEstudio(config, { simuladoAlArrancar: simulado, carpetaPlantillas: join(RAIZ, 'plantillas') });
        const { chat, herramientas } = await crearServicioChat(config, estudio, () => {});
        assert.deepEqual((await chat.locales()).map((l) => l.slug), []);
        await herramientas!.ejecutar('nuevo-local', {} as never, { nombre, ciudad: 'Puerto Niebla', descripcion: 'Cafetería ficticia', colores: '#112233, #aabbcc' } as never);
        assert.deepEqual((await chat.locales()).map((l) => l.slug), [slug]);
      } finally {
        await rm(join(RAIZ, 'marcas', slug), { recursive: true, force: true });
        await rm(carpeta, { recursive: true, force: true });
      }
    });
  }
});
