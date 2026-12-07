import { readFile } from 'node:fs/promises';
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

/** `<carpetaDatos>/gasto/happy-wan-piloto.json`. Las operaciones de un proceso se serializan; la cola admite una generación por cuenta. */
export class RegistroDePilotoVideoFicheros implements RegistroDePilotoVideo {
  private cola: Promise<unknown> = Promise.resolve();

  constructor(private readonly ruta: string, private readonly ahora: () => Date = () => new Date()) {}

  private serializar<T>(tarea: () => Promise<T>): Promise<T> {
    const siguiente = this.cola.then(tarea, tarea);
    this.cola = siguiente.catch(() => undefined);
    return siguiente;
  }

  private async leer(): Promise<Record<string, EntradaDePiloto>> {
    let texto: string;
    try {
      texto = await readFile(this.ruta, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw error;
    }
    // Un registro ilegible no se trata como vacío: el tope fallaría en abierto.
    return Archivo.parse(JSON.parse(texto)).entradas;
  }

  private async escribir(entradas: Record<string, EntradaDePiloto>): Promise<void> {
    await escribirAtomico(this.ruta, `${JSON.stringify({ entradas }, null, 2)}\n`);
  }

  private suma(entradas: Record<string, EntradaDePiloto>, salvo?: string): number {
    return redondear(Object.values(entradas).filter(e => e.estado !== 'liberado' && e.clave !== salvo).reduce((s, e) => s + e.estimadoUsd, 0));
  }

  reservar(entrada: Pick<EntradaDePiloto, 'clave' | 'estimadoUsd' | 'referencias' | 'prompt'>, topeUsd: number): Promise<ResultadoDeReserva> {
    return this.serializar(async () => {
      const entradas = await this.leer();
      const previa = entradas[entrada.clave];
      if (previa && previa.estado !== 'liberado') return { ok: true, entrada: previa, repetida: true } as const;
      const comprometido = this.suma(entradas, entrada.clave);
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
      entradas[clave] = cambio(actual);
      await this.escribir(entradas);
    });
  }

  guardarUrls(clave: string, urls: string[]): Promise<void> {
    return this.cambiar(clave, e => ({ ...e, urls }));
  }

  marcarEnviado(clave: string, requestId: string): Promise<void> {
    return this.cambiar(clave, e => ({ ...e, estado: 'enviado', requestId }));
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

  comprometidoUsd(): Promise<number> {
    return this.serializar(async () => this.suma(await this.leer()));
  }
}
