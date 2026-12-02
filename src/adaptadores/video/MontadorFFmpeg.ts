import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { z } from 'zod';
import type { EfectoResuelto, EntradaDeEfecto, Parametros } from '../../dominio/reel/catalogoDeEfectos.js';
import { CATALOGO_DE_EFECTOS } from '../../dominio/reel/catalogoDeEfectos.js';
import type { MascaraDelSujeto } from '../../dominio/reel/contratos/paqueteMontaje.js';
import type { BandaPlanificada, GraficoPlanificado, PlanDeMontaje, Region, SegmentoPlanificado } from '../../dominio/reel/planDeMontaje.js';
import {
  aplicarRevelado, bordesAcumulados, extremosDelSujeto, mascaraPorDiferencia, primerFotogramaRevelado, tramoSinOclusion, type Extremos,
} from '../../dominio/reel/reveladoPorMascara.js';
import type { CompositorMotionGraphics, Disponibilidad, RepresentacionDeEfecto } from '../../puertos/CompositorMotionGraphics.js';
import type { Segmentador } from '../../puertos/Foto.js';
import type {
  CapaExportada, Composicion, CorteLimpio, EfectoAplicado, MontadorDeVideo, OpcionesDeComposicion, OpcionesDeCorte, RotuloCompuesto,
} from '../../puertos/MontadorDeVideo.js';
import { ffmpeg, fotogramasCrudos, type Entrada } from './ffmpegMontaje.js';
import { sondearVideo } from './procesosVideo.js';
import type { CapaDeRotulo, RenderizadorDeRotulos } from './rotulosRGBA.js';

/**
 * Montador maestro por FFmpeg (generaliza piloto-cocteles/montaje-v3). Todo sale del PlanDeMontaje derivado del
 * TimelineManifest: trim, reverse y velocidad por segmento, bandas apiladas, mate por diferencia o Segmentador,
 * rótulos RGBA de MotorTexto (sin drawtext) en el orden fondo / texto / sujeto, transiciones y títulos del catálogo.
 */

const ejecutar = promisify(execFile);
const CALIDAD = {
  intermedio: ['-c:v', 'libx264', '-crf', '12', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'],
  corte: ['-c:v', 'libx264', '-crf', '20', '-preset', 'fast', '-pix_fmt', 'yuv420p'],
  master: ['-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p'],
  preview: ['-c:v', 'libx264', '-crf', '28', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'],
} as const;
const AUDIO = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000'];
const MARGEN_ROTULO = 12;

export interface DependenciasMontador {
  readonly rotulos: RenderizadorDeRotulos;
  readonly carpetaTipografias: string;
  readonly segmentador?: Segmentador;
  readonly compositor?: CompositorMotionGraphics;
}

const SondaMaster = z.object({
  streams: z.array(z.object({
    codec_type: z.string(), codec_name: z.string().optional(), width: z.int().optional(), height: z.int().optional(),
    avg_frame_rate: z.string().optional(), nb_read_frames: z.string().optional(),
  })),
  format: z.object({ duration: z.string() }),
});

/** Formato real del vídeo con FFprobe, contando fotogramas decodificados. */
export async function sondearMaster(ruta: string) {
  const { stdout } = await ejecutar('ffprobe', [
    '-v', 'error', '-protocol_whitelist', 'file', '-count_frames',
    '-show_entries', 'stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_frames:format=duration', '-of', 'json', ruta,
  ], { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
  const sonda = SondaMaster.parse(JSON.parse(stdout));
  const video = sonda.streams.find(({ codec_type }) => codec_type === 'video');
  const audio = sonda.streams.find(({ codec_type }) => codec_type === 'audio');
  if (!video) throw new Error(`${ruta} no tiene vídeo.`);
  const [n, d] = (video.avg_frame_rate ?? '0/1').split('/').map(Number);
  return {
    ancho: video.width ?? 0, alto: video.height ?? 0, fps: d ? n! / d : 0, fotogramas: Number(video.nb_read_frames ?? 0),
    duracionSegundos: Number(sonda.format.duration), codecVideo: video.codec_name ?? '', codecAudio: audio?.codec_name ?? null, audio: Boolean(audio),
  };
}

export async function huellaDeArchivo(ruta: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const trozo of createReadStream(ruta)) hash.update(trozo as Buffer);
  return hash.digest('hex');
}

async function asegurarNuevo(destino: string) {
  const existe = await access(destino).then(() => true, () => false);
  if (existe) throw Object.assign(new Error(`El destino ya existe y no se sobrescribe: ${destino}`), { code: 'EEXIST' });
}

/** Encuadre «cubrir» centrado, como el FIT del piloto: escala al lado que falta y recorta el sobrante. */
export function encuadre(anchoFuente: number, altoFuente: number, region: Pick<Region, 'ancho' | 'alto'>): string {
  const escala = anchoFuente * region.alto >= altoFuente * region.ancho ? `scale=-2:${region.alto}` : `scale=${region.ancho}:-2`;
  return `${escala},crop=${region.ancho}:${region.alto}`;
}

/** Mate del piloto v3: diferencia, umbral, cierre por desenfoque y segundo umbral, suavizado final. */
export function filtroDeMate(mascara: Extract<MascaraDelSujeto, { metodo: 'diferencia' }>): string {
  const { umbral, cierre, suavizado } = mascara;
  return `blend=all_mode=difference,format=gray,lut=y='if(gt(val,${umbral}),255,0)',boxblur=${cierre.radio}:${cierre.pasadas},`
    + `lut=y='if(gt(val,${cierre.umbral}),255,0)',boxblur=${suavizado.radio}:${suavizado.pasadas}`;
}

const segundos = (frames: number, fps: number) => (frames / fps).toFixed(6);
const nombreSeguro = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '_');

export class MontadorFFmpeg implements MontadorDeVideo {
  readonly nombre = 'ffmpeg';
  #disponibilidad?: Promise<Disponibilidad>;

  constructor(private readonly deps: DependenciasMontador) {}

  async corteLimpio(plan: PlanDeMontaje, { destino, trabajo, raiz, audio }: OpcionesDeCorte): Promise<CorteLimpio> {
    await asegurarNuevo(destino);
    const { fps } = plan.formato;
    const segmentos = new Map<string, string>();
    await mkdir(join(trabajo, 'limpio'), { recursive: true });
    for (const banda of plan.bandas) {
      for (const segmento of banda.segmentos) {
        const ruta = join(trabajo, 'limpio', `${nombreSeguro(segmento.segmentId)}.mp4`);
        await this.#segmentoLimpio(segmento, banda.region, fps, raiz, ruta);
        segmentos.set(segmento.segmentId, ruta);
      }
    }
    // Sin efectos: cada segmento se corta en el inicio del siguiente y los solapes de transición se pierden.
    const bandas = await Promise.all(plan.bandas.map(async banda => {
      const ruta = join(trabajo, 'limpio', `banda-${nombreSeguro(banda.bandaId)}.mp4`);
      const piezas = banda.segmentos.map((segmento, i) => {
        const siguiente = banda.segmentos[i + 1];
        return (siguiente ? siguiente.destino.desde : segmento.destino.hasta) - segmento.destino.desde;
      });
      await ffmpeg(banda.segmentos.map(({ segmentId }) => ({ ruta: segmentos.get(segmentId)! })), [
        '-loglevel', 'error', '-filter_complex',
        `${piezas.map((frames, i) => `[${i}:v]trim=end_frame=${frames},setpts=PTS-STARTPTS[p${i}]`).join(';')};`
        + `${piezas.map((_, i) => `[p${i}]`).join('')}concat=n=${piezas.length}:v=1:a=0[v]`,
        '-map', '[v]', '-frames:v', String(plan.formato.durationFrames), ...CALIDAD.intermedio, ruta,
      ]);
      return ruta;
    }));
    await this.#final(plan, bandas, [], '', destino, CALIDAD.corte, audio);
    return { ruta: destino, sha256: await huellaDeArchivo(destino), plan, segmentos, trabajo, raiz };
  }

  async componer(corte: CorteLimpio, { destino, perfil, audio }: OpcionesDeComposicion): Promise<Composicion> {
    await asegurarNuevo(destino);
    const { plan, trabajo } = corte;
    const efectos: EfectoAplicado[] = [];
    const rotulos: RotuloCompuesto[] = [];
    const capas: CapaExportada[] = [];
    const carpeta = join(trabajo, `composicion-${Date.now().toString(36)}`);
    await mkdir(carpeta, { recursive: true });
    const bandas: string[] = [];
    for (const banda of plan.bandas) {
      const compuestos: string[] = [];
      for (const [i, segmento] of banda.segmentos.entries()) {
        const cola = banda.segmentos[i + 1]?.transicion.frames ?? 0;
        const resultado = await this.#componerSegmento(segmento, banda, corte.segmentos.get(segmento.segmentId)!, plan, corte.raiz, carpeta, cola);
        compuestos.push(resultado.ruta);
        rotulos.push(...resultado.rotulos);
        capas.push({ segmentId: segmento.segmentId, bandaId: banda.bandaId, fondo: corte.segmentos.get(segmento.segmentId)!, ...(resultado.mate ? { mate: resultado.mate } : {}) });
      }
      bandas.push(await this.#unirBanda(banda, compuestos, plan, carpeta, efectos));
    }
    const graficos: { entrada: Entrada; filtro: string }[] = [];
    for (const grafico of plan.graficos) {
      const capa = await this.#grafico(grafico, plan, carpeta, efectos, rotulos);
      graficos.push(capa);
    }
    const escala = perfil === 'preview' ? `,scale=${Math.round(plan.formato.width / 2 / 2) * 2}:${Math.round(plan.formato.height / 2 / 2) * 2}` : '';
    await this.#final(plan, bandas, graficos, escala, destino, CALIDAD[perfil], audio);
    return { ruta: destino, sha256: await huellaDeArchivo(destino), perfil, efectos, rotulos, capas };
  }

  /** Preview reducida (540 × 960, calidad baja) de un render ya hecho, para revisar sin recomponer. */
  async previsualizar(ruta: string, destino: string): Promise<{ ruta: string; sha256: string }> {
    await asegurarNuevo(destino);
    await ffmpeg([{ ruta }], ['-loglevel', 'error', '-vf', 'scale=540:-2', ...CALIDAD.preview, '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', destino]);
    return { ruta: destino, sha256: await huellaDeArchivo(destino) };
  }

  async #segmentoLimpio(segmento: SegmentoPlanificado, region: Region, fps: number, raiz: string, ruta: string) {
    const fuente = resolve(raiz, segmento.origen.ruta);
    if (segmento.foto) {
      const { width, height } = await sharp(fuente).metadata();
      const avance = `on/${Math.max(1, segmento.duracion - 1)}`;
      const zoom = `zoompan=z='1+0.03*${avance}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${segmento.duracion}:s=${region.ancho}x${region.alto}:fps=${fps}`;
      const filtros = [encuadre(width, height, region), 'scale=iw*2:ih*2', zoom, 'setsar=1', 'format=yuv420p'];
      await ffmpeg([{ ruta: fuente, tipo: 'imagen' }], ['-loglevel', 'error', '-vf', filtros.join(','), '-an', '-frames:v', String(segmento.duracion), ...CALIDAD.intermedio, ruta]);
      return;
    }
    const { metadata } = await sondearVideo(fuente);
    const filtros = [
      `trim=start_frame=${segmento.origen.desde}:end_frame=${segmento.origen.hasta}`, 'setpts=PTS-STARTPTS',
      ...(segmento.speed !== 1 ? [`setpts=PTS/${segmento.speed}`] : []), ...(segmento.reverse ? ['reverse'] : []),
      `fps=${fps}`, encuadre(metadata.ancho, metadata.alto, region), 'setsar=1', 'format=yuv420p',
    ];
    await ffmpeg([{ ruta: fuente }], ['-loglevel', 'error', '-vf', filtros.join(','), '-an', '-frames:v', String(segmento.duracion), ...CALIDAD.intermedio, ruta]);
  }

  async #fondoVacio(segmento: SegmentoPlanificado, region: Region, raiz: string, destino: string) {
    const { fondoVacio } = segmento.sujeto!;
    const fuente = resolve(raiz, fondoVacio!.ruta);
    const { metadata } = await sondearVideo(fuente);
    const ajuste = encuadre(metadata.ancho, metadata.alto, region);
    if (fondoVacio!.frame === 'ultimo') {
      await ffmpeg([{ ruta: fuente, opciones: ['-sseof', '-0.5'] }], ['-loglevel', 'error', '-vf', `${ajuste},format=rgb24`, '-update', '1', destino]);
    } else {
      await ffmpeg([{ ruta: fuente }], ['-loglevel', 'error', '-vf', `select=eq(n\\,${fondoVacio!.frame}),${ajuste},format=rgb24`, '-frames:v', '1', destino]);
    }
  }

  async #mascarasSegmentador(limpio: string, region: Region, carpeta: string): Promise<string> {
    const segmentador = this.deps.segmentador;
    if (!segmentador) throw new Error('La máscara del sujeto pide el Segmentador, pero el montador no lo tiene (cámara en movimiento).');
    await ffmpeg([{ ruta: limpio }], ['-loglevel', 'error', '-start_number', '0', join(carpeta, 'f%04d.png')]);
    const { stdout } = await ejecutar('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', limpio]);
    for (let k = 0; k < Number(stdout.trim()); k++) {
      const nombre = String(k).padStart(4, '0');
      const mascara = await segmentador.mascara(join(carpeta, `f${nombre}.png`));
      await sharp(mascara).greyscale().resize(region.ancho, region.alto, { fit: 'fill' }).png().toFile(join(carpeta, `m${nombre}.png`));
    }
    return join(carpeta, 'm%04d.png');
  }

  /** Columnas ocupadas por el sujeto en cada fotograma del segmento (diferencia contra el fondo vacío o Segmentador). */
  async #extremos(segmento: SegmentoPlanificado, limpio: string, region: Region, fuenteDeMascara: string) {
    const { mascara } = segmento.sujeto!;
    const { ancho, alto } = region;
    const tamano = ancho * alto;
    const deteccion = mascara.deteccion;
    const extremos: (Extremos | null)[] = [];
    if (mascara.metodo === 'diferencia') {
      const grises = await fotogramasCrudos({ ruta: limpio }, 'format=gray', 'gray');
      const fondo = await fotogramasCrudos({ ruta: fuenteDeMascara, tipo: 'imagen' }, 'format=gray', 'gray');
      for (let k = 0; k * tamano < grises.length; k++) {
        const binaria = mascaraPorDiferencia(grises.subarray(k * tamano, (k + 1) * tamano), fondo.subarray(0, tamano), deteccion.umbral);
        extremos.push(extremosDelSujeto(binaria, ancho, alto, deteccion));
      }
    } else {
      const mascaras = await fotogramasCrudos({ ruta: fuenteDeMascara, tipo: 'imagen', opciones: ['-start_number', '0'] }, 'format=gray', 'gray');
      for (let k = 0; k * tamano < mascaras.length; k++) extremos.push(extremosDelSujeto(mascaras.subarray(k * tamano, (k + 1) * tamano), ancho, alto, deteccion));
    }
    return extremos;
  }

  async #componerSegmento(
    segmento: SegmentoPlanificado, banda: BandaPlanificada, limpio: string, plan: PlanDeMontaje, raiz: string, raizCarpeta: string, cola: number,
  ): Promise<{ ruta: string; mate?: string; rotulos: RotuloCompuesto[] }> {
    const { fps } = plan.formato;
    const { region } = banda;
    const carpeta = join(raizCarpeta, nombreSeguro(segmento.segmentId));
    await mkdir(carpeta, { recursive: true });
    const ruta = join(carpeta, 'compuesto.mp4');
    const duracion = segmento.duracion;
    const entradas: Entrada[] = [{ ruta: limpio }];
    const grafo: string[] = [];
    const { sujeto } = segmento;
    let fuenteDeMascara = '';
    if (sujeto) {
      grafo.push(`[0:v]format=rgb24,split=3[b][m0][f0]`);
      if (sujeto.mascara.metodo === 'diferencia') {
        fuenteDeMascara = join(carpeta, 'fondo-vacio.png');
        await this.#fondoVacio(segmento, region, raiz, fuenteDeMascara);
        entradas.push({ ruta: fuenteDeMascara, tipo: 'imagen', opciones: ['-loop', '1', '-framerate', String(fps), '-t', segundos(duracion, fps)] });
        grafo.push(`[1:v]format=rgb24[pl]`, `[m0][pl]${filtroDeMate(sujeto.mascara)}[mk]`);
      } else {
        fuenteDeMascara = await this.#mascarasSegmentador(limpio, region, carpeta);
        entradas.push({ ruta: fuenteDeMascara, tipo: 'imagen', opciones: ['-framerate', String(fps), '-start_number', '0'] });
        grafo.push('[m0]nullsink', `[1:v]format=gray[mk]`);
      }
      grafo.push('[mk]split=2[mk1][mk2]', '[f0][mk1]alphamerge[fg]', '[mk2]format=yuv420p[mate]');
    } else {
      grafo.push('[0:v]format=rgb24[b]');
    }

    const extremos = sujeto && segmento.rotulos.length ? await this.#extremos(segmento, limpio, region, fuenteDeMascara) : undefined;
    const bordes = extremos && sujeto ? bordesAcumulados(extremos, sujeto.mascara.sentidoDeSalida, region.ancho) : undefined;
    let previo = 'b';
    const rotulos: RotuloCompuesto[] = [];
    for (const [j, rotulo] of segmento.rotulos.entries()) {
      const capa = await this.deps.rotulos.capa({ spec: rotulo.spec, texto: rotulo.texto, x: rotulo.x, lineaDeBase: rotulo.lineaDeBase, ancho: region.ancho, alto: region.alto });
      const largo = rotulo.hasta - rotulo.desde;
      const indice = entradas.length;
      let inicioLegible = rotulo.desde + Math.max(0, segmento.transicion.frames - rotulo.desde);
      if (rotulo.aparicion.tipo === 'revelado') {
        if (!bordes) throw new Error(`El revelado de ${segmento.segmentId} necesita la máscara del sujeto.`);
        const { sentido } = rotulo.aparicion;
        const suave = sujeto!.mascara.suavePx;
        for (let k = rotulo.desde; k < rotulo.hasta; k++) {
          const borde = bordes[Math.min(k, bordes.length - 1)]!;
          const fotograma = aplicarRevelado(capa.rgba, region.ancho, region.alto, borde, sentido, suave);
          await sharp(fotograma, { raw: { width: region.ancho, height: region.alto, channels: 4 } })
            .png({ compressionLevel: 1 }).toFile(join(carpeta, `t${j}-${String(k - rotulo.desde).padStart(4, '0')}.png`));
        }
        entradas.push({ ruta: join(carpeta, `t${j}-%04d.png`), tipo: 'imagen', opciones: ['-framerate', String(fps), '-start_number', '0'] });
        const revelado = primerFotogramaRevelado(bordes.slice(rotulo.desde, rotulo.hasta), { x0: capa.tinta.x0, x1: capa.tinta.x1 }, sentido, suave);
        inicioLegible = revelado === null ? Infinity : Math.max(inicioLegible, rotulo.desde + revelado);
      } else {
        const png = join(carpeta, `t${j}.png`);
        await writeFile(png, capa.png);
        entradas.push({ ruta: png, tipo: 'imagen', opciones: ['-loop', '1', '-framerate', String(fps), '-t', segundos(largo, fps)] });
      }
      const fundidos: string[] = [];
      if (rotulo.aparicion.tipo === 'fundido') {
        fundidos.push(`fade=t=in:st=0:d=${segundos(rotulo.aparicion.frames, fps)}:alpha=1`);
        inicioLegible = Math.max(inicioLegible, rotulo.desde + rotulo.aparicion.frames);
      }
      let finLegible = Math.min(rotulo.hasta, duracion - cola);
      if (rotulo.salida.tipo === 'fundido') {
        fundidos.push(`fade=t=out:st=${segundos(largo - rotulo.salida.frames, fps)}:d=${segundos(rotulo.salida.frames, fps)}:alpha=1`);
        finLegible = Math.min(finLegible, rotulo.hasta - rotulo.salida.frames);
      }
      // Texto detrás del sujeto: solo cuenta como legible donde el sujeto no pisa la tinta.
      const visible = extremos && inicioLegible < finLegible
        ? tramoSinOclusion(extremos, { x0: capa.tinta.x0, x1: capa.tinta.x1 }, inicioLegible, finLegible)
        : (inicioLegible < finLegible ? { desde: inicioLegible, hasta: finLegible } : null);
      const retraso = rotulo.desde ? `,tpad=start=${rotulo.desde}:color=black@0` : '';
      grafo.push(`[${indice}:v]format=rgba${fundidos.map(f => `,${f}`).join('')}${retraso}[t${j}]`);
      grafo.push(`[${previo}][t${j}]overlay=0:0:eof_action=pass[x${j}]`);
      previo = `x${j}`;
      rotulos.push({
        ...rotuloCompuesto(`${segmento.segmentId}/${rotulo.layerId}`, rotulo.texto, rotulo.spec.color, capa, region, plan.formato.width,
          visible ? { desde: segmento.destino.desde + visible.desde, hasta: segmento.destino.desde + visible.hasta } : null),
        capa: { png: capa.png },
      });
    }
    grafo.push(sujeto ? `[${previo}][fg]overlay=0:0:eof_action=pass,format=yuv420p[v]` : `[${previo}]format=yuv420p[v]`);
    const mate = sujeto ? join(carpeta, 'mate.mp4') : undefined;
    await ffmpeg(entradas, [
      '-loglevel', 'error', '-filter_complex', grafo.join(';'),
      '-map', '[v]', '-frames:v', String(duracion), ...CALIDAD.intermedio, ruta,
      ...(mate ? ['-map', '[mate]', '-frames:v', String(duracion), ...CALIDAD.intermedio, mate] : []),
    ]);
    return { ruta, ...(mate ? { mate } : {}), rotulos };
  }

  #compositorDisponible(): Promise<Disponibilidad> {
    if (!this.deps.compositor) return Promise.resolve({ disponible: false, motivo: 'Sin compositor de motion graphics configurado.' });
    this.#disponibilidad ??= this.deps.compositor.disponible();
    return this.#disponibilidad;
  }

  /** Recorre la cadena de alternativas hasta un motor ejecutable aquí; anota el motivo de cada salto. */
  async #elegirMotor(entrada: EntradaDeEfecto, params: Parametros) {
    let actual = { entrada, params };
    const motivos: string[] = [];
    while (actual.entrada.motor === 'hyperframes') {
      const disponibilidad = await this.#compositorDisponible();
      if (disponibilidad.disponible) break;
      motivos.push(`${actual.entrada.effectId}: ${disponibilidad.motivo ?? 'motor no disponible'}`);
      const alternativa = actual.entrada.alternativa!;
      const siguiente = CATALOGO_DE_EFECTOS.obtener(alternativa.effectId, alternativa.version);
      actual = { entrada: siguiente, params: siguiente.parametros.parse(actual.entrada.aAlternativa?.(actual.params) ?? {}) };
    }
    return { ...actual, ...(motivos.length ? { motivo: `Alternativa aplicada. ${motivos.join(' ')}` } : {}) };
  }

  /** Primera alternativa nativa de FFmpeg de la cadena, con parámetros traducidos. */
  #alternativaNativa(entrada: EntradaDeEfecto, params: Parametros) {
    let actual = { entrada, params };
    while (actual.entrada.motor !== 'ffmpeg') {
      const alternativa = actual.entrada.alternativa!;
      const siguiente = CATALOGO_DE_EFECTOS.obtener(alternativa.effectId, alternativa.version);
      actual = { entrada: siguiente, params: siguiente.parametros.parse(actual.entrada.aAlternativa?.(actual.params) ?? {}) };
    }
    return actual;
  }

  async #unirBanda(banda: BandaPlanificada, compuestos: string[], plan: PlanDeMontaje, carpeta: string, efectos: EfectoAplicado[]) {
    const { fps } = plan.formato;
    const ruta = join(carpeta, `banda-${nombreSeguro(banda.bandaId)}.mp4`);
    const entradas: Entrada[] = compuestos.map(r => ({ ruta: r }));
    const grafo = compuestos.map((_, i) => `[${i}:v]settb=AVTB,setpts=PTS-STARTPTS[s${i}]`);
    let acumulado = banda.segmentos[0]!.duracion;
    let previo = 's0';
    for (const [i, segmento] of banda.segmentos.entries()) {
      if (i === 0) continue;
      const { entrada, frames, params } = segmento.transicion;
      const salida = `c${i}`;
      if (entrada.effectId === 'cut') {
        grafo.push(`[${previo}][s${i}]concat=n=2:v=1:a=0,settb=AVTB[${salida}]`);
      } else {
        let elegido: { entrada: EntradaDeEfecto; params: Parametros; motivo?: string } = await this.#elegirMotor(entrada, params);
        let transicion: { ruta: string } | undefined;
        if (elegido.entrada.motor === 'hyperframes') {
          try {
            transicion = await this.deps.compositor!.renderizarTransicion({
              efecto: representacion(elegido.entrada, elegido.params, frames, 'ease-in-out'), desde: compuestos[i - 1]!, hasta: compuestos[i]!,
              ancho: banda.region.ancho, alto: banda.region.alto, fps, directorio: join(carpeta, `transicion-${nombreSeguro(segmento.segmentId)}`),
            });
          } catch (error) {
            elegido = { ...this.#alternativaNativa(elegido.entrada, elegido.params), motivo: `Alternativa aplicada: el render falló (${(error as Error).message}).` };
          }
        }
        efectos.push(efectoAplicado(segmento.segmentId, entrada, elegido.entrada, elegido.motivo));
        if (transicion) {
          const t = entradas.push({ ruta: transicion.ruta }) - 1;
          grafo.push(`[${previo}]trim=end_frame=${acumulado - frames},setpts=PTS-STARTPTS[a${i}]`,
            `[${t}:v]settb=AVTB,setpts=PTS-STARTPTS[g${i}]`, `[s${i}]trim=start_frame=${frames},setpts=PTS-STARTPTS[b${i}]`,
            `[a${i}][g${i}][b${i}]concat=n=3:v=1:a=0,settb=AVTB[${salida}]`);
        } else {
          const transicion = String(elegido.params.transicion ?? 'fade');
          grafo.push(`[${previo}][s${i}]xfade=transition=${transicion}:duration=${segundos(frames, fps)}:offset=${segundos(acumulado - frames, fps)}[${salida}]`);
        }
      }
      acumulado += segmento.duracion - frames;
      previo = salida;
    }
    grafo.push(`[${previo}]fps=${fps},format=yuv420p[v]`);
    await ffmpeg(entradas, ['-loglevel', 'error', '-filter_complex', grafo.join(';'), '-map', '[v]', '-frames:v', String(plan.formato.durationFrames), ...CALIDAD.intermedio, ruta]);
    return ruta;
  }

  async #grafico(grafico: GraficoPlanificado, plan: PlanDeMontaje, carpeta: string, efectos: EfectoAplicado[], rotulos: RotuloCompuesto[]) {
    const { width: ancho, height: alto, fps } = plan.formato;
    const { efecto } = grafico;
    const { frameIn, frameOut } = efecto.receta;
    const largo = frameOut - frameIn;
    let elegido: { entrada: EntradaDeEfecto; params: Parametros; motivo?: string } = await this.#elegirMotor(efecto.entrada, efecto.params);
    const texto = String(elegido.params.texto);
    const degradado = elegido.params.degradado as { desdeY: number; hastaY: number; opacidad: number } | undefined;
    const capa = await this.deps.rotulos.capa({ spec: grafico.spec, texto, x: grafico.x, lineaDeBase: grafico.lineaDeBase, ancho, alto, ...(degradado ? { degradado } : {}) });
    const retraso = frameIn ? `,tpad=start=${frameIn}:color=black@0` : '';
    let entrada: Entrada;
    let filtro: string;
    let inicioLegible = frameIn;
    let titulo: { patron: string; frames: number } | undefined;
    if (elegido.entrada.motor === 'hyperframes') {
      try {
        titulo = await this.deps.compositor!.renderizarTitulo({
          efecto: representacion(elegido.entrada, elegido.params, largo, efecto.receta.easing), ancho, alto, fps, spec: grafico.spec,
          rutaFuente: join(this.deps.carpetaTipografias, grafico.spec.archivo), x: grafico.x, lineaDeBase: grafico.lineaDeBase,
          directorio: join(carpeta, `titulo-${nombreSeguro(grafico.ref)}`),
        });
        if (titulo.frames !== largo) throw new Error(`devolvió ${titulo.frames} fotogramas y se esperaban ${largo}`);
      } catch (error) {
        titulo = undefined;
        elegido = { ...this.#alternativaNativa(elegido.entrada, elegido.params), motivo: `Alternativa aplicada: el render falló (${(error as Error).message}).` };
      }
    }
    efectos.push(efectoAplicado(grafico.ref, efecto.entrada, elegido.entrada, elegido.motivo));
    if (titulo) {
      entrada = { ruta: titulo.patron, tipo: 'imagen', opciones: ['-framerate', String(fps), '-start_number', '0'] };
      filtro = `format=rgba${retraso}`;
      inicioLegible += Number(elegido.params.entradaFrames ?? 0);
    } else {
      const png = join(carpeta, `titulo-${nombreSeguro(grafico.ref)}.png`);
      await writeFile(png, capa.png);
      const fundido = Number(elegido.params.fundidoEntradaFrames ?? 0);
      entrada = { ruta: png, tipo: 'imagen', opciones: ['-loop', '1', '-framerate', String(fps), '-t', segundos(largo, fps)] };
      filtro = `format=rgba${fundido ? `,fade=t=in:st=0:d=${segundos(fundido, fps)}:alpha=1` : ''}${retraso}`;
      inicioLegible += fundido;
    }
    // La capa compuesta: el PNG de la capa, o en HyperFrames el fotograma de su secuencia en que el título ya ha entrado.
    const fotograma = titulo ? Math.min(titulo.frames - 1, Math.max(0, inicioLegible - frameIn)) : undefined;
    const compuesta = titulo && fotograma !== undefined
      ? { png: await readFile(titulo.patron.replace('%04d', String(fotograma).padStart(4, '0'))), fotograma } : { png: capa.png };
    rotulos.push({
      ...rotuloCompuesto(grafico.ref, texto, grafico.spec.color, capa, { x: 0, y: 0, ancho, alto }, ancho,
        inicioLegible < frameOut ? { desde: inicioLegible, hasta: frameOut } : null),
      capa: compuesta,
    });
    return { entrada, filtro };
  }

  async #final(plan: PlanDeMontaje, bandas: string[], graficos: { entrada: Entrada; filtro: string }[], escala: string, destino: string, calidad: readonly string[], audio?: string) {
    const { fps, durationFrames } = plan.formato;
    const entradas: Entrada[] = [...bandas.map(ruta => ({ ruta })), ...graficos.map(({ entrada }) => entrada)];
    const grafo = [bandas.length > 1 ? `${bandas.map((_, i) => `[${i}:v]`).join('')}vstack=inputs=${bandas.length}[base]` : '[0:v]null[base]'];
    let previo = 'base';
    graficos.forEach(({ filtro }, i) => {
      const indice = bandas.length + i;
      grafo.push(`[${indice}:v]${filtro}[g${i}]`, `[${previo}][g${i}]overlay=0:0:eof_action=pass[o${i}]`);
      previo = `o${i}`;
    });
    grafo.push(`[${previo}]fps=${fps}${escala},format=yuv420p[v]`);
    if (audio) entradas.push({ ruta: audio });
    await ffmpeg(entradas, [
      '-loglevel', 'error', '-filter_complex', grafo.join(';'), '-map', '[v]', ...(audio ? ['-map', `${entradas.length - 1}:a`, ...AUDIO] : []),
      '-frames:v', String(durationFrames), '-t', segundos(durationFrames, fps), '-r', String(fps), ...calidad, '-movflags', '+faststart', destino,
    ]);
  }
}

function representacion(entrada: EntradaDeEfecto, params: Parametros, frames: number, easing: string): RepresentacionDeEfecto {
  return Object.freeze({ effectId: entrada.effectId, version: entrada.version, params: Object.freeze({ ...params }), frames, easing });
}

function efectoAplicado(ref: string, solicitado: EntradaDeEfecto, aplicado: EntradaDeEfecto, motivo?: string): EfectoAplicado {
  return {
    ref,
    solicitado: { effectId: solicitado.effectId, version: solicitado.version, motor: solicitado.motor },
    aplicado: { effectId: aplicado.effectId, version: aplicado.version, motor: aplicado.motor },
    ...(motivo ? { motivo } : {}),
  };
}

function rotuloCompuesto(
  ref: string, texto: string, color: string, capa: CapaDeRotulo, region: Region, anchoLienzo: number, legible: RotuloCompuesto['legible'],
): RotuloCompuesto {
  const x0 = Math.max(0, capa.tinta.x0 - MARGEN_ROTULO);
  const y0 = Math.max(0, capa.tinta.y0 - MARGEN_ROTULO);
  const x1 = Math.min(region.ancho - 1, capa.tinta.x1 + MARGEN_ROTULO, anchoLienzo - 1);
  const y1 = Math.min(region.alto - 1, capa.tinta.y1 + MARGEN_ROTULO);
  const ancho = x1 - x0 + 1;
  const alto = y1 - y0 + 1;
  const mascaraTinta = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    mascaraTinta.set(capa.mascaraTinta.subarray((y0 + y) * region.ancho + x0, (y0 + y) * region.ancho + x0 + ancho), y * ancho);
  }
  return { ref, texto, color, region: { x: region.x + x0, y: region.y + y0, ancho, alto }, mascaraTinta, legible };
}

export type { EfectoResuelto };
