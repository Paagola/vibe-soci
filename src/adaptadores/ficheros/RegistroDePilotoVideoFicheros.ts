import { link, mkdir, open, readFile, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { z } from 'zod';
import type { EntradaDePiloto, RegistroDePilotoVideo, ResultadoDeReserva } from '../../puertos/RegistroDePilotoVideo.js';
import { escribirAtomico } from './json.js';

const Entrada = z.object({
  clave: z.string(), estimadoUsd: z.number().nonnegative(), estado: z.enum(['reservado', 'enviado', 'completado', 'liberado']),
  urls: z.array(z.string()), referencias: z.array(z.object({ etiqueta: z.string(), sha256: z.string() })), prompt: z.string(),
  requestId: z.string().optional(), fecha: z.string(), motivo: z.string().optional(),
});
const Archivo = z.object({ entradas: z.record(z.string(), Entrada) });
const redondear = (n: number) => Number(n.toFixed(4));

export interface OpcionesDelRegistro {
  /** Una cerradura más antigua que esto se considera abandonada (el proceso murió). */
  caducidadDeCerraduraMs?: number;
  /** Tiempo máximo esperando la cerradura: pasado, falla en cerrado y no reserva nada. */
  esperaMaximaMs?: number;
  validarHistorial?: (entradas: Readonly<Record<string, EntradaDePiloto>>) => void;
}

/**
 * `<carpetaDatos>/gasto/happy-wan-piloto.json`. Las operaciones de un proceso se serializan en una cola y entre procesos
 * con una cerradura `<ruta>.lock` creada con O_EXCL (caduca si el proceso murió). Junto al registro vive `<ruta>.existe`:
 * si el registro desaparece pero la marca no, el tope no se puede comprobar y todo falla en cerrado.
 */
export class RegistroDePilotoVideoFicheros implements RegistroDePilotoVideo {
  private cola: Promise<unknown> = Promise.resolve();
  private readonly caducidadMs: number;
  private readonly esperaMs: number;
  private readonly validarHistorial?: OpcionesDelRegistro['validarHistorial'];

  constructor(
    private readonly ruta: string, private readonly ahora: () => Date = () => new Date(), opciones: OpcionesDelRegistro = {},
  ) {
    this.caducidadMs = opciones.caducidadDeCerraduraMs ?? 30_000;
    this.esperaMs = opciones.esperaMaximaMs ?? 15_000;
    this.validarHistorial = opciones.validarHistorial;
  }

  private get rutaCerradura(): string { return `${this.ruta}.lock`; }
  private get rutaMarca(): string { return `${this.ruta}.existe`; }

  private serializar<T>(tarea: () => Promise<T>): Promise<T> {
    const siguiente = this.cola.then(() => this.conCerradura(tarea), () => this.conCerradura(tarea));
    this.cola = siguiente.catch(() => undefined);
    return siguiente;
  }

  private async conCerradura<T>(tarea: () => Promise<T>): Promise<T> {
    await mkdir(dirname(this.ruta), { recursive: true });
    const limite = Date.now() + this.esperaMs;
    const testigo = `${process.pid}:${randomUUID()}`;
    for (;;) {
      try {
        const f = await open(this.rutaCerradura, 'wx');
        try { await f.writeFile(testigo); } finally { await f.close(); }
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        await this.retirarSiCaducada();
        if (Date.now() > limite) throw new Error('El registro del piloto está ocupado por otro proceso: no se reserva nada.');
        await new Promise(r => setTimeout(r, 15 + Math.floor(Math.random() * 25)));
      }
    }
    // Latido: mientras se tiene la cerradura se refresca su mtime, así un proceso vivo y lento no se la deja robar.
    const latido = setInterval(() => { const ahora = new Date(); utimes(this.rutaCerradura, ahora, ahora).catch(() => undefined); }, Math.max(5, this.caducidadMs / 3));
    latido.unref();
    try {
      return await tarea();
    } finally {
      clearInterval(latido);
      // Solo se retira la cerradura propia: si caducó y otro proceso la recreó, no se toca.
      try {
        if ((await readFile(this.rutaCerradura, 'utf8')) === testigo) await unlink(this.rutaCerradura);
      } catch { /* ya no existe */ }
    }
  }

  private async retirarSiCaducada(): Promise<void> {
    try {
      const visto = await readFile(this.rutaCerradura, 'utf8');
      const { mtimeMs } = await stat(this.rutaCerradura);
      if (Date.now() - mtimeMs <= this.caducidadMs) return;
      // El renombrado es atómico: si dos procesos la retiran a la vez, solo uno lo consigue.
      const retirada = `${this.rutaCerradura}.${randomUUID()}.caducada`;
      await rename(this.rutaCerradura, retirada);
      // Se comprueba el testigo de lo retirado: si no es la cerradura caducada que se vio, era la nueva de otro proceso y se devuelve.
      if ((await readFile(retirada, 'utf8').catch(() => undefined)) !== visto) await link(retirada, this.rutaCerradura).catch(() => undefined);
      await unlink(retirada).catch(() => undefined);
    } catch { /* otro proceso la retiró o ya no existe */ }
  }

  private async existeMarca(): Promise<boolean> {
    try { await stat(this.rutaMarca); return true; } catch { return false; }
  }

  private async leer(): Promise<Record<string, EntradaDePiloto>> {
    let texto: string;
    try {
      texto = await readFile(this.ruta, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        // Un registro que existió y ya no está no se trata como vacío: el tope fallaría en abierto.
        this.validarHistorial?.({});
        if (await this.existeMarca()) {
          throw new Error('El registro del piloto existía y ha desaparecido: no se puede comprobar el tope. Restáuralo antes de enviar.');
        }
        return {};
      }
      throw error;
    }
    // Un registro ilegible no se trata como vacío: el tope fallaría en abierto.
    const entradas = Archivo.parse(JSON.parse(texto)).entradas;
    this.validarHistorial?.(entradas);
    return entradas;
  }

  private async escribir(entradas: Record<string, EntradaDePiloto>): Promise<void> {
    await escribirAtomico(this.ruta, `${JSON.stringify({ entradas }, null, 2)}\n`);
    await writeFile(this.rutaMarca, `${this.ahora().toISOString()}\n`);
  }

  private suma(entradas: Record<string, EntradaDePiloto>, salvo?: string): number {
    return redondear(Object.values(entradas).filter(e => e.estado !== 'liberado' && e.clave !== salvo).reduce((s, e) => s + e.estimadoUsd, 0));
  }

  reservar(entrada: Pick<EntradaDePiloto, 'clave' | 'estimadoUsd' | 'referencias' | 'prompt'>, topeUsd: number, validarNueva?: (comprometidoUsd: number) => void): Promise<ResultadoDeReserva> {
    return this.serializar(async () => {
      const entradas = await this.leer();
      const previa = entradas[entrada.clave];
      if (previa && previa.estado !== 'liberado') return { ok: true, entrada: previa, repetida: true } as const;
      const comprometido = this.suma(entradas, entrada.clave);
      validarNueva?.(comprometido);
      // Falla en cerrado: un tope no finito o negativo bloquea todo.
      if (!Number.isFinite(topeUsd) || topeUsd < 0 || redondear(comprometido + entrada.estimadoUsd) > topeUsd + 1e-9) {
        return { ok: false, comprometidoUsd: comprometido, topeUsd } as const;
      }
      const nueva: EntradaDePiloto = { ...entrada, estado: 'reservado', urls: [], fecha: this.ahora().toISOString() };
      entradas[entrada.clave] = nueva;
      await this.escribir(entradas);
      return { ok: true, entrada: nueva, repetida: false } as const;
    });
  }

  private cambiar(clave: string, cambio: (e: EntradaDePiloto) => EntradaDePiloto): Promise<void> {
    return this.serializar(async () => {
      const entradas = await this.leer();
      const actual = entradas[clave];
      if (!actual) throw new Error(`El registro del piloto no conoce la clave ${clave}.`);
      const actualizada = cambio(actual);
      if (actualizada === actual) return;
      entradas[clave] = actualizada;
      await this.escribir(entradas);
    });
  }

  guardarUrls(clave: string, urls: string[]): Promise<void> {
    return this.cambiar(clave, e => ({ ...e, urls }));
  }

  marcarEnviado(clave: string, requestId: string): Promise<void> {
    return this.cambiar(clave, e => {
      if (e.requestId && e.requestId !== requestId) throw new Error('El registro ya tiene otro identificador para este envío.');
      return e.estado === 'reservado' ? { ...e, estado: 'enviado', requestId } : e;
    });
  }

  liberar(clave: string, motivo: string): Promise<void> {
    return this.cambiar(clave, e => ({ ...e, estado: 'liberado', motivo }));
  }

  resolverTrabajo(requestId: string, resultado: 'completado' | 'liberado', motivo?: string): Promise<void> {
    return this.serializar(async () => {
      const entradas = await this.leer();
      const entrada = Object.values(entradas).find(e => e.requestId === requestId);
      if (!entrada || entrada.estado === 'liberado') return;
      entradas[entrada.clave] = { ...entrada, estado: resultado, ...(motivo ? { motivo } : {}) };
      await this.escribir(entradas);
    });
  }

  obtener(clave: string): Promise<EntradaDePiloto | undefined> {
    return this.serializar(async () => (await this.leer())[clave]);
  }

  comprometidoUsd(): Promise<number> {
    return this.serializar(async () => this.suma(await this.leer()));
  }
}
