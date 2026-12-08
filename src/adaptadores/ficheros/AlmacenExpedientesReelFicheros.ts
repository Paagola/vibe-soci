import { appendFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { redondearUsd, reservasAbiertasDeModelo, reservasDeLaBitacora } from '../../aplicacion/reel/presupuestoDeModelos.js';
import type { LlamadaDeModeloRegistrada } from '../../dominio/reel/entrega.js';
import { ExpedienteDeReel, ReelId } from '../../dominio/reel/expediente.js';
import { ExpedienteOcupado, type AlmacenExpedientesReel, type SesionDeExpedienteReel } from '../../puertos/AlmacenExpedientesReel.js';
import { escribirJson, leerJson } from './json.js';

const Evento = z.object({ tipo: z.string(), cargoUsd: z.number().nonnegative().optional() });
const LlamadaModelo = z.object({
  tipo: z.literal('llamada_modelo'), agente: z.string().min(1), taskId: z.string().min(1).optional(), modelo: z.string().min(1),
  cargoUsd: z.number().nonnegative(),
});

const ejecutar = promisify(execFile);
const TOLERANCIA_DE_INICIO_S = 3;
/** Hora de arranque de este proceso (segundos): junto al pid, distingue al dueño de un cerrojo de otro proceso que reutiliza el pid. */
const INICIO_DE_ESTE_PROCESO_S = Math.round(Date.now() / 1000 - process.uptime());

/** Contenido del cerrojo de escritura de un expediente: quién lo tiene y desde cuándo corre ese proceso. */
export const contenidoDelCerrojo = () => JSON.stringify({ pid: process.pid, inicio: INICIO_DE_ESTE_PROCESO_S });

type EstadoDelCerrojo = { estado: 'vivo' | 'huerfano' } | { estado: 'incierto'; motivo: string };

/** Arranque (segundos) del proceso `pid` según `ps`; `undefined` si no se puede leer. */
async function inicioDelProceso(pid: number): Promise<number | undefined> {
  try {
    const { stdout } = await ejecutar('ps', ['-o', 'lstart=', '-p', String(pid)], { env: { ...process.env, LC_ALL: 'C' } });
    const ms = Date.parse(stdout.trim());
    return Number.isNaN(ms) ? undefined : Math.round(ms / 1000);
  } catch { return undefined; }
}

/**
 * ¿El cerrojo es de un proceso muerto? Huérfano solo con certeza: el pid ya no existe, o existe pero arrancó en otro momento
 * que el anotado (el pid se reutilizó). Sin poder decidir (contenido ilegible o a medio escribir, formato antiguo con un pid
 * vivo, `ps` sin respuesta) es «incierto» y sigue bloqueando.
 */
export async function estadoDelCerrojo(contenido: string): Promise<EstadoDelCerrojo> {
  const texto = contenido.trim();
  let pid: number | undefined;
  let inicio: number | undefined;
  if (/^\d+$/.test(texto)) pid = Number(texto);
  else {
    try {
      const datos = JSON.parse(texto) as { pid?: unknown; inicio?: unknown };
      if (Number.isInteger(datos.pid) && Number.isFinite(datos.inicio)) { pid = datos.pid as number; inicio = datos.inicio as number; }
    } catch { /* ilegible */ }
  }
  if (pid === undefined || pid <= 0) return { estado: 'incierto', motivo: texto ? 'su contenido no es un pid' : 'está vacío (puede estar escribiéndose)' };
  try {
    process.kill(pid, 0);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return { estado: 'huerfano' };
    return { estado: 'vivo' }; // EPERM: existe y es de otro usuario
  }
  if (inicio === undefined) return { estado: 'incierto', motivo: `el proceso ${pid} sigue vivo y el cerrojo es del formato antiguo, sin hora de arranque para descartar que el pid se reutilizara` };
  if (pid === process.pid) return Math.abs(inicio - INICIO_DE_ESTE_PROCESO_S) <= TOLERANCIA_DE_INICIO_S ? { estado: 'vivo' } : { estado: 'huerfano' };
  const real = await inicioDelProceso(pid);
  if (real === undefined) return { estado: 'incierto', motivo: `el proceso ${pid} sigue vivo y no se pudo leer su hora de arranque` };
  return Math.abs(real - inicio) <= TOLERANCIA_DE_INICIO_S ? { estado: 'vivo' } : { estado: 'huerfano' };
}

export class AlmacenExpedientesReelFicheros implements AlmacenExpedientesReel {
  constructor(private readonly carpetaDatos = 'datos') {}

  private carpeta(reelId: string): string {
    return resolve(this.carpetaDatos, 'reels', ReelId.parse(reelId));
  }

  async leer(reelId: string): Promise<ExpedienteDeReel> {
    const expediente = await leerJson(join(this.carpeta(reelId), 'expediente.json'), ExpedienteDeReel);
    if (expediente.reelId !== reelId) throw new Error('El expediente pertenece a otro reel.');
    return expediente;
  }

  async eventosDePlanificacion(reelId: string): Promise<unknown[]> {
    return (await lineasDeLaBitacora(join(this.carpeta(reelId), 'bitacora.jsonl'))).map(linea => JSON.parse(linea) as unknown);
  }

  async guardar(entrada: z.input<typeof ExpedienteDeReel>): Promise<void> {
    const expediente = ExpedienteDeReel.parse(entrada);
    await this.conExpediente(expediente.reelId, sesion => sesion.guardar(expediente));
  }

  async conExpediente<T>(reelId: string, ejecutar: (sesion: SesionDeExpedienteReel) => Promise<T>): Promise<T> {
    const carpeta = this.carpeta(reelId);
    const rutaBloqueo = join(carpeta, '.orquestacion.lock');
    const bitacora = join(carpeta, 'bitacora.jsonl');
    await mkdir(carpeta, { recursive: true });
    const tomar = () => open(rutaBloqueo, 'wx');
    const bloqueo = await tomar().catch(async (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
      // Un cerrojo de un proceso muerto (caída real) se retira solo; uno de un proceso vivo sigue bloqueando.
      const contenido = await readFile(rutaBloqueo, 'utf8').catch(() => undefined);
      if (contenido === undefined) return tomar().catch(() => { throw new ExpedienteOcupado(reelId); });
      const estado = await estadoDelCerrojo(contenido);
      if (estado.estado === 'vivo') throw new ExpedienteOcupado(reelId);
      if (estado.estado === 'incierto') {
        throw new ExpedienteOcupado(reelId, `No se puede saber si el cerrojo es de un proceso vivo: ${estado.motivo}. `
          + `Si ya no hay ningún proceso del Productor usando este reel, retira el archivo ${rutaBloqueo} y reintenta.`);
      }
      // Se aparta con rename (atómico): si otro proceso lo retiró antes, ya no está; si cambió entre medias, no se toca.
      const apartado = `${rutaBloqueo}.huerfano-${randomUUID()}`;
      await rename(rutaBloqueo, apartado).catch(() => undefined);
      const apartadoLeido = await readFile(apartado, 'utf8').catch(() => undefined);
      if (apartadoLeido !== undefined && apartadoLeido !== contenido) {
        // Era otro cerrojo (un proceso nuevo lo tomó entre la lectura y el rename): se devuelve y se espera.
        await rename(apartado, rutaBloqueo).catch(() => undefined);
        throw new ExpedienteOcupado(reelId);
      }
      await unlink(apartado).catch(() => undefined);
      return tomar().catch(() => { throw new ExpedienteOcupado(reelId); });
    });
    try {
      await bloqueo.writeFile(contenidoDelCerrojo());
      return await ejecutar({
        leer: () => this.leer(reelId),
        guardar: async expediente => {
          if (expediente.reelId !== reelId) throw new Error('El expediente pertenece a otro reel.');
          await escribirJson(join(carpeta, 'expediente.json'), ExpedienteDeReel.parse(expediente));
        },
        registrar: evento => appendFileSync(bitacora, `${JSON.stringify({ ...evento, fecha: new Date().toISOString() })}\n`,
          { flush: 'reservaId' in evento && typeof evento.reservaId === 'string' }),
        gastoRegistradoUsd: () => gastoDeLaBitacora(bitacora),
        reservasDeModeloUsd: async () => redondearUsd(reservasAbiertasDeModelo(
          (await lineasDeLaBitacora(bitacora)).map(linea => JSON.parse(linea) as unknown),
        ).reduce((total, reserva) => total + reserva.estimadoUsd, 0)),
        reservasDeModelo: async () => reservasDeLaBitacora((await lineasDeLaBitacora(bitacora)).map(linea => JSON.parse(linea) as unknown)),
        llamadasDeModelo: () => llamadasDeLaBitacora(bitacora),
      });
    } finally {
      await bloqueo.close().finally(() => unlink(rutaBloqueo));
    }
  }
}

async function lineasDeLaBitacora(ruta: string): Promise<string[]> {
  const contenido = await readFile(ruta, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  return contenido.split('\n').filter(Boolean);
}

async function llamadasDeLaBitacora(ruta: string): Promise<LlamadaDeModeloRegistrada[]> {
  return (await lineasDeLaBitacora(ruta)).flatMap(linea => {
    const evento = JSON.parse(linea) as { tipo?: unknown };
    if (evento.tipo !== 'llamada_modelo') return [];
    const { agente, taskId, modelo, cargoUsd } = LlamadaModelo.parse(evento);
    return [{ agente, ...(taskId ? { taskId } : {}), modelo, usd: cargoUsd }];
  });
}

async function gastoDeLaBitacora(ruta: string): Promise<number> {
  return (await lineasDeLaBitacora(ruta)).reduce((gasto, linea) => {
    const evento = Evento.parse(JSON.parse(linea));
    if (evento.tipo !== 'llamada_modelo') return gasto;
    return gasto + z.number().nonnegative().parse(evento.cargoUsd);
  }, 0);
}
