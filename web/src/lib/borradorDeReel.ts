/**
 * SOCI-56 · Borrador del formulario «Nuevo reel». El formulario se desmonta al abrir otra vista (p. ej. dar de alta
 * un local desde las herramientas) y se perdía todo lo escrito y subido. Los archivos ya están en el servidor (el
 * formulario solo guarda sus rutas), así que basta con conservar el estado en memoria mientras dure la sesión de
 * la página. Puro y sin importaciones de React: lo prueba `test/web-formulario-reel.test.ts`.
 */
import type { FormularioDeReel } from './formularioReel.js';

export interface BorradorDeReel {
  f: FormularioDeReel;
  /** Nombre original de cada archivo subido, por la ruta que devolvió el servidor. */
  nombres: Record<string, string>;
}

let guardado: BorradorDeReel | undefined;

export const leerBorrador = (): BorradorDeReel | undefined => guardado;
export const guardarBorrador = (b: BorradorDeReel): void => { guardado = b; };
export const descartarBorrador = (): void => { guardado = undefined; };

/** Último tramo de una ruta, para mostrar el archivo y no el camino del servidor. */
export function nombreDeArchivo(ruta: string, nombres: Record<string, string> = {}): string {
  return nombres[ruta] ?? (ruta.split(/[\\/]/).filter(Boolean).pop() ?? ruta);
}

/**
 * SOCI-60 · El local de un borrador puede no existir ya. Con la lista de locales cargada: un local válido se deja; uno
 * que ya no existe se VACÍA (no se elige otro por la persona: con privacidad «cliente real» saldría un reel para un local
 * que nadie eligió) y se avisa; el envío exige una elección explícita. Uno vacío se rellena con el primero solo en un
 * formulario nuevo (`rellenarVacio`). Sin locales (aún sin cargar o ninguno) no se toca: el envío exige además un local
 * de la lista (`localDeLaLista`).
 */
export function conciliarLocal(
  actual: string, locales: readonly { slug: string; nombre: string }[], rellenarVacio = true,
): { local: string; marca?: string; aviso?: string } | undefined {
  const primero = locales[0];
  if (!primero || locales.some((l) => l.slug === actual)) return undefined;
  if (actual) return { local: '', aviso: `El local «${actual}» de tu borrador ya no existe. Elige otro local de la lista para crear el reel.` };
  return rellenarVacio ? { local: primero.slug, marca: primero.nombre } : undefined;
}

/** Nunca se envía un local que no esté en la lista vigente. */
export const localDeLaLista = (local: string, locales: readonly { slug: string }[]): boolean => locales.some((l) => l.slug === local);
