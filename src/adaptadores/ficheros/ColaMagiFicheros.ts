import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { Sha256, Texto } from '../../dominio/reel/contratos/comun.js';
import { ReelId } from '../../dominio/reel/expediente.js';
import type { ColaMagi, TurnoMagi } from '../../puertos/ColaMagi.js';

const Propietario = z.object({ reelId: ReelId, clave: Sha256 });
type Propietario = z.infer<typeof Propietario>;

export class ColaMagiFicheros implements ColaMagi {
  private readonly carpeta: string;

  constructor(carpetaDatos = 'datos') {
    this.carpeta = resolve(carpetaDatos, 'reels', '.magi');
  }

  private ruta(turno: TurnoMagi): string {
    const cuenta = createHash('sha256').update(Texto.parse(turno.cuentaId)).digest('hex');
    return join(this.carpeta, cuenta + '.json');
  }

  private async leer(ruta: string): Promise<Propietario | undefined> {
    const contenido = await readFile(ruta, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    return contenido === undefined ? undefined : Propietario.parse(JSON.parse(contenido));
  }

  private coincide(actual: Propietario | undefined, turno: TurnoMagi): boolean {
    return actual?.reelId === turno.reelId && actual.clave === turno.clave;
  }

  async reservar(turno: TurnoMagi): Promise<boolean> {
    const ruta = this.ruta(turno);
    const provisional = ruta + '.' + randomUUID();
    await mkdir(this.carpeta, { recursive: true });
    await writeFile(provisional, JSON.stringify(Propietario.parse(turno)), { flag: 'wx' });
    try {
      // El enlace publica un propietario completo y nunca sobrescribe otro turno.
      await link(provisional, ruta);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      return this.coincide(await this.leer(ruta), turno);
    } finally {
      await unlink(provisional);
    }
  }

  async liberar(turno: TurnoMagi): Promise<void> {
    const ruta = this.ruta(turno);
    // La sesión exclusiva del expediente serializa las operaciones del mismo propietario.
    if (this.coincide(await this.leer(ruta), turno)) await unlink(ruta);
  }
}
