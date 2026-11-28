/**
 * Magi 2 por la API HTTP de Higgsfield (HF_KEY), sobre ClienteHiggsfield. Nunca usa el MCP.
 *   image-to-video:     image_url (+ end_image_url)       https://open.higgsfield.ai/models/sand/magi-2/image-to-video/api-reference
 *   reference-to-video: image_urls (hasta 10, en orden)    https://open.higgsfield.ai/models/sand/magi-2/reference-to-video/api-reference
 * Los fotogramas aprobados se suben por /files/generate-upload-url y viajan como URL pública.
 * Un envío es un único POST: la documentación no confirma la Idempotency-Key para Magi 2,
 * así que ante una respuesta perdida el Productor concilia por el ID guardado y no reenvía.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import {
  EnvioRechazado, PeticionVideo, type EstadoVideo, type GeneradorVideo, type TrabajoVideo,
} from '../../puertos/GeneradorVideo.js';
import { RechazoHttpHiggsfield, type ClienteHiggsfield } from './ClienteHiggsfield.js';

/** Tarifa publicada (26/11/2026): 0,08 USD por segundo pedido, audio incluido, una generación concurrente por cuenta. */
export const TARIFA_MAGI_USD_POR_SEGUNDO = 0.08;

const Estado = z.object({
  status: z.string(),
  video: z.object({ url: z.string() }).optional(),
  error: z.string().optional(),
});

export const modeloMagi = (modo: PeticionVideo['modo']) => `sand/magi-2/${modo}`;

export function cuerpoMagi(peticion: PeticionVideo, urls: readonly string[]): Record<string, unknown> {
  const comun = {
    prompt: peticion.prompt, duration: peticion.duracion, resolution: peticion.resolucion,
    aspect_ratio: peticion.aspecto, generate_audio: peticion.audio,
  };
  if (peticion.modo === 'reference-to-video') return { ...comun, image_urls: [...urls] };
  return { ...comun, image_url: urls[0], ...(urls[1] ? { end_image_url: urls[1] } : {}) };
}

export class GeneradorVideoMagi implements GeneradorVideo {
  readonly cuentaId: string;

  /** `credencial` identifica la cuenta para la cola sin guardar el secreto: solo su KEY_ID con huella. */
  constructor(private readonly cliente: ClienteHiggsfield, credencial: string) {
    const keyId = credencial.split(':')[0] ?? '';
    this.cuentaId = 'higgsfield:' + createHash('sha256').update(keyId).digest('hex').slice(0, 16);
  }

  async estimar(entrada: PeticionVideo): Promise<number> {
    const peticion = PeticionVideo.parse(entrada);
    return Number((peticion.duracion * TARIFA_MAGI_USD_POR_SEGUNDO).toFixed(4));
  }

  async enviar(entrada: PeticionVideo, clave: string): Promise<TrabajoVideo> {
    const peticion = PeticionVideo.parse(entrada);
    const modelo = modeloMagi(peticion.modo);
    let urls: string[];
    try {
      urls = [];
      for (const fotograma of peticion.fotogramas) {
        const bytes = await readFile(fotograma.ruta);
        const sha = createHash('sha256').update(bytes).digest('hex');
        if (sha !== fotograma.sha256) throw new EnvioRechazado(`El fotograma ${fotograma.etiqueta} no coincide con su huella aprobada.`);
        urls.push(await this.cliente.subirArchivo(bytes, 'image/png'));
      }
      const cuerpo = cuerpoMagi(peticion, urls);
      const cotizacion = await this.cliente.estimar(modelo, cuerpo);
      if (peticion.estimadoMaximoUsd !== undefined && cotizacion.usd !== undefined && cotizacion.usd > peticion.estimadoMaximoUsd + 1e-9) {
        throw new EnvioRechazado(`Higgsfield cotiza ${cotizacion.usd} USD y se aprobaron ${peticion.estimadoMaximoUsd} USD.`);
      }
    } catch (error) {
      // Antes del POST de generación nada cobra: cualquier fallo aquí es un rechazo sin trabajo remoto.
      if (error instanceof EnvioRechazado) throw error;
      throw new EnvioRechazado(`No se pudo preparar el envío: ${(error as Error).message}`);
    }
    try {
      return await this.cliente.enviar(modelo, cuerpoMagi(peticion, urls), clave, { reintentar: false });
    } catch (error) {
      if (error instanceof ErrorDeUsuario) throw new EnvioRechazado(error.message);
      if (error instanceof RechazoHttpHiggsfield && error.estado >= 400 && error.estado < 500 && ![408, 409, 429].includes(error.estado)) {
        throw new EnvioRechazado(error.message);
      }
      // Timeout, red, 5xx, 409 o respuesta ilegible: el trabajo puede existir. Decide el Productor.
      throw error;
    }
  }

  async consultar(trabajo: TrabajoVideo): Promise<EstadoVideo> {
    const estado = Estado.parse(await this.cliente.consultar(trabajo.urlEstado));
    switch (estado.status) {
      case 'completed':
        if (!estado.video?.url) throw new Error('Magi terminó sin video.url: se vuelve a consultar.');
        return { estado: 'completado', urlVideo: estado.video.url };
      case 'failed': return { estado: 'fallido', motivo: `Magi falló: ${estado.error ?? 'sin detalle'}` };
      case 'nsfw': return { estado: 'fallido', motivo: 'Magi lo marcó como contenido no permitido (nsfw).' };
      case 'canceled': return { estado: 'fallido', motivo: 'La generación se canceló.' };
      default: return { estado: 'pendiente' };
    }
  }

  async descargar(urlVideo: string): Promise<Buffer> {
    return (await this.cliente.descargar(urlVideo)).bytes;
  }
}
