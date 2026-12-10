import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { Activo, IdDeActivo } from '../../dominio/activos.js';
import { RevisionAutomatica } from '../../dominio/comprobacionSalida.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import type { AlmacenActivos } from '../../puertos/AlmacenActivos.js';
import type { ActivoDisponible } from '../../puertos/Compositor.js';
import { escribirJson, leerJson } from './json.js';

/** datos/locales/<slug>/activos/<id>/{activo.json, original.*, mascara.png} */
export class AlmacenActivosFicheros implements AlmacenActivos {
  constructor(private readonly carpetaLocales: string) {}

  private carpeta(localSlug: string, id: string): string {
    return join(this.carpetaLocales, localSlug, 'activos', id);
  }

  async obtener(localSlug: string, id: string): Promise<ActivoDisponible> {
    const carpeta = this.carpeta(localSlug, id);
    const activo = await leerJson(join(carpeta, 'activo.json'), Activo);
    return {
      activo,
      ruta: join(carpeta, activo.archivo),
      rutaMascara: activo.mascara ? join(carpeta, activo.mascara.archivo) : undefined,
    };
  }

  async listarIds(localSlug: string): Promise<string[]> {
    const entradas = await readdir(join(this.carpetaLocales, localSlug, 'activos'), { withFileTypes: true })
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
    return entradas.filter(entrada => entrada.isDirectory() && IdDeActivo.safeParse(entrada.name).success)
      .map(entrada => entrada.name).sort();
  }

  async obtenerElemento(localSlug: string, id: string): Promise<ActivoDisponible | undefined> {
    IdDeActivo.parse(localSlug);
    IdDeActivo.parse(id);
    const raiz = await realpath(this.carpetaLocales);
    const carpeta = join(raiz, localSlug, 'activos', id);
    const metadatos = join(carpeta, 'activo.json');
    if (!await this.esArchivoDelElemento(metadatos)) return;
    const disponible = await this.obtener(localSlug, id);
    const { activo } = disponible;
    if (activo.localSlug !== localSlug || activo.id !== id || !activo.elementoDeReel) return;
    return disponible;
  }

  async rutaDeElemento(localSlug: string, activo: Activo): Promise<string | undefined> {
    if (basename(activo.archivo) !== activo.archivo || !activo.archivo) return;
    const raiz = await realpath(this.carpetaLocales);
    const ruta = join(raiz, localSlug, 'activos', activo.id, activo.archivo);
    if (await this.esArchivoDelElemento(ruta)) return ruta;
  }

  private async esArchivoDelElemento(ruta: string): Promise<boolean> {
    try {
      return await realpath(ruta) === ruta && (await stat(ruta)).isFile();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }

  async existe(localSlug: string, id: string): Promise<boolean> {
    return stat(join(this.carpeta(localSlug, id), 'activo.json')).then(
      () => true,
      () => false,
    );
  }

  async crear(activo: Activo, archivos: Record<string, Buffer>): Promise<void> {
    const valido = Activo.parse(activo);
    const duplicado = () => new ErrorDeUsuario(`El activo ${valido.id} ya existe: un activo no se sobrescribe.`);
    if (await this.existe(valido.localSlug, valido.id)) throw duplicado();
    const carpeta = this.carpeta(valido.localSlug, valido.id);
    await mkdir(dirname(carpeta), { recursive: true });
    const temporal = await mkdtemp(`${carpeta}.tmp-`);
    try {
      for (const [nombre, bytes] of Object.entries(archivos)) await writeFile(join(temporal, nombre), bytes);
      await escribirJson(join(temporal, 'activo.json'), valido);
      await rename(temporal, carpeta).catch((err: NodeJS.ErrnoException) => {
        if (err.code === 'EEXIST' || err.code === 'ENOTEMPTY') throw duplicado();
        throw err;
      });
    } finally {
      await rm(temporal, { recursive: true, force: true });
    }
  }

  async actualizar(localSlug: string, id: string, cambios: Partial<Activo>, archivos: Record<string, Buffer> = {}): Promise<void> {
    const carpeta = this.carpeta(localSlug, id);
    const ruta = join(carpeta, 'activo.json');
    await leerJson(ruta, Activo); // que sea un activo válido
    // Se conserva el JSON tal cual (con los campos que el esquema no conoce, p. ej. notaNiveles) y solo cambia lo pedido.
    const crudo = JSON.parse(await readFile(ruta, 'utf8')) as Record<string, unknown>;
    const nuevo = { ...crudo, ...cambios };
    Activo.parse(nuevo);
    for (const [nombre, bytes] of Object.entries(archivos)) await writeFile(join(carpeta, nombre), bytes);
    await escribirJson(ruta, nuevo);
  }

  async anotarRevision(localSlug: string, id: string, revision: RevisionAutomatica): Promise<void> {
    await this.actualizar(localSlug, id, { revisionAutomatica: RevisionAutomatica.parse(revision) });
  }
}
