import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { MODELO_POR_DEFECTO, MODELOS_HIGGSFIELD, type Resolucion } from './adaptadores/higgsfield/modelos.js';
import { validar } from './dominio/validacion.js';
import { MODELOS_GEMINI_REEL, perfilGeminiReel } from './dominio/reel/tarifasGemini.js';

/** Carpeta del proyecto, para que los comandos funcionen desde cualquier directorio. */
export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
export const MODELO_PRODUCTOR_GEMINI = 'gemini-4-hydrogen';

const vacioComoAusente = (valor: unknown) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor);
/** Una variable vacía en .env cuenta como no puesta: así se aplica el valor por defecto. */
const opcional = <T extends z.ZodType>(esquema: T) => z.preprocess(vacioComoAusente, esquema.optional());

const OrigenMp4DeChat = z.url().transform((valor, ctx) => {
  const url = new URL(valor);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    ctx.addIssue({ code: 'custom', message: 'Declara solo el origen HTTPS, sin ruta, credenciales ni consulta.' });
    return z.NEVER;
  }
  return url.origin;
});

const Entorno = z.object({
  OPENAI_API_KEY: opcional(z.string().trim()),
  OPENAI_TALLER_ENVIOS: opcional(z.coerce.number().int().min(0).max(10000)),
  GEMINI_API_KEY: opcional(z.string().trim()),
  GEMINI_MODELO: opcional(z.string().trim()),
  GEMINI_MODELO_RESPALDO: opcional(z.string().trim()),
  GEMINI_MODELO_ESTRATEGIA: opcional(z.string().trim()),
  GEMINI_MODELO_REDACCION: opcional(z.string().trim()),
  GEMINI_MODELO_PRODUCTOR: opcional(z.string().trim()),
  GEMINI_MODELO_PRODUCTOR_RESPALDO: opcional(z.string().trim()),
  GEMINI_FACTURACION: opcional(z.enum(['si', 'no'])),
  GEMINI_TOPE_USD: opcional(z.coerce.number().positive()),
  GEMINI_MODELO_DIRECTOR: opcional(z.string().trim().refine(id => {
    const perfil = perfilGeminiReel(id);
    return perfil === 'neon' || perfil === 'hydrogen';
  }, 'tiene que pertenecer a Gemini 4 Neon o Hydrogen')),
  GEMINI_MODELO_ESCALADO: opcional(z.string().trim().refine(id => perfilGeminiReel(id) === 'argon', 'tiene que pertenecer a Gemini 4 Argon')),
  GEMINI_TOPE_USD_REEL: opcional(z.coerce.number().nonnegative()),
  VIDEO_PROVEEDOR: opcional(z.enum(['magi-2', 'happy-wan'])),
  HAPPY_WAN_FASE: opcional(z.enum(['A'])),
  HAPPY_WAN_TOPE_USD: opcional(z.coerce.number().nonnegative().max(4.5)),
  ESTUDIO_HAPPY_WAN_CHAT: opcional(z.enum(['si', 'no'])),
  ESTUDIO_HAPPY_WAN_CHAT_TOPE_USD: opcional(z.coerce.number().pipe(z.literal(16.38))),
  ESTUDIO_HAPPY_WAN_CHAT_CONCILIACION: opcional(z.string().trim()),
  GEMINI_REEL_PASADAS_DETALLE: opcional(z.coerce.number().int().min(0).max(1)),
  GEMINI_REEL_TOPE_DETALLE_USD: opcional(z.coerce.number().nonnegative()),
  GEMINI_MODELO_IMAGEN: opcional(z.string().trim()),
  GEMINI_MODELO_IMAGEN_REEL: opcional(z.string().trim()),
  HF_KEY: opcional(z.string().trim().regex(/^[^:\s]+:\S+$/, 'tiene que ser KEY_ID:KEY_SECRET')),
  HF_MODELO: opcional(
    z.string().refine((id) => id in MODELOS_HIGGSFIELD, `tiene que ser uno de: ${Object.keys(MODELOS_HIGGSFIELD).join(', ')}`),
  ),
  HF_RESOLUCION: opcional(z.enum(['1k', '2k', '4k'])),
  LIMITE_IMAGENES_DIA: opcional(z.coerce.number().int().min(1)),
  ESTUDIO_DATOS: opcional(z.string()),
  ESTUDIO_DATOS_SIMULADO: opcional(z.string()),
  ESTUDIO_REEL_CHAT_ORIGENES_MP4: opcional(z.string().transform(v => v.split(',').map(o => o.trim()))
    .pipe(z.array(OrigenMp4DeChat))),
  ESTUDIO_BIBLIOTECA: opcional(z.string()),
  ESTUDIO_PRODUCTOR: opcional(z.enum(['si', 'no'])),
  ESTUDIO_ZONA_HORARIA: opcional(z.string().trim().refine(esZonaHoraria, 'tiene que ser una zona horaria IANA, p. ej. Europe/Madrid')),
});

function esZonaHoraria(zona: string): boolean {
  try {
    new Intl.DateTimeFormat('es-ES', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

export interface Config {
  openaiApiKey?: string;
  openaiTallerEnvios?: number;
  geminiApiKey?: string;
  geminiModelo: string;
  /** Se usa si el principal está saturado. */
  geminiModeloRespaldo?: string;
  /** Modelo de texto y visión de la orden con Productor. */
  geminiModeloProductor?: string;
  geminiModeloEstrategia?: string;
  geminiModeloRedaccion?: string;
  geminiModeloProductorRespaldo?: string;
  /** Indica si la clave tiene facturación activa. La generación de imágenes por la API la requiere. */
  geminiFacturacion: boolean;
  /** Tope acumulado de gasto en Gemini (imagen), que comprueba el código antes de cada envío. Google solo avisa. */
  geminiTopeUsd: number;
  geminiModeloDirector?: string;
  geminiModeloEscalado?: string;
  geminiTopeUsdReel?: number;
  geminiReelPasadasDetalle?: number;
  geminiReelTopeDetalleUsd?: number;
  /** Modelo de imagen de la vía de producción. */
  geminiModeloImagen: string;
  geminiModeloImagenReel?: string;
  hfKey?: string;
  /** Modelo de vídeo del Productor: `magi-2` (por defecto) o `happy-wan` (piloto SOCI-53). */
  videoProveedor?: 'magi-2' | 'happy-wan';
  /** Tope acumulado de gasto del piloto Happy Wan, entre todos los reels (USD). */
  /** `A`: el piloto genera solo 1 plano de vídeo de 75 fotogramas a 25 fps, sin multitoma. */
  happyWanFase?: 'A';
  happyWanTopeUsd?: number;
  happyWanChat?: { topeUsd?: number; conciliacion?: string };
  hfModelo: string;
  hfResolucion: Resolucion;
  limiteImagenesDia: number;
  carpetaDatos: string;
  /** Lo que se hace en modo simulado vive aquí y nunca se mezcla con lo real. */
  carpetaDatosSimulado: string;
  /** Orígenes HTTPS exactos admitidos para referencias MP4 directas del chat simulado. Vacío por defecto. */
  reelChatOrigenesMp4?: readonly string[];
  carpetaBiblioteca: string;
  /** Para saber qué es «hoy» en el límite diario. */
  zonaHoraria: string;
  /** El productor (orquestador) del encargo: apagado salvo ESTUDIO_PRODUCTOR=si. */
  productor?: boolean;
}

export function leerConfig(entorno: NodeJS.ProcessEnv = process.env): Config {
  const e = validar(Entorno, entorno, 'La configuración (.env) no es válida.');
  const ruta = (carpeta: string) => (isAbsolute(carpeta) ? carpeta : resolve(RAIZ, carpeta));
  return {
    openaiApiKey: e.OPENAI_API_KEY, openaiTallerEnvios: e.OPENAI_TALLER_ENVIOS ?? 0,
    geminiApiKey: e.GEMINI_API_KEY,
    geminiModelo: e.GEMINI_MODELO ?? 'gemini-3.8-flash',
    geminiModeloRespaldo: e.GEMINI_MODELO_RESPALDO ?? 'gemini-3.5-flash',
    geminiModeloProductor: e.GEMINI_MODELO_PRODUCTOR ?? MODELO_PRODUCTOR_GEMINI,
    geminiModeloEstrategia: e.GEMINI_MODELO_ESTRATEGIA ?? 'gemini-4-argon',
    geminiModeloRedaccion: e.GEMINI_MODELO_REDACCION ?? MODELO_PRODUCTOR_GEMINI,
    geminiModeloProductorRespaldo: e.GEMINI_MODELO_PRODUCTOR_RESPALDO,
    geminiFacturacion: e.GEMINI_FACTURACION === 'si',
    geminiTopeUsd: e.GEMINI_TOPE_USD ?? 1,
    geminiModeloDirector: e.GEMINI_MODELO_DIRECTOR ?? MODELOS_GEMINI_REEL.neon,
    geminiModeloEscalado: e.GEMINI_MODELO_ESCALADO ?? MODELOS_GEMINI_REEL.argon,
    geminiTopeUsdReel: e.GEMINI_TOPE_USD_REEL ?? 0,
    geminiReelPasadasDetalle: e.GEMINI_REEL_PASADAS_DETALLE ?? 1,
    geminiReelTopeDetalleUsd: e.GEMINI_REEL_TOPE_DETALLE_USD ?? 0.05,
    geminiModeloImagen: e.GEMINI_MODELO_IMAGEN ?? 'gemini-3-pro-image',
    geminiModeloImagenReel: e.GEMINI_MODELO_IMAGEN_REEL,
    hfKey: e.HF_KEY,
    videoProveedor: e.VIDEO_PROVEEDOR ?? 'magi-2',
    ...(e.HAPPY_WAN_FASE ? { happyWanFase: e.HAPPY_WAN_FASE } : {}),
    happyWanTopeUsd: e.HAPPY_WAN_TOPE_USD ?? 4.5,
    ...(e.ESTUDIO_HAPPY_WAN_CHAT === 'si' && { happyWanChat: {
      topeUsd: e.ESTUDIO_HAPPY_WAN_CHAT_TOPE_USD,
      conciliacion: e.ESTUDIO_HAPPY_WAN_CHAT_CONCILIACION ? ruta(e.ESTUDIO_HAPPY_WAN_CHAT_CONCILIACION) : undefined,
    } }),
    hfModelo: e.HF_MODELO ?? MODELO_POR_DEFECTO,
    hfResolucion: e.HF_RESOLUCION ?? '4k',
    limiteImagenesDia: e.LIMITE_IMAGENES_DIA ?? 40,
    carpetaDatos: ruta(e.ESTUDIO_DATOS ?? 'datos'),
    carpetaDatosSimulado: ruta(e.ESTUDIO_DATOS_SIMULADO ?? 'datos-simulado'),
    reelChatOrigenesMp4: [...new Set(e.ESTUDIO_REEL_CHAT_ORIGENES_MP4)],
    carpetaBiblioteca: ruta(e.ESTUDIO_BIBLIOTECA ?? 'biblioteca'),
    zonaHoraria: e.ESTUDIO_ZONA_HORARIA ?? 'Europe/Madrid',
    productor: e.ESTUDIO_PRODUCTOR === 'si',
  };
}
