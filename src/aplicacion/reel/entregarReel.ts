/**
 * Fase 9 · Paquete de entrega del reel. Tras la parada 4 vigente, copia (nunca mueve) a `entrega/v<N>/` el máster, la
 * portada, el editable o su ausencia explícita, los fotogramas y brutos aprobados en el tablero, las capas RGBA de los
 * rótulos, el TimelineManifest, los prompts efectivos, las recetas de efectos, el informe de críticos y el registro de
 * gasto por proveedor; cada copia se verifica por SHA-256 contra el expediente o el tablero. Antes de escribir nada
 * pasan las puertas: parada 4 vigente, `puertaDelTimeline` sin incidencias, originales íntegros y validador técnico del
 * máster verde (medido con el `VerificadorDeMaster`). Una carpeta de versión existente nunca se sobrescribe.
 */
import { constants } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { z } from 'zod';
import { aprobacionVigente, huellasDeParadas, type ComandaDeReel } from '../../dominio/reel/comanda.js';
import { PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { VisualReviewReport } from '../../dominio/reel/contratos/revision.js';
import { DesviacionAceptada } from '../../dominio/reel/criticaComparada.js';
import {
  PaqueteDeEntrega, registroDeGastoReel, type ArchivoDeEntrega, type LlamadaDeModeloRegistrada,
} from '../../dominio/reel/entrega.js';
import type { ExpedienteDeReel } from '../../dominio/reel/expediente.js';
import type { RegistroFotograma, RegistroMagi } from '../../dominio/reel/generacion.js';
import type { RegistroDeMontaje } from '../../dominio/reel/registroMontaje.js';
import { puertaDelTimeline, type ActivoDeReel } from '../../dominio/reel/tableroDeActivos.js';
import { Fallo, validarMaster, type ReglaTecnica } from '../../dominio/reel/validadorTecnico.js';
import type { EtapaDeEntrega } from '../../puertos/EtapasDelReel.js';
import { contratoDelMaster } from '../productor/piezasDeComandaReel.js';
import type { SondaDeVideo } from './montarReel.js';
import { identidadDeArchivo } from './prepararGeneracion.js';

export interface EntradaDeEntrega {
  expediente: ExpedienteDeReel;
  /** Llamadas a modelos anotadas en la bitácora del expediente (`SesionDeExpedienteReel.llamadasDeModelo`). */
  llamadasDeModelo: readonly LlamadaDeModeloRegistrada[];
  /** `<datos>/reels/<reelId>`: la entrega va a `entrega/v<N>/`. */
  carpetaReel: string;
  /** Versión pedida; por defecto, la siguiente libre. Si ya existe, falla (nunca se sobrescribe). */
  version?: number;
}

export type ResultadoDeEntrega =
  | { estado: 'entregado'; version: number; carpeta: string; paquete: PaqueteDeEntrega; referencia: { ruta: string; sha256: string } }
  | { estado: 'bloqueado'; motivos: string[] };

/** Lo que mide el validador técnico de la entrega: formato, códecs y sonoridad (la duración la valida la crítica). */
const REGLAS_DE_ENTREGA = new Set<ReglaTecnica>(['dimensiones', 'fps', 'codec', 'lufs', 'dbtp']);

const InformeDeCriticos = z.object({
  estado: z.string(),
  rondas: z.number().optional(),
  informes: z.object({ fidelidad: VisualReviewReport.nullable(), editorial: VisualReviewReport.nullable() }),
  desviacionesAceptadas: z.array(DesviacionAceptada),
  validador: z.object({ valido: z.boolean(), fallos: z.array(Fallo) }).nullable(),
  motivo: z.string().optional(),
  incidencias: z.array(z.string()).optional(),
});

type Copia = { origen: string; sha256: string; destino: string; tipo: ArchivoDeEntrega['tipo']; activo?: ActivoDeReel };

const nombreDeActivo = (a: ActivoDeReel) => `${a.activoId.replace(/^[^:]+:/, '').replace(/[^a-zA-Z0-9_-]+/g, '-')}${extname(a.ruta)}`;
const sondaRegistrable = ({ ancho, alto, fps, fotogramas, duracionSegundos, codecVideo, codecAudio }: SondaDeVideo) => (
  { ancho, alto, fps, fotogramas, duracionSegundos, codecVideo, codecAudio });

async function siguienteVersion(carpeta: string): Promise<number> {
  const versiones = (await readdir(carpeta).catch(() => [] as string[])).map(n => /^v(\d+)$/.exec(n)?.[1]).filter(Boolean).map(Number);
  return Math.max(0, ...versiones) + 1;
}

async function shaSiExiste(ruta: string): Promise<string | undefined> {
  return identidadDeArchivo(ruta).then(({ sha256 }) => sha256, () => undefined);
}

/** Validador técnico del máster con las medidas del verificador (formato, códecs, LUFS y pico real). */
async function validarMasterDeEntrega(ruta: string, comanda: ComandaDeReel, etapa: EtapaDeEntrega) {
  const sonda = await etapa.verificador.sondear(ruta);
  const sonoridad = await etapa.verificador.medirSonoridad(ruta);
  const contrato = contratoDelMaster(comanda.entrada);
  const { fallos } = validarMaster({
    ancho: sonda.ancho, alto: sonda.alto, fps: sonda.fps, duracionS: sonda.duracionSegundos,
    videoCodec: sonda.codecVideo, audioCodec: sonda.codecAudio ?? 'ninguno',
    lufs: sonoridad.integradoLufs ?? -Infinity, dbtp: sonoridad.picoDbtp ?? Infinity,
    bloquesNegros: [], rotulos: [], saltosDeTexto: [],
  }, contrato);
  // Sin medida (audio mudo: loudnorm da -inf) también falla, con su motivo.
  const todos: Fallo[] = fallos.filter(f => REGLAS_DE_ENTREGA.has(f.regla)).map(f =>
    f.regla === 'lufs' && sonoridad.integradoLufs === null ? { ...f, detalle: 'audio mudo o sin medida de LUFS integrados' }
      : f.regla === 'dbtp' && sonoridad.picoDbtp === null ? { ...f, detalle: 'sin pico real medido (dBTP)' } : f);
  return { valido: todos.length === 0, fallos: todos, sonda: sondaRegistrable(sonda), sonoridad };
}

export async function entregarReel(entrada: EntradaDeEntrega, etapa: EtapaDeEntrega, opciones: { ahora?: () => Date } = {}): Promise<ResultadoDeEntrega> {
  const { expediente: exp, carpetaReel } = entrada;
  const motivos: string[] = [];
  const bloquear = (m: string) => { motivos.push(m); };
  const comanda = exp.comanda;
  const prod = exp.produccion;
  if (!comanda || !prod) return { estado: 'bloqueado', motivos: ['el expediente no tiene comanda de reel en producción'] };
  const ruta = (r: string) => resolve(carpetaReel, r);

  // 1. Parada 4 vigente.
  const aprobacion = aprobacionVigente(comanda, 'master', huellasDeParadas(comanda, prod.insumos));
  if (!aprobacion) bloquear('la parada 4 no está vigente');

  // 2. Máster vigente y su registro de montaje.
  const master = comanda.master && !comanda.master.obsoleto ? comanda.master : undefined;
  const registro: RegistroDeMontaje | undefined = master ? exp.montajes?.find(m => m.master.ruta === master.ruta && m.master.sha256 === master.sha256) : undefined;
  if (!master) bloquear('no hay máster vigente');
  else if (!registro) bloquear(`el máster ${master.ruta} no tiene registro de montaje en el expediente`);

  // 3. Paquete de montaje íntegro y puerta del timeline.
  let paquete: PaqueteDeMontaje | undefined;
  if (!prod.montaje) bloquear('no hay paquete de montaje vigente');
  else if (await shaSiExiste(ruta(prod.montaje.paquete.ruta)) !== prod.montaje.paquete.sha256) {
    bloquear(`el paquete de montaje ${prod.montaje.paquete.ruta} no coincide con su SHA-256 registrado`);
  } else {
    paquete = PaqueteDeMontaje.parse(JSON.parse(await readFile(ruta(prod.montaje.paquete.ruta), 'utf8')));
    const puerta = puertaDelTimeline(comanda.tablero, paquete.manifest);
    motivos.push(...puerta.incidencias.map(i => `${i.segmentId} (${i.activoId}): ${i.motivo}`));
  }
  const vigentes = (tipo: ActivoDeReel['procedencia']['tipo']) => comanda.tablero.activos.filter(a => a.procedencia.tipo === tipo && !a.obsoleto);
  motivos.push(...vigentes('rotulo').filter(a => a.estado !== 'aprobado').map(a => `${a.activoId}: la capa del rótulo no está aprobada`));

  // 4. Informe de críticos íntegro y completo.
  let informe: z.infer<typeof InformeDeCriticos> | undefined;
  const ref = comanda.informeCriticos && !comanda.informeCriticos.obsoleto ? comanda.informeCriticos : undefined;
  if (!ref) bloquear('no hay informe de críticos vigente');
  else if (await shaSiExiste(ruta(ref.ruta)) !== ref.sha256) bloquear(`el informe de críticos ${ref.ruta} no coincide con su SHA-256 registrado`);
  else {
    informe = InformeDeCriticos.parse(JSON.parse(await readFile(ruta(ref.ruta), 'utf8')));
    if (!informe.informes.fidelidad) bloquear('falta el VisualReviewReport del crítico de fidelidad');
    if (!informe.informes.editorial) bloquear('falta el VisualReviewReport del crítico editorial');
  }

  // 5. Originales íntegros: máster, editable, fotogramas y brutos aprobados (con su registro de generación).
  const copias: Copia[] = [];
  const gen = exp.generacion;
  if (master) {
    if (await shaSiExiste(ruta(master.ruta)) !== master.sha256) bloquear(`el máster ${master.ruta} no coincide con su SHA-256 registrado`);
    else copias.push({ origen: ruta(master.ruta), sha256: master.sha256, destino: 'master.mp4', tipo: 'master' });
  }
  if (registro?.editable.estado === 'editable') {
    const { ruta: r, sha256 } = registro.editable;
    if (await shaSiExiste(ruta(r)) !== sha256) bloquear(`el editable ${r} no coincide con su SHA-256 registrado`);
    else copias.push({ origen: ruta(r), sha256, destino: 'proyecto.tsrct', tipo: 'editable' });
  }
  const fotos = new Map<string, RegistroFotograma>();
  const videos = new Map<string, RegistroMagi>();
  const excluidos: { activoId: string; motivo: string }[] = [];
  for (const [tipo, carpeta, de] of [['fotograma_nano', 'fotogramas', 'fotograma'], ['bruto_magi', 'brutos', 'bruto']] as const) {
    for (const a of vigentes(tipo).filter(x => x.estado === 'aprobado')) {
      const f = tipo === 'fotograma_nano' ? gen?.fotogramas.find(x => x.normalizado.sha256 === a.sha256) : undefined;
      const v = tipo === 'bruto_magi' ? gen?.videos.find(x => x.bruto?.sha256 === a.sha256) : undefined;
      const descartado = tipo === 'fotograma_nano'
        ? gen?.descartados?.fotogramas.some(x => x.normalizado.sha256 === a.sha256)
        : gen?.descartados?.videos.some(x => x.bruto?.sha256 === a.sha256);
      if (!f && !v && descartado) {
        // Aprobado en el tablero pero descartado por un reinicio de la generación: no es de la versión que se entrega.
        excluidos.push({ activoId: a.activoId, motivo: 'descartado en un reinicio de la generación (su cargo consta en gasto.json)' });
        continue;
      }
      if (!f && !v) { bloquear(`${a.activoId}: sin registro de generación (prompt efectivo) en el expediente`); continue; }
      if (await shaSiExiste(ruta(a.ruta)) !== a.sha256) { bloquear(`${a.activoId}: el original no coincide con su SHA-256 del tablero`); continue; }
      if (f) fotos.set(a.activoId, f);
      if (v) videos.set(a.activoId, v);
      copias.push({ origen: ruta(a.ruta), sha256: a.sha256, destino: `${carpeta}/${nombreDeActivo(a)}`, tipo: de, activo: a });
    }
  }

  // 6. Validador técnico del máster, medido.
  let validacion: Awaited<ReturnType<typeof validarMasterDeEntrega>> | undefined;
  if (master && copias.some(c => c.tipo === 'master')) {
    try {
      validacion = await validarMasterDeEntrega(ruta(master.ruta), comanda, etapa);
      motivos.push(...validacion.fallos.map(f => `validador técnico del máster (${f.regla}): ${f.detalle}`));
    } catch (error) {
      bloquear(`no se pudo medir el máster: ${(error as Error).message}`);
    }
  }
  if (motivos.length || !aprobacion || !master || !registro || !paquete || !informe || !validacion || !ref || !prod.montaje) {
    return { estado: 'bloqueado', motivos: motivos.length ? motivos : ['la entrega está incompleta'] };
  }

  // Escritura: carpeta nueva de la versión; si algo falla, se retira entera (nada a medias).
  const carpetaEntrega = join(carpetaReel, 'entrega');
  await mkdir(carpetaEntrega, { recursive: true });
  const version = entrada.version ?? await siguienteVersion(carpetaEntrega);
  const carpeta = join(carpetaEntrega, `v${version}`);
  await mkdir(carpeta).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'EEXIST') throw Object.assign(new Error(`La entrega v${version} ya existe y no se sobrescribe: ${carpeta}`), { code: 'EEXIST' });
    throw error;
  });
  try {
    const archivos: ArchivoDeEntrega[] = [];
    const anotar = async (rel: string, tipo: ArchivoDeEntrega['tipo'], procedencia: ArchivoDeEntrega['procedencia']) => {
      const destino = join(carpeta, rel);
      const [{ sha256 }, { size }] = await Promise.all([identidadDeArchivo(destino), stat(destino)]);
      archivos.push({ ruta: rel, sha256, bytes: size, tipo, procedencia });
      return sha256;
    };
    for (const c of copias) {
      const destino = join(carpeta, c.destino);
      await mkdir(resolve(destino, '..'), { recursive: true });
      await copyFile(c.origen, destino, constants.COPYFILE_EXCL);
      const a = c.activo;
      const sha = await anotar(c.destino, c.tipo, {
        modo: 'copia', origen: c.origen, sha256Origen: c.sha256,
        ...(a ? { activoId: a.activoId } : {}), ...(a?.procedencia.platoId ? { platoId: a.procedencia.platoId } : {}),
        ...(a?.procedencia.planoId ? { planoId: a.procedencia.planoId } : {}),
      });
      if (sha !== c.sha256) throw new Error(`La copia de ${c.origen} no coincide con su SHA-256 (${sha} ≠ ${c.sha256}).`);
    }

    const segundo = Number((validacion.sonda.duracionSegundos / 2).toFixed(3));
    await etapa.extraerPortada(join(carpeta, 'master.mp4'), segundo, join(carpeta, 'portada.jpg'));
    await anotar('portada.jpg', 'portada', { modo: 'derivado', de: 'master.mp4', herramienta: etapa.nombre, detalle: `fotograma del máster en ${segundo} s` });

    await mkdir(join(carpeta, 'rotulos'));
    for (const capa of await etapa.capasDeRotulo(paquete, join(carpeta, 'rotulos'))) {
      await anotar(`rotulos/${basename(capa.ruta)}`, 'rotulo', { modo: 'derivado', de: 'timeline.json', herramienta: etapa.nombre, detalle: `capa RGBA de ${capa.ref}` });
    }

    const escribir = async (rel: string, tipo: ArchivoDeEntrega['tipo'], datos: unknown, campos: string[]) => {
      await writeFile(join(carpeta, rel), `${JSON.stringify(datos, null, 2)}\n`, { flag: 'wx' });
      await anotar(rel, tipo, { modo: 'expediente', campos });
    };
    await escribir('timeline.json', 'timeline', paquete.manifest, [`produccion.montaje.paquete (${prod.montaje.paquete.ruta}) · manifest`]);
    const archivoDe = (activoId: string) => copias.find(c => c.activo?.activoId === activoId)!.destino;
    await escribir('prompts.json', 'prompts', {
      nano: [...fotos].map(([activoId, f]) => ({ activoId, planoId: f.planoId, modelo: f.modelo, prompt: f.prompt ?? null, archivo: archivoDe(activoId) })),
      magi: [...videos].map(([activoId, v]) => ({
        activoId, planoId: v.planoId, clave: v.clave, clase: v.clase, modelo: v.modelo, modo: v.parametros.modo,
        duracion: v.parametros.duracion, prompt: v.parametros.prompt, archivo: archivoDe(activoId),
      })),
    }, ['generacion.fotogramas[].prompt', 'generacion.videos[].parametros.prompt']);
    await escribir('efectos.json', 'efectos', Object.values(paquete.efectos), ['produccion.montaje.paquete · efectos']);
    await escribir('criticos.json', 'criticos', {
      version: registro.version, master: { ruta: master.ruta, sha256: master.sha256 }, estadoBucle: informe.estado,
      ...(informe.rondas !== undefined ? { rondas: informe.rondas } : {}),
      informes: informe.informes, desviacionesAceptadas: comanda.desviacionesAceptadas,
      validador: { critica: informe.validador, entrega: validacion },
      ...(informe.motivo ? { motivo: informe.motivo } : {}), ...(informe.incidencias ? { incidencias: informe.incidencias } : {}),
    }, [`comanda.informeCriticos (${ref.ruta})`, 'comanda.desviacionesAceptadas']);
    const gasto = registroDeGastoReel(gen, entrada.llamadasDeModelo);
    await escribir('gasto.json', 'gasto', gasto, ['generacion (vigente y descartada)', 'bitácora · llamada_modelo']);

    const manifiesto = PaqueteDeEntrega.parse({
      reelId: exp.reelId, version, fecha: (opciones.ahora?.() ?? new Date()).toISOString(),
      expediente: {
        revisionHash: exp.revisionHash, versionMaster: registro.version, master: { ruta: master.ruta, sha256: master.sha256 },
        paqueteMontaje: prod.montaje.paquete, informeCriticos: { ruta: ref.ruta, sha256: ref.sha256 },
        aprobacionMaster: { persona: aprobacion.persona, via: aprobacion.via, fecha: aprobacion.fecha, huella: aprobacion.huella },
      },
      validacion: { valido: true, fallos: [], sonda: validacion.sonda, sonoridad: validacion.sonoridad },
      editable: registro.editable.estado === 'editable'
        ? { estado: 'editable', motor: 'tesseract', ruta: 'proyecto.tsrct' } : { estado: 'sin_editable', motivo: registro.editable.motivo },
      gasto: { geminiUsd: gasto.gemini.totalUsd, higgsfieldUsd: gasto.higgsfield.totalUsd, totalUsd: gasto.totalUsd },
      archivos, excluidos,
    });
    const rutaManifiesto = join(carpeta, 'entrega.json');
    await writeFile(rutaManifiesto, `${JSON.stringify(manifiesto, null, 2)}\n`, { flag: 'wx' });
    return { estado: 'entregado', version, carpeta, paquete: manifiesto, referencia: await identidadDeArchivo(rutaManifiesto) };
  } catch (error) {
    await rm(carpeta, { recursive: true, force: true });
    throw error;
  }
}

/** Lee y valida el manifiesto `entrega.json` de una versión (para la CLI y `GET /api/reels/:id/entrega`). */
export async function leerPaqueteDeEntrega(rutaManifiesto: string): Promise<PaqueteDeEntrega> {
  return PaqueteDeEntrega.parse(JSON.parse(await readFile(rutaManifiesto, 'utf8')));
}

/** Comprueba cada archivo del manifiesto contra su SHA-256: incidencias vacías si el paquete está íntegro. */
export async function verificarPaqueteDeEntrega(rutaManifiesto: string): Promise<{ paquete: PaqueteDeEntrega; incidencias: string[] }> {
  const paquete = await leerPaqueteDeEntrega(rutaManifiesto);
  const carpeta = resolve(rutaManifiesto, '..');
  const incidencias: string[] = [];
  for (const a of paquete.archivos) {
    const sha = await shaSiExiste(join(carpeta, a.ruta));
    if (sha === undefined) incidencias.push(`${a.ruta}: falta en el paquete`);
    else if (sha !== a.sha256) incidencias.push(`${a.ruta}: no coincide con su SHA-256 del manifiesto`);
  }
  return { paquete, incidencias };
}
