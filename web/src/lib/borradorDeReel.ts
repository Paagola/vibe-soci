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
