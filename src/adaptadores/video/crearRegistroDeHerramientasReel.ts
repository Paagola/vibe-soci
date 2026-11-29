import { RegistroDeHerramientas, validarFirma } from '../../aplicacion/reel/registroDeHerramientas.js';
import { emparejarFuente, EntradaEmparejarFuente, SalidaEmparejarFuente } from '../compositor/emparejarFuente.js';
import { EntradaLeerCatalogo, leerCatalogo, SalidaLeerCatalogo } from '../../dominio/reel/catalogoDeEfectos.js';
import { EntradaMedirTexto, medirTexto, SalidaMedirTexto } from '../imagen/medirTexto.js';
import {
  EntradaHojaComparada, EntradaPreviewMovil, generarHojaComparada, generarPreviewMovil, SalidaHojaComparada, SalidaPreviewMovil,
} from './hojaComparada.js';
import {
  detectarSilenciosHerramienta, EntradaDetectarSilencios, EntradaMezclar, mezclarHerramienta, SalidaDetectarSilencios, SalidaMezclar,
} from './herramientasMontaje.js';
import {
  descargarReferencia, detectarCortes, extraerFotogramas, ffprobeAnalizar, hojaDeFotogramas, medirSonoridad,
  EntradaDescargarReferencia, EntradaDetectarCortes, EntradaExtraerFotogramas, EntradaFfprobeAnalizar,
  EntradaHojaDeFotogramas, EntradaMedirSonoridad, SalidaDescargarReferencia, SalidaDetectarCortes,
  SalidaExtraerFotogramas, SalidaFfprobeAnalizar, SalidaHojaDeFotogramas, SalidaMedirSonoridad,
} from './herramientasReel.js';

export function crearRegistroDeHerramientasReel(): RegistroDeHerramientas {
  return new RegistroDeHerramientas(new Map([
    ['descargarReferencia', validarFirma(EntradaDescargarReferencia, SalidaDescargarReferencia, descargarReferencia)],
    ['ffprobe', validarFirma(EntradaFfprobeAnalizar, SalidaFfprobeAnalizar, ffprobeAnalizar)],
    ['ffmpeg.muestrear', validarFirma(EntradaExtraerFotogramas, SalidaExtraerFotogramas, extraerFotogramas)],
    ['ffmpeg.detectarCortes', validarFirma(EntradaDetectarCortes, SalidaDetectarCortes, detectarCortes)],
    ['ffmpeg.hojaFotogramas', validarFirma(EntradaHojaDeFotogramas, SalidaHojaDeFotogramas, hojaDeFotogramas)],
    ['ffmpeg.hojaComparada', validarFirma(EntradaHojaComparada, SalidaHojaComparada, generarHojaComparada)],
    ['ffmpeg.previewMovil', validarFirma(EntradaPreviewMovil, SalidaPreviewMovil, generarPreviewMovil)],
    ['ffmpeg.loudnorm', validarFirma(EntradaMedirSonoridad, SalidaMedirSonoridad, medirSonoridad)],
    ['medirTexto', validarFirma(EntradaMedirTexto, SalidaMedirTexto, medirTexto)],
    ['emparejarFuente', validarFirma(EntradaEmparejarFuente, SalidaEmparejarFuente, emparejarFuente)],
    ['efectos.leerCatalogo', validarFirma(EntradaLeerCatalogo, SalidaLeerCatalogo, leerCatalogo)],
    ['ffmpeg.detectarSilencios', validarFirma(EntradaDetectarSilencios, SalidaDetectarSilencios, detectarSilenciosHerramienta)],
    ['ffmpeg.mezclar', validarFirma(EntradaMezclar, SalidaMezclar, mezclarHerramienta)],
  ]));
}
