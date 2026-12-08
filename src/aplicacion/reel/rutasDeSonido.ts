import { realpath } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { ErrorDeUsuario } from '../../dominio/errores.js';

const real = (ruta: string) => realpath(ruta).catch(() => resolve(ruta));

/**
 * Resuelve un archivo de sonido (relativo a `base` o absoluto) con realpath y exige que caiga dentro de alguna de las `raices`
 * (también con realpath), así un enlace simbólico que apunte fuera no sirve. Un archivo que no existe se rechaza.
 */
export async function rutaDeSonidoSegura(ruta: string, base: string, raices: readonly string[]): Promise<string> {
  const destino = await realpath(resolve(base, ruta)).catch(() => undefined);
  if (!destino) throw new ErrorDeUsuario('El archivo de sonido no existe.', [`mezcla: no existe el archivo de sonido ${ruta}.`]);
  for (const raiz of raices) if ((destino + sep).startsWith((await real(raiz)) + sep)) return destino;
  throw new ErrorDeUsuario('La ruta del sonido está fuera de la carpeta de datos.', [`mezcla: ${ruta} apunta fuera de la carpeta de datos.`]);
}
