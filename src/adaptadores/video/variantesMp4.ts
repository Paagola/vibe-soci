import { extname } from 'node:path';
import { z } from 'zod';
import { plataformaDe } from '../../dominio/referencia.js';
import { UrlReferencia } from './esquemasHerramientasReel.js';

interface VarianteMp4 {
  url: string;
  ancho?: number;
  alto?: number;
  duracion?: number;
  admiteDestino: (url: string) => boolean;
}

export function enlaceMp4(url: string): boolean {
  return extname(new URL(url).pathname).toLowerCase() === '.mp4';
}

function esCdnPinterest(url: string): boolean {
  const enlace = new URL(url);
  return enlace.protocol === 'https:' && enlace.hostname.endsWith('.pinimg.com');
}

const PropsPinterest = z.object({ initialReduxState: z.object({ pins: z.record(z.string(), z.unknown()) }) });
const PinPinterest = z.object({ videos: z.object({ video_list: z.record(z.string(), z.unknown()) }) });
const Dimension = z.int().min(1).max(16384);
const VariantePinterest = z.object({
  url: UrlReferencia, width: Dimension, height: Dimension, duration: z.number().positive().nullish(),
});

function leerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

function variantesPinterest(html: string, pagina: URL): VarianteMp4[] {
  const id = /\/pin\/(?:[^/]*--)?(\d+)(?:\/|$)/.exec(pagina.pathname)?.[1];
  if (plataformaDe(pagina.href) !== 'PINTEREST' || !id) throw new Error('El enlace no resuelve a un pin identificable');
  const props = /<script\b[^>]*\s+id\s*=\s*["']__PWS_INITIAL_PROPS__["'][^>]*>([\s\S]*?)<\/script\s*>/i.exec(html)?.[1];
  if (!props) return [];
  const estado = PropsPinterest.safeParse(leerJson(props));
  if (!estado.success) return [];
  const pin = PinPinterest.safeParse(estado.data.initialReduxState.pins[id]);
  if (!pin.success) return [];
  return Object.values(pin.data.videos.video_list).flatMap(variante => {
    const datos = VariantePinterest.safeParse(variante);
    if (!datos.success || !esCdnPinterest(datos.data.url) || !enlaceMp4(datos.data.url)) return [];
    const { url, width, height, duration } = datos.data;
    return [{ url, ancho: width, alto: height, duracion: duration == null ? undefined : duration / 1000, admiteDestino: esCdnPinterest }];
  });
}

const DimensionPublicada = z.union([Dimension, z.string().regex(/^\d+(?:\s*px)?$/i)])
  .transform(valor => typeof valor === 'number' ? valor : Number.parseInt(valor, 10)).pipe(Dimension);
const Codificacion = z.object({
  contentUrl: z.string(), width: DimensionPublicada.optional(), height: DimensionPublicada.optional(),
});
const VideoObject = Codificacion.partial().extend({
  '@type': z.literal('VideoObject'),
  duration: z.string().optional(),
  encoding: z.union([Codificacion, z.array(Codificacion)]).optional(),
});
const Grafo = z.object({ '@graph': z.array(z.unknown()) });

function duracionIso(valor: string | undefined): number | undefined {
  const partes = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(valor ?? '');
  if (!partes) return;
  const segundos = Number(partes[1] ?? 0) * 3600 + Number(partes[2] ?? 0) * 60 + Number(partes[3] ?? 0);
  return Number.isFinite(segundos) && segundos > 0 ? segundos : undefined;
}

function objetosDeVideo(html: string, pinterest: boolean) {
  const videos: z.output<typeof VideoObject>[] = [];
  const scripts = html.matchAll(/<script\b([^>]*\s+type\s*=\s*["']application\/ld\+json["'][^>]*)>([\s\S]*?)<\/script\s*>/gi);
  for (const [, atributos, datos] of scripts) {
    if (pinterest && !/\sdata-test-id\s*=\s*["']video-snippet["']/i.test(atributos ?? '')) continue;
    const valor = leerJson(datos ?? '');
    const grafo = Grafo.safeParse(valor);
    const nodos = grafo.success ? grafo.data['@graph'] : Array.isArray(valor) ? valor : [valor];
    for (const nodo of nodos) {
      const video = VideoObject.safeParse(nodo);
      if (video.success) videos.push(video.data);
    }
  }
  return videos;
}

function variantesJsonLd(html: string, pagina: URL, pinterest: boolean): VarianteMp4[] {
  const videos = objetosDeVideo(html, pinterest);
  const principal = videos.length === 1 ? videos[0] : undefined;
  if (!principal) return [];
  const codificaciones = Array.isArray(principal.encoding) ? principal.encoding : principal.encoding ? [principal.encoding] : [];
  return [principal, ...codificaciones].flatMap(({ contentUrl, width, height }) => {
    if (!contentUrl) return [];
    const destino = URL.parse(contentUrl, pagina);
    if (!destino || !UrlReferencia.safeParse(destino.href).success || !enlaceMp4(destino.href)) return [];
    if (pinterest && !esCdnPinterest(destino.href)) return [];
    return [{
      url: destino.href, ancho: width, alto: height, duracion: duracionIso(principal.duration),
      admiteDestino: pinterest ? esCdnPinterest : url => new URL(url).origin === destino.origin,
    }];
  });
}

export function elegirVarianteMp4(html: string, pagina: URL, urlOriginal: string): VarianteMp4 {
  const pinterest = plataformaDe(urlOriginal) === 'PINTEREST' || plataformaDe(pagina.href) === 'PINTEREST';
  const delPin = pinterest ? variantesPinterest(html, pagina) : [];
  const variantes = delPin.length ? delPin : variantesJsonLd(html, pagina, pinterest);
  const area = (variante: VarianteMp4) => (variante.ancho ?? 0) * (variante.alto ?? 0);
  const mejor = variantes.sort((a, b) => area(b) - area(a))[0];
  if (!mejor) throw new Error('La página no publica una variante MP4 verificable');
  return mejor;
}
