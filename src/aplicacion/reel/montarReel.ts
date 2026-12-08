import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { rutaDeSonidoSegura } from './rutasDeSonido.js';
import { PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { elegirPeorFotograma } from '../../dominio/reel/legibilidad.js';
import { planificarMontaje, type PlanDeMontaje } from '../../dominio/reel/planDeMontaje.js';
import { RegistroDeMontaje } from '../../dominio/reel/registroMontaje.js';
import { evaluarSonoridad } from '../../dominio/reel/sonido.js';
import { coincideLectura } from '../../dominio/tipografia/verificacion.js';
import type { AlmacenExpedientesReel } from '../../puertos/AlmacenExpedientesReel.js';
import type { CapaEditable, EditorDeProyecto, RepresentacionEditable } from '../../puertos/EditorDeProyecto.js';
import type { LectorDeTexto } from '../../puertos/LectorDeTexto.js';
import type { InformeDeMezcla, MezcladorDeAudio } from '../../puertos/MezcladorDeAudio.js';
import type { Composicion, CorteLimpio, MontadorDeVideo, RotuloCompuesto } from '../../puertos/MontadorDeVideo.js';

/**
 * Fase 7 · montaje. Del PaqueteDeMontaje (TimelineManifest + referencias) a corte limpio, máster, preview y editable,
 * con verificación objetiva (FFprobe, EBU R128, OCR del peor fotograma) y registro en el expediente. No recibe ningún
 * puerto de generación: cambiar un rótulo y volver a montar no gasta en Nano Banana Pro ni en Magi 2.
 */

type Region = { x: number; y: number; ancho: number; alto: number };
export interface SondaDeVideo {
  ancho: number; alto: number; fps: number; fotogramas: number; duracionSegundos: number; codecVideo: string; codecAudio: string | null;
}

export interface VerificadorDeMaster {
  sondear(ruta: string): Promise<SondaDeVideo>;
  medirSonoridad(ruta: string): Promise<{ integradoLufs: number | null; picoDbtp: number | null }>;
  muestrear(ruta: string, frames: readonly number[], region: Region): Promise<Uint8Array[]>;
  recortar(ruta: string, frame: number, region: Region, destino: string): Promise<string>;
  medirTinta(rutaPng: string, region: Region, color: string): Promise<Region>;
}

export interface DependenciasMontarReel {
  readonly montador: MontadorDeVideo;
  readonly mezclador: MezcladorDeAudio;
  readonly editor: EditorDeProyecto;
  readonly lector: LectorDeTexto;
  readonly verificador: VerificadorDeMaster;
  /** PNG listo para el OCR a partir del recorte del peor fotograma (p. ej. ampliado). */
  readonly prepararOcr?: (rutaPng: string, destino: string) => Promise<Buffer>;
  readonly carpetaTipografias: string;
  readonly ahora?: () => Date;
}

export interface OpcionesMontarReel {
  /** Base de las rutas relativas del paquete. */
  readonly raiz: string;
  /** Carpeta de salida de esta versión (se crea; nada existente se sobrescribe). */
  readonly salida: string;
  readonly version: number;
  /** Si se indica, cada archivo de sonido debe existir y caer (con realpath) bajo alguna de estas carpetas. */
  readonly raicesDeSonido?: readonly string[];
}

const MUESTRAS_POR_ROTULO = 8;
const DESVIO_MAXIMO_TINTA_PX = 3;

function canonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor && typeof valor === 'object') {
    return `{${Object.keys(valor).sort().map(clave => `${JSON.stringify(clave)}:${canonico((valor as Record<string, unknown>)[clave])}`).join(',')}}`;
  }
  return JSON.stringify(valor);
}

export const huellaDelPaquete = (paquete: PaqueteDeMontaje) => createHash('sha256').update(canonico(paquete)).digest('hex');

const sondaRegistrable = ({ ancho, alto, fps, fotogramas, duracionSegundos, codecVideo, codecAudio }: SondaDeVideo) => (
  { ancho, alto, fps, fotogramas, duracionSegundos, codecVideo, codecAudio });

function comprobarFormato(sonda: SondaDeVideo, plan: PlanDeMontaje, nombre: string, conAudio: boolean): string[] {
  const { width, height, fps, durationFrames } = plan.formato;
  const incidencias: string[] = [];
  if (sonda.ancho !== width || sonda.alto !== height) incidencias.push(`${nombre}: ${sonda.ancho}×${sonda.alto} en vez de ${width}×${height}.`);
  if (Math.abs(sonda.fps - fps) > 1e-6) incidencias.push(`${nombre}: ${sonda.fps} fps en vez de ${fps}.`);
  if (sonda.fotogramas !== durationFrames) incidencias.push(`${nombre}: ${sonda.fotogramas} fotogramas en vez de ${durationFrames}.`);
  if (Math.abs(sonda.duracionSegundos - durationFrames / fps) > 1 / fps) incidencias.push(`${nombre}: dura ${sonda.duracionSegundos.toFixed(3)} s.`);
  if (sonda.codecVideo !== 'h264') incidencias.push(`${nombre}: códec ${sonda.codecVideo}, se esperaba h264.`);
  if (conAudio && sonda.codecAudio !== 'aac') incidencias.push(`${nombre}: sin pista AAC.`);
  return incidencias;
}

function cajaDeMascara(mascara: Uint8Array, ancho: number): Region | undefined {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  mascara.forEach((a, i) => {
    if (a < 128) return;
    const x = i % ancho; const y = Math.floor(i / ancho);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  });
  return x1 < 0 ? undefined : { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
}

async function verificarRotulo(
  rotulo: RotuloCompuesto, master: string, carpeta: string, deps: DependenciasMontarReel,
): Promise<RegistroDeMontaje['rotulos'][number]> {
  const base = { ref: rotulo.ref, texto: rotulo.texto, lector: deps.lector.nombre };
  if (!rotulo.legible) {
    return { ...base, peorFotograma: null, contraste: null, lecturas: [], coincide: false, motivo: 'El rótulo no llega a verse entero en su intervalo.' };
  }
  const { desde, hasta } = rotulo.legible;
  const paso = Math.max(1, Math.floor((hasta - desde) / MUESTRAS_POR_ROTULO));
  const frames = Array.from({ length: Math.ceil((hasta - desde) / paso) }, (_, i) => desde + i * paso).filter(f => f < hasta);
  const muestras = await deps.verificador.muestrear(master, frames, rotulo.region);
  const peor = elegirPeorFotograma(muestras.map((rgb, i) => ({ frame: frames[i]!, rgb })), rotulo.mascaraTinta, rotulo.color);
  const nombre = rotulo.ref.replace(/[^a-zA-Z0-9_-]/g, '_');
  const recorte = await deps.verificador.recortar(master, peor.frame, rotulo.region, join(carpeta, `${nombre}.png`));
  const png = deps.prepararOcr ? await deps.prepararOcr(recorte, join(carpeta, `${nombre}-ocr.png`)) : await readFile(recorte);
  const lecturas = await deps.lector.leer(png, rotulo.texto);
  const esperada = cajaDeMascara(rotulo.mascaraTinta, rotulo.region.ancho);
  const medida = await deps.verificador.medirTinta(recorte, { x: 0, y: 0, ancho: rotulo.region.ancho, alto: rotulo.region.alto }, rotulo.color).catch(() => undefined);
  const desvio = esperada && medida ? Math.max(
    Math.abs(esperada.x - medida.x), Math.abs(esperada.y - medida.y),
    Math.abs(esperada.x + esperada.ancho - medida.x - medida.ancho), Math.abs(esperada.y + esperada.alto - medida.y - medida.alto),
  ) : undefined;
  return {
    ...base, peorFotograma: peor.frame, contraste: Number(peor.contraste.toFixed(3)), lecturas, coincide: coincideLectura(rotulo.texto, lecturas),
    ...(esperada ? { tintaEsperada: esperada } : {}), ...(medida ? { tintaMedida: medida } : {}), ...(desvio !== undefined ? { desvioTintaPx: desvio } : {}),
  };
}

/** Representación para el editor: capas fondo / texto / sujeto por segmento, títulos y audio. Derivada, nunca fuente. */
export function representacionEditable(plan: PlanDeMontaje, corte: CorteLimpio, composicion: Composicion, audio: string | undefined, carpetaTipografias: string): RepresentacionEditable {
  const capas: CapaEditable[] = [];
  for (const banda of plan.bandas) {
    for (const segmento of banda.segmentos) {
      const intervalo = { desdeFrame: segmento.destino.desde, hastaFrame: segmento.destino.hasta };
      const exportada = composicion.capas.find(({ segmentId }) => segmentId === segmento.segmentId);
      capas.push({ tipo: 'video', nombre: `${segmento.segmentId} · fondo`, ruta: corte.segmentos.get(segmento.segmentId)!, region: banda.region, ...intervalo });
      for (const rotulo of segmento.rotulos) {
        capas.push({
          tipo: 'texto', nombre: `${segmento.segmentId} · ${rotulo.layerId}`, texto: rotulo.texto, familia: rotulo.spec.familia,
          rutaFuente: join(carpetaTipografias, rotulo.spec.archivo), ejes: { ...(rotulo.spec.peso ? { wght: rotulo.spec.peso } : {}), ...rotulo.spec.ejes },
          cuerpoPx: rotulo.spec.cuerpoPx, color: rotulo.spec.color, x: rotulo.x, lineaDeBase: banda.region.y + rotulo.lineaDeBase,
          ...(rotulo.spec.sombra ? { sombra: rotulo.spec.sombra } : {}),
          desdeFrame: segmento.destino.desde + rotulo.desde, hastaFrame: segmento.destino.desde + rotulo.hasta,
        });
      }
      if (exportada?.mate) capas.push({ tipo: 'video', nombre: `${segmento.segmentId} · sujeto`, ruta: exportada.fondo, mate: exportada.mate, region: banda.region, ...intervalo });
    }
  }
  for (const grafico of plan.graficos) {
    const { spec, efecto } = grafico;
    capas.push({
      tipo: 'texto', nombre: `gráfico · ${grafico.ref}`, texto: String(efecto.params.texto), familia: spec.familia,
      rutaFuente: join(carpetaTipografias, spec.archivo), ejes: { ...(spec.peso ? { wght: spec.peso } : {}), ...spec.ejes },
      cuerpoPx: spec.cuerpoPx, color: spec.color, x: grafico.x, lineaDeBase: grafico.lineaDeBase, ...(spec.sombra ? { sombra: spec.sombra } : {}),
      desdeFrame: efecto.receta.frameIn, hastaFrame: efecto.receta.frameOut,
    });
  }
  if (audio) capas.push({ tipo: 'audio', nombre: 'mezcla', ruta: audio, desdeFrame: 0, hastaFrame: plan.formato.durationFrames });
  return { timelineId: plan.timelineId, formato: plan.formato, capas };
}

export async function montarReel(datos: PaqueteDeMontaje, opciones: OpcionesMontarReel, deps: DependenciasMontarReel): Promise<RegistroDeMontaje> {
  const paquete = PaqueteDeMontaje.parse(datos);
  const plan = planificarMontaje(paquete);
  const paqueteSha256 = huellaDelPaquete(paquete);
  const v = `v${opciones.version}`;
  await mkdir(opciones.salida, { recursive: true });
  for (const nombre of [`montaje-${v}.json`, `audio-${v}.wav`, `corte-limpio-${v}.mp4`, `master-${v}.mp4`, `preview-${v}.mp4`, `proyecto-${v}.tsrct`, `capas-${v}`]) {
    if (await access(join(opciones.salida, nombre)).then(() => true, () => false)) {
      throw Object.assign(new Error(`La versión ${v} ya existe y no se sobrescribe: ${nombre}`), { code: 'EEXIST' });
    }
  }
  const trabajo = await mkdtemp(join(opciones.salida, '.trabajo-'));
  const incidencias: string[] = [];
  try {
    let audio: InformeDeMezcla | undefined;
    if (plan.audio.length) {
      const raices = opciones.raicesDeSonido;
      const pistas = await Promise.all(plan.audio.map(async pista => ({
        ...pista, ruta: raices ? await rutaDeSonidoSegura(pista.ruta, opciones.raiz, raices) : resolve(opciones.raiz, pista.ruta),
      })));
      audio = await deps.mezclador.mezclar({
        pistas,
        fps: plan.formato.fps, durationFrames: plan.formato.durationFrames, objetivo: plan.sonoridad, destino: join(opciones.salida, `audio-${v}.wav`),
      });
    } else incidencias.push('El montaje no tiene pistas de audio con procedencia registrada.');

    // 1. Corte limpio, siempre antes que cualquier capa o efecto.
    const corte = await deps.montador.corteLimpio(plan, { destino: join(opciones.salida, `corte-limpio-${v}.mp4`), trabajo, raiz: opciones.raiz, ...(audio ? { audio: audio.ruta } : {}) });
    const sondaCorte = await deps.verificador.sondear(corte.ruta);
    incidencias.push(...comprobarFormato(sondaCorte, plan, 'Corte limpio', Boolean(audio)));

    // 2. Máster por capas fondo / texto / sujeto con los efectos del catálogo.
    const composicion = await deps.montador.componer(corte, { destino: join(opciones.salida, `master-${v}.mp4`), perfil: 'master', ...(audio ? { audio: audio.ruta } : {}) });
    const sondaMaster = await deps.verificador.sondear(composicion.ruta);
    incidencias.push(...comprobarFormato(sondaMaster, plan, 'Máster', Boolean(audio)));
    const sonoridad = audio ? await deps.verificador.medirSonoridad(composicion.ruta) : null;
    if (sonoridad) incidencias.push(...evaluarSonoridad(sonoridad).incidencias.map(texto => `Máster: ${texto}`));
    const preview = await deps.montador.previsualizar(composicion.ruta, join(opciones.salida, `preview-${v}.mp4`));

    // 3. Legibilidad: OCR y medida de tinta sobre el peor fotograma de cada rótulo.
    const carpetaOcr = join(opciones.salida, `ocr-${v}`);
    await mkdir(carpetaOcr, { recursive: true });
    const rotulos: RegistroDeMontaje['rotulos'] = [];
    for (const rotulo of composicion.rotulos) rotulos.push(await verificarRotulo(rotulo, composicion.ruta, carpetaOcr, deps));
    for (const texto of new Set(rotulos.map(({ texto: t }) => t))) {
      if (!rotulos.some(r => r.texto === texto && r.coincide)) incidencias.push(`El rótulo «${texto}» no se lee en ningún peor fotograma (${deps.lector.nombre}).`);
    }
    for (const rotulo of rotulos) {
      if (rotulo.desvioTintaPx !== undefined && rotulo.desvioTintaPx > DESVIO_MAXIMO_TINTA_PX) {
        incidencias.push(`La tinta de ${rotulo.ref} se desvía ${rotulo.desvioTintaPx} px de su posición.`);
      }
    }

    // 4. Capas RGBA compuestas (rótulos y gráficos): se conservan para el paquete de entrega, con su SHA-256.
    const carpetaCapas = join(opciones.salida, `capas-${v}`);
    await mkdir(carpetaCapas);
    const capas: NonNullable<RegistroDeMontaje['capas']> = [];
    for (const rotulo of composicion.rotulos) {
      if (!rotulo.capa) continue;
      const ruta = join(carpetaCapas, `${rotulo.ref.replace(/[^a-zA-Z0-9_-]+/g, '_')}.png`);
      await writeFile(ruta, rotulo.capa.png, { flag: 'wx' });
      capas.push({
        ref: rotulo.ref, texto: rotulo.texto, ruta, sha256: createHash('sha256').update(rotulo.capa.png).digest('hex'),
        ...(rotulo.capa.fotograma !== undefined ? { fotograma: rotulo.capa.fotograma } : {}),
      });
    }

    // 5. Editable Tesseract, o «sin editable» explícito.
    const disponibilidad = await deps.editor.disponible();
    let editable: RegistroDeMontaje['editable'];
    if (disponibilidad.disponible) {
      try {
        const proyecto = await deps.editor.empaquetar(
          representacionEditable(plan, corte, composicion, audio?.ruta, deps.carpetaTipografias), join(opciones.salida, `proyecto-${v}.tsrct`),
        );
        editable = { estado: 'editable', motor: 'tesseract', ruta: proyecto.ruta, sha256: proyecto.sha256, reaperturaVerificada: proyecto.reaperturaVerificada };
      } catch (error) {
        editable = { estado: 'sin_editable', motivo: `Tesseract falló al empaquetar: ${(error as Error).message}` };
      }
    } else {
      editable = { estado: 'sin_editable', motivo: `Máster producido por FFmpeg. ${disponibilidad.motivo ?? 'Tesseract no disponible.'}` };
    }

    const registro = RegistroDeMontaje.parse({
      version: opciones.version, timelineId: plan.timelineId, paqueteSha256, fecha: (deps.ahora?.() ?? new Date()).toISOString(),
      corteLimpio: { ruta: corte.ruta, sha256: corte.sha256, sonda: sondaRegistrable(sondaCorte) },
      master: { ruta: composicion.ruta, sha256: composicion.sha256, sonda: sondaRegistrable(sondaMaster), motor: 'ffmpeg' },
      preview,
      audio: audio ? {
        ruta: audio.ruta, integradoLufs: audio.integradoLufs, picoDbtp: audio.picoDbtp, lraLu: audio.lraLu, normalizacion: audio.normalizacion,
        silencios: audio.silencios, pistas: audio.pistas, master: sonoridad!,
      } : null,
      efectos: composicion.efectos, rotulos, capas, editable,
      gastoGeneracion: { llamadasNanoBanana: 0, llamadasMagi: 0, usd: 0 },
      incidencias, cumple: incidencias.length === 0,
    });
    await writeFile(join(opciones.salida, `montaje-${v}.json`), `${JSON.stringify(registro, null, 2)}\n`, { flag: 'wx' });
    return registro;
  } finally {
    await rm(trabajo, { recursive: true, force: true });
  }
}

/** Añade la versión de montaje al expediente del reel (el expediente sigue siendo la única fuente de verdad). */
export async function anotarMontaje(almacen: AlmacenExpedientesReel, reelId: string, registro: RegistroDeMontaje): Promise<void> {
  await almacen.conExpediente(reelId, async sesion => {
    const expediente = await sesion.leer();
    await sesion.guardar({ ...expediente, montajes: [...(expediente.montajes ?? []), RegistroDeMontaje.parse(registro)] });
    sesion.registrar({ tipo: 'montaje' });
  });
}
