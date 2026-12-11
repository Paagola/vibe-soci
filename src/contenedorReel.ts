/**
 * Fase 9 · Raíz de composición del reel: el Productor de la comanda con etapas simuladas (sin red ni gasto) o reales
 * (Gemini para el análisis, la dirección y Nano Banana Pro; Magi 2 por la API de Higgsfield; FFmpeg para montaje,
 * crítica y entrega). Lo usan la web (`src/web/estudio.ts`) y la CLI de generación.
 *
 * Las etapas reales se construyen perezosamente: el servidor arranca sin claves y el cableado solo se monta (y solo
 * falla por falta de claves) cuando una comanda real llega a una etapa. Ninguna prueba ejecuta una etapa real.
 */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CatalogoTipografico } from './adaptadores/compositor/tipografias.js';
import { MotorTexto } from './adaptadores/compositor/MotorTexto.js';
import { AlmacenExpedientesReelFicheros } from './adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { BibliotecaDeReferenciasFicheros } from './adaptadores/ficheros/BibliotecaDeReferenciasFicheros.js';
import { BibliotecaTratamientosFicheros } from './adaptadores/ficheros/BibliotecaTratamientosFicheros.js';
import { CacheDeAnalisisReel } from './adaptadores/ficheros/CacheDeAnalisisReel.js';
import { ColaMagiFicheros } from './adaptadores/ficheros/ColaMagiFicheros.js';
import { ClienteGemini } from './adaptadores/gemini/ClienteGemini.js';
import { crearAnalistaDeReferenciasReel } from './adaptadores/gemini/crearAnalistaDeReferenciasReel.js';
import { crearModelRouterGemini } from './adaptadores/gemini/crearModelRouterGemini.js';
import { GeneradorFotoGemini } from './adaptadores/gemini/GeneradorFotoGemini.js';
import { registradorDeUso } from './adaptadores/gemini/registroUso.js';
import { RevisorVisualGemini } from './adaptadores/gemini/RevisorVisualGemini.js';
import { ClienteHiggsfield } from './adaptadores/higgsfield/ClienteHiggsfield.js';
import { GeneradorVideoHappyWan } from './adaptadores/higgsfield/GeneradorVideoHappyWan.js';
import { GeneradorVideoMagi } from './adaptadores/higgsfield/GeneradorVideoMagi.js';
import { RegistroDePilotoVideoFicheros } from './adaptadores/ficheros/RegistroDePilotoVideoFicheros.js';
import { LectorAppleVision } from './adaptadores/imagen/LectorAppleVision.js';
import { SegmentadorVision } from './adaptadores/imagen/SegmentadorVision.js';
import { crearEtapasSimuladas } from './adaptadores/simulado/reel/etapasSimuladas.js';
import { crearMediosDeDemostracion } from './adaptadores/simulado/reel/mediosDeDemostracion.js';
import { CompositorHyperFrames } from './adaptadores/video/CompositorHyperFrames.js';
import { crearEntregaFFmpeg } from './adaptadores/video/entregaFFmpeg.js';
import { MezcladorFFmpeg } from './adaptadores/video/MezcladorFFmpeg.js';
import { mediosPlanificadorReel } from './adaptadores/video/mediosPlanificadorReel.js';
import { medirSenalesPlanificadorReel } from './adaptadores/video/senalesPlanificadorReel.js';
import { MontadorFFmpeg } from './adaptadores/video/MontadorFFmpeg.js';
import { ProyectoTesseract } from './adaptadores/video/ProyectoTesseract.js';
import { RenderizadorDeRotulos } from './adaptadores/video/rotulosRGBA.js';
import { ampliarParaOcr, verificadorFFmpeg } from './adaptadores/video/verificacionMaster.js';
import { crearProductorDeReel, type ProductorDeReel } from './aplicacion/productor/comandaReel.js';
import type { AnalistaDeReferencias } from './aplicacion/reel/analistaDeReferencias.js';
import { crearDirectorCreativoReel } from './aplicacion/reel/directorCreativo.js';
import { crearEtapasReales } from './aplicacion/reel/etapasReales.js';
import { ProductorGeneracionReel } from './aplicacion/reel/productorGeneracion.js';
import { RAIZ, type Config } from './config.js';
import { ErrorDeUsuario } from './dominio/errores.js';
import type { Marca } from './dominio/modelos.js';
import type { AlmacenExpedientesReel } from './puertos/AlmacenExpedientesReel.js';
import type { EtapasDelReel } from './puertos/EtapasDelReel.js';
import type { GeneradorVideo } from './puertos/GeneradorVideo.js';
import { COSTE_HAPPY_WAN_720P, COSTE_HAPPY_WAN_720P_FASE_A } from './dominio/reel/modelosDeVideo.js';

const RECURSOS = fileURLToPath(new URL('../recursos/', import.meta.url));

/**
 * Magi 2 por defecto. `VIDEO_PROVEEDOR=happy-wan` elige el piloto SOCI-53 (decisión de Víctor, 07/12/2026), con el tope
 * acumulado `HAPPY_WAN_TOPE_USD` registrado en `<datos>/gasto/happy-wan-piloto.json`.
 */
export function crearGeneradorDeVideo(config: Config, cliente = new ClienteHiggsfield(config.hfKey!)): GeneradorVideo {
  if (config.videoProveedor !== 'happy-wan') return new GeneradorVideoMagi(cliente, config.hfKey!);
  return new GeneradorVideoHappyWan(cliente, config.hfKey!, new RegistroDePilotoVideoFicheros(join(config.carpetaDatos, 'gasto', 'happy-wan-piloto.json')), {
    ...(config.happyWanTopeUsd !== undefined ? { topeUsd: config.happyWanTopeUsd } : {}),
  });
}

/** El Productor de la generación (fase 6) con Gemini para las fotos y el proveedor de vídeo configurado. */
export function crearGeneracionReelReal(config: Config): ProductorGeneracionReel {
  if (!config.geminiApiKey) throw new ErrorDeUsuario('Falta GEMINI_API_KEY en .env');
  if (!config.hfKey) throw new ErrorDeUsuario('Falta HF_KEY en .env (KEY_ID:KEY_SECRET)');
  const modelos = [config.geminiModelo, ...(config.geminiModeloRespaldo ? [config.geminiModeloRespaldo] : [])];
  const clienteRevisor = new ClienteGemini(config.geminiApiKey, modelos, {
    avisar: console.warn, alUsar: registradorDeUso(config.carpetaDatos, 'reel-comprobacion-salida', config.geminiFacturacion),
  });
  return new ProductorGeneracionReel({
    almacen: new AlmacenExpedientesReelFicheros(config.carpetaDatos),
    foto: new GeneradorFotoGemini({
      apiKey: config.geminiApiKey, modelo: config.geminiModeloImagenReel ?? config.geminiModeloImagen, facturacion: config.geminiFacturacion,
      topeUsd: config.geminiTopeUsd, carpetaDatos: config.carpetaDatos, origen: 'reel:generacion',
    }),
    revisor: new RevisorVisualGemini(clienteRevisor, modelos),
    video: crearGeneradorDeVideo(config),
    colaMagi: new ColaMagiFicheros(config.carpetaDatos),
    carpetaDatos: config.carpetaDatos,
    facturacionGemini: config.geminiFacturacion,
  });
}

/** Las etapas reales del reel (`crearEtapasReales`) con sus adaptadores. Construirlas no llama a ningún servicio. */
export function crearEtapasRealesDelReel(config: Config, o: { marcaDelLocal: (local: string) => Promise<Marca> }): EtapasDelReel {
  const router = crearModelRouterGemini(config);
  const biblioteca = new BibliotecaDeReferenciasFicheros(join(RAIZ, 'conocimiento', 'referencias'), join(config.carpetaBiblioteca, 'referencias'));
  // El analista lee las familias de la biblioteca al crearse: se crea la primera vez que se analiza.
  let analista: Promise<Pick<AnalistaDeReferencias, 'analizar'> & Pick<CacheDeAnalisisReel, 'liberarEnvio'>> | undefined;
  const crearAnalista = async () => new CacheDeAnalisisReel(join(config.carpetaDatos, 'cache-referencias-reel'),
    await crearAnalistaDeReferenciasReel({
      router, biblioteca,
      visionNativa: {
        medir: medirSenalesPlanificadorReel, medios: mediosPlanificadorReel,
        maxPasadasDetalle: config.geminiReelPasadasDetalle ?? 1,
        topeDetalleUsd: config.geminiReelTopeDetalleUsd ?? 0.05,
      },
    }));
  const carpetaTipografias = join(RECURSOS, 'tipografias');
  const catalogo = new CatalogoTipografico(carpetaTipografias);
  const lector = new LectorAppleVision();
  return crearEtapasReales({
    router,
    modelosUsd: config.geminiTopeUsdReel ?? 0,
    // Referencias locales: las del repositorio (diseno/) y las subidas del estudio (bajo la carpeta de datos).
    raicesDeReferencia: [join(RAIZ, 'diseno'), config.carpetaDatos],
    // `liberarEnvio` retira la marca `.enviado` al resolver «no cobrada»/«cobrada» una reserva abierta (SOCI-59/64).
    analista: {
      analizar: async (...a) => (await (analista ??= crearAnalista())).analizar(...a),
      liberarEnvio: async (reelId, reservaId) => (await (analista ??= crearAnalista())).liberarEnvio(reelId, reservaId),
    },
    director: crearDirectorCreativoReel({
      router, catalogo, recetas: new BibliotecaTratamientosFicheros(join(RECURSOS, 'tratamientos')).listar(),
    }),
    marcaDelLocal: o.marcaDelLocal,
    generacion: crearGeneracionReelReal(config),
    ...(config.videoProveedor === 'happy-wan' ? { costeVideo: config.happyWanFase === 'A' ? COSTE_HAPPY_WAN_720P_FASE_A : COSTE_HAPPY_WAN_720P } : {}),
    montaje: {
      montador: new MontadorFFmpeg({
        rotulos: new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo), carpetaTipografias,
        compositor: new CompositorHyperFrames({ raiz: RAIZ }), segmentador: new SegmentadorVision(RAIZ),
      }),
      mezclador: new MezcladorFFmpeg(),
      editor: new ProyectoTesseract(),
      lector,
      prepararOcr: ampliarParaOcr,
      verificador: verificadorFFmpeg,
      carpetaTipografias,
    },
    entrega: crearEntregaFFmpeg(),
    critica: { lector },
  });
}

/** Etapas que se construyen la primera vez que el Productor usa alguna (el servidor arranca sin claves). */
function perezosas(crear: () => EtapasDelReel): EtapasDelReel {
  let etapas: EtapasDelReel | undefined;
  return new Proxy({} as EtapasDelReel, { get: (_objetivo, clave) => Reflect.get(etapas ??= crear(), clave) });
}

export interface ReelDelModo {
  productor: ProductorDeReel;
  almacen: AlmacenExpedientesReel;
  /** El reel trabaja en `<carpetaDatos>/reels/<reelId>`. */
  carpetaDatos: string;
  simulado: boolean;
}

/** El Productor de reels de un modo: simulado en `carpetaDatosSimulado`, real en `carpetaDatos`. */
export function crearReelDelModo(config: Config, o: {
  simular: boolean; marcaDelLocal: (local: string) => Promise<Marca>;
  /** Solo el servidor (`arrancar.ts`): en simulado, vídeos y portada de demostración reales (FFmpeg local, sin gasto). */
  mediosDeDemostracion?: boolean;
}): ReelDelModo {
  const carpetaDatos = o.simular ? config.carpetaDatosSimulado : config.carpetaDatos;
  const almacen = new AlmacenExpedientesReelFicheros(carpetaDatos);
  const etapas = o.simular
    ? crearEtapasSimuladas({
      almacen, carpetaDatos, ...(o.mediosDeDemostracion ? { demostracion: crearMediosDeDemostracion(join(carpetaDatos, 'demostracion')) } : {}),
    })
    : perezosas(() => crearEtapasRealesDelReel(config, { marcaDelLocal: o.marcaDelLocal }));
  return { productor: crearProductorDeReel({ almacen, etapas, carpetaDatos }), almacen, carpetaDatos, simulado: o.simular };
}
