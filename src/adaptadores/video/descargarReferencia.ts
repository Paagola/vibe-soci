import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { constants } from 'node:fs';
import { copyFile, link, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { z } from 'zod';
import { EntradaDescargarReferencia, SalidaDescargarReferencia } from './esquemasHerramientasReel.js';
import { ejecutarFFmpeg, limpiarTemporal, prepararDestino, sondearVideo } from './procesosVideo.js';
import { elegirVarianteMp4, enlaceMp4 } from './variantesMp4.js';
import { pedirMp4Directo, type DependenciasMp4Directo, type RespuestaMp4 } from './transporteMp4Directo.js';

const ejecutar = promisify(execFile);
const MAX_VIDEO = 256 * 1024 * 1024;
const MAX_METADATA = 4 * 1024 * 1024;
const PLAZO_MP4_DIRECTO_MS = 45_000;
const AGENTE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36';

interface DependenciasDescarga {
  ejecutarYtDlp?: (argumentos: string[], directorio: string) => Promise<void>;
  fetchFn?: typeof fetch;
}

const DatosDescarga = z.object({
  duration: z.number().positive().nullish(),
  protocol: z.string().optional(), url: z.string().optional(), manifest_url: z.string().optional(),
  requested_formats: z.array(z.unknown()).nullish(), requested_downloads: z.array(z.unknown()).nullish(),
});

function usaHls(datos: z.output<typeof DatosDescarga>): boolean {
  const enlaces = [datos.url, datos.manifest_url];
  if (/m3u8|hls/i.test(datos.protocol ?? '') || enlaces.some((url) => /\.m3u8(?:$|[?#])/i.test(url ?? ''))) return true;
  return [...(datos.requested_formats ?? []), ...(datos.requested_downloads ?? [])].some((formato) => {
    const pista = DatosDescarga.safeParse(formato);
    return pista.success && usaHls(pista.data);
  });
}

async function ejecutarYtDlp(argumentos: string[], directorio: string): Promise<void> {
  await ejecutar('yt-dlp', argumentos, { cwd: directorio, timeout: 180_000, maxBuffer: 2 * 1024 * 1024 });
}

async function verificarMp4(ruta: string, duracionesDeclaradas: readonly number[], signal?: AbortSignal) {
  const tamano = (await stat(ruta)).size;
  if (tamano === 0 || tamano > MAX_VIDEO) throw new Error('El tamaño del vídeo está fuera de los límites');
  const video = await sondearVideo(ruta, signal);
  if (!video.esMp4) throw new Error('La referencia descargada no es un MP4');
  const tolerancia = Math.min(0.15, Math.max(0.1, 1 / video.metadata.fps));
  for (const declarada of duracionesDeclaradas) {
    if (Math.abs(video.metadata.duracionSegundos - declarada) > tolerancia) {
      throw new Error(`La duración del MP4 (${video.metadata.duracionSegundos} s) difiere de la declarada (${declarada} s)`);
    }
    if (video.duracionVideo < declarada - tolerancia) {
      throw new Error(`La duración de la pista de vídeo (${video.duracionVideo} s) es menor que la declarada (${declarada} s)`);
    }
  }
  const { stdout } = await ejecutarFFmpeg(video.archivo, [
    '-loglevel', 'error', '-progress', 'pipe:1', '-map', `0:${video.indiceVideo}`, '-map', '0:a:0?', '-f', 'null', '-',
  ], { antesEntrada: ['-err_detect', 'explode'], signal });
  if (!/^frame=[1-9]\d*\s*$/m.test(stdout)) throw new Error('El MP4 no contiene fotogramas decodificables');
  return video.metadata;
}

export class ReferenciaDemasiadoGrande extends Error {}

async function* cuerpoLimitado(respuesta: RespuestaMp4, maximo: number, signal?: AbortSignal) {
  const declarado = Number(respuesta.headers.get('content-length'));
  if (respuesta.status !== 200 || declarado > maximo || !respuesta.body) {
    await respuesta.body?.cancel().catch(() => undefined);
    const mensaje = `Respuesta HTTP inválida para la referencia (HTTP ${respuesta.status})`;
    if (respuesta.status === 200 && declarado > maximo) throw new ReferenciaDemasiadoGrande(mensaje);
    throw new Error(mensaje);
  }
  const lector = respuesta.body.getReader();
  const cancelar = () => { void lector.cancel().catch(() => undefined); };
  signal?.addEventListener('abort', cancelar, { once: true });
  let total = 0;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const { done, value } = await lector.read();
      signal?.throwIfAborted();
      if (done) break;
      total += value.byteLength;
      if (total > maximo) throw new ReferenciaDemasiadoGrande('La referencia excede el tamaño máximo');
      yield value;
    }
  } finally {
    signal?.removeEventListener('abort', cancelar);
    await lector.cancel().catch(() => undefined);
    lector.releaseLock();
  }
}

/** Adquisición para el chat, con destinos comprobados y sin extractores ni redirecciones. */
export async function descargarMp4Directo(
  entrada: { url: string; rutaSalida: string; origenes: readonly string[]; signal?: AbortSignal },
  deps: DependenciasMp4Directo = {},
) {
  const { url, rutaSalida } = EntradaDescargarReferencia.parse({ url: entrada.url, rutaSalida: entrada.rutaSalida });
  if (!enlaceMp4(url)) throw new Error('El enlace debe apuntar directamente a un archivo MP4.');
  const plazo = AbortSignal.timeout(PLAZO_MP4_DIRECTO_MS);
  const signal = entrada.signal ? AbortSignal.any([plazo, entrada.signal]) : plazo;
  const { destino, temporal } = await prepararDestino(rutaSalida);
  try {
    const archivo = join(temporal, 'origen.mp4');
    const respuesta = await pedirMp4Directo(new URL(url), entrada.origenes, signal, deps);
    await pipeline(cuerpoLimitado(respuesta, MAX_VIDEO, signal), createWriteStream(archivo, { flags: 'wx' }), { signal });
    const metadata = await verificarMp4(archivo, [], signal);
    const resultado = SalidaDescargarReferencia.parse({ ...metadata, rutaSalida });
    signal.throwIfAborted();
    await link(archivo, destino);
    return resultado;
  } finally {
    await limpiarTemporal(temporal);
  }
}

function pedir(url: string, fetchFn: typeof fetch) {
  return fetchFn(url, { headers: { 'User-Agent': AGENTE }, redirect: 'follow', signal: AbortSignal.timeout(45_000) });
}

async function leerVarianteMp4(url: string, fetchFn: typeof fetch) {
  const respuesta = await pedir(url, fetchFn);
  const partes: Uint8Array[] = [];
  for await (const parte of cuerpoLimitado(respuesta, MAX_METADATA)) partes.push(parte);
  return elegirVarianteMp4(Buffer.concat(partes).toString('utf8'), new URL(respuesta.url || url), url);
}

async function alternativaMp4(url: string, archivo: string, duraciones: readonly number[], fetchFn: typeof fetch) {
  const variante = enlaceMp4(url) ? undefined : await leerVarianteMp4(url, fetchFn);
  const respuesta = await pedir(variante?.url ?? url, fetchFn);
  if (variante && respuesta.url && !variante.admiteDestino(respuesta.url)) {
    await respuesta.body?.cancel();
    throw new Error('La variante MP4 redirige a un origen distinto del publicado');
  }
  await pipeline(cuerpoLimitado(respuesta, MAX_VIDEO), createWriteStream(archivo, { flags: 'wx' }));
  const declaradas = variante?.duracion === undefined ? duraciones : [...duraciones, variante.duracion];
  const metadata = await verificarMp4(archivo, declaradas);
  if ((variante?.ancho !== undefined && metadata.ancho !== variante.ancho)
      || (variante?.alto !== undefined && metadata.alto !== variante.alto)) {
    throw new Error('La resolución del MP4 difiere de la publicada en la página');
  }
  return metadata;
}

export async function descargarReferencia(entrada: z.input<typeof EntradaDescargarReferencia>, dependencias: DependenciasDescarga = {}) {
  const { url, rutaSalida, duracionDeclaradaSegundos } = EntradaDescargarReferencia.parse(entrada);
  const { destino, temporal } = await prepararDestino(rutaSalida);
  const duraciones = duracionDeclaradaSegundos === undefined ? [] : [duracionDeclaradaSegundos];
  try {
    let archivo = join(temporal, 'origen.mp4');
    let metadata: Awaited<ReturnType<typeof verificarMp4>>;
    try {
      const descargar = dependencias.ejecutarYtDlp ?? ejecutarYtDlp;
      await descargar([
        '--ignore-config', '--no-plugin-dirs', '--no-playlist', '--no-progress',
        '--abort-on-unavailable-fragments', '--max-filesize', '256M', '--write-info-json',
        '--format', 'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]', '--format-sort-force', '--format-sort', 'res',
        '--merge-output-format', 'mp4', '--remux-video', 'mp4', '--output', 'origen.%(ext)s', '--', url,
      ], temporal);
      const rutaDatos = join(temporal, 'origen.info.json');
      if ((await stat(rutaDatos)).size > MAX_METADATA) throw new Error('La metadata supera el tamaño máximo');
      const datos = DatosDescarga.parse(JSON.parse(await readFile(rutaDatos, 'utf8')));
      if (datos.duration != null) duraciones.push(datos.duration);
      if (usaHls(datos) && duraciones.length === 0) throw new Error('La descarga HLS requiere una duración declarada');
      metadata = await verificarMp4(archivo, duraciones);
    } catch (falloYtDlp) {
      archivo = join(temporal, 'alternativa.mp4');
      try {
        metadata = await alternativaMp4(url, archivo, duraciones, dependencias.fetchFn ?? fetch);
      } catch (falloAlternativa) {
        const mensaje = falloYtDlp instanceof Error ? falloYtDlp.message.split('\n')[0] : String(falloYtDlp);
        const detalle = falloAlternativa instanceof Error ? falloAlternativa.message : String(falloAlternativa);
        throw new AggregateError([falloYtDlp, falloAlternativa], `No se obtuvo un MP4 íntegro: ${mensaje}. Alternativa: ${detalle}`);
      }
    }
    const resultado = SalidaDescargarReferencia.parse({ ...metadata, rutaSalida });
    await link(archivo, destino);
    return resultado;
  } finally {
    await limpiarTemporal(temporal);
  }
}

/**
 * Adquiere una referencia que ya está en disco con las mismas garantías que la descarga: copia propia (nunca
 * sobrescribe), MP4 íntegro y decodificable, tamaño acotado y duración (contenedor y pista de vídeo) igual a la
 * declarada, que es lo que delata una referencia truncada. Sin red.
 */
export async function adquirirReferenciaLocal(entrada: { rutaOrigen: string; rutaSalida: string; duracionDeclaradaSegundos: number }) {
  const { destino, temporal } = await prepararDestino(entrada.rutaSalida);
  try {
    const archivo = join(temporal, 'origen.mp4');
    await copyFile(entrada.rutaOrigen, archivo, constants.COPYFILE_EXCL);
    const metadata = await verificarMp4(archivo, [entrada.duracionDeclaradaSegundos]);
    const resultado = SalidaDescargarReferencia.parse({ ...metadata, rutaSalida: entrada.rutaSalida });
    await link(archivo, destino);
    return resultado;
  } finally {
    await limpiarTemporal(temporal);
  }
}
