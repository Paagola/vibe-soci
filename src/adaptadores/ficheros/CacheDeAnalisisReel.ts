import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readdir, readFile, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { ZodType } from 'zod';
import { escribirJsonAtomico } from './escribirJsonAtomico.js';
import { EntradaAnalizadorTemporal } from '../../puertos/AnalizadorTemporal.js';
import { RotuloDeReferencia } from '../../puertos/MetrologiaDeReferencia.js';
import { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import {
  RespuestaDeReferenciaPendiente, type AnalistaDeReferencias, type ContextoAnalista, type MarcarEnvioDeReferencia,
  type ResultadoDelAnalista,
} from '../../aplicacion/reel/analistaDeReferencias.js';
import { VERSION_LECTURA_NATIVA } from '../../aplicacion/reel/visionNativaReferencia.js';
import { FalloDeModelo } from '../../puertos/ProveedorDeModelos.js';

type Analista = Pick<AnalistaDeReferencias, 'analizar'>;
type Entrada = Parameters<Analista['analizar']>[0];

async function leer<T>(ruta: string): Promise<T | undefined> {
  const bruto = await readFile(ruta, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  return bruto === undefined ? undefined : JSON.parse(bruto) as T;
}

async function existe(ruta: string) {
  return stat(ruta).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return false;
  });
}

export class CacheDeAnalisisReel implements Analista {
  private readonly enCurso = new Map<string, Promise<ResultadoDelAnalista>>();

  constructor(private readonly carpeta: string, private readonly analista: Analista) {}

  async analizar(entrada: Entrada, contexto: ContextoAnalista): Promise<ResultadoDelAnalista> {
    const { rutaVideo, bandas } = EntradaAnalizadorTemporal.parse(entradaAnalizador(entrada));
    if (!rutaVideo) throw new Error('La caché requiere una copia local adquirida de la referencia.');
    const rotulos = (entrada.rotulos ?? []).map(rotulo => RotuloDeReferencia.parse(rotulo));
    const hash = createHash('sha256');
    for await (const fragmento of createReadStream(rutaVideo)) hash.update(fragmento);
    const sha256 = hash.digest('hex');
    const clave = createHash('sha256').update(JSON.stringify([VERSION_LECTURA_NATIVA, sha256, contexto.privacidad,
      bandas, rotulos, contexto.maxOutputTokensPorEncargo])).digest('hex');
    const carpeta = join(this.carpeta, clave);
    // Cada comanda toma su propia decisión de gasto, aun si llegó mientras otra llenaba la caché.
    while (this.enCurso.has(clave)) await this.enCurso.get(clave)!.catch(() => undefined);
    const trabajo = this.recuperar(carpeta, entrada, contexto);
    this.enCurso.set(clave, trabajo);
    try {
      const resultado = await trabajo;
      return {
        ...resultado,
        analisis: AnalisisDeReferencia.parse({ ...resultado.analisis,
          fuente: { ...resultado.analisis.fuente, url: entrada.url, rutaLocal: rutaVideo, sha256 } }),
      };
    } finally {
      this.enCurso.delete(clave);
    }
  }

  /**
   * Retira las marcas `.enviado` de la reserva `reservaId` (de ese reel) que una persona resolvió, para permitir un nuevo envío.
   * La marca guarda `{ reelId, reservaId }`; solo se borra la que coincide con ambos.
   */
  async liberarEnvio(reelId: string, reservaId: string): Promise<boolean> {
    let retirada = false;
    const claves = await readdir(this.carpeta).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [] as string[];
      throw error;
    });
    for (const clave of claves) {
      const dentro = await readdir(join(this.carpeta, clave)).catch(() => [] as string[]);
      for (const nombre of dentro.filter(n => n.endsWith('.enviado'))) {
        const ruta = join(this.carpeta, clave, nombre);
        const marca = await leer<{ reelId?: string; reservaId?: string }>(ruta).catch(() => undefined);
        if (marca?.reelId === reelId && marca.reservaId === reservaId) {
          await unlink(ruta);
          retirada = true;
        }
      }
    }
    return retirada;
  }

  private async recuperar(carpeta: string, entrada: Entrada, contexto: ContextoAnalista) {
    await mkdir(carpeta, { recursive: true, mode: 0o700 });
    const fichero = join(carpeta, 'resultado.json');
    const detalleMarcado = await existe(join(carpeta, 'referencia-detalle.enviado'));
    const detalleArchivado = await existe(join(carpeta, 'referencia-detalle.json'));
    if (detalleMarcado && !detalleArchivado) {
      // Un cambio de tope después de la caída tampoco puede saltarse un envío pendiente.
      throw new RespuestaDeReferenciaPendiente();
    }
    const guardado = await leer<ResultadoDelAnalista>(fichero);
    // Los agregados anteriores no distinguían las dudas que nunca llegaron a consultarse.
    if (guardado && !guardado.detalleOmitido && (guardado.detalleOmitido === false
      || !guardado.analisis.lecturaTemporal?.dudas.length || detalleArchivado
      || guardado.cotejo.estado === 'contradicciones')) {
      return { ...guardado, analisis: AnalisisDeReferencia.parse(guardado.analisis) };
    }
    const continuacion = async <T>(id: string, esquema: ZodType<T>, generar: (alEnviar: MarcarEnvioDeReferencia) => Promise<T>) => {
      const nombre = id.replace(':', '-');
      const ruta = join(carpeta, `${nombre}.json`);
      const marca = join(carpeta, `${nombre}.enviado`);
      const estado = await leer<{ salida: unknown }>(ruta);
      if (estado) return esquema.parse(estado.salida);
      if (await existe(marca)) {
        const archivado = await leer<{ salida: unknown }>(ruta);
        if (archivado) return esquema.parse(archivado.salida);
        throw new RespuestaDeReferenciaPendiente();
      }
      let envioMarcado = false;
      try {
        const salida = await generar(async reservaId => {
          const fichero = await open(marca, 'wx', 0o600).catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'EEXIST') throw new RespuestaDeReferenciaPendiente();
            throw error;
          });
          envioMarcado = true;
          try { await fichero.writeFile(JSON.stringify({ reelId: contexto.reelId, reservaId }) + '\n'); }
          finally { await fichero.close(); }
        });
        await escribirJsonAtomico(ruta, { salida });
        return salida;
      } catch (error) {
        if (envioMarcado && error instanceof FalloDeModelo) {
          if (error.detalles?.rechazadoSinGenerar) await unlink(marca);
          else if (id === 'referencia:detalle') throw new RespuestaDeReferenciaPendiente(error);
        }
        throw error;
      }
    };
    const resultado = await this.analista.analizar({ ...entrada, directorioSalida: carpeta }, { ...contexto, continuacion });
    if (!resultado.detalleOmitido) await escribirJsonAtomico(fichero, resultado);
    return resultado;
  }
}

function entradaAnalizador({ rotulos: _rotulos, ...entrada }: Entrada) {
  return entrada;
}
