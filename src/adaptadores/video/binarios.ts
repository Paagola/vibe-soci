import { execFile } from 'node:child_process';
import { access, constants } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import type { Disponibilidad } from '../../puertos/CompositorMotionGraphics.js';

const ejecutar = promisify(execFile);

/** Busca un ejecutable en las carpetas indicadas (por defecto PATH) sin abrir una shell. */
export async function buscarBinario(nombre: string, carpetas = (process.env.PATH ?? '').split(delimiter)): Promise<string | null> {
  for (const carpeta of carpetas.filter(Boolean)) {
    const ruta = join(carpeta, nombre);
    try {
      await access(ruta, constants.X_OK);
      return ruta;
    } catch { /* sigue buscando */ }
  }
  return null;
}

/** Disponibilidad de un binario: existe y responde a su opción de versión. */
export async function detectarBinario(nombre: string, carpetas?: string[], opcionVersion = '--version'): Promise<Disponibilidad & { ruta?: string }> {
  const ruta = await buscarBinario(nombre, carpetas);
  if (!ruta) return { disponible: false, motivo: `${nombre} no está instalado en esta máquina (no aparece en PATH).` };
  try {
    const { stdout, stderr } = await ejecutar(ruta, [opcionVersion], { timeout: 15_000 });
    const version = `${stdout}${stderr}`.trim().split('\n')[0]?.slice(0, 120);
    return { disponible: true, ruta, ...(version ? { version } : {}) };
  } catch (error) {
    return { disponible: false, ruta, motivo: `${nombre} no responde a ${opcionVersion}: ${(error as Error).message.slice(0, 200)}` };
  }
}
