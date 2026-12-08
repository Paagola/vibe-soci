import { appendFileSync } from 'node:fs';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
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
    const bloqueo = await open(rutaBloqueo, 'wx').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST') throw new ExpedienteOcupado(reelId);
      throw error;
    });
    try {
      await bloqueo.writeFile(String(process.pid));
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
