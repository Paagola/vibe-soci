/**
 * Doble determinista de Magi 2 (puerto GeneradorVideo) para el modo simulado del reel (CLI `--simular`, servidor
 * simulado) y las pruebas. No gasta ni sale a la red: cotiza con la tarifa real, guarda los trabajos en memoria
 * por su clave de idempotencia y devuelve como bruto unos bytes deterministas por trabajo. La verificación del
 * bruto se simula con `analizadorBrutoSimulado` (no hace falta un MP4 de verdad para el Productor de generación).
 */
import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { TARIFA_MAGI_USD_POR_SEGUNDO } from '../../higgsfield/GeneradorVideoMagi.js';
import type { AnalizadorBruto } from '../../../aplicacion/reel/envioMagi.js';
import { PeticionVideo, type EstadoVideo, type GeneradorVideo, type TrabajoVideo } from '../../../puertos/GeneradorVideo.js';

export interface OpcionesMagiSimulado {
  cuentaId?: string;
  /** Pierde la respuesta del envío n-ésimo (true = el primero): el trabajo existe y cobra, pero no se contesta. */
  perderEnvio?: boolean | number;
  /** Pierde la respuesta de la consulta n-ésima (true = la primera). */
  perderConsulta?: boolean | number;
  /** requestIds que terminan fallidos, con débito y reembolso de su cotización. */
  fallar?: string | readonly string[];
  /** Los trabajos se quedan pendientes para siempre. */
  esperar?: boolean;
  /** Se ejecuta antes de cada consulta (p. ej. para comprobar que el ID ya está persistido). */
  alConsultar?: (trabajo: TrabajoVideo) => Promise<void> | void;
  /** Bytes del bruto descargado (modo simulado del servidor: un MP4 de demostración); por defecto, bytes deterministas. */
  bruto?: (peticion: PeticionVideo) => Promise<Buffer>;
  /** Conserva el trabajo simulado entre arranques del servidor, solo en datos del modo simulado. */
  carpetaTrabajos?: string;
  tarifa?: (peticion: PeticionVideo) => number;
  alEnviar?: (envio: { clave: string; peticion: PeticionVideo; requestId: string }) => void | Promise<void>;
}

export interface LlamadasMagiSimulado { estimar: number; enviar: number; recuperar: number; consultar: number; descargar: number }

const enesima = (opcion: boolean | number | undefined): number | undefined => opcion === true ? 1 : opcion || undefined;
const perdida = () => new DOMException('Respuesta perdida (simulada)', 'TimeoutError');

/** La misma cuenta que GeneradorVideoMagi.estimar: tarifa real por segundo pedido. */
const tarifaMagi = (peticion: PeticionVideo) => Number((peticion.duracion * TARIFA_MAGI_USD_POR_SEGUNDO).toFixed(4));

export const URL_BRUTO_SIMULADO = 'https://cdn.simulado.test/magi/';
const idDeClave = (clave: string) => createHash('sha256').update(clave).digest('hex');

export class GeneradorVideoMagiSimulado implements GeneradorVideo {
  readonly cuentaId: string;
  readonly llamadas: LlamadasMagiSimulado = { estimar: 0, enviar: 0, recuperar: 0, consultar: 0, descargar: 0 };
  /** Trabajos por clave de idempotencia. */
  readonly trabajos = new Map<string, TrabajoVideo>();
  /** Cada envío (cargo) en orden. */
  readonly envios: Array<{ clave: string; peticion: PeticionVideo; requestId: string }> = [];

  constructor(private readonly o: OpcionesMagiSimulado = {}) {
    this.cuentaId = o.cuentaId ?? 'higgsfield:simulado';
  }

  async estimar(peticion: PeticionVideo): Promise<number> {
    this.llamadas.estimar++;
    return (this.o.tarifa ?? tarifaMagi)(peticion);
  }

  async enviar(peticion: PeticionVideo, clave: string): Promise<TrabajoVideo> {
    this.llamadas.enviar++;
    if (this.trabajos.has(clave)) throw new Error(`Magi simulado: la clave ${clave.slice(0, 12)}… ya se envió; no se reenvía.`);
    const requestId = this.o.carpetaTrabajos ? idDeClave(clave) : String(this.trabajos.size + 1);
    const trabajo = { requestId, urlEstado: `https://api.higgsfield.ai/requests/${requestId}/status` };
    if (this.o.carpetaTrabajos) {
      await mkdir(this.o.carpetaTrabajos, { recursive: true });
      const ruta = join(this.o.carpetaTrabajos, `${requestId}.json`);
      const temporal = `${ruta}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporal, JSON.stringify({ trabajo, peticion: PeticionVideo.parse(peticion) }), { flag: 'wx' });
        await link(temporal, ruta);
      } finally {
        await rm(temporal, { force: true });
      }
    }
    this.trabajos.set(clave, trabajo);
    const envio = { clave, peticion, requestId };
    this.envios.push(envio);
    if (this.o.alEnviar) await this.o.alEnviar(envio);
    if (this.llamadas.enviar === enesima(this.o.perderEnvio)) throw perdida();
    return trabajo;
  }

  async recuperar(clave: string): Promise<TrabajoVideo | undefined> {
    this.llamadas.recuperar++;
    return this.trabajos.get(clave) ?? (await this.leerTrabajo(idDeClave(clave)))?.trabajo;
  }

  private async leerTrabajo(requestId: string): Promise<{ trabajo: TrabajoVideo; peticion: PeticionVideo } | undefined> {
    if (!this.o.carpetaTrabajos || !/^[a-f0-9]{64}$/.test(requestId)) return;
    const texto = await readFile(join(this.o.carpetaTrabajos, `${requestId}.json`), 'utf8').catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return undefined;
      throw e;
    });
    if (texto === undefined) return;
    const { peticion, trabajo } = JSON.parse(texto);
    if (trabajo?.requestId !== requestId || typeof trabajo.urlEstado !== 'string') throw new Error('Trabajo simulado inválido.');
    return { trabajo, peticion: PeticionVideo.parse(peticion) };
  }

  async consultar(trabajo: TrabajoVideo): Promise<EstadoVideo> {
    this.llamadas.consultar++;
    await this.o.alConsultar?.(trabajo);
    if (this.llamadas.consultar === enesima(this.o.perderConsulta)) throw perdida();
    if (this.o.esperar) return { estado: 'pendiente' };
    const envio = this.envios.find(e => e.requestId === trabajo.requestId) ?? await this.leerTrabajo(trabajo.requestId);
    if (!envio) throw new Error(`Magi simulado: trabajo desconocido ${trabajo.requestId}.`);
    const debitadoUsd = (this.o.tarifa ?? tarifaMagi)(envio.peticion);
    const fallidos = typeof this.o.fallar === 'string' ? [this.o.fallar] : this.o.fallar ?? [];
    if (fallidos.includes(trabajo.requestId)) {
      return { estado: 'fallido', motivo: 'Fallo remoto (simulado)', debitadoUsd, reembolsadoUsd: debitadoUsd };
    }
    return { estado: 'completado', urlVideo: `${URL_BRUTO_SIMULADO}${trabajo.requestId}.mp4`, debitadoUsd };
  }

  /** Bytes deterministas por URL: el SHA-256 del bruto distingue cada trabajo (o el MP4 de demostración, si se pide). */
  async descargar(urlVideo: string): Promise<Buffer> {
    this.llamadas.descargar++;
    if (this.o.bruto) {
      const requestId = urlVideo.startsWith(URL_BRUTO_SIMULADO) && urlVideo.endsWith('.mp4')
        ? urlVideo.slice(URL_BRUTO_SIMULADO.length, -4) : '';
      const envio = this.envios.find(e => e.requestId === requestId) ?? await this.leerTrabajo(requestId);
      if (envio) return this.o.bruto(envio.peticion);
    }
    return Buffer.from(`bruto Magi simulado ${urlVideo}`);
  }
}

/**
 * Análisis simulado de un bruto Magi: escribe tres muestras PNG deterministas (inicio, contacto, salida) en la
 * carpeta de fotogramas del bruto y devuelve la dirección indicada (aprobada por defecto).
 */
export function analizadorBrutoSimulado(o: { aprobada?: boolean; motivo?: string } = {}): AnalizadorBruto {
  return async ({ carpetaFotogramas }) => {
    await mkdir(carpetaFotogramas, { recursive: true });
    const fotogramas = { inicio: '', contacto: '', salida: '' };
    for (const [i, nombre] of (['inicio', 'contacto', 'salida'] as const).entries()) {
      fotogramas[nombre] = join(carpetaFotogramas, `${nombre}.png`);
      await sharp({ create: { width: 9, height: 16, channels: 3, background: { r: 40 * i, g: 90, b: 140 } } }).png().toFile(fotogramas[nombre]);
    }
    return { direccion: { aprobada: o.aprobada ?? true, motivo: o.motivo ?? 'dirección simulada' }, fotogramas };
  };
}
