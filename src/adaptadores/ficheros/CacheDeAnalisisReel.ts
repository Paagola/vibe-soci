import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readFile, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { ZodType } from 'zod';
import { escribirJsonAtomico } from './escribirJsonAtomico.js';
import { EntradaAnalizadorTemporal } from '../../puertos/AnalizadorTemporal.js';
import { RotuloDeReferencia } from '../../puertos/MetrologiaDeReferencia.js';
import { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import type { AnalistaDeReferencias, ContextoAnalista, ResultadoDelAnalista } from '../../aplicacion/reel/analistaDeReferencias.js';
import { VERSION_LECTURA_NATIVA } from '../../aplicacion/reel/visionNativaReferencia.js';
import { FalloDeModelo, GeneracionNoAutorizada } from '../../puertos/ProveedorDeModelos.js';

type Analista = Pick<AnalistaDeReferencias, 'analizar'>;
type Entrada = Parameters<Analista['analizar']>[0];

async function leer<T>(ruta: string): Promise<T | undefined> {
  const bruto = await readFile(ruta, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  return bruto === undefined ? undefined : JSON.parse(bruto) as T;
}

class LecturaYaEnviada extends GeneracionNoAutorizada {
  constructor() {
    super('Ya se envió esta parte del análisis y su respuesta no quedó disponible. Se conserva el registro del intento para evitar otro envío.');
  }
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
    const previa = this.enCurso.get(clave);
    const trabajo = previa ?? this.recuperar(carpeta, entrada, contexto);
    if (!previa) this.enCurso.set(clave, trabajo);
    try {
      const resultado = await trabajo;
      return {
        ...resultado,
        analisis: AnalisisDeReferencia.parse({ ...resultado.analisis,
          fuente: { ...resultado.analisis.fuente, url: entrada.url, rutaLocal: rutaVideo, sha256 } }),
      };
    } finally {
      if (!previa) this.enCurso.delete(clave);
    }
  }

  private async recuperar(carpeta: string, entrada: Entrada, contexto: ContextoAnalista) {
    await mkdir(carpeta, { recursive: true, mode: 0o700 });
    const fichero = join(carpeta, 'resultado.json');
    const guardado = await leer<ResultadoDelAnalista>(fichero);
    if (guardado) return { ...guardado, analisis: AnalisisDeReferencia.parse(guardado.analisis) };
    const continuacion = async <T>(id: string, esquema: ZodType<T>, generar: (alEnviar: () => Promise<void>) => Promise<T>) => {
      const nombre = id.replace(':', '-');
      const ruta = join(carpeta, `${nombre}.json`);
      const marca = join(carpeta, `${nombre}.enviado`);
      const estado = await leer<{ salida: unknown }>(ruta);
      if (estado) return esquema.parse(estado.salida);
      if (await stat(marca).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      })) throw new LecturaYaEnviada();
      let envioMarcado = false;
      try {
        const salida = await generar(async () => {
          const fichero = await open(marca, 'wx', 0o600).catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'EEXIST') throw new LecturaYaEnviada();
            throw error;
          });
          envioMarcado = true;
          try { await fichero.writeFile('true\n'); } finally { await fichero.close(); }
        });
        await escribirJsonAtomico(ruta, { salida });
        return salida;
      } catch (error) {
        if (envioMarcado && error instanceof FalloDeModelo && error.detalles?.rechazadoSinGenerar) await unlink(marca);
        throw error;
      }
    };
    const resultado = await this.analista.analizar({ ...entrada, directorioSalida: carpeta }, { ...contexto, continuacion });
    await escribirJsonAtomico(fichero, resultado);
    return resultado;
  }
}

function entradaAnalizador({ rotulos: _rotulos, ...entrada }: Entrada) {
  return entrada;
}
