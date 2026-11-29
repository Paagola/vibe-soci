/**
 * Fase 6 · generación de un reel por el Productor (Nano Banana Pro por la API de Gemini, Magi 2 por la API HTTP de Higgsfield).
 * Nunca se ejecuta en `npm test`. Toda llamada de pago exige --confirmar; sin ella solo valida y resume en local.
 *
 *   tsx --env-file=.env src/herramientas/generacionReel.ts avanzar <entrada.json> [--confirmar] [--intentos 40]
 *   tsx --env-file=.env src/herramientas/generacionReel.ts aprobar <reelId> <huella> --persona <nombre>
 *       (solo desde una terminal interactiva: las paradas las aprueba una persona, no un script)
 *   tsx --env-file=.env src/herramientas/generacionReel.ts conciliar <reelId> <huella> --persona <nombre>
 *       (--request-id <id> --status-url <url> | --sin-trabajo | --regenerar-fotograma)
 *
 * El primer avance genera los fotogramas y se detiene; tras aprobarlos, el siguiente lanza solo el control de 4 s del
 * plano de mayor riesgo; tras aprobar el control, se cotiza la tanda y se detiene hasta aprobar su gasto.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { leerConfig } from '../config.js';
import { AlmacenExpedientesReelFicheros } from '../adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { ColaMagiFicheros } from '../adaptadores/ficheros/ColaMagiFicheros.js';
import { ClienteGemini } from '../adaptadores/gemini/ClienteGemini.js';
import { GeneradorFotoGemini } from '../adaptadores/gemini/GeneradorFotoGemini.js';
import { RevisorVisualGemini } from '../adaptadores/gemini/RevisorVisualGemini.js';
import { registradorDeUso } from '../adaptadores/gemini/registroUso.js';
import { ClienteHiggsfield } from '../adaptadores/higgsfield/ClienteHiggsfield.js';
import { GeneradorVideoMagi, TARIFA_MAGI_USD_POR_SEGUNDO } from '../adaptadores/higgsfield/GeneradorVideoMagi.js';
import { viaDeLaTerminal } from '../aplicacion/post/ganchos.js';
import { prepararGeneracion, type EntradaGeneracionReel } from '../aplicacion/reel/prepararGeneracion.js';
import { ProductorGeneracionReel, type Conciliacion } from '../aplicacion/reel/productorGeneracion.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    confirmar: { type: 'boolean', default: false }, intentos: { type: 'string', default: '1' }, persona: { type: 'string' },
    'request-id': { type: 'string' }, 'status-url': { type: 'string' }, 'sin-trabajo': { type: 'boolean', default: false },
    'regenerar-fotograma': { type: 'boolean', default: false },
  },
});

function productor(): ProductorGeneracionReel {
  const config = leerConfig();
  if (!config.geminiApiKey) throw new Error('Falta GEMINI_API_KEY en .env');
  if (!config.hfKey) throw new Error('Falta HF_KEY en .env (KEY_ID:KEY_SECRET)');
  const modelos = [config.geminiModelo, ...(config.geminiModeloRespaldo ? [config.geminiModeloRespaldo] : [])];
  const clienteRevisor = new ClienteGemini(config.geminiApiKey, modelos, {
    avisar: console.warn, alUsar: registradorDeUso(config.carpetaDatos, 'reel-comprobacion-salida', config.geminiFacturacion),
  });
  return new ProductorGeneracionReel({
    almacen: new AlmacenExpedientesReelFicheros(config.carpetaDatos),
    foto: new GeneradorFotoGemini({
      apiKey: config.geminiApiKey, modelo: config.geminiModeloImagen, facturacion: config.geminiFacturacion,
      topeUsd: config.geminiTopeUsd, carpetaDatos: config.carpetaDatos, origen: 'reel:generacion',
    }),
    revisor: new RevisorVisualGemini(clienteRevisor, modelos),
    video: new GeneradorVideoMagi(new ClienteHiggsfield(config.hfKey), config.hfKey),
    colaMagi: new ColaMagiFicheros(config.carpetaDatos),
    carpetaDatos: config.carpetaDatos,
    facturacionGemini: config.geminiFacturacion,
  });
}

async function avanzar(ruta: string): Promise<void> {
  const entrada = JSON.parse(await readFile(resolve(ruta), 'utf8')) as EntradaGeneracionReel;
  const prep = await prepararGeneracion(entrada);
  console.log(`Reel ${entrada.plan.reelId}: ${prep.planos.length} fotogramas Nano 2K, ${prep.videos.length} planos Magi.`);
  if (prep.promptControl) {
    console.log(`Control de 4 s de ${prep.mayorRiesgo.planoId} (≈ ${(4 * TARIFA_MAGI_USD_POR_SEGUNDO).toFixed(2)} USD a tarifa):\n${prep.promptControl}`);
  }
  const tanda = prep.videos.reduce((s, p) => s + (p.magi?.duracion ?? 0), 0);
  console.log(`Tanda: ${tanda} s pedidos (≈ ${(tanda * TARIFA_MAGI_USD_POR_SEGUNDO).toFixed(2)} USD a tarifa), con su propia parada de gasto.`);
  if (!values.confirmar) {
    console.log('Sin --confirmar no se llama a Gemini ni a Higgsfield. Revisa el resumen y repite con --confirmar.');
    process.exitCode = 2;
    return;
  }
  const p = productor();
  const intentos = Math.max(1, Number(values.intentos));
  for (let i = 0; i < intentos; i++) {
    const estado = await p.avanzar(entrada);
    if (estado.solicitud || estado.estado !== 'en_proceso') {
      console.log(JSON.stringify({ estado: estado.estado, motivo: estado.motivo, solicitud: estado.solicitud }, null, 2));
      return;
    }
    console.log('Generación Magi en curso; se vuelve a consultar el mismo ID en 15 s.');
    if (i + 1 < intentos) await new Promise(r => setTimeout(r, 15_000));
  }
}

async function principal(): Promise<void> {
  const [orden, a, b] = positionals;
  if (orden === 'avanzar' && a) return avanzar(a);
  if (!values.persona || !a || !b) throw new Error('Uso: ver la cabecera de src/herramientas/generacionReel.ts');
  if (orden === 'aprobar') {
    // Como `npm run post` con el productor encendido: sin TTY no hay vía humana y la aprobación se rechaza.
    const via = viaDeLaTerminal({
      productor: true, confirmaORechaza: true, interactiva: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    });
    if (!via) throw new Error('La aprobación solo vale desde una terminal interactiva o desde la web.');
    await productor().aprobar(a, b, values.persona, via);
    console.log(`Aprobado ${b.slice(0, 12)}… por ${values.persona}.`);
    return;
  }
  if (orden === 'conciliar') {
    if (!values['regenerar-fotograma'] && !values['sin-trabajo'] && !(values['request-id'] && values['status-url'])) {
      throw new Error('Indica --request-id y --status-url, --sin-trabajo o --regenerar-fotograma.');
    }
    const resolucion: Conciliacion = values['regenerar-fotograma'] ? { regenerarFotograma: true }
      : values['sin-trabajo'] ? { sinTrabajo: true }
      : { trabajo: { requestId: String(values['request-id']), urlEstado: String(values['status-url']) } };
    await productor().conciliar(a, b, resolucion, values.persona);
    console.log('Conciliado.');
    return;
  }
  throw new Error(`Orden desconocida: ${orden ?? ''}`);
}

principal().catch((error: unknown) => {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
