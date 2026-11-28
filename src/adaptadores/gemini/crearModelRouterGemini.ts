import { ModelRouter } from '../../aplicacion/reel/modelRouter.js';
import type { Config } from '../../config.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { GeminiArgon, GeminiHydrogen, GeminiNeon, type OpcionesGeminiReel } from './ProveedoresGeminiReel.js';

const Adaptadores = { hydrogen: GeminiHydrogen, neon: GeminiNeon, argon: GeminiArgon };

export function crearModelRouterGemini(config: Config, opciones: Pick<OpcionesGeminiReel, 'fetch' | 'ahora'> = {}): ModelRouter {
  if (!config.geminiApiKey) throw new ErrorDeUsuario('Configura GEMINI_API_KEY para ejecutar el reel con Gemini.');
  const facturacion = config.geminiFacturacion;
  const credenciales = { apiKey: config.geminiApiKey, carpetaDatos: config.carpetaDatos, facturacion, ...opciones };
  return new ModelRouter((perfil, modelo) => new Adaptadores[perfil](modelo, credenciales), {
    modeloDirector: config.geminiModeloDirector,
    modeloEscalado: config.geminiModeloEscalado,
    topeUsdReel: config.geminiTopeUsdReel,
    facturacion, ahora: opciones.ahora,
  });
}
