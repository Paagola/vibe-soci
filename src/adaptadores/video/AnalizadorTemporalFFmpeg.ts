import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import {
  EntradaAnalizadorTemporal, type AnalizadorTemporal, type BandaTemporal, type HojaTemporal, type PreparacionTemporal, type TresMuestras,
} from '../../puertos/AnalizadorTemporal.js';
import { detectarBandas } from './detectarBandas.js';
import { descargarReferencia, detectarCortes, extraerFotogramas, hojaDeFotogramas } from './herramientasReel.js';

import { sondearVideo } from './procesosVideo.js';

export { detectarBandas } from './detectarBandas.js';

const FPS_HOJA = 2.5;
const DESPLAZAMIENTO = 0.2;
// Siete filas de seis celdas caben en una imagen de 2048 px sin reducir los fotogramas para visión.
const FOTOGRAMAS_POR_PAGINA = 42;

const redondear = (valor: number) => Number(valor.toFixed(6));

async function huella(archivo: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const fragmento of createReadStream(archivo)) hash.update(fragmento);
  return hash.digest('hex');
}

function comprobarBandas(bandas: readonly BandaTemporal[], ancho: number, alto: number): void {
  const ids = new Set(bandas.map(({ id }) => id));
  if (ids.size !== bandas.length || bandas.some(banda => banda.x + banda.ancho > ancho || banda.y + banda.alto > alto)) {
    throw new Error('Las bandas requieren identificadores únicos y regiones dentro del vídeo.');
  }
}

async function cortesDeLaReferencia(rutaVideo: string, bandas: readonly BandaTemporal[], ancho: number, alto: number) {
  const regiones = bandas.filter(banda => banda.x !== 0 || banda.y !== 0 || banda.ancho !== ancho || banda.alto !== alto);
  const [global, ...regionales] = await Promise.all([
    detectarCortes({ rutaVideo }),
    ...regiones.map(({ id, ...region }) => detectarCortes({ rutaVideo, region })),
  ]);
  return [
    ...global.cortes.map(corte => ({ t: corte.tiempoSegundos, metodo: 'FFmpeg, cambio global de escena (umbral 0,28)' })),
    ...regionales.flatMap(({ cortes }, i) => cortes.map(corte => ({
      t: corte.tiempoSegundos, metodo: 'FFmpeg, cambio regional de escena (umbral 0,28)', bandaId: regiones[i]!.id,
    }))),
  ];
}

function limitesDeTramos(cortes: PreparacionTemporal['cortes'], inicio: number, fin: number, fps: number): number[] {
  // Si cortes regionales y globales caen en el mismo fotograma, prevalece el global.
  const limites = [inicio, fin];
  for (const corte of cortes) {
    if (corte.t > inicio && corte.t < fin && limites.every(limite => Math.abs(limite - corte.t) > 1 / fps + 1e-6)) {
      limites.push(corte.t);
    }
  }
  return limites.sort((a, b) => a - b);
}

function tiemposDelTramo(inicio: number, fin: number, fps: number): [number, number, number] {
  const duracion = fin - inicio;
  // Compensa el redondeo de FFprobe sin escoger un fotograma anterior al corte.
  const primero = inicio === 0 ? 0 : inicio + Math.min(0.000002, duracion / 6);
  return [primero, inicio + duracion / 2, fin - Math.min(1 / fps, duracion / 3)].map(redondear) as [number, number, number];
}

async function recortarBanda(muestras: TresMuestras, banda: BandaTemporal, carpeta: string, indice: number, numBanda: number): Promise<TresMuestras> {
  const region = { left: banda.x, top: banda.y, width: banda.ancho, height: banda.alto };
  const recortar = async (muestra: TresMuestras[number], fotograma: number) => {
    const rutaLocal = join(carpeta, `tramo-${indice}-banda-${numBanda}-muestra-${fotograma}.png`);
    await sharp(muestra.rutaLocal).extract(region).png().toFile(rutaLocal);
    return { t: muestra.t, rutaLocal };
  };
  return Promise.all([recortar(muestras[0], 1), recortar(muestras[1], 2), recortar(muestras[2], 3)]);
}

async function crearHoja(
  rutaVideo: string, carpeta: string, nombre: string, duracionPista: number, desplazamiento = 0,
): Promise<HojaTemporal> {
  const paginas: HojaTemporal['paginas'] = [];
  for (let offset = desplazamiento; offset < duracionPista; offset = redondear(offset + FOTOGRAMAS_POR_PAGINA / FPS_HOJA)) {
    const { fotogramas } = await extraerFotogramas({
      rutaVideo, directorioSalida: carpeta, fps: FPS_HOJA, desfaseSegundos: offset, cantidadMaxima: FOTOGRAMAS_POR_PAGINA,
    });
    const rutaLocal = join(carpeta, `${nombre}-${paginas.length + 1}.png`);
    await hojaDeFotogramas({ fotogramas, rutaSalida: rutaLocal, columnas: 6, anchoCelda: 160, altoCelda: 286 });
    paginas.push({ rutaLocal, fotogramas: fotogramas.map(m => ({ t: m.tiempoSegundos, rutaLocal: m.rutaImagen })) });
  }
  if (!paginas.length) throw new Error('La pista de vídeo es demasiado corta para la hoja de fotogramas solicitada.');
  return { rutaLocal: paginas[0]!.rutaLocal, fotogramas: paginas.flatMap(pagina => pagina.fotogramas), paginas };
}

export class AnalizadorTemporalFFmpeg implements AnalizadorTemporal {
  async analizar(entrada: EntradaAnalizadorTemporal): Promise<PreparacionTemporal> {
    const solicitud = EntradaAnalizadorTemporal.parse(entrada);
    const carpeta = await mkdtemp(join(resolve(solicitud.directorioSalida), 'referencia-'));
    try {
      const rutaVideo = solicitud.rutaVideo ?? join(carpeta, 'referencia.mp4');
      if (!solicitud.rutaVideo) await descargarReferencia({ url: solicitud.url, rutaSalida: rutaVideo });
      const { metadata, inicioVideo, duracionVideo } = await sondearVideo(rutaVideo);
      const { ancho, alto, fps, duracionSegundos } = metadata;
      const finVideo = Math.min(duracionSegundos, inicioVideo + duracionVideo);
      const fuente = {
        url: solicitud.url, rutaLocal: rutaVideo, sha256: await huella(rutaVideo), ancho, alto, fps, duracion: duracionSegundos,
      };
      const hoja = await crearHoja(rutaVideo, carpeta, 'hoja', duracionVideo);
      const bandas = solicitud.bandas ?? await detectarBandas(hoja.fotogramas.map(({ rutaLocal }) => rutaLocal), fuente);
      comprobarBandas(bandas, ancho, alto);
      const cortes = await cortesDeLaReferencia(rutaVideo, bandas, ancho, alto);
      const limites = limitesDeTramos(cortes, inicioVideo, finVideo, fps);
      const tramos: PreparacionTemporal['tramos'] = [];
      for (let i = 0; i < limites.length - 1; i++) {
        const tIn = limites[i]!;
        const tOut = limites[i + 1]!;
        const momentos = tiemposDelTramo(tIn, tOut, fps);
        const { fotogramas: originales } = await extraerFotogramas({ rutaVideo, directorioSalida: carpeta, tiemposSegundos: momentos });
        const muestras = originales.map(m => ({ t: m.tiempoSegundos, rutaLocal: m.rutaImagen })) as TresMuestras;
        const evidencias = await Promise.all(bandas.map(async (banda, j) => ({
          bandaId: banda.id, fotogramas: await recortarBanda(muestras, banda, carpeta, i + 1, j + 1),
        })));
        tramos.push({ id: `tramo-${i + 1}`, tIn, tOut, fotogramas: muestras, evidencias });
      }
      const hojaDesplazada = await crearHoja(rutaVideo, carpeta, 'hoja-desplazada', duracionVideo, DESPLAZAMIENTO);
      return { fuente, cortes, bandas, tramos, hoja, hojaDesplazada };
    } catch (error) {
      await rm(carpeta, { recursive: true, force: true });
      throw error;
    }
  }
}
