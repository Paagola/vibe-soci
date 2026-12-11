import type { Local } from './api.js';

export interface ReferenciaDeElemento {
  id: string;
  sha256: string;
}

export interface ElementoDeBiblioteca extends ReferenciaDeElemento {
  nombre: string;
  funcion: 'PERSONAJE' | 'ENTORNO' | 'PLATO';
  vigencia: 'VIGENTE' | 'RETIRADO';
  procedencia: { tipo: 'REAL' | 'GENERADO'; sha256: string; copiadoEn: string };
}

export interface CatalogoDeElementos {
  elementos: ElementoDeBiblioteca[];
  maximoReferencias: number;
}

export class ErrorDeBiblioteca extends Error {
  constructor(readonly status: number) {
    super(`Error ${status} de la biblioteca de elementos`);
  }
}

async function pedir<T>(ruta: string, opciones: RequestInit): Promise<T> {
  const respuesta = await fetch(ruta, opciones);
  if (!respuesta.ok) throw new ErrorDeBiblioteca(respuesta.status);
  return respuesta.json();
}

function rutaDelCatalogo(local: string) {
  return `/api/locales/${encodeURIComponent(local)}/elementos`;
}

export const bibliotecaDeElementos = {
  locales: async (signal: AbortSignal) => {
    const { locales } = await pedir<{ locales: Array<Local & { soloLectura?: boolean }> }>('/api/locales', { signal, cache: 'no-store' });
    return locales.filter(({ soloLectura }) => !soloLectura);
  },

  leer: (local: string, signal: AbortSignal) =>
    pedir<CatalogoDeElementos>(rutaDelCatalogo(local), { signal, cache: 'no-store' }),

  resolver: async (local: string, referencias: ReferenciaDeElemento[], signal: AbortSignal) => {
    const { elementos } = await pedir<{ elementos: ElementoDeBiblioteca[] }>(`${rutaDelCatalogo(local)}/resolver`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ referencias }),
      signal,
    });
    return elementos;
  },
};
