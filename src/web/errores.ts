import { ErrorDeServicio, ErrorDeUsuario } from '../dominio/errores.js';
import { ErrorDeFormatoGemini, ErrorDeLimiteGemini, ErrorDeRechazoGemini, TimeoutGemini } from '../adaptadores/gemini/ClienteGemini.js';
import { FalloDeModelo } from '../puertos/ProveedorDeModelos.js';

/** Formato de error de la API, el mismo que en la app: {error:{code,message,detalles,retryable}}. */
export interface ErrorApi {
  code: string;
  message: string;
  detalles: string[];
  retryable: boolean;
}

/** Errores propios de la web (petición mal formada, conflicto…). */
export class ErrorHttp extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ErrorHttp';
  }
}

/** Traduce cualquier error a un estado HTTP y al cuerpo de error de la API. */
export function describirError(error: unknown): { status: number; error: ErrorApi } {
  if (error instanceof ErrorHttp) {
    return { status: error.status, error: { code: error.code, message: error.message, detalles: [], retryable: false } };
  }
  if (error instanceof ErrorDeUsuario) {
    return { status: 400, error: { code: 'PETICION_NO_VALIDA', message: error.message, detalles: error.detalles, retryable: false } };
  }
  if (error instanceof ErrorDeServicio) {
    const code = error.message.includes('MODERACION') ? 'MODERACION' : 'PROVEEDOR_NO_DISPONIBLE';
    return { status: 502, error: { code, message: error.message, detalles: [], retryable: error.reintentable } };
  }
  if (error instanceof FalloDeModelo && vieneDelProveedor(error)) return describirFalloDeModelo(error);
  const cuerpo = error as { type?: string; status?: number };
  if (cuerpo?.type === 'entity.too.large') {
    return { status: 413, error: { code: 'ARCHIVO_DEMASIADO_GRANDE', message: 'El archivo pesa más de 10 MB.', detalles: [], retryable: false } };
  }
  if (cuerpo?.type === 'entity.parse.failed') {
    return { status: 400, error: { code: 'JSON_NO_VALIDO', message: 'El cuerpo de la petición no es JSON válido.', detalles: [], retryable: false } };
  }
  console.error(error);
  return { status: 500, error: { code: 'ERROR_INTERNO', message: 'Error inesperado. Mira la consola del servidor.', detalles: [], retryable: false } };
}

/**
 * ¿El fallo viene de Gemini (respuesta con estado, tiempo, formato, límite o conexión) o de las comprobaciones del router?
 * Un error de programación dentro del proveedor (un TypeError…) no: sigue siendo ERROR_INTERNO y con su traza en la consola.
 */
function vieneDelProveedor(error: FalloDeModelo): boolean {
  if (error.codigo === 'validacion') return true;
  const causa = error.cause;
  return causa instanceof ErrorDeServicio || causa instanceof ErrorDeUsuario || causa instanceof TimeoutGemini
    || causa instanceof ErrorDeFormatoGemini || causa instanceof ErrorDeLimiteGemini;
}

/** Un fallo del modelo que llega a la web: un mensaje que se entiende y, si no se envió nada, la garantía de que no se cobró. */
function describirFalloDeModelo(error: FalloDeModelo): { status: number; error: ErrorApi } {
  const causa = error.cause;
  const sinCargo = error.detalles?.rechazadoSinGenerar ? ' No se generó nada: no hay cargo y la reserva de gasto se libera sola.' : '';
  if (causa instanceof ErrorDeRechazoGemini) {
    const detalles = causa.cuerpo ? [causa.cuerpo.replace(/\s+/g, ' ').slice(0, 300)] : [];
    if (causa.esDeEsquema) {
      return { status: 502, error: { code: 'FORMATO_RECHAZADO_POR_GEMINI', retryable: false, detalles,
        message: `Gemini rechazó el formato de respuesta del análisis (el esquema pedido es demasiado complejo para el modelo).${sinCargo} Avisa a quien mantiene Society: no se arregla reintentando.` } };
    }
    if (causa.esDeClave) {
      // Sin el cuerpo del proveedor: no se muestra nada que pueda contener la clave.
      return { status: 502, error: { code: 'GEMINI_CLAVE_NO_VALIDA', retryable: false, detalles: [],
        message: `Gemini no acepta la clave de API: revisa GEMINI_API_KEY en .env (caducada, mal copiada o sin permiso).${sinCargo}` } };
    }
    const incierta = causa.noGeneroNada ? '' : ' No se puede asegurar que Gemini no procesara la petición: la reserva de gasto sigue abierta y una persona debe resolverla (cobrada o no cobrada).';
    return { status: 502, error: { code: 'GEMINI_RECHAZA_LA_PETICION', retryable: false, detalles, message: `${causa.message}${sinCargo}${incierta}` } };
  }
  const mensajes: Record<string, [string, boolean]> = {
    timeout: ['Gemini no contestó a tiempo.', true],
    max_tokens: ['La respuesta de Gemini no cabía en el límite de salida.', false],
    formato: ['Gemini devolvió una respuesta que no tiene el formato esperado.', true],
    validacion: ['La respuesta de Gemini no cumplió las comprobaciones del Productor.', true],
    proveedor: ['Gemini no pudo atender la petición.', true],
  };
  const [texto, retryable] = mensajes[error.codigo] ?? mensajes.proveedor!;
  return { status: 502, error: { code: 'MODELO_NO_DISPONIBLE', retryable, detalles: [error.message.slice(0, 300)], message: `${texto}${sinCargo}` } };
}
