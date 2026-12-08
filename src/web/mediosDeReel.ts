/**
 * Fase 9 · interfaz · Medios de la comanda del reel para la web: qué archivos cita el expediente, sus URLs y la
 * comprobación de que una URL pedida apunta a uno de ellos.
 *
 * Solo se sirven imágenes, vídeos y audio (por extensión): nunca `expediente.json`, `bitacora.jsonl` ni otro JSON.
 * - `/api/reels/<id>/medios/<ruta relativa>`: archivos dentro de `<carpetaDatos>/reels/<id>/` que el expediente cita
 *   (fotogramas, brutos, máster, capas) o que lista su paquete de entrega vigente.
 * - `/api/reels/<id>/fuente?ruta=<ruta citada>`: los insumos de la comanda que viven fuera de esa carpeta (vídeo de
 *   referencia, fotos de los platos, fotogramas del análisis), solo si el expediente los cita y están dentro de las
 *   carpetas de insumos del estudio (`diseno/` y las carpetas de datos con sus subidas), nunca en el resto del proyecto.
 * Nunca se sirve una ruta con `..`, absoluta, no citada o que, resuelta con sus enlaces, salga de su raíz.
 */
import { realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import type { VistaDeComanda } from '../aplicacion/productor/comandaReel.js';
import { leerPaqueteDeEntrega } from '../aplicacion/reel/entregarReel.js';
import type { PaqueteDeEntrega } from '../dominio/reel/entrega.js';
import type { ExpedienteDeReel } from '../dominio/reel/expediente.js';

/** Lo que la web necesita para dibujar los medios de cada nodo; `porRuta` traduce cualquier ruta de la vista a su URL. */
export interface MediosDelReel {
  referencia?: string;
  platos: { platoId: string; nombre: string; foto?: string }[];
  /** Fotogramas de la referencia que muestreó el análisis, por tramo. */
  analisis: { tramoId: string; t: number; url: string }[];
  /** Fotogramas Nano vigentes (normalizados) de la generación. */
  fotogramas: { planoId: string; url: string; original?: string }[];
  /**
   * Brutos de vídeo descargados: el control y la tanda. `modelo` y `duracionS` son los de los parámetros reales de ese vídeo
   * (`magi-2` o `happy-wan`; un registro anterior sin modelo es Magi 2); opcionales para los expedientes antiguos.
   */
  videos: { planoId: string; clase: 'control' | 'tanda'; estado: string; url: string; modelo?: 'magi-2' | 'happy-wan'; duracionS?: number }[];
  master?: { version: number; url: string; preview?: string; corteLimpio?: string; obsoleto: boolean };
  /** Capas RGBA (rótulos y gráficos) que compuso el montaje del máster vigente. */
  capas: { ref: string; texto: string; url: string }[];
  portada?: string;
  /** Paquete de entrega vigente (no obsoleto). */
  entrega?: { version: number; manifiesto: string; archivos: { tipo: string; ruta: string; url: string }[]; /** SOCI-60 · entradas del manifiesto (todas, también las que la web no sirve). */ totalEntradas: number };
  porRuta: Record<string, string>;
}

/** Las rutas que cita un expediente (y su paquete de entrega vigente), resueltas como las abre el Productor. */
export interface CitasDelReel {
  carpeta: string;
  citadas: Set<string>;
  /** Raíces de las que puede salir un insumo citado fuera de la carpeta del reel (`diseno/`, datos y subidas). */
  raices: readonly string[];
  paquete?: { manifiesto: string; paquete: PaqueteDeEntrega };
}

const PARECE_ARCHIVO = /\.[a-z0-9]{2,5}$/i;
const MEDIO = /\.(png|jpe?g|webp|gif|mp4|mov|webm|m4a|aac|wav|mp3)$/i;

const dentro = (raiz: string, ruta: string) => {
  const r = relative(raiz, ruta);
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
};

function recogerRutas(valor: unknown, en: Set<string>): void {
  if (typeof valor === 'string') {
    if (valor.length < 1024 && PARECE_ARCHIVO.test(valor) && !/^[a-z]+:\/\//i.test(valor)) en.add(resolve(valor));
  } else if (Array.isArray(valor)) {
    for (const v of valor) recogerRutas(v, en);
  } else if (valor && typeof valor === 'object') {
    for (const v of Object.values(valor)) recogerRutas(v, en);
  }
}

export async function citasDelReel(carpetaDatos: string, exp: ExpedienteDeReel, raices: readonly string[]): Promise<CitasDelReel> {
  const carpeta = resolve(carpetaDatos, 'reels', exp.reelId);
  const citadas = new Set<string>();
  recogerRutas(exp, citadas);
  const base = { carpeta, citadas, raices: raices.map(r => resolve(r)) };
  const entrega = exp.comanda?.entrega;
  if (!entrega || entrega.obsoleto) return base;
  const manifiesto = resolve(entrega.ruta);
  const paquete = await leerPaqueteDeEntrega(manifiesto).catch(() => undefined);
  if (!paquete) return base;
  citadas.add(manifiesto);
  for (const a of paquete.archivos) citadas.add(resolve(dirname(manifiesto), a.ruta));
  return { ...base, paquete: { manifiesto, paquete } };
}

const urlDeMedio = (reelId: string, carpeta: string, abs: string) =>
  `/api/reels/${encodeURIComponent(reelId)}/medios/${relative(carpeta, abs).split(sep).map(encodeURIComponent).join('/')}`;

/** URL de una ruta citada por el expediente, o `undefined` si la web no la sirve. */
export function urlDeRuta(reelId: string, c: CitasDelReel, ruta: string | undefined): string | undefined {
  if (!ruta) return undefined;
  const abs = resolve(ruta);
  if (!c.citadas.has(abs) || !MEDIO.test(abs)) return undefined;
  if (dentro(c.carpeta, abs)) return urlDeMedio(reelId, c.carpeta, abs);
  return c.raices.some(r => dentro(r, abs)) ? `/api/reels/${encodeURIComponent(reelId)}/fuente?ruta=${encodeURIComponent(ruta)}` : undefined;
}

const AnalisisConFotogramas = z.object({
  analisis: z.object({
    tramos: z.array(z.object({ id: z.string(), fotogramas: z.array(z.object({ t: z.number(), rutaLocal: z.string() })).default([]) })).default([]),
  }),
});

/** Medios de cada nodo del lienzo a partir del expediente y de la vista del Productor. */
export function mediosDelReel(exp: ExpedienteDeReel, vista: VistaDeComanda, c: CitasDelReel): MediosDelReel {
  const url = (ruta: string | undefined) => urlDeRuta(exp.reelId, c, ruta);
  const conUrl = <T extends { url?: string }>(x: T): x is T & { url: string } => Boolean(x.url);
  const entrada = exp.comanda?.entrada;
  const gen = exp.generacion;
  const analisis = AnalisisConFotogramas.safeParse(exp.produccion?.analisis?.resultado);
  const montaje = vista.master ? exp.montajes?.find(m => resolve(m.master.ruta) === resolve(vista.master!.ruta)) : undefined;
  const paquete = c.paquete?.paquete;
  const dePaquete = (ruta: string) => c.paquete && url(resolve(dirname(c.paquete.manifiesto), ruta));

  const porRuta: Record<string, string> = {};
  const anotar = (valor: unknown): void => {
    if (typeof valor === 'string') {
      const u = PARECE_ARCHIVO.test(valor) ? url(valor) : undefined;
      if (u) porRuta[valor] = u;
    } else if (Array.isArray(valor)) valor.forEach(anotar);
    else if (valor && typeof valor === 'object') Object.values(valor).forEach(anotar);
  };
  anotar(vista);

  const referencia = url(entrada?.referencia.ruta);
  if (referencia && entrada) porRuta[entrada.referencia.ruta] = referencia;
  return {
    ...(referencia ? { referencia } : {}),
    platos: (entrada?.platos ?? []).map(p => {
      const foto = url(p.foto);
      if (foto && p.foto) porRuta[p.foto] = foto;
      return { platoId: p.platoId, nombre: p.nombre, ...(foto ? { foto } : {}) };
    }),
    analisis: analisis.success
      ? analisis.data.analisis.tramos.flatMap(t => t.fotogramas.map(f => ({ tramoId: t.id, t: f.t, url: url(f.rutaLocal) }))).filter(conUrl)
      : [],
    fotogramas: (gen?.fotogramas ?? []).map(f => {
      const original = url(f.original.ruta);
      return { planoId: f.planoId, url: url(f.normalizado.ruta), ...(original ? { original } : {}) };
    }).filter(conUrl),
    videos: (gen?.videos ?? []).map(v => ({
      planoId: v.planoId, clase: v.clase, estado: v.estado, url: url(v.bruto?.ruta),
      modelo: v.parametros.modelo ?? 'magi-2', duracionS: v.parametros.duracion,
    })).filter(conUrl),
    ...(vista.master ? (() => {
      const master = url(vista.master.ruta);
      if (!master) return {};
      const preview = url(montaje?.preview.ruta);
      const corteLimpio = url(montaje?.corteLimpio.ruta);
      return { master: { version: vista.master.version, url: master, obsoleto: Boolean(vista.master.obsoleto), ...(preview ? { preview } : {}), ...(corteLimpio ? { corteLimpio } : {}) } };
    })() : {}),
    capas: (montaje?.capas ?? []).map(capa => ({ ref: capa.ref, texto: capa.texto, url: url(capa.ruta) })).filter(conUrl),
    ...(paquete ? (() => {
      const portada = paquete.archivos.find(a => a.tipo === 'portada');
      const archivos = paquete.archivos.map(a => ({ tipo: a.tipo, ruta: a.ruta, url: dePaquete(a.ruta) })).filter(conUrl);
      const urlPortada = portada && dePaquete(portada.ruta);
      return {
        ...(urlPortada ? { portada: urlPortada } : {}),
        entrega: { version: paquete.version, manifiesto: `/api/reels/${encodeURIComponent(exp.reelId)}/entrega`, archivos, totalEntradas: paquete.archivos.length },
      };
    })() : {}),
    porRuta,
  };
}

const SEGMENTO_VALIDO = (s: string) => s !== '' && s !== '.' && s !== '..' && !/[\\/\0]/.test(s);

/** Ruta real de un medio de la carpeta del reel, o `undefined` si no se puede servir. */
export async function resolverMedio(c: CitasDelReel, segmentos: string[]): Promise<string | undefined> {
  if (!segmentos.length || !segmentos.every(SEGMENTO_VALIDO)) return undefined;
  const abs = resolve(c.carpeta, ...segmentos);
  if (!dentro(c.carpeta, abs) || !c.citadas.has(abs) || !MEDIO.test(abs)) return undefined;
  return archivoReal(abs, [c.carpeta]);
}

/** Ruta real de un insumo citado fuera de la carpeta del reel (referencia, fotos, análisis), o `undefined`. */
export async function resolverFuente(c: CitasDelReel, ruta: string): Promise<string | undefined> {
  const abs = resolve(ruta);
  if (!c.citadas.has(abs) || dentro(c.carpeta, abs) || !MEDIO.test(abs)) return undefined;
  // Un insumo de la carpeta de datos no puede ser el expediente de otro reel: las carpetas de reels nunca son fuente.
  if (c.raices.some(r => dentro(join(r, 'reels'), abs))) return undefined;
  return archivoReal(abs, c.raices);
}

/** Resuelve los enlaces y exige que el archivo siga dentro de alguna raíz (también resuelta). */
async function archivoReal(abs: string, raices: readonly string[]): Promise<string | undefined> {
  const real = await realpath(abs).catch(() => undefined);
  if (!real || !(await stat(real).then(s => s.isFile(), () => false))) return undefined;
  for (const raiz of raices) {
    const raizReal = await realpath(raiz).catch(() => undefined);
    if (raizReal && dentro(raizReal, real)) return real;
  }
  return undefined;
}
