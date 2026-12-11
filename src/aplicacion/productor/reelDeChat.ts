import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { z } from 'zod';
import { ejecutarFFmpeg, sondearVideo } from '../../adaptadores/video/procesosVideo.js';
import { estadoDelCerrojo, liberarCerrojo, tomarCerrojo } from '../../adaptadores/ficheros/cerrojoDeExpediente.js';
import { ErrorDeComanda } from '../../dominio/reel/comanda.js';
import {
  ErrorDePresupuestoReelChat, ExpedienteDeReelChat, exigirRevisionDeReelChat, revisionDePropuesta,
  type AutorizacionDeReelChat, type PropuestaDeReelChat,
} from '../../dominio/reel/reelDeChat.js';
import { exigirGuia3D, instruccionesDeGuia3D, prepararGuia3D, vigenciaDeGuia3D } from './guia3DDeReelChat.js';
import { huella } from '../../dominio/reel/huella.js';
import { HistorialDePilotoNoConciliado } from '../../puertos/RegistroDePilotoVideo.js';
import { ExpedienteOcupado } from '../../puertos/AlmacenExpedientesReel.js';
import { EnvioRechazado, PeticionVideo, type GeneradorVideo, type TrabajoVideo } from '../../puertos/GeneradorVideo.js';
import { redondearUsd } from '../reel/presupuestoDeModelos.js';
import { identidadDeArchivo } from '../reel/prepararGeneracion.js';
import { claveDeVideo, cotizacionVideo, marcarIncierto, nuevoConsentimiento, presupuestoPreparacion, revisarConsentimiento,
  type EtapasDeReelChat, type PilotoHappyWanDeReelChat } from './presupuestoReelChat.js';

export interface PreparadorAutomaticoDeReel {
  maximoUsd: number;
  preparar(e: ExpedienteDeReelChat, carpeta: string, maximoUsd: number, comprobarLocal: () => Promise<void>): Promise<{
    guia: NonNullable<ExpedienteDeReelChat['guiaLocal']>;
    idea: string;
    cargoUsd: number;
  }>;
}

export interface ReferenciaParaReelChat {
  tipo: 'adjunto' | 'enlace';
  nombre: string;
  ruta: string;
  duracionS: number;
  permisoEnlace?: ExpedienteDeReelChat['referencia']['permisoEnlace'];
}

export class LocalDeReelObsoleto extends ErrorDePresupuestoReelChat {}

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

export class PilotoDeReelChatNoDisponible extends Error {
  constructor() {
    super('El piloto Happy Wan HTTP no está disponible para esta conversación.');
  }
}

const IDEA = 'Abrir con el encuadre de la referencia, acercarse al motivo principal y sostenerlo en el cierre.';
const DATOS = 'expediente.json';
const FOTOGRAMA = 'fotograma.png';
const VIDEO = 'reel.mp4';

/** Un Productor de un solo plano, con autorización de gasto y reanudación. */
export class ProductorReelDeChat {
  private readonly tareas = new Map<string, Promise<void>>();

  constructor(
    private readonly raiz: string,
    private readonly video: GeneradorVideo,
    private readonly etapas?: EtapasDeReelChat,
    private readonly piloto?: PilotoHappyWanDeReelChat,
    private readonly localVigente?: (id: string, local: string) => Promise<boolean>,
    private readonly automatico?: PreparadorAutomaticoDeReel,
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

  private identidadPiloto(e: PilotoHappyWanDeReelChat): string {
    return huella(['happy-wan-http', e.video.cuentaId, e.identidadPresupuesto ?? null]);
  }

  private pilotoVigente(e: ExpedienteDeReelChat): PilotoHappyWanDeReelChat | undefined {
    return e.piloto && this.piloto && e.identidadPiloto === this.identidadPiloto(this.piloto) ? this.piloto : undefined;
  }

  async leerParaVista(id: string): Promise<ExpedienteDeReelChat | undefined> {
    let e = await this.leer(id);
    if (!e?.presupuesto || (e.piloto && !this.pilotoVigente(e))) return e;
    const piloto = this.pilotoVigente(e);
    if (piloto && !e.trabajoVideo && e.presupuesto.video?.estado !== 'incierto') {
      e.guia3D = vigenciaDeGuia3D(e, piloto, Boolean(e.presupuesto.video));
    }
    if (piloto && e.trabajoVideo && e.estado === 'generando') this.iniciar(id);
    const preparacion = e.presupuesto.preparacion.estado;
    if (preparacion !== 'en_curso' && preparacion !== 'incierto' && !this.videoSinIdentificador(e)) return e;
    const cerrojo = await readFile(join(this.carpeta(id), '.orquestacion.lock'), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (cerrojo !== undefined && (await estadoDelCerrojo(cerrojo)).estado !== 'huerfano') return e;

    // El trabajo pudo terminar entre la primera lectura y la liberación del cerrojo.
    e = await this.leer(id);
    if (!e?.presupuesto) return e;
    if (e.presupuesto.preparacion.estado === 'incierto' && e.consentimientoPreparacion?.maximoUsd === 0) {
      e.presupuesto.preparacion.estado = 'reservado';
      e.estado = 'propuesta';
      delete e.bloqueo;
    } else if (e.presupuesto.preparacion.estado === 'en_curso' && e.consentimientoPreparacion?.maximoUsd !== 0) {
      marcarIncierto(e, 'preparacion');
    }
    if (this.videoSinIdentificador(e)) {
      const trabajo = await this.buscarVideo(e);
      if (trabajo) {
        e.trabajoVideo = trabajo;
        e.presupuesto.video!.estado = 'en_curso';
        e.estado = 'bloqueado';
        e.bloqueo = { codigo: 'GENERACION_INTERRUMPIDA', mensaje: 'Se encontró el envío. Puedes reanudarlo.', reintentable: true };
      } else {
        marcarIncierto(e, 'video');
      }
    }
    return e;
  }

  private videoSinIdentificador(e: ExpedienteDeReelChat): boolean {
    const estado = e.presupuesto?.video?.estado;
    return !e.trabajoVideo && (estado === 'en_curso' || estado === 'incierto');
  }

  private async buscarVideo(e: ExpedienteDeReelChat): Promise<TrabajoVideo | undefined> {
    if (!e.consentimientoVideo) return;
    try {
      return await this.exigirEtapas(e).video.recuperar?.(claveDeVideo(e));
    } catch {
      // Una consulta fallida tampoco prueba que se pueda volver a enviar.
      return undefined;
    }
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
    if (e.piloto && !this.pilotoVigente(e)) throw new PilotoDeReelChatNoDisponible();
    return e;
  }

  async abrir(
    id: string, traer: (carpeta: string) => Promise<ReferenciaParaReelChat>, signal?: AbortSignal, porEtapas = false, solicitarPiloto = false,
    guia?: { origen: NonNullable<ExpedienteDeReelChat['guiaLocal']>; idea: string; automatica?: true },
  ): Promise<ExpedienteDeReelChat> {
    return this.conCerrojo(id, async carpeta => {
      signal?.throwIfAborted();
      if (await this.leer(id)) throw new ErrorDeComanda('FUERA_DE_PASO', 'Ya hay un reel en esta conversación.');
      const piloto = solicitarPiloto ? this.piloto : undefined;
      if (solicitarPiloto && !piloto) throw new PilotoDeReelChatNoDisponible();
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
          ...(guia && { guiaLocal: guia.origen }),
          ...(guia?.automatica && { automatica: true as const }),
        };
        const duracionS = Math.max(4, Math.min(8, Math.round(entrada.duracionS)));
        const idea = guia?.idea ?? IDEA;
        const e: ExpedienteDeReelChat = {
          ...base, ...(piloto && { piloto: 'happy-wan' as const, identidadPiloto: this.identidadPiloto(piloto) }), estado: 'propuesta',
          propuesta: { idea, duracionS, revision: revisionDePropuesta(base, idea, duracionS) },
        };
        if (piloto && !e.automatica) {
          e.guia3D = await prepararGuia3D(e, piloto);
          e.guia3D = vigenciaDeGuia3D(e, piloto);
        }
        const etapas = piloto ?? this.etapas;
        if ((porEtapas || piloto) && etapas) e.presupuesto = { preparacion: presupuestoPreparacion(e, this.estimarPreparacion(e, etapas)) };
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
    const guia = e.guia3D?.estado === 'vigente' ? e.guia3D : undefined;
    return PeticionVideo.parse({
      ...(e.presupuesto
        ? { modelo: 'happy-wan', modo: 'reference-to-video', resolucion: '720p' }
        : { modo: 'image-to-video', resolucion: '1080p' }),
      aspecto: '9:16', duracion: e.propuesta.duracionS, audio: false,
      prompt: guia ? `${e.propuesta.idea}

${instruccionesDeGuia3D(guia)}` : e.propuesta.idea,
      fotogramas: e.piloto ? guia?.fotogramas : [
        { ruta: join(this.carpeta(e.conversacionId), FOTOGRAMA), sha256: e.fotogramaSha256, etiqueta: 'Referencia de la conversación' },
      ],
      estimadoMaximoUsd: e.importeAutorizadoUsd,
    });
  }

  private exigirEtapas(e: ExpedienteDeReelChat): EtapasDeReelChat {
    if (e.piloto) {
      const piloto = this.pilotoVigente(e);
      if (!piloto) throw new PilotoDeReelChatNoDisponible();
      return piloto;
    }
    if (!this.etapas) throw new ErrorDeComanda('FUERA_DE_PASO', 'El presupuesto por etapas no está disponible.');
    return this.etapas;
  }

  private errorIncierto(e: ExpedienteDeReelChat): ErrorDePresupuestoReelChat {
    return new ErrorDePresupuestoReelChat('ENVIO_INCIERTO', e, 'El envío puede haberse cobrado. Pendiente de conciliación.');
  }

  private estimarPreparacion(e: ExpedienteDeReelChat, etapas: EtapasDeReelChat) {
    return e.automatica ? this.automatico?.maximoUsd : etapas.estimarPreparacion(e);
  }

  private async prepararGuiaAutomatica(e: ExpedienteDeReelChat, maximoUsd: number): Promise<number> {
    const piloto = this.pilotoVigente(e);
    if (!piloto || !this.automatico) throw new PilotoDeReelChatNoDisponible();
    const resultado = await this.automatico.preparar(e, this.carpeta(e.conversacionId), maximoUsd, () => this.exigirLocalVigente(e));
    const { duracionS } = e.propuesta;
    e.guiaLocal = resultado.guia;
    e.propuesta = { idea: resultado.idea, duracionS, revision: revisionDePropuesta(e, resultado.idea, duracionS) };
    e.guia3D = await prepararGuia3D(e, piloto);
    return resultado.cargoUsd;
  }

  private async terminarPreparacion(e: ExpedienteDeReelChat): Promise<ExpedienteDeReelChat> {
    const prep = e.presupuesto!.preparacion;
    const maximoUsd = e.consentimientoPreparacion!.maximoUsd;
    if (maximoUsd === 0 && prep.estado !== 'liquidado') {
      Object.assign(prep, { estado: 'liquidado', cargoUsd: 0, reservadoUsd: 0 });
      await this.guardar(e);
    }
    if (prep.estado === 'en_curso' || prep.estado === 'incierto') {
      marcarIncierto(e, 'preparacion');
      await this.guardar(e);
      throw this.errorIncierto(e);
    }
    const etapas = this.exigirEtapas(e);
    if (prep.estado === 'reservado') {
      try {
        prep.estado = 'en_curso';
        await this.guardar(e);
        const cargo = redondearUsd(e.automatica
          ? await this.prepararGuiaAutomatica(e, maximoUsd) : await etapas.preparar(e, maximoUsd));
        if (!Number.isFinite(cargo) || cargo < 0 || cargo > maximoUsd) throw new Error('Cargo fuera del máximo aprobado.');
        prep.cargoUsd = cargo;
        prep.reservadoUsd = 0;
        prep.estado = 'liquidado';
        await this.guardar(e);
      } catch {
        marcarIncierto(e, 'preparacion');
        await this.guardar(e);
        throw this.errorIncierto(e);
      }
    }
    const piloto = this.pilotoVigente(e);
    if (e.automatica && piloto) await this.comprobarGuia(e, piloto);
    const peticion = this.peticion(e);
    cotizacionVideo(e, peticion, await etapas.video.estimar(peticion));
    e.estado = 'por_autorizar';
    delete e.bloqueo;
    await this.guardar(e);
    return e;
  }

  private async aprobarPorEtapas(e: ExpedienteDeReelChat, d: z.infer<typeof PropuestaDeReelChat>): Promise<ExpedienteDeReelChat> {
    const etapa = e.presupuesto!.preparacion;
    const piloto = this.pilotoVigente(e);
    if (etapa.estado === 'incierto' && e.consentimientoPreparacion?.maximoUsd !== 0) throw this.errorIncierto(e);
    if (d.revision !== e.propuesta.revision) {
      throw new ErrorDePresupuestoReelChat('REVISION_OBSOLETA', e, 'Revisa la propuesta vigente.');
    }
    if (e.estado !== 'propuesta' && etapa.estado !== 'incierto') return e;
    if (piloto && !e.automatica && (d.idea === undefined || d.idea === e.propuesta.idea)) await this.comprobarGuia(e, piloto);
    if (e.consentimientoPreparacion) {
      revisarConsentimiento(e, d.autorizacionPreparacion?.revision, d.autorizacionPreparacion?.maximoUsd);
      return this.terminarPreparacion(e);
    }
    const idea = d.idea ?? e.propuesta.idea;
    if (e.guiaLocal && idea !== e.propuesta.idea) {
      throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'Para cambiar la idea, abre otro reel con su guía 3D actualizada.');
    }
    const revision = revisionDePropuesta(e, idea, e.propuesta.duracionS);
    const cambioDeIdea = revision !== e.propuesta.revision;
    e.propuesta = { ...e.propuesta, idea, revision };
    if (piloto && cambioDeIdea) e.guia3D = await prepararGuia3D(e, piloto);
    const vigente = presupuestoPreparacion(e, this.estimarPreparacion(e, this.exigirEtapas(e)));
    if (vigente.revision !== etapa.revision) {
      e.presupuesto!.preparacion = vigente;
      if (piloto && !e.automatica) await this.comprobarGuia(e, piloto);
      delete e.bloqueo;
      await this.guardar(e);
      throw new ErrorDePresupuestoReelChat('REVISION_OBSOLETA', e, 'La idea se guardó. Revisa el presupuesto actualizado.');
    }
    const decision = d.autorizacionPreparacion;
    revisarConsentimiento(e, decision?.revision, decision?.maximoUsd);
    e.consentimientoPreparacion = nuevoConsentimiento(decision!.revision, decision!.maximoUsd);
    etapa.reservadoUsd = decision!.maximoUsd;
    etapa.estado = 'reservado';
    await this.guardar(e);
    return this.terminarPreparacion(e);
  }

  async aprobar(id: string, d: z.infer<typeof PropuestaDeReelChat>): Promise<ExpedienteDeReelChat> {
    return this.conCerrojo(id, async () => {
      const e = await this.exigirExpediente(id);
      await this.exigirLocalVigente(e);
      if (e.presupuesto) return this.aprobarPorEtapas(e, d);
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

  private async exigirLocalVigente(e: ExpedienteDeReelChat): Promise<void> {
    if (!e.guiaLocal || !this.localVigente || await this.localVigente(e.conversacionId, e.guiaLocal.local)) return;
    const mensaje = 'El local de este reel ya no coincide con el chat o no está registrado. Abre otro chat para el local correcto.';
    e.bloqueo = { codigo: 'GUIA_3D_OBSOLETA', mensaje, reintentable: false };
    throw new LocalDeReelObsoleto('GUIA_3D_OBSOLETA', e, mensaje);
  }

  private async comprobarGuia(e: ExpedienteDeReelChat, piloto: PilotoHappyWanDeReelChat, video = false): Promise<void> {
    try {
      await exigirGuia3D(e, piloto, video);
    } catch (error) {
      if (error instanceof ErrorDePresupuestoReelChat) await this.guardar(e);
      throw error;
    }
  }

  private async autorizarPorEtapas(id: string, d: z.infer<typeof AutorizacionDeReelChat>): Promise<ExpedienteDeReelChat> {
    const autorizada = await this.conCerrojo(id, async () => {
      const e = await this.exigirExpediente(id);
      await this.exigirLocalVigente(e);
      let etapa = e.presupuesto!.video;
      if (!etapa) throw new ErrorDeComanda('FUERA_DE_PASO', 'Aprueba primero la preparación del reel.');
      if (etapa.estado === 'incierto') throw this.errorIncierto(e);
      const etapas = this.exigirEtapas(e);
      const piloto = this.pilotoVigente(e);
      if (piloto && !e.trabajoVideo) await this.comprobarGuia(e, piloto, true);
      const peticion = this.peticion(e);
      if (!e.consentimientoVideo) {
        const anterior = etapa.revision;
        cotizacionVideo(e, peticion, await etapas.video.estimar(peticion));
        etapa = e.presupuesto!.video!;
        if (etapa.revision !== anterior) {
          delete e.bloqueo;
          await this.guardar(e);
        }
      }
      revisarConsentimiento(e, d.revision, d.importeUsd, etapa);
      if (e.importeAutorizadoUsd !== undefined) return e;
      const bloqueoDePresupuesto = (motivo: 'saldo' | 'tope', disponibleUsd?: number) => {
        const codigo = motivo === 'saldo' ? 'SALDO_INSUFICIENTE' : 'TOPE_INSUFICIENTE';
        const mensaje = motivo === 'saldo' ? 'El saldo disponible no cubre el importe.' : 'El importe supera el tope disponible.';
        e.bloqueo = { codigo, mensaje, reintentable: false, presupuesto: {
          etapa: 'video', motivo, solicitadoUsd: d.importeUsd, disponibleUsd,
          ...(motivo === 'tope' && { topeUsd: etapas.topeUsd }),
        } };
        delete e.consentimientoVideo;
        return new ErrorDePresupuestoReelChat(codigo, e, mensaje);
      };
      if (!e.consentimientoVideo) {
        e.consentimientoVideo = nuevoConsentimiento(d.revision, d.importeUsd);
        await this.guardar(e);
      }
      try {
        const reserva = await etapas.registro.reservar({
          clave: claveDeVideo(e), estimadoUsd: d.importeUsd, prompt: peticion.prompt,
          referencias: peticion.fotogramas.map(({ etiqueta, sha256 }) => ({ etiqueta, sha256 })),
        }, etapas.topeUsd, comprometidoUsd => {
          const saldo = etapas.saldo();
          // En HTTP el saldo debe estar conciliado y cubrir también las reservas ya comprometidas.
          const compromisosNuevos = piloto ? Math.max(0, comprometidoUsd - (piloto.historicoConciliadoUsd ?? 0)) : 0;
          const disponible = saldo === undefined ? undefined : saldo - compromisosNuevos;
          if ((e.piloto && disponible === undefined) || (disponible !== undefined
            && (!Number.isFinite(disponible) || redondearUsd(disponible) < d.importeUsd))) {
            throw bloqueoDePresupuesto('saldo', disponible !== undefined && Number.isFinite(disponible)
              ? Math.max(0, redondearUsd(disponible)) : undefined);
          }
        });
        if (!reserva.ok) throw bloqueoDePresupuesto('tope', Math.max(0, redondearUsd(reserva.topeUsd - reserva.comprometidoUsd)));
        etapa.reservadoUsd = d.importeUsd;
        if (reserva.entrada.estado !== 'reservado') {
          marcarIncierto(e, 'video');
          throw this.errorIncierto(e);
        }
      } catch (error) {
        if (error instanceof HistorialDePilotoNoConciliado) {
          e.bloqueo = { codigo: 'HISTORIAL_NO_CONCILIADO', mensaje: error.message, reintentable: false };
          delete e.consentimientoVideo;
          await this.guardar(e);
          throw new ErrorDePresupuestoReelChat('HISTORIAL_NO_CONCILIADO', e, error.message);
        }
        if (error instanceof ErrorDePresupuestoReelChat) await this.guardar(e);
        throw error;
      }
      etapa.estado = 'reservado';
      e.importeAutorizadoUsd = d.importeUsd;
      e.estado = 'generando';
      delete e.bloqueo;
      await this.guardar(e);
      return e;
    });
    if (autorizada.estado === 'generando') this.iniciar(id);
    return autorizada;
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
    if (actual.presupuesto) return this.autorizarPorEtapas(id, d);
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
    await this.exigirLocalVigente(e);
    if (e.estado === 'entregado') return e;
    if (e.presupuesto) {
      if (!e.presupuesto.video && e.consentimientoPreparacion) {
        return this.conCerrojo(id, async () => {
          const vigente = await this.exigirExpediente(id);
          return vigente.presupuesto!.video ? vigente : this.terminarPreparacion(vigente);
        });
      }
      if (this.videoSinIdentificador(e)) {
        e = await this.conCerrojo(id, async () => {
          const vigente = await this.exigirExpediente(id);
          if (!this.videoSinIdentificador(vigente)) return vigente;
          const trabajo = await this.buscarVideo(vigente);
          if (!trabajo || !vigente.consentimientoVideo) {
            marcarIncierto(vigente, 'video');
            await this.guardar(vigente);
            throw this.errorIncierto(vigente);
          }
          vigente.trabajoVideo = trabajo;
          vigente.importeAutorizadoUsd = vigente.consentimientoVideo.maximoUsd;
          vigente.presupuesto!.video!.estado = 'en_curso';
          vigente.estado = 'generando';
          delete vigente.bloqueo;
          await this.guardar(vigente);
          return vigente;
        });
      }
      if (e.consentimientoVideo && e.importeAutorizadoUsd === undefined) {
        return this.autorizarPorEtapas(id, { revision: e.consentimientoVideo.revision, importeUsd: e.consentimientoVideo.maximoUsd });
      }
    }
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

  private async cancelarPorGuia(
    e: ExpedienteDeReelChat, piloto: PilotoHappyWanDeReelChat, error: ErrorDePresupuestoReelChat,
  ): Promise<void> {
    await piloto.registro.liberar(claveDeVideo(e), error.message);
    if (e.guia3D?.estado === 'vigente') e.guia3D = { estado: 'obsoleta', motivo: error.message };
    Object.assign(e.presupuesto!.video!, { estado: 'liberado', reservadoUsd: 0, cargoUsd: 0 });
    e.estado = 'bloqueado';
    await this.guardar(e);
  }

  private async trabajoPorEtapas(e: ExpedienteDeReelChat, peticion: PeticionVideo): Promise<TrabajoVideo | undefined> {
    const etapas = this.exigirEtapas(e);
    const video = e.presupuesto!.video!;
    const clave = claveDeVideo(e);
    if (e.trabajoVideo) {
      await etapas.registro.marcarEnviado(clave, e.trabajoVideo.requestId);
      return e.trabajoVideo;
    }
    if (video.estado !== 'reservado') {
      marcarIncierto(e, 'video');
      await this.guardar(e);
      return;
    }
    const actual = redondearUsd(await etapas.video.estimar(peticion));
    if (actual !== video.estimadoUsd) {
      await etapas.registro.liberar(clave, 'Cambió la cotización antes del envío.');
      delete e.consentimientoVideo;
      delete e.importeAutorizadoUsd;
      cotizacionVideo(e, this.peticion(e), actual);
      e.estado = 'por_autorizar';
      await this.guardar(e);
      return;
    }
    video.estado = 'en_curso';
    await this.guardar(e);
    const piloto = this.pilotoVigente(e);
    let trabajo: TrabajoVideo;
    try {
      await this.exigirLocalVigente(e);
      trabajo = piloto ? await piloto.enviarReservado(peticion, clave, async () => {
        await exigirGuia3D(e, piloto, true);
        await this.exigirLocalVigente(e);
      }, this.localVigente ? () => this.exigirLocalVigente(e) : undefined) : await etapas.video.enviar(peticion, clave);
    } catch (error) {
      if (piloto && error instanceof ErrorDePresupuestoReelChat) {
        await this.cancelarPorGuia(e, piloto, error);
        return;
      }
      if (error instanceof EnvioRechazado) {
        await etapas.registro.liberar(clave, 'El generador rechazó la petición sin cargo.');
        video.estado = 'liberado';
        video.reservadoUsd = 0;
        video.cargoUsd = 0;
        e.estado = 'bloqueado';
        e.bloqueo = { codigo: 'ENVIO_RECHAZADO', mensaje: 'La petición se rechazó sin cargo.', reintentable: false };
      } else {
        marcarIncierto(e, 'video');
      }
      await this.guardar(e);
      return;
    }
    e.trabajoVideo = trabajo;
    await this.guardar(e);
    await etapas.registro.marcarEnviado(clave, trabajo.requestId);
    return trabajo;
  }

  private iniciar(id: string): void {
    if (this.tareas.has(id)) return;
    const tarea = this.conCerrojo(id, async carpeta => {
      const e = await this.exigirExpediente(id);
      if (e.estado !== 'generando' || !e.autorizacion || e.importeAutorizadoUsd === undefined) return;
      try {
        const piloto = this.pilotoVigente(e);
        if (piloto && !e.trabajoVideo && e.presupuesto?.video?.estado === 'reservado') {
          try {
            await exigirGuia3D(e, piloto, true);
          } catch (error) {
            if (!(error instanceof ErrorDePresupuestoReelChat)) throw error;
            await this.cancelarPorGuia(e, piloto, error);
            return;
          }
        }
        const peticion = this.peticion(e);
        const fotograma = await identidadDeArchivo(join(carpeta, FOTOGRAMA));
        if (fotograma.sha256 !== e.fotogramaSha256) throw new Error('El fotograma de referencia cambió.');
        const generador = e.presupuesto ? this.exigirEtapas(e).video : this.video;
        let trabajo: TrabajoVideo | undefined;
        if (e.presupuesto) {
          trabajo = await this.trabajoPorEtapas(e, peticion);
          if (!trabajo) return;
        } else {
          const clave = huella(['envio-reel-chat', e.autorizacion.revision, e.importeAutorizadoUsd]);
          trabajo = await this.video.recuperar?.(clave);
          if (!trabajo) {
            if (await this.video.estimar(peticion) > e.importeAutorizadoUsd) {
              e.estado = 'bloqueado';
              e.bloqueo = { codigo: 'TOPE_SUPERADO', mensaje: 'La cotización supera el importe autorizado.', reintentable: false };
              await this.guardar(e);
              return;
            }
            trabajo = await this.video.enviar(peticion, clave);
          }
        }
        const resultado = await generador.consultar(trabajo);
        if (e.presupuesto && resultado.estado === 'fallido' && resultado.debitadoUsd === 0) {
          await this.exigirEtapas(e).registro.resolverTrabajo(trabajo.requestId, 'liberado', 'Trabajo sin débito.');
          Object.assign(e.presupuesto.video!, { estado: 'liberado', reservadoUsd: 0, cargoUsd: 0 });
          e.estado = 'bloqueado';
          e.bloqueo = { codigo: 'ENVIO_RECHAZADO', mensaje: 'La petición terminó sin cargo.', reintentable: false };
          await this.guardar(e);
          return;
        }
        if (e.piloto && resultado.estado === 'pendiente') return;
        if (e.piloto && resultado.estado === 'fallido') {
          marcarIncierto(e, 'video');
          await this.guardar(e);
          return;
        }
        if (resultado.estado !== 'completado') throw new Error('El trabajo aún no ha entregado vídeo.');
        if (e.presupuesto) {
          await this.exigirEtapas(e).registro.resolverTrabajo(trabajo.requestId, 'completado');
          const p = e.presupuesto.video!;
          p.estado = 'liquidado';
          p.cargoUsd = resultado.debitadoUsd;
          if (resultado.debitadoUsd !== undefined) p.reservadoUsd = 0;
        }
        const temporal = join(carpeta, `.${randomUUID()}.mp4`);
        try {
          await writeFile(temporal, await generador.descargar(resultado.urlVideo), { flag: 'wx' });
          const sonda = await sondearVideo(temporal);
          if (!sonda.esMp4 || sonda.metadata.codecVideo !== 'h264'
            || sonda.metadata.ancho * 16 !== sonda.metadata.alto * 9
            || Math.abs(sonda.metadata.duracionSegundos - peticion.duracion) > 0.1) {
            throw new Error('La salida no cumple el formato vertical, la duración o el códec del reel.');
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
        e.bloqueo = { codigo: 'GENERACION_INTERRUMPIDA', mensaje: 'La generación se interrumpió. Puedes reanudarla.', reintentable: true };
      }
      await this.guardar(e);
    }).catch(error => {
      if (!(error instanceof ExpedienteOcupado)) console.error(error);
    }).finally(() => this.tareas.delete(id));
    this.tareas.set(id, tarea);
  }

  async fotogramaDeGuia(id: string, sha256: string, soloGuiaLocal = false): Promise<Buffer | undefined> {
    const e = await this.leer(id);
    if (!e || (soloGuiaLocal && !e.guiaLocal)) return;
    const piloto = this.pilotoVigente(e);
    if (!piloto) return;
    const guia = vigenciaDeGuia3D(e, piloto);
    if (guia.estado !== 'vigente') return;
    const fotograma = guia.fotogramas.find(f => f.sha256 === sha256);
    if (!fotograma) return;
    const bytes = await readFile(fotograma.ruta).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (bytes && createHash('sha256').update(bytes).digest('hex') === sha256) return bytes;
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
