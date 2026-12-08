import { z, type ZodType } from 'zod';
import { limiteDeSalida } from '../../aplicacion/reel/perfilesDeGeneracion.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { AgentResult, type AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { calcularCosteGemini, perfilGeminiReel, tarifaGemini, VERSION_TARIFAS_GEMINI } from '../../dominio/reel/tarifasGemini.js';
import {
  FalloDeModelo, GeneracionNoAutorizada, type ContextoDeModelo, type ProveedorDeModelos, type ResultadoDeModelo,
} from '../../puertos/ProveedorDeModelos.js';
import { esquemaParaGemini } from './esquemaParaGemini.js';
import { ClienteGemini, ErrorDeFormatoGemini, ErrorDeLimiteGemini, ErrorDeRechazoGemini, ErrorHttpGemini, TimeoutGemini, type ParteGemini } from './ClienteGemini.js';
import { registradorDeUso } from './registroUso.js';

export interface OpcionesGeminiReel {
  apiKey: string;
  carpetaDatos: string;
  facturacion: boolean;
  fetch?: typeof fetch;
  ahora?: () => Date;
}

const RespuestaDeAgente = AgentResult.omit({ usage: true, durationMs: true });
const TIEMPO_MAXIMO_VIDEO_MS = 300_000;
const TIEMPO_MAXIMO_IMAGEN_MS = 180_000;

class GeminiReel implements ProveedorDeModelos {
  private readonly ahora: () => Date;

  constructor(private readonly modelo: string, private readonly opciones: OpcionesGeminiReel) {
    this.ahora = opciones.ahora ?? (() => new Date());
  }

  async ejecutar<T>(tarea: AgentTask, contexto: ContextoDeModelo, esquema: ZodType<T>): Promise<ResultadoDeModelo<T>> {
    const inicio = this.ahora();
    let fechaTarifa = contexto.fechaTarifa ?? inicio;
    let uso: AgentResult['usage'] | undefined;
    let artefacto: unknown;
    let generacionEnviada = false;

    try {
      if (contexto.privacidad === 'real_cliente' && !this.opciones.facturacion) {
        throw new ErrorDeUsuario('Los datos reales de clientes requieren facturación activa en Gemini.');
      }
      tarifaGemini(this.modelo, fechaTarifa);
      const contrato = RespuestaDeAgente.extend({ salida: esquema });
      const esquemaJson = z.toJSONSchema(contrato, { io: 'input', unrepresentable: 'any' });
      // A Gemini solo viaja la estructura (sin patrones ni cotas, que producen un 400 por «demasiados estados»); zod comprueba el contrato íntegro al volver.
      const esquemaNativo = esquemaParaGemini(esquemaJson);
      const instrucciones = [
        'Resuelve el encargo del agente usando los datos y medios suministrados. Devuelve solo el JSON que exige el esquema.',
        'Si se incluye una revisión, atiende al error y conserva la evidencia válida. El sistema registra el consumo y la duración.',
        ...(contexto.salidaEstructurada ? [] : [JSON.stringify(esquemaJson)]),
      ].join('\n');
      const partes: ParteGemini[] = [
        { text: JSON.stringify({ tarea, datos: contexto.datos, revision: contexto.revision }) },
        ...(contexto.medios ?? []).map(({ mimeType, data, videoMetadata, mediaResolution }) =>
          ({ inlineData: { mimeType, data }, videoMetadata, mediaResolution })),
        ...(contexto.archivos ?? []).map(({ mimeType, fileUri, videoMetadata, mediaResolution }) =>
          ({ fileData: { mimeType, fileUri }, videoMetadata, mediaResolution })),
      ];
      const medios = [...(contexto.medios ?? []), ...(contexto.archivos ?? [])];
      const multimedia = medios.some(medio => medio.mimeType.toLowerCase().startsWith('video/'))
        ? TIEMPO_MAXIMO_VIDEO_MS : medios.length ? TIEMPO_MAXIMO_IMAGEN_MS : 0;
      const timeoutMs = Math.max(tarea.generacion?.timeoutMs ?? 0, multimedia);
      const maxOutputTokens = tarea.generacion && limiteDeSalida(tarea.generacion);
      const maxTokensAnterior = tarea.generacion ? undefined : tarea.budget.maxTokens;
      const registrar = registradorDeUso(this.opciones.carpetaDatos, 'reel', this.opciones.facturacion, tarea.reelId, this.ahora);
      const cliente = new ClienteGemini(this.opciones.apiKey, [this.modelo], {
        fetch: this.opciones.fetch,
        tiempoMaximoMs: timeoutMs || undefined,
        reintentos: false,
        maxTokens: maxTokensAnterior,
        maxOutputTokens,
        nivelThinking: tarea.generacion?.nivelThinking,
        tokensEntradaEstimados: contexto.tokensEntradaEstimados,
        alContarEntrada: async entrada => {
          if (maxOutputTokens !== undefined && contexto.reservarGeneracion) {
            fechaTarifa = await contexto.reservarGeneracion(entrada, maxOutputTokens);
          }
        },
        antesDeEnviar: async () => {
          await contexto.antesDeGenerar?.();
          generacionEnviada = true;
        },
        alUsar: tokens => {
          const modeloServido = tokens.modelo === '¿?' ? this.modelo : tokens.modelo;
          const modeloTarifado = perfilGeminiReel(modeloServido) ? modeloServido : this.modelo;
          const costeEstandarUsd = calcularCosteGemini(modeloTarifado, fechaTarifa, {
            entrada: tokens.tokensEntrada, salida: tokens.tokensSalida, razonamiento: tokens.tokensRazonamiento,
          });
          const costeUsd = this.opciones.facturacion ? costeEstandarUsd : 0;
          uso = {
            model: modeloServido, requestedModel: this.modelo, inputTokens: tokens.tokensEntrada,
            outputTokens: tokens.tokensSalida + tokens.tokensRazonamiento, usd: costeUsd,
          };
          const registro = {
            ...tokens, modeloPedido: this.modelo, modeloServido, agente: tarea.agentRole,
            taskId: tarea.taskId, reelId: tarea.reelId, costeUsd, costeEstandarUsd,
            tarifa: {
              ...tarifaGemini(modeloTarifado, fechaTarifa), version: VERSION_TARIFAS_GEMINI,
              modelo: modeloTarifado, estimada: modeloTarifado !== tokens.modelo,
            },
          };
          registrar(registro);
        },
      });

      const resultado = await cliente.generarJson(instrucciones, partes, contrato, contexto.salidaEstructurada ? esquemaNativo : undefined);
      artefacto = resultado.salida;
      if (!uso) throw new Error('Gemini devolvió una respuesta sin consumo verificable.');
      if (maxTokensAnterior !== undefined && uso.inputTokens + uso.outputTokens > maxTokensAnterior) {
        throw new Error(`Gemini declaró ${uso.inputTokens + uso.outputTokens} tokens para un límite de ${maxTokensAnterior}.`);
      }
      return { ...resultado, usage: AgentResult.shape.usage.parse(uso), durationMs: this.duracion(inicio) };
    } catch (error) {
      if (error instanceof GeneracionNoAutorizada) throw error;
      const codigo = error instanceof ErrorDeLimiteGemini ? 'max_tokens'
        : error instanceof TimeoutGemini ? 'timeout' : error instanceof ErrorDeFormatoGemini ? 'formato' : 'proveedor';
      const rechazoExplicito = error instanceof ErrorDeRechazoGemini ? error.noGeneroNada : error instanceof ErrorDeUsuario || (error instanceof ErrorHttpGemini && error.status < 500);
      throw new FalloDeModelo(error instanceof Error ? error.message : String(error), {
        uso,
        artefacto: error instanceof ErrorDeFormatoGemini ? error.artefacto : artefacto,
        incierto: generacionEnviada && !uso && !rechazoExplicito,
        rechazadoSinGenerar: ((error instanceof ErrorHttpGemini && error.status >= 400 && error.status < 500) || (error instanceof ErrorDeRechazoGemini && error.noGeneroNada)) && !uso,
        durationMs: this.duracion(inicio),
      }, codigo, error);
    }
  }

  private duracion(inicio: Date): number {
    return Math.max(0, this.ahora().getTime() - inicio.getTime());
  }
}

export class GeminiNeon extends GeminiReel {}
export class GeminiHydrogen extends GeminiReel {}
export class GeminiArgon extends GeminiReel {}
