/**
 * SOCI-54: el local dado de alta desde el chat tiene que aparecer en el selector de «Nuevo reel»
 * (`/api/chat/locales`), también con el estudio en modo simulado, donde el alta escribe en datos-simulado/.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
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

const SIN_FUENTES = { nombre: 'nulo', buscar: async () => undefined };

describe('alta de un local → selector del chat', () => {
  for (const simulado of [true, false]) {
    it(`el local recién dado de alta aparece en /api/chat/locales (${simulado ? 'simulado' : 'real'})`, async () => {
      const carpeta = await mkdtemp(join(tmpdir(), 'soci54-'));
      const nombre = `Alta Selector ${simulado ? 'S' : 'R'}${Date.now()}`;
      const slug = nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      try {
        const config = configDe(carpeta);
        const estudio = crearEstudio(config, { simuladoAlArrancar: simulado, carpetaPlantillas: join(RAIZ, 'plantillas') });
        const { chat, herramientas } = await crearServicioChat(config, estudio, () => {}, { proveedorDeFuentes: SIN_FUENTES });
        assert.deepEqual((await chat.locales()).map((l) => l.slug), []);
        await herramientas!.ejecutar('nuevo-local', {} as never, { nombre, ciudad: 'Puerto Niebla', descripcion: 'Cafetería ficticia', colores: '#112233, #aabbcc' } as never);
        assert.deepEqual((await chat.locales()).map((l) => l.slug), [slug]);
      } finally {
        await rm(join(RAIZ, 'marcas', slug), { recursive: true, force: true });
        await rm(carpeta, { recursive: true, force: true });
      }
    });
  }

  it('mezcla un local simulado con uno real, y un marca.json inválido (real o simulado) se omite sin tumbar el selector', async () => {
    const carpeta = await mkdtemp(join(tmpdir(), 'soci54-mezcla-'));
    const sufijo = Date.now();
    const slugs = { real: `mezcla-real-${sufijo}`, sim: `mezcla-sim-${sufijo}` };
    const avisos: string[] = [];
    try {
      const config = configDe(carpeta);
      const marca = (slug: string, nombre: string) => JSON.stringify({ slug, nombre, ciudad: 'Puerto Niebla', descripcion: 'ficticio', tonos: ['cercano'], colores: [], tipografias: [] });
      const poner = async (datos: string, slug: string, texto: string) => {
        await mkdir(join(datos, 'locales', slug), { recursive: true });
        await writeFile(join(datos, 'locales', slug, 'marca.json'), texto);
      };
      await poner(config.carpetaDatos, slugs.real, marca(slugs.real, 'Local real'));
      await poner(config.carpetaDatosSimulado, slugs.sim, marca(slugs.sim, 'Local simulado'));
      await poner(config.carpetaDatos, `roto-real-${sufijo}`, '{"slug":1}');
      await poner(config.carpetaDatosSimulado, `roto-sim-${sufijo}`, '{no es json');
      for (const slug of Object.values(slugs)) {
        await mkdir(join(RAIZ, 'marcas', slug), { recursive: true });
        await writeFile(join(RAIZ, 'marcas', slug, 'tokens.json'), JSON.stringify({}));
      }
      // Los tokens reales los valida el esquema: copiamos los de un local del repositorio.
      const { readdir, copyFile } = await import('node:fs/promises');
      const modelo = (await readdir(join(RAIZ, 'marcas'))).find((n) => !Object.values(slugs).includes(n) && existsSync(join(RAIZ, 'marcas', n, 'tokens.json')));
      assert.ok(modelo, 'hay al menos un local con tokens en el repositorio');
      for (const slug of Object.values(slugs)) await copyFile(join(RAIZ, 'marcas', modelo, 'tokens.json'), join(RAIZ, 'marcas', slug, 'tokens.json'));

      const estudio = crearEstudio(config, { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') });
      const { chat } = await crearServicioChat(config, estudio, (m) => avisos.push(m), { proveedorDeFuentes: SIN_FUENTES });
      assert.deepEqual((await chat.locales()).map((l) => l.slug).sort(), [slugs.real, slugs.sim].sort());
      assert.equal(avisos.filter((a) => /se omite/.test(a)).length, 2, avisos.join('\n'));
    } finally {
      for (const slug of Object.values(slugs)) await rm(join(RAIZ, 'marcas', slug), { recursive: true, force: true });
      await rm(carpeta, { recursive: true, force: true });
    }
  });
});
