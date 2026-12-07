import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ZodType } from 'zod';
import { escribirJsonAtomico } from '../../adaptadores/ficheros/escribirJsonAtomico.js';

export async function continuarDireccion<T>(carpeta: string | undefined, clave: string, esquema: ZodType<T>,
  validar: (salida: T) => void, generar: () => Promise<T>): Promise<T> {
  if (!carpeta) return generar();
  const fichero = join(carpeta, `${clave}.json`);
  const bruto = await readFile(fichero, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (bruto !== undefined) {
    const salida = esquema.parse(JSON.parse(bruto));
    validar(salida);
    return salida;
  }
  const salida = await generar();
  await mkdir(carpeta, { recursive: true });
  await escribirJsonAtomico(fichero, salida);
  return salida;
}
