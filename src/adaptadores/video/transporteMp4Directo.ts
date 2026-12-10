import { lookup } from 'node:dns/promises';
import { request, type RequestOptions } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { Readable } from 'node:stream';

export type RespuestaMp4 = Pick<Response, 'status' | 'body' | 'headers'>;

export interface DependenciasMp4Directo {
  resolver?: (host: string) => Promise<readonly { address: string; family: number }[]>;
  solicitar?: (opciones: RequestOptions) => Promise<RespuestaMp4>;
}

// Excluye las redes no públicas, los bloques de documentación y los protocolos de transición.
const noPublicas = new BlockList();
const redesV4: ReadonlyArray<readonly [string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
];
for (const [red, bits] of redesV4) noPublicas.addSubnet(red, bits, 'ipv4');
noPublicas.addSubnet('2001::', 23, 'ipv6');
noPublicas.addSubnet('2001:db8::', 32, 'ipv6');
noPublicas.addSubnet('2002::', 16, 'ipv6');
noPublicas.addSubnet('3fff::', 20, 'ipv6');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

function direccionPublica({ address, family }: { address: string; family: number }): boolean {
  if (family === 4 && isIP(address) === 4) return !noPublicas.check(address, 'ipv4');
  return family === 6 && isIP(address) === 6 && !address.includes('%')
    && globalV6.check(address, 'ipv6') && !noPublicas.check(address, 'ipv6');
}

const resolver = (host: string) => lookup(host, { all: true });

async function conLimite<T>(signal: AbortSignal, ejecutar: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  let cancelar!: () => void;
  const cancelacion = new Promise<never>((_resolver, rechazar) => {
    cancelar = () => rechazar(signal.reason);
    signal.addEventListener('abort', cancelar, { once: true });
  });
  try {
    return await Promise.race([ejecutar(), cancelacion]);
  } finally {
    signal.removeEventListener('abort', cancelar);
  }
}

function solicitarHttps(opciones: RequestOptions): Promise<RespuestaMp4> {
  return new Promise((resolve, reject) => {
    const peticion = request(opciones, respuesta => {
      const headers = new Headers();
      if (respuesta.headers['content-length'] !== undefined) headers.set('content-length', respuesta.headers['content-length']);
      const body = Readable.toWeb(respuesta) as ReadableStream<Uint8Array<ArrayBuffer>>;
      resolve({ status: respuesta.statusCode ?? 0, headers, body });
    });
    peticion.once('error', reject);
    peticion.end();
  });
}

export async function pedirMp4Directo(
  url: URL, origenes: readonly string[], signal: AbortSignal, deps: DependenciasMp4Directo,
): Promise<RespuestaMp4> {
  if (url.protocol !== 'https:' || url.username || url.password || !origenes.includes(url.origin)) {
    throw new Error('Origen HTTPS fuera del piloto.');
  }
  const direcciones = await conLimite(signal, () => (deps.resolver ?? resolver)(url.hostname));
  const direccion = direcciones[0];
  if (!direccion || !direcciones.every(direccionPublica)) throw new Error('Destino HTTPS no público.');
  signal.throwIfAborted();
  // La conexión usa la IP comprobada. El nombre original se valida en TLS y se envía en Host.
  return (deps.solicitar ?? solicitarHttps)({
    method: 'GET', hostname: direccion.address, family: direccion.family, port: url.port || 443,
    servername: url.hostname, path: url.pathname + url.search,
    headers: { Host: url.host, Accept: 'video/mp4, application/octet-stream' },
    agent: false, rejectUnauthorized: true, signal,
  });
}
