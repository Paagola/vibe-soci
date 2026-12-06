import { link, mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { z } from 'zod';
import { MAX_FOTOGRAMAS } from './esquemasHerramientasReel.js';
import { extraerFotogramas, hojaDeFotogramas } from './herramientasReel.js';
import { ejecutarFFmpeg, limpiarTemporal, prepararDestino, rutaDeFichero, sondearVideo } from './procesosVideo.js';
import { seleccionesDeFotogramas } from './seleccionFotogramas.js';

const RutaLocal = z.string().min(1).max(4096).refine(
  (ruta) => !/^(?:-|[a-z][a-z0-9+.-]*:|[\\/]{2})/i.test(ruta) && !/[\u0000-\u001f\u007f]/.test(ruta),
  'Indica una ruta local',
);
const RutaPng = RutaLocal.refine((ruta) => extname(ruta).toLowerCase() === '.png', 'La salida debe ser PNG');
const RutaMp4 = RutaLocal.refine((ruta) => extname(ruta).toLowerCase() === '.mp4', 'La salida debe ser MP4');
const Segundos = z.number().nonnegative().max(3600);
const Id = z.string().min(1).max(80);
const Rango = z.strictObject({ tIn: Segundos, tOut: Segundos }).refine(({ tIn, tOut }) => tOut > tIn, 'tOut debe ser mayor que tIn');
const Franja = z.strictObject({ y: z.int().min(0).max(16383), alto: z.int().min(1).max(16384) });
const Rect = z.strictObject({ x: z.int().min(0), y: z.int().min(0), ancho: z.int().positive(), alto: z.int().positive() });
const MAX_PIXELES = 24_000_000;
const ALTO_ROTULO = 22;

export const EntradaHojaComparada = z.strictObject({
  rutaReferencia: RutaLocal,
  rutaMaster: RutaLocal,
  tramos: z.array(z.strictObject({ id: Id, referencia: Rango, master: Rango })).min(1).max(40),
  bandas: z.array(z.strictObject({ id: Id, referencia: Franja, master: Franja })).min(1).max(12),
  puntos: z.array(z.number().min(0).max(1)).min(1).max(8).optional(),
  anchoCelda: z.int().min(120).max(480).optional(),
  rutaSalida: RutaPng,
}).superRefine((entrada, ctx) => {
  const total = entrada.tramos.length * (entrada.puntos?.length ?? 3);
  if (total > MAX_FOTOGRAMAS) {
    ctx.addIssue({ code: 'custom', path: ['tramos'], message: `tramos × puntos (${total}) supera el límite de ${MAX_FOTOGRAMAS} fotogramas por vídeo` });
  }
});
export const SalidaHojaComparada = z.strictObject({
  rutaSalida: RutaPng,
  ancho: z.int().positive().max(16384),
  alto: z.int().positive().max(16384),
  celdas: z.array(z.strictObject({
    tramoId: Id, bandaId: Id, punto: z.number().min(0).max(1),
    tReferencia: Segundos, tMaster: Segundos, referencia: Rect, master: Rect,
    fotogramaMaster: z.int().nonnegative().optional(),
  })).min(1),
});

export const EntradaPreviewMovil = z.strictObject({
  rutaMaster: RutaLocal,
  rutaSalida: RutaMp4,
  ancho: z.int().min(120).max(720).multipleOf(2).optional(),
  rutaHoja: RutaPng.optional(),
  fotogramasHoja: z.int().min(1).max(48).optional(),
});
export const SalidaPreviewMovil = z.strictObject({
  rutaSalida: RutaMp4,
  ancho: z.int().positive(),
  alto: z.int().positive(),
  duracionS: z.number().positive(),
  rutaHoja: RutaPng.optional(),
});

type Fotograma = { rutaImagen: string };

async function muestrear(ruta: string, tiempos: number[], directorioSalida: string): Promise<Fotograma[]> {
  const video = await sondearVideo(ruta);
  const fin = video.inicioVideo + video.duracionVideo - 0.001;
  const ajustados = tiempos.map(t => Math.min(Math.max(t, video.inicioVideo), fin));
  const { fotogramas } = await extraerFotogramas({ rutaVideo: ruta, tiemposSegundos: ajustados, directorioSalida });
  return fotogramas;
}

/** El índice cita el fotograma decodificado por FFmpeg, sin inferirlo de una captura obtenida por búsqueda temporal. */
async function muestrearMaster(
  video: Awaited<ReturnType<typeof sondearVideo>>, tiempos: number[], cwd: string,
): Promise<Array<Fotograma & { indice: number }>> {
  const fps = video.metadata.fps;
  const ultimo = Math.max(0, Math.ceil(video.duracionVideo * fps - 1e-6) - 1);
  const indices = tiempos.map(t => Math.max(0, Math.min(ultimo, Math.floor((t - video.inicioVideo) * fps + 1e-6))));
  const ordenados = [...new Set(indices)].sort((a, b) => a - b);
  const nombre = (i: number) => `master-${String(i).padStart(3, '0')}.png`;
  let primero = 1;
  for (const { filtro, cuantos } of seleccionesDeFotogramas(ordenados)) {
    await ejecutarFFmpeg(video.archivo, [
      '-loglevel', 'error', '-map', `0:${video.indiceVideo}`, '-an', '-vf', filtro, '-fps_mode', 'passthrough',
      '-frames:v', String(cuantos), '-start_number', String(primero), 'master-%03d.png',
    ], { cwd, antesEntrada: ['-noautorotate'] });
    primero += cuantos;
  }
  const archivos = new Map(ordenados.map((indice, i) => [indice, join(cwd, nombre(i + 1))]));
  return indices.map(indice => ({ indice, rutaImagen: archivos.get(indice)! }));
}

async function franja(
  fotograma: Fotograma, ancho: number, alto: number, f: { y: number; alto: number }, anchoCelda: number, t: number, prefijo: string,
) {
  if (f.y + f.alto > alto) throw new Error(`La banda (${f.y}+${f.alto}) excede el alto del vídeo (${alto})`);
  const imagen = await sharp(await rutaDeFichero(fotograma.rutaImagen), { limitInputPixels: MAX_PIXELES })
    .extract({ left: 0, top: f.y, width: ancho, height: f.alto })
    .resize({ width: anchoCelda }).png().toBuffer();
  const meta = await sharp(imagen).metadata();
  const rotulo = await sharp({ text: {
    text: `<span foreground="#ffffff">${prefijo} t=${t.toFixed(3)} s</span>`, font: 'sans 9', rgba: true,
  } }).png().toBuffer();
  return { imagen, rotulo, alto: meta.height! };
}

export async function generarHojaComparada(entrada: z.input<typeof EntradaHojaComparada>) {
  const { rutaReferencia, rutaMaster, tramos, bandas, puntos = [0.1, 0.5, 0.9], anchoCelda = 240, rutaSalida } =
    EntradaHojaComparada.parse(entrada);
  const [ref, mas] = [await sondearVideo(rutaReferencia), await sondearVideo(rutaMaster)];
  for (const b of bandas) {
    if (b.referencia.y + b.referencia.alto > ref.metadata.alto) throw new Error(`La banda ${b.id} excede el alto de la referencia (${ref.metadata.alto})`);
    if (b.master.y + b.master.alto > mas.metadata.alto) throw new Error(`La banda ${b.id} excede el alto del máster (${mas.metadata.alto})`);
  }
  const altoFranja = (ancho: number, alto: number) => Math.ceil(alto * anchoCelda / ancho);
  const alturas = bandas.map(b => Math.max(
    altoFranja(ref.metadata.ancho, b.referencia.alto), altoFranja(mas.metadata.ancho, b.master.alto)) + ALTO_ROTULO);
  const ancho = puntos.length * 2 * anchoCelda;
  const alto = tramos.length * alturas.reduce((a, b) => a + b, 0);
  if (ancho * alto > MAX_PIXELES) throw new Error('La hoja supera 24 megapíxeles');

  const tiempos = tramos.flatMap(t => puntos.map(p => ({
    tReferencia: t.referencia.tIn + p * (t.referencia.tOut - t.referencia.tIn),
    tMaster: t.master.tIn + p * (t.master.tOut - t.master.tIn),
  })));
  const { destino, temporal } = await prepararDestino(rutaSalida);
  try {
    const extraccion = join(temporal, 'fotogramas');
    await mkdir(extraccion);
    const fRef = await muestrear(rutaReferencia, tiempos.map(t => t.tReferencia), extraccion);
    const fMas = await muestrearMaster(mas, tiempos.map(t => t.tMaster), extraccion);
    const capas: OverlayOptions[] = [];
    const celdas: z.input<typeof SalidaHojaComparada>['celdas'] = [];
    let top = 0;
    for (const [iTramo, tramo] of tramos.entries()) {
      for (const [iBanda, banda] of bandas.entries()) {
        for (const [iPunto, punto] of puntos.entries()) {
          const i = iTramo * puntos.length + iPunto;
          const { tReferencia, tMaster } = tiempos[i]!;
          const left = iPunto * 2 * anchoCelda;
          const a = await franja(fRef[i]!, ref.metadata.ancho, ref.metadata.alto, banda.referencia, anchoCelda, tReferencia, 'R');
          const fotogramaMaster = fMas[i]!.indice;
          const b = await franja(fMas[i]!, mas.metadata.ancho, mas.metadata.alto, banda.master, anchoCelda, fotogramaMaster / mas.metadata.fps, 'M');
          const topRotulo = top + alturas[iBanda]! - ALTO_ROTULO + 4;
          capas.push(
            { input: a.imagen, left, top }, { input: b.imagen, left: left + anchoCelda, top },
            { input: a.rotulo, left: left + 4, top: topRotulo },
            { input: b.rotulo, left: left + anchoCelda + 4, top: topRotulo },
          );
          celdas.push({
            tramoId: tramo.id, bandaId: banda.id, punto, tReferencia, tMaster, fotogramaMaster,
            referencia: { x: left, y: top, ancho: anchoCelda, alto: a.alto },
            master: { x: left + anchoCelda, y: top, ancho: anchoCelda, alto: b.alto },
          });
        }
        top += alturas[iBanda]!;
      }
    }
    const resultado = SalidaHojaComparada.parse({ rutaSalida, ancho, alto, celdas });
    const png = join(temporal, 'hoja.png');
    await sharp({ create: { width: ancho, height: alto, channels: 3, background: '#151c24' } })
      .composite(capas).png().toFile(png);
    const json = join(temporal, 'indice.json');
    await writeFile(json, JSON.stringify(resultado, null, 2));
    await link(json, destino.replace(/\.png$/i, '.json'));
    await link(png, destino);
    return resultado;
  } finally {
    await limpiarTemporal(temporal);
  }
}

export async function generarPreviewMovil(entrada: z.input<typeof EntradaPreviewMovil>) {
  const { rutaMaster, rutaSalida, ancho = 360, rutaHoja, fotogramasHoja = 12 } = EntradaPreviewMovil.parse(entrada);
  const { destino, temporal } = await prepararDestino(rutaSalida);
  try {
    const archivo = join(temporal, 'preview.mp4');
    await ejecutarFFmpeg(await rutaDeFichero(rutaMaster), [
      '-loglevel', 'error', '-map', '0:v:0', '-map', '0:a?', '-vf', `scale=${ancho}:-2:flags=lanczos`,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', archivo,
    ]);
    const medido = await sondearVideo(archivo);
    let hoja: string | undefined;
    if (rutaHoja) {
      const extraccion = join(temporal, 'fotogramas');
      await mkdir(extraccion);
      const tiempos = Array.from({ length: fotogramasHoja }, (_, i) =>
        medido.inicioVideo + ((i + 0.5) / fotogramasHoja) * medido.duracionVideo);
      const { fotogramas } = await extraerFotogramas({ rutaVideo: archivo, tiemposSegundos: tiempos, directorioSalida: extraccion });
      const anchoCelda = Math.min(180, ancho);
      await hojaDeFotogramas({
        fotogramas, rutaSalida: rutaHoja, anchoCelda,
        altoCelda: Math.min(820, Math.round(anchoCelda * medido.metadata.alto / medido.metadata.ancho) + ALTO_ROTULO),
      });
      hoja = rutaHoja;
    }
    await link(archivo, destino);
    return SalidaPreviewMovil.parse({
      rutaSalida, ancho: medido.metadata.ancho, alto: medido.metadata.alto,
      duracionS: medido.metadata.duracionSegundos, ...(hoja ? { rutaHoja: hoja } : {}),
    });
  } finally {
    await limpiarTemporal(temporal);
  }
}
