/**
 * Fase 7 · montaje de un reel desde su PaqueteDeMontaje (TimelineManifest + activos aprobados). No gasta: no hay
 * ningún puerto de generación en este proceso. Nunca sobrescribe una versión existente.
 *
 *   tsx src/herramientas/montajeReel.ts <paquete.json> <carpeta-salida> [--version 1] [--lector apple|simulado]
 *
 * Las rutas relativas del paquete se resuelven desde la carpeta del propio JSON. Sin `tsrct` el máster sale de FFmpeg
 * y el registro lo anota «sin editable»; sin HyperFrames, los efectos usan su alternativa FFmpeg del catálogo.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CatalogoTipografico } from '../adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../adaptadores/compositor/MotorTexto.js';
import { LectorAppleVision } from '../adaptadores/imagen/LectorAppleVision.js';
import { SegmentadorVision } from '../adaptadores/imagen/SegmentadorVision.js';
import { LectorSimulado } from '../adaptadores/simulado/LectorSimulado.js';
import { CompositorHyperFrames } from '../adaptadores/video/CompositorHyperFrames.js';
import { MezcladorFFmpeg } from '../adaptadores/video/MezcladorFFmpeg.js';
import { MontadorFFmpeg } from '../adaptadores/video/MontadorFFmpeg.js';
import { ProyectoTesseract } from '../adaptadores/video/ProyectoTesseract.js';
import { RenderizadorDeRotulos } from '../adaptadores/video/rotulosRGBA.js';
import { ampliarParaOcr, verificadorFFmpeg } from '../adaptadores/video/verificacionMaster.js';
import { montarReel } from '../aplicacion/reel/montarReel.js';
import { PaqueteDeMontaje } from '../dominio/reel/contratos/paqueteMontaje.js';

const RAIZ = resolve(new URL('../..', import.meta.url).pathname);
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { version: { type: 'string', default: '1' }, lector: { type: 'string', default: 'apple' } },
});
const [rutaPaquete, salida] = positionals;
if (!rutaPaquete || !salida) {
  console.error('Uso: tsx src/herramientas/montajeReel.ts <paquete.json> <carpeta-salida> [--version N] [--lector apple|simulado]');
  process.exit(2);
}
if (values.lector !== 'apple' && values.lector !== 'simulado') throw new Error('--lector debe ser apple o simulado');
if (values.lector === 'apple' && !LectorAppleVision.disponible()) {
  throw new Error('El OCR de Apple Vision no está disponible en esta máquina. Usa --lector simulado de forma explícita.');
}

const paquete = PaqueteDeMontaje.parse(JSON.parse(await readFile(rutaPaquete, 'utf8')));
const carpetaTipografias = join(RAIZ, 'recursos', 'tipografias');
const catalogo = new CatalogoTipografico(carpetaTipografias);
const rotulos = new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo);
const conSegmentador = Object.values(paquete.mascaras).some(({ metodo }) => metodo === 'segmentador');

const registro = await montarReel(paquete, { raiz: dirname(resolve(rutaPaquete)), salida: resolve(salida), version: Number(values.version) }, {
  montador: new MontadorFFmpeg({
    rotulos, carpetaTipografias, compositor: new CompositorHyperFrames({ raiz: RAIZ }),
    ...(conSegmentador ? { segmentador: new SegmentadorVision(RAIZ) } : {}),
  }),
  mezclador: new MezcladorFFmpeg(),
  editor: new ProyectoTesseract(),
  lector: values.lector === 'apple' ? new LectorAppleVision() : new LectorSimulado(),
  prepararOcr: ampliarParaOcr,
  verificador: verificadorFFmpeg,
  carpetaTipografias,
});

console.log(JSON.stringify({
  cumple: registro.cumple, incidencias: registro.incidencias,
  corteLimpio: registro.corteLimpio.ruta, master: registro.master.ruta, preview: registro.preview.ruta,
  formato: registro.master.sonda, audio: registro.audio && { ...registro.audio.master, normalizacion: registro.audio.normalizacion },
  efectos: registro.efectos.map(({ ref, aplicado, motivo }) => ({ ref, aplicado: aplicado.effectId, motor: aplicado.motor, motivo })),
  rotulos: registro.rotulos.map(({ ref, peorFotograma, contraste, lecturas, coincide, desvioTintaPx, motivo }) => ({ ref, peorFotograma, contraste, lecturas, coincide, desvioTintaPx, motivo })),
  editable: registro.editable, gastoGeneracion: registro.gastoGeneracion,
}, null, 2));
process.exit(registro.cumple ? 0 : 1);
