import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { z } from 'zod';
import { ejecutarFFmpeg, sondearVideo } from '../../adaptadores/video/procesosVideo.js';
import { liberarCerrojo, tomarCerrojo } from '../../adaptadores/ficheros/cerrojoDeExpediente.js';
import { ErrorDeComanda } from '../../dominio/reel/comanda.js';
import {
  ExpedienteDeReelChat, exigirRevisionDeReelChat, revisionDePropuesta,
  type AutorizacionDeReelChat, type PropuestaDeReelChat,
} from '../../dominio/reel/reelDeChat.js';
import { huella } from '../../dominio/reel/huella.js';
import { ExpedienteOcupado } from '../../puertos/AlmacenExpedientesReel.js';
import { PeticionVideo, type GeneradorVideo } from '../../puertos/GeneradorVideo.js';
import { redondearUsd } from '../reel/presupuestoDeModelos.js';
import { identidadDeArchivo } from '../reel/prepararGeneracion.js';

export interface ReferenciaParaReelChat {
  tipo: 'adjunto' | 'enlace';
  nombre: string;
  ruta: string;
  duracionS: number;
  permisoEnlace?: ExpedienteDeReelChat['referencia']['permisoEnlace'];
}

export class ErrorDeFotogramaDeReferencia extends ErrorDeComanda {
  constructor(readonly tipoDeReferencia: ReferenciaParaReelChat['tipo']) {
    super('DATOS_NO_VALIDOS', 'No se pudo leer un fotograma del vídeo de referencia.');
  }
}

async function extraerFotogramaDeReferencia(entrada: ReferenciaParaReelChat, destino: string, signal?: AbortSignal): Promise<void> {
  const extraer = async (segundo?: number): Promise<boolean> => {
    signal?.throwIfAborted();
    try {
      await ejecutarFFmpeg(entrada.ruta, ['-map', '0:v:0', '-frames:v', '1',
        '-vf', 'scale=540:960:force_original_aspect_ratio=decrease', '-y', destino], {
        antesEntrada: segundo === undefined ? [] : ['-ss', String(segundo)],
        signal,
      });
    } catch {
      signal?.throwIfAborted();
      return false;
    }
    const archivo = await lstat(destino).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    return Boolean(archivo?.isFile() && archivo.size > 0);
  };
  // Un vídeo muy corto puede tener su único fotograma antes del desplazamiento.
  if (await extraer(Math.min(1, entrada.duracionS / 3))) return;
  await rm(destino, { force: true });
  if (!await extraer()) throw new ErrorDeFotogramaDeReferencia(entrada.tipo);
}

const IDEA = 'Abrir con el encuadre de la referencia, acercarse al motivo principal y sostenerlo en el cierre.';
const DATOS = 'expediente.json';
const FOTOGRAMA = 'fotograma.png';
const VIDEO = 'reel.mp4';

/** Un Productor de un solo plano, cableado exclusivamente a un generador recuperable del modo simulado. */
export class ProductorReelDeChat {
  private readonly tareas = new Map<string, Promise<void>>();

  constructor(
    private readonly raiz: string,
    private readonly video: GeneradorVideo & Required<Pick<GeneradorVideo, 'recuperar'>>,
  ) {}

  private carpeta(id: string): string {
    if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(id)) throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'Conversación inválida.');
    return join(this.raiz, 'conversaciones', id);
  }

  async leer(id: string): Promise<ExpedienteDeReelChat | undefined> {
    const texto = await readFile(join(this.carpeta(id), DATOS), 'utf8').catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return undefined;
      throw e;
    });
    if (texto === undefined) return;
    const reel = ExpedienteDeReelChat.parse(JSON.parse(texto));
    if (reel.conversacionId !== id) throw new Error('El expediente pertenece a otra conversación.');
    return reel;
  }

  private async guardar(e: ExpedienteDeReelChat, signal?: AbortSignal): Promise<void> {
    const ruta = join(this.carpeta(e.conversacionId), DATOS);
    const temporal = `${ruta}.${randomUUID()}.tmp`;
    try {
      signal?.throwIfAborted();
      await writeFile(temporal, JSON.stringify(ExpedienteDeReelChat.parse(e)), { flag: 'wx', signal });
      signal?.throwIfAborted();
      await rename(temporal, ruta);
    } catch (error) {
      await rm(temporal, { force: true });
      throw error;
    }
  }

  private async conCerrojo<T>(id: string, ejecutar: (carpeta: string) => Promise<T>): Promise<T> {
    const carpeta = this.carpeta(id);
    await mkdir(carpeta, { recursive: true });
    const cerrojo = await tomarCerrojo(join(carpeta, '.orquestacion.lock'), id);
    try {
      return await ejecutar(carpeta);
    } finally {
      await liberarCerrojo(cerrojo);
    }
  }

  private async exigirExpediente(id: string): Promise<ExpedienteDeReelChat> {
    const e = await this.leer(id);
    if (!e) throw new ErrorDeComanda('FUERA_DE_PASO', 'Comparte primero una referencia en esta conversación.');
    return e;
  }

  async abrir(
    id: string, traer: (carpeta: string) => Promise<ReferenciaParaReelChat>, signal?: AbortSignal,
  ): Promise<ExpedienteDeReelChat> {
    return this.conCerrojo(id, async carpeta => {
      signal?.throwIfAborted();
      if (await this.leer(id)) throw new ErrorDeComanda('FUERA_DE_PASO', 'Ya hay un reel en esta conversación.');
      const entrada = await traer(carpeta);
      const fotograma = join(carpeta, FOTOGRAMA);
      const temporal = join(carpeta, `.${randomUUID()}.png`);
      let movido = false;
      let guardado = false;
      try {
        await extraerFotogramaDeReferencia(entrada, temporal, signal);
        const base = {
          conversacionId: id, reelId: randomUUID(), referencia: {
            tipo: entrada.tipo, nombre: entrada.nombre, archivo: basename(entrada.ruta),
            sha256: (await identidadDeArchivo(entrada.ruta)).sha256,
            ...(entrada.permisoEnlace && { permisoEnlace: entrada.permisoEnlace }),
          },
          fotogramaSha256: (await identidadDeArchivo(temporal)).sha256,
        };
        const duracionS = Math.max(4, Math.min(8, Math.round(entrada.duracionS)));
        const e: ExpedienteDeReelChat = {
          ...base, estado: 'propuesta',
          propuesta: { idea: IDEA, duracionS, revision: revisionDePropuesta(base, IDEA, duracionS) },
        };
        signal?.throwIfAborted();
        await rename(temporal, fotograma);
        movido = true;
        await this.guardar(e, signal);
        guardado = true;
        return e;
      } finally {
        if (!guardado) await rm(movido ? fotograma : temporal, { force: true });
      }
    });
  }

  private peticion(e: ExpedienteDeReelChat): PeticionVideo {
    return PeticionVideo.parse({
      modo: 'image-to-video', aspecto: '9:16', resolucion: '1080p', duracion: e.propuesta.duracionS, audio: false,
      prompt: e.propuesta.idea,
      fotogramas: [{ ruta: join(this.carpeta(e.conversacionId), FOTOGRAMA), sha256: e.fotogramaSha256, etiqueta: 'Referencia de la conversación' }],
      estimadoMaximoUsd: e.importeAutorizadoUsd,
    });
  }

  async aprobar(id: string, d: z.infer<typeof PropuestaDeReelChat>): Promise<ExpedienteDeReelChat> {
    return this.conCerrojo(id, async () => {
      const e = await this.exigirExpediente(id);
      exigirRevisionDeReelChat(d.revision, e.propuesta.revision);
      if (e.estado !== 'propuesta') throw new ErrorDeComanda('FUERA_DE_PASO', 'La propuesta ya se aprobó.');
      const idea = d.idea ?? e.propuesta.idea;
      e.propuesta = { ...e.propuesta, idea, revision: revisionDePropuesta(e, idea, e.propuesta.duracionS) };
      const importeUsd = redondearUsd(await this.video.estimar(this.peticion(e)));
      e.autorizacion = { importeUsd, revision: huella(['autorizacion-reel-chat', e.propuesta.revision, importeUsd]) };
      e.estado = 'por_autorizar';
      await this.guardar(e);
      return e;
    });
  }

  async autorizar(id: string, d: z.infer<typeof AutorizacionDeReelChat>): Promise<ExpedienteDeReelChat> {
    const comprobar = (e: ExpedienteDeReelChat) => {
      if (!e.autorizacion) throw new ErrorDeComanda('FUERA_DE_PASO', 'Aprueba primero la idea del reel.');
      exigirRevisionDeReelChat(d.revision, e.autorizacion.revision);
      if (d.importeUsd < e.autorizacion.importeUsd || (e.importeAutorizadoUsd !== undefined && d.importeUsd !== e.importeAutorizadoUsd)) {
        throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'El importe no cubre la cotización vigente o difiere del ya autorizado.');
      }
    };
    const actual = await this.exigirExpediente(id);
    comprobar(actual);
    if (actual.importeAutorizadoUsd !== undefined) return actual;
    const autorizada = await this.conCerrojo(id, async () => {
      const e = await this.exigirExpediente(id);
      comprobar(e);
      if (e.importeAutorizadoUsd !== undefined) return e;
      e.importeAutorizadoUsd = d.importeUsd;
      e.estado = 'generando';
      await this.guardar(e);
      return e;
    });
    if (autorizada.estado === 'generando') this.iniciar(id);
    return autorizada;
  }

  async reanudar(id: string): Promise<ExpedienteDeReelChat> {
    let e = await this.exigirExpediente(id);
    if (e.estado === 'entregado') return e;
    if (e.importeAutorizadoUsd === undefined || (e.estado === 'bloqueado' && !e.bloqueo?.reintentable)) {
      throw new ErrorDeComanda('FUERA_DE_PASO', 'Todavía no hay una generación autorizada que pueda reanudarse.');
    }
    if (e.estado === 'bloqueado') {
      await this.tareas.get(id);
      e = await this.conCerrojo(id, async () => {
        const vigente = await this.exigirExpediente(id);
        if (vigente.estado !== 'bloqueado') return vigente;
        if (!vigente.bloqueo?.reintentable) {
          throw new ErrorDeComanda('FUERA_DE_PASO', 'El bloqueo del reel no admite reanudación.');
        }
        vigente.estado = 'generando';
        delete vigente.bloqueo;
        await this.guardar(vigente);
        return vigente;
      });
    }
    if (e.estado === 'generando') this.iniciar(id);
    return e;
  }

  private iniciar(id: string): void {
    if (this.tareas.has(id)) return;
    const tarea = this.conCerrojo(id, async carpeta => {
      const e = await this.exigirExpediente(id);
      if (e.estado !== 'generando' || !e.autorizacion || e.importeAutorizadoUsd === undefined) return;
      try {
        const peticion = this.peticion(e);
        const fotograma = await identidadDeArchivo(join(carpeta, FOTOGRAMA));
        if (fotograma.sha256 !== e.fotogramaSha256) throw new Error('El fotograma de referencia cambió.');
        const clave = huella(['envio-reel-chat', e.autorizacion.revision, e.importeAutorizadoUsd]);
        let trabajo = await this.video.recuperar(clave);
        if (!trabajo) {
          if (await this.video.estimar(peticion) > e.importeAutorizadoUsd) {
            e.estado = 'bloqueado';
            e.bloqueo = { codigo: 'TOPE_SUPERADO', mensaje: 'La cotización supera el importe autorizado.', reintentable: false };
            await this.guardar(e);
            return;
          }
          trabajo = await this.video.enviar(peticion, clave);
        }
        const resultado = await this.video.consultar(trabajo);
        if (resultado.estado !== 'completado') throw new Error('El trabajo simulado aún no ha entregado vídeo.');
        const temporal = join(carpeta, `.${randomUUID()}.mp4`);
        try {
          await writeFile(temporal, await this.video.descargar(resultado.urlVideo), { flag: 'wx' });
          const sonda = await sondearVideo(temporal);
          if (!sonda.esMp4 || sonda.metadata.codecVideo !== 'h264'
            || sonda.metadata.ancho * 16 !== sonda.metadata.alto * 9
            || Math.abs(sonda.metadata.duracionSegundos - peticion.duracion) > 0.1) {
            throw new Error('La salida simulada no cumple el formato vertical, la duración o el códec del reel.');
          }
          const { sha256 } = await identidadDeArchivo(temporal);
          await rename(temporal, join(carpeta, VIDEO));
          e.entrega = { nombre: VIDEO, sha256 };
          e.estado = 'entregado';
        } finally {
          await rm(temporal, { force: true });
        }
      } catch {
        e.estado = 'bloqueado';
        e.bloqueo = { codigo: 'GENERACION_INTERRUMPIDA', mensaje: 'La generación simulada se interrumpió. Puedes reanudarla.', reintentable: true };
      }
      await this.guardar(e);
    }).catch(error => {
      if (!(error instanceof ExpedienteOcupado)) console.error(error);
    }).finally(() => this.tareas.delete(id));
    this.tareas.set(id, tarea);
  }

  async entrega(id: string): Promise<string | undefined> {
    const e = await this.leer(id);
    if (e?.estado !== 'entregado' || !e.entrega) return;
    const ruta = join(this.carpeta(id), VIDEO);
    const archivo = await lstat(ruta).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (archivo?.isFile()) return ruta;
  }
}
