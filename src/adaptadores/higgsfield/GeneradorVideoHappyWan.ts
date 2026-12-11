/**
 * Happy Wan reference-to-video (`alibaba/happy-wan`) por la API HTTP de Higgsfield (HF_KEY, `Authorization: Key`), sobre
 * ClienteHiggsfield. Piloto SOCI-53 autorizado por Víctor el 07/12/2026; Magi 2 sigue siendo el proveedor por defecto.
 *   https://open.higgsfield.ai/models/alibaba/happy-wan/reference-to-video/api-reference
 * - Cuerpo: prompt, image_urls (en orden), duration, resolution, aspect_ratio y generate_audio. Sin `mode`, sin
 *   `video_urls` ni `audio_urls`: se cobran como entrada y el piloto solo usa imágenes propias o ficticias.
 * - `/estimate` de este modelo no devuelve importe en USD. El control falla en cerrado con la estimación local
 *   (tarifa por resolución × segundos) frente al importe aprobado y frente al tope acumulado del piloto.
 * - Cada envío reserva su importe en el registro del piloto antes del POST; las `public_url` se guardan antes del POST
 *   para repetir el mismo cuerpo con la misma `Idempotency-Key`. Solo se libera con prueba de que no hay cargo.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { MODELO_HAPPY_WAN, TARIFA_HAPPY_WAN_USD_POR_SEGUNDO } from '../../dominio/reel/modelosDeVideo.js';
import {
  EnvioRechazado, PeticionVideo, type EstadoVideo, type GeneradorVideo, type PerfilDeVideo, type TrabajoVideo,
} from '../../puertos/GeneradorVideo.js';
import type { EntradaDePiloto, RegistroDePilotoVideo } from '../../puertos/RegistroDePilotoVideo.js';
import { cuentaDeHiggsfield, RechazoHttpHiggsfield, type ClienteHiggsfield } from './ClienteHiggsfield.js';

export { MODELO_HAPPY_WAN };
/** Tope acumulado del piloto SOCI-53 entre las fases A y B (decisión de Víctor: 4,50 USD). */
export const TOPE_PILOTO_HAPPY_WAN_USD = 4.5;
/** Máximo en código: ninguna configuración puede subir el tope por encima de lo que aprobó Víctor. */
export const TOPE_MAXIMO_HAPPY_WAN_USD = 4.5;

const Estado = z.object({
  status: z.string(),
  video: z.object({ url: z.string() }).optional(),
  error: z.string().optional(),
});

/** Estimación local en USD: (segundos de vídeo de entrada, siempre 0 aquí) + duración, por la tarifa de la resolución. */
export function estimarHappyWan(peticion: Pick<PeticionVideo, 'resolucion' | 'duracion'>): number {
  return Number((peticion.duracion * TARIFA_HAPPY_WAN_USD_POR_SEGUNDO[peticion.resolucion]).toFixed(4));
}

export function cuerpoHappyWan(peticion: PeticionVideo, urls: readonly string[]): Record<string, unknown> {
  return {
    prompt: peticion.prompt, image_urls: [...urls], duration: peticion.duracion, resolution: peticion.resolucion,
    aspect_ratio: peticion.aspecto, generate_audio: false,
  };
}

export interface OpcionesHappyWan {
  /** Tope acumulado del piloto (por defecto 4,50 USD). */
  topeUsd?: number;
  /** Duración del clip de control, si el Productor pide uno (por defecto 3 s). */
  duracionControlS?: number;
  /** El piloto de chat requiere evidencia de cargo antes de liberar estados terminales. */
  conservarCargoEnFallo?: boolean;
}

export class GeneradorVideoHappyWan implements GeneradorVideo {
  readonly cuentaId: string;
  readonly perfil: PerfilDeVideo;
  private readonly topeUsd: number;
  private readonly conservarCargoEnFallo: boolean;

  /** `credencial` identifica la cuenta para la cola sin guardar el secreto: solo su KEY_ID con huella. */
  constructor(
    private readonly cliente: ClienteHiggsfield, credencial: string, private readonly registro: RegistroDePilotoVideo,
    opciones: OpcionesHappyWan = {},
  ) {
    this.cuentaId = cuentaDeHiggsfield(credencial);
    const tope = opciones.topeUsd ?? TOPE_PILOTO_HAPPY_WAN_USD;
    if (!Number.isFinite(tope) || tope < 0 || tope > TOPE_MAXIMO_HAPPY_WAN_USD) {
      throw new ErrorDeUsuario(`El tope del piloto Happy Wan no puede superar ${TOPE_MAXIMO_HAPPY_WAN_USD} USD (recibido ${tope}).`);
    }
    this.topeUsd = tope;
    this.conservarCargoEnFallo = opciones.conservarCargoEnFallo ?? false;
    this.perfil = { modelo: 'happy-wan', resolucion: '720p', duracionControlS: opciones.duracionControlS ?? 3 };
  }

  private peticion(entrada: PeticionVideo): PeticionVideo {
    const peticion = PeticionVideo.parse(entrada);
    if (peticion.modelo !== 'happy-wan') throw new EnvioRechazado('Esta petición no es de Happy Wan: no se envía a este generador.');
    // El audio se cobra aparte y el piloto no lo usa: se rechaza antes de reservar nada.
    if (peticion.audio !== false) throw new EnvioRechazado('Happy Wan se envía con generate_audio:false; el audio no está aprobado en el piloto.');
    return peticion;
  }

  async estimar(entrada: PeticionVideo): Promise<number> {
    return estimarHappyWan(this.peticion(entrada));
  }

  async enviar(entrada: PeticionVideo, clave: string): Promise<TrabajoVideo> {
    return this.enviarConReserva(entrada, clave);
  }

  /** Usa la reserva que el Productor ya validó y escribió; no crea ni renueva ninguna. */
  async enviarReservado(entrada: PeticionVideo, reserva: EntradaDePiloto, antesDelPost: () => Promise<void>, comprobarVigencia?: () => Promise<void>): Promise<TrabajoVideo> {
    return this.enviarConReserva(entrada, reserva.clave, reserva, antesDelPost, comprobarVigencia);
  }

  private async enviarConReserva(
    entrada: PeticionVideo, clave: string, previa?: EntradaDePiloto, antesDelPost?: () => Promise<void>, comprobarVigencia?: () => Promise<void>,
  ): Promise<TrabajoVideo> {
    const peticion = this.peticion(entrada);
    const local = estimarHappyWan(peticion);
    // Falla en cerrado: sin importe aprobado, o con una estimación por encima de él, no se envía nada.
    if (peticion.estimadoMaximoUsd === undefined) throw new EnvioRechazado('Falta el importe aprobado: Happy Wan no cotiza en USD y no se envía sin él.');
    if (local > peticion.estimadoMaximoUsd + 1e-9) {
      throw new EnvioRechazado(`La estimación local es ${local} USD y se aprobaron ${peticion.estimadoMaximoUsd} USD.`);
    }
    const referencias = peticion.fotogramas.map(({ etiqueta, sha256 }) => ({ etiqueta, sha256 }));
    if (previa && (previa.estado !== 'reservado' || previa.estimadoUsd !== peticion.estimadoMaximoUsd
      || previa.prompt !== peticion.prompt || previa.referencias.length !== referencias.length
      || !previa.referencias.every((ref, i) => ref.etiqueta === referencias[i]!.etiqueta && ref.sha256 === referencias[i]!.sha256))) {
      // Si el registro cambió, no se puede afirmar que el intento anterior no cobró.
      throw new Error('La reserva del piloto ya no coincide con el envío autorizado.');
    }
    const huellas: { etiqueta: string; sha256: string; bytes: Buffer }[] = [];
    try {
      for (const fotograma of peticion.fotogramas) {
        const bytes = await readFile(fotograma.ruta);
        if (createHash('sha256').update(bytes).digest('hex') !== fotograma.sha256) {
          throw new EnvioRechazado(`La referencia ${fotograma.etiqueta} no coincide con su huella aprobada.`);
        }
        huellas.push({ etiqueta: fotograma.etiqueta, sha256: fotograma.sha256, bytes });
      }
    } catch (error) {
      if (error instanceof EnvioRechazado) throw error;
      throw new EnvioRechazado(`No se pudo preparar el envío: ${(error as Error).message}`);
    }
    const reserva = previa ? { ok: true as const, entrada: previa, repetida: true } : await this.registro.reservar({
      clave, estimadoUsd: local, prompt: peticion.prompt, referencias,
    }, this.topeUsd);
    if (!reserva.ok) {
      throw new EnvioRechazado(`El tope del piloto es ${reserva.topeUsd} USD y ya hay ${reserva.comprometidoUsd} USD comprometidos: no se envían ${local} USD más.`);
    }
    const sinCargo = async (motivo: string): Promise<never> => {
      await this.registro.liberar(clave, motivo);
      throw new EnvioRechazado(motivo);
    };
    // Una clave ya enviada o completada no vuelve a hacer POST: el trabajo existe y se cobra una sola vez.
    if (reserva.repetida && (reserva.entrada.estado === 'enviado' || reserva.entrada.estado === 'completado')) {
      throw new EnvioRechazado(`La clave ${clave} ya se envió (${reserva.entrada.requestId ?? 'sin requestId'}): no se vuelve a enviar.`);
    }
    const prepararSinCargo = (error: unknown): Promise<never> => {
      if (error instanceof EnvioRechazado) throw error;
      return sinCargo(`No se pudo preparar el envío: ${(error as Error).message}`);
    };
    let urls = reserva.entrada.urls;
    if (urls.length !== huellas.length) {
      urls = [];
      for (const h of huellas) {
        await comprobarVigencia?.();
        urls.push(await this.cliente.subirArchivo(h.bytes, 'image/png').catch(prepararSinCargo));
      }
      // Las URL quedan guardadas antes del POST: una repetición con la misma clave lleva el mismo cuerpo.
      await this.registro.guardarUrls(clave, urls).catch(prepararSinCargo);
    }
    const cuerpo = cuerpoHappyWan(peticion, urls);
    await comprobarVigencia?.();
    const cotizacion = await this.cliente.estimar(MODELO_HAPPY_WAN, cuerpo).catch(prepararSinCargo);
    if (cotizacion.usd !== undefined && cotizacion.usd > peticion.estimadoMaximoUsd + 1e-9) {
      return sinCargo(`Higgsfield cotiza ${cotizacion.usd} USD y se aprobaron ${peticion.estimadoMaximoUsd} USD.`);
    }
    await antesDelPost?.();
    try {
      const trabajo = await this.cliente.enviar(MODELO_HAPPY_WAN, cuerpoHappyWan(peticion, urls), clave, { reintentar: false });
      await this.registro.marcarEnviado(clave, trabajo.requestId);
      return trabajo;
    } catch (error) {
      if (error instanceof ErrorDeUsuario) return sinCargo(error.message);
      if (error instanceof RechazoHttpHiggsfield
        && (previa ? error.estado === 400 : error.estado >= 400 && error.estado < 500 && ![408, 409, 429].includes(error.estado))) {
        return sinCargo(error.message);
      }
      // Timeout, red, 5xx, 409 o respuesta ilegible: el trabajo puede existir y la reserva sigue contando.
      throw error;
    }
  }

  async consultar(trabajo: TrabajoVideo): Promise<EstadoVideo> {
    const estado = Estado.parse(await this.cliente.consultar(trabajo.urlEstado));
    if (this.conservarCargoEnFallo && ['failed', 'nsfw', 'canceled'].includes(estado.status)) {
      return { estado: 'fallido', motivo: 'Estado terminal sin cargo conciliado.' };
    }
    switch (estado.status) {
      case 'completed':
        if (!estado.video?.url) throw new Error('Happy Wan terminó sin video.url: se vuelve a consultar.');
        await this.registro.resolverTrabajo(trabajo.requestId, 'completado');
        return { estado: 'completado', urlVideo: estado.video.url };
      case 'failed':
        await this.registro.resolverTrabajo(trabajo.requestId, 'liberado', 'failed: no se cobra');
        return { estado: 'fallido', motivo: `Happy Wan falló: ${estado.error ?? 'sin detalle'}`, debitadoUsd: 0 };
      case 'nsfw':
        await this.registro.resolverTrabajo(trabajo.requestId, 'liberado', 'nsfw: no se cobra');
        return { estado: 'fallido', motivo: 'Happy Wan lo marcó como contenido no permitido (nsfw).', debitadoUsd: 0 };
      case 'canceled':
        await this.registro.resolverTrabajo(trabajo.requestId, 'liberado', 'cancelado: no se cobra');
        return { estado: 'fallido', motivo: 'La generación se canceló.', debitadoUsd: 0 };
      default: return { estado: 'pendiente' };
    }
  }

  async descargar(urlVideo: string): Promise<Buffer> {
    return (await this.cliente.descargar(urlVideo)).bytes;
  }
}
