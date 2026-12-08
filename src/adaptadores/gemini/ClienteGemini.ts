/**
 * Cliente REST mínimo de Gemini (generateContent) con salida JSON.
 * Valida la respuesta con zod y, si no cuadra, le devuelve el error una vez para que la corrija.
 * Si el modelo principal está saturado (503, 429 o no responde), pasa al de respaldo.
 */
import { z } from 'zod';
import { ErrorDeServicio, ErrorDeUsuario } from '../../dominio/errores.js';
import { describirProblemas } from '../../dominio/validacion.js';
import type { MuestreoDeVideo } from '../../puertos/ProveedorDeModelos.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const SERVICIO = 'Gemini';
const PAUSAS_REINTENTO_MS = [3000];
/** Mirar varias fotos y pensar puede tardar, pero nunca debe quedarse colgado. */
const TIEMPO_MAXIMO_PETICION_MS = 90_000;

type ParteMultimedia = { inlineData: { mimeType: string; data: string } } | { fileData: { mimeType: string; fileUri: string } };
export type ParteGemini = { text: string } | (ParteMultimedia & {
  videoMetadata?: MuestreoDeVideo;
  mediaResolution?: { level: 'MEDIA_RESOLUTION_HIGH' };
});

interface Mensaje {
  role: 'user' | 'model';
  parts: ParteGemini[];
}

type NivelThinking = 'LOW' | 'MEDIUM' | 'HIGH';

interface SolicitudGemini {
  systemInstruction: { parts: ParteGemini[] };
  contents: Mensaje[];
  generationConfig: { responseMimeType: string; responseJsonSchema?: object; maxOutputTokens?: number; thinkingConfig?: { thinkingLevel: NivelThinking } };
}

const MetadatosRespuesta = z.object({
  modelVersion: z.string().optional(),
  usageMetadata: z
    .object({ promptTokenCount: z.number().default(0), candidatesTokenCount: z.number().default(0), thoughtsTokenCount: z.number().default(0) })
    .optional(),
});

const UsoDeGeneracion = z.object({
  promptTokenCount: z.int().nonnegative(),
  candidatesTokenCount: z.int().nonnegative().default(0),
  thoughtsTokenCount: z.int().nonnegative().default(0),
});

const Conteo = z.object({ totalTokens: z.int().nonnegative() });

const Respuesta = MetadatosRespuesta.extend({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })).optional() }).optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
});

/** Lo que gastó una llamada, tal como lo cuenta la API (para el registro de gasto cuando hay facturación). */
export interface UsoGemini {
  modelo: string;
  tokensEntrada: number;
  tokensSalida: number;
  tokensRazonamiento: number;
}

export interface OpcionesClienteGemini {
  fetch?: typeof fetch;
  antesDeEnviar?: (modelo: string) => Promise<void>;
  dormir?: (ms: number) => Promise<void>;
  avisar?: (mensaje: string) => void;
  /** Se llama tras cada respuesta con su recuento de tokens. */
  alUsar?: (uso: UsoGemini) => void;
  /** Tiempo máximo por petición (por defecto, 90 s). Pensar sobre varias imágenes puede necesitar más. */
  tiempoMaximoMs?: number;
  /** Activa los reintentos de transporte, respaldo y reparación de JSON (por defecto, sí). */
  reintentos?: boolean;
  /** Techo por generación, incluida la entrada, la respuesta y el razonamiento. */
  maxTokens?: number;
  maxOutputTokens?: number;
  nivelThinking?: NivelThinking;
  tokensEntradaEstimados?: number;
  alContarEntrada?: (tokens: number) => void | Promise<void>;
}

export class ErrorDeFormatoGemini extends ErrorDeServicio {
  constructor(problema: string, readonly artefacto: unknown, fin?: string) {
    super(SERVICIO, `la respuesta no tiene el formato pedido (${problema}${fin ? `; fin: ${fin}` : ''})`, true);
  }
}

export class ErrorDeLimiteGemini extends ErrorDeServicio {
  constructor() {
    super(SERVICIO, 'salida truncada (MAX_TOKENS). Amplía la ventana de generación o reduce el tamaño de la respuesta.', true);
  }
}

export class TimeoutGemini extends ErrorDeServicio {
  constructor(readonly metodo: string, readonly timeoutMs: number) {
    super(SERVICIO, `no contesta a tiempo en ${metodo} (${timeoutMs} ms)`, true);
  }
}

/**
 * Gemini rechazó la petición (HTTP 400, 403 o 404) antes de generar nada: no hay respuesta ni cargo.
 * `cuerpo` es el texto del error del proveedor (recortado), p. ej. el 400 por un esquema con demasiados estados.
 */
export class ErrorDeRechazoGemini extends ErrorDeUsuario {
  constructor(mensaje: string, readonly status: number, readonly cuerpo: string) {
    super(mensaje, cuerpo ? [cuerpo] : []);
    this.name = 'ErrorDeRechazoGemini';
  }
  /** El proveedor no admite el formato de respuesta pedido (esquema demasiado complejo o no válido). */
  get esDeEsquema(): boolean {
    return this.status === 400 && /too many states|schema/i.test(this.cuerpo);
  }
  /** La clave de API no vale (caducada, mal pegada o sin permiso): Gemini la rechaza con 400 INVALID_ARGUMENT o 403. */
  get esDeClave(): boolean {
    return (this.status === 400 || this.status === 403) && !this.esDeEsquema && /api[ _]?key/i.test(this.cuerpo);
  }
  /** Seguro que no se generó nada: un 400 o 404 se rechaza antes de procesar. Un 403 queda incierto (lo resuelve una persona). */
  get noGeneroNada(): boolean {
    return this.status === 400 || this.status === 404;
  }
}

export class ErrorHttpGemini extends ErrorDeServicio {
  constructor(readonly status: number, detalle: string, reintentable: boolean) {
    super(SERVICIO, `HTTP ${status}: ${detalle}`, reintentable);
  }
}

export class ClienteGemini {
  private readonly fetch: typeof fetch;
  private readonly dormir: (ms: number) => Promise<void>;
  private readonly avisar: (mensaje: string) => void;
  private readonly alUsar: (uso: UsoGemini) => void;
  private readonly tiempoMaximoMs: number;
  private readonly reintentos: boolean;
  private readonly maxTokens?: number;
  private readonly maxOutputTokens?: number;
  private readonly nivelThinking?: NivelThinking;
  private readonly tokensEntradaEstimados: number | undefined;
  private readonly alContarEntrada: OpcionesClienteGemini['alContarEntrada'];
  /** Si un modelo falla, las siguientes llamadas de esta ejecución empiezan por el de respaldo. */
  private primerModelo = 0;
  private readonly antesDeEnviar: OpcionesClienteGemini['antesDeEnviar'];
  private ultimoModelo?: string;
  /** Por qué terminó la última respuesta (STOP, MAX_TOKENS…): sale en el error si el JSON no vale. */
  private ultimoFin?: string;

  get modeloUtilizado(): string {
    return this.ultimoModelo ?? this.modelos[this.primerModelo] ?? 'Gemini';
  }

  /** `modelos`: el principal primero y después los de respaldo. */
  constructor(
    private readonly apiKey: string,
    private readonly modelos: string[],
    opciones: OpcionesClienteGemini = {},
  ) {
    this.antesDeEnviar = opciones.antesDeEnviar;
    this.fetch = opciones.fetch ?? fetch;
    this.dormir = opciones.dormir ?? ((ms) => new Promise((resolver) => setTimeout(resolver, ms)));
    this.avisar = opciones.avisar ?? (() => {});
    this.alUsar = opciones.alUsar ?? (() => {});
    this.tiempoMaximoMs = opciones.tiempoMaximoMs ?? TIEMPO_MAXIMO_PETICION_MS;
    this.reintentos = opciones.reintentos ?? true;
    this.maxTokens = opciones.maxTokens;
    this.maxOutputTokens = opciones.maxOutputTokens;
    this.tokensEntradaEstimados = opciones.tokensEntradaEstimados;
    this.alContarEntrada = opciones.alContarEntrada;
    this.nivelThinking = opciones.nivelThinking;
  }

  async generarJson<T>(instrucciones: string, partes: ParteGemini[], esquema: z.ZodType<T>, responseJsonSchema?: object): Promise<T> {
    let conversacion: Mensaje[] = [{ role: 'user', parts: partes }];

    for (let intento = 1; ; intento++) {
      const texto = await this.generar(instrucciones, conversacion, responseJsonSchema);
      const resultado = interpretarJson(texto, esquema);
      if (resultado.ok) return resultado.datos;
      if (!this.reintentos || intento >= 2 || partes.some(parte => !('text' in parte) && parte.videoMetadata)) throw new ErrorDeFormatoGemini(resultado.problema, resultado.artefacto, this.ultimoFin);

      conversacion = [
        ...conversacion,
        { role: 'model', parts: [{ text: texto }] },
        { role: 'user', parts: [{ text: `Tu respuesta no es válida: ${resultado.problema}. Devuelve solo el JSON corregido, con la forma pedida.` }] },
      ];
    }
  }

  private async generar(instrucciones: string, conversacion: Mensaje[], responseJsonSchema?: object): Promise<string> {
    const respuesta = await this.pedir({
      systemInstruction: { parts: [{ text: instrucciones }] },
      contents: conversacion,
      generationConfig: {
        responseMimeType: 'application/json',
        ...(responseJsonSchema ? { responseJsonSchema } : {}),
        ...(this.nivelThinking ? { thinkingConfig: { thinkingLevel: this.nivelThinking } } : {}),
      },
    });
    const bruto = await this.leerJson(respuesta, 'generateContent');
    const metadatos = MetadatosRespuesta.safeParse(bruto).data;
    const uso = this.maxTokens === undefined && this.maxOutputTokens === undefined
      ? metadatos?.usageMetadata
      : UsoDeGeneracion.safeParse((bruto as { usageMetadata?: unknown } | null)?.usageMetadata).data;
    if (uso) {
      this.alUsar({
        modelo: metadatos?.modelVersion ?? '¿?',
        tokensEntrada: uso.promptTokenCount,
        tokensSalida: uso.candidatesTokenCount,
        tokensRazonamiento: uso.thoughtsTokenCount,
      });
    }
    const datos = Respuesta.parse(bruto);

    if (datos.promptFeedback?.blockReason) {
      throw new ErrorDeServicio(SERVICIO, `ha bloqueado la petición (${datos.promptFeedback.blockReason})`, false);
    }
    const candidato = datos.candidates?.[0];
    this.ultimoFin = candidato?.finishReason;
    if (this.ultimoFin === 'MAX_TOKENS' && (this.maxTokens !== undefined || this.maxOutputTokens !== undefined)) {
      throw new ErrorDeLimiteGemini();
    }
    const texto = (candidato?.content?.parts ?? [])
      .filter((parte) => !parte.thought)
      .map((parte) => parte.text ?? '')
      .join('');
    if (!texto) throw new ErrorDeServicio(SERVICIO, `respuesta vacía (${candidato?.finishReason ?? 'sin motivo'})`, true);
    return texto;
  }

  private async pedir(cuerpo: SolicitudGemini): Promise<Response> {
    for (let i = this.primerModelo; i < this.modelos.length; i++) {
      const modelo = this.modelos[i]!;
      try {
        return await this.pedirAModelo(modelo, cuerpo);
      } catch (error) {
        const siguiente = this.modelos[i + 1];
        if (!this.reintentos || !(error instanceof ErrorDeServicio && error.reintentable) || !siguiente) throw error;
        this.avisar(`${modelo} no responde ahora (${error.message.slice(0, 120)}). Sigo con ${siguiente}.`);
        this.primerModelo = i + 1;
      }
    }
    throw new ErrorDeUsuario('No hay ningún modelo de Gemini configurado (GEMINI_MODELO).');
  }

  private async pedirAModelo(modelo: string, cuerpo: SolicitudGemini): Promise<Response> {
    if (this.maxTokens === undefined && this.maxOutputTokens === undefined) return this.enviar(modelo, 'generateContent', cuerpo);

    if (this.maxOutputTokens !== undefined) {
      cuerpo = { ...cuerpo, generationConfig: { ...cuerpo.generationConfig, maxOutputTokens: this.maxOutputTokens } };
    }
    let totalTokens = this.tokensEntradaEstimados;
    if (totalTokens === undefined) {
      const conteo = await this.enviar(modelo, 'countTokens', { generateContentRequest: { model: `models/${modelo}`, ...cuerpo } });
      ({ totalTokens } = Conteo.parse(await this.leerJson(conteo, 'countTokens')));
    }
    await this.alContarEntrada?.(totalTokens);
    const maxOutputTokens = this.maxOutputTokens ?? (this.maxTokens ?? 0) - totalTokens;
    if (maxOutputTokens <= 0) {
      throw new ErrorDeUsuario(`La entrada de Gemini ocupa ${totalTokens} tokens y no deja espacio para generar con un límite de ${this.maxTokens} tokens.`);
    }
    return this.enviar(modelo, 'generateContent', {
      ...cuerpo,
      generationConfig: { ...cuerpo.generationConfig, maxOutputTokens },
    });
  }

  private async leerJson(respuesta: Response, metodo: string): Promise<unknown> {
    try {
      return await respuesta.json();
    } catch (error) {
      if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) {
        throw new TimeoutGemini(metodo, this.tiempoMaximoMs);
      }
      throw error;
    }
  }

  private async enviar(modelo: string, metodo: 'generateContent' | 'countTokens', cuerpo: unknown): Promise<Response> {
    const url = `${BASE}/${encodeURIComponent(modelo)}:${metodo}`;
    const pausas = this.reintentos ? PAUSAS_REINTENTO_MS : [];
    for (let intento = 0; ; intento++) {
      if (metodo === 'generateContent') await this.antesDeEnviar?.(modelo);
      let respuesta: Response | undefined;
      const signal = AbortSignal.timeout(this.tiempoMaximoMs);
      try {
        respuesta = await this.fetch(url, {
          method: 'POST',
          headers: { 'x-goog-api-key': this.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(cuerpo),
          signal,
        });
      } catch (error) {
        // Si no contesta en el tiempo máximo, no se repite: se pasa al modelo de respaldo.
        if (signal.aborted || (error as Error).name === 'TimeoutError') throw new TimeoutGemini(metodo, this.tiempoMaximoMs);
        if (intento >= pausas.length) {
          throw new ErrorDeServicio(SERVICIO, `sin conexión: ${(error as Error).message}`, true);
        }
      }

      if (respuesta?.ok) {
        if (metodo === 'generateContent') this.ultimoModelo = modelo;
        return respuesta;
      }
      if (respuesta) {
        if (respuesta.status === 400 || respuesta.status === 403) {
          throw new ErrorDeRechazoGemini(`Gemini rechaza la petición (HTTP ${respuesta.status}). Revisa GEMINI_API_KEY y GEMINI_MODELO.`,
            respuesta.status, (await respuesta.text()).slice(0, 400));
        }
        if (respuesta.status === 404) throw new ErrorDeRechazoGemini(`Gemini no conoce el modelo «${modelo}». Cambia GEMINI_MODELO en .env.`, 404, '');
        const reintentable = respuesta.status === 429 || respuesta.status >= 500;
        if (!reintentable || intento >= pausas.length) {
          throw new ErrorHttpGemini(respuesta.status, (await respuesta.text()).replace(/\s+/g, ' ').slice(0, 200), reintentable);
        }
      }
      await this.dormir(pausas[intento] ?? 0);
    }
  }
}

type Interpretacion<T> = { ok: true; datos: T } | { ok: false; problema: string; artefacto: unknown };

export function interpretarJson<T>(texto: string, esquema: z.ZodType<T>): Interpretacion<T> {
  const limpio = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let datos: unknown;
  try {
    datos = JSON.parse(limpio);
  } catch (error) {
    // Con el motivo de JSON.parse y el final del texto se ve si la respuesta vino cortada o mal escapada.
    return { ok: false, problema: `no es JSON válido: ${(error as Error).message.slice(0, 120)}; ${texto.length} caracteres, termina en «${texto.slice(-80).replace(/\s+/g, ' ')}»`, artefacto: texto };
  }
  const resultado = esquema.safeParse(datos);
  return resultado.success ? { ok: true, datos: resultado.data } : { ok: false, problema: describirProblemas(resultado.error).join('; '), artefacto: datos };
}
