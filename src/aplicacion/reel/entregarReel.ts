/**
 * Fase 9 · Paquete de entrega del reel. Tras la parada 4 vigente, copia (nunca mueve) a `entrega/v<N>/` el máster, la
 * portada, el editable o su ausencia explícita, los fotogramas y brutos aprobados en el tablero, las capas RGBA que
 * conservó el montaje, el TimelineManifest, los prompts efectivos, las recetas de efectos, el informe de críticos y el
 * registro de gasto por proveedor; cada copia se verifica por SHA-256 contra el expediente o el tablero. Antes de
 * escribir nada pasan las puertas: parada 4 vigente, `puertaDelTimeline` sin incidencias, cobertura del timeline por
 * los activos copiados, originales íntegros y el QC de entrega (skill `qc-de-entrega`: cada criterio pasa; un FAIL o un
 * UNVERIFIED impiden la entrega). Una carpeta de versión existente nunca se sobrescribe.
 */
import { constants } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { z } from 'zod';
import { aprobacionVigente, huellasDeParadas } from '../../dominio/reel/comanda.js';
import { EnteroPositivo, Sha256, Texto } from '../../dominio/reel/contratos/comun.js';
import { PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { VisualReviewReport } from '../../dominio/reel/contratos/revision.js';
import { DesviacionAceptada, Incidencia } from '../../dominio/reel/criticaComparada.js';
import {
  PaqueteDeEntrega, evaluarQcDeEntrega, registroDeGastoReel, type ArchivoDeEntrega, type InspeccionDelMaster,
  type LlamadaDeModeloRegistrada, type ResultadoDeCriterio,
} from '../../dominio/reel/entrega.js';
import type { ExpedienteDeReel } from '../../dominio/reel/expediente.js';
import type { RegistroFotograma, RegistroMagi } from '../../dominio/reel/generacion.js';
import type { RegistroDeMontaje } from '../../dominio/reel/registroMontaje.js';
import { motivoDeVetoCreativo, RevisionCreativa } from '../../dominio/reel/revisionCreativa.js';
import { puertaDelTimeline, type ActivoDeReel } from '../../dominio/reel/tableroDeActivos.js';
import { Fallo } from '../../dominio/reel/validadorTecnico.js';
import type { EtapaDeEntrega } from '../../puertos/EtapasDelReel.js';
import { huellaDelPaquete, type SondaDeVideo } from './montarReel.js';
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
  /**
   * `reintentable`: lo único que falta es una medición que no se pudo hacer (UNVERIFIED); el siguiente intento puede
   * entregar. Un FAIL u otra puerta no se reintentan solos.
   */
  | { estado: 'bloqueado'; motivos: string[]; reintentable: boolean };

const InformeDeCriticos = z.object({
  version: EnteroPositivo.optional(),
  master: z.object({ ruta: Texto, sha256: Sha256 }).optional(),
  estado: z.string(),
  rondas: z.number().optional(),
  informes: z.object({ fidelidad: VisualReviewReport.nullable(), editorial: VisualReviewReport.nullable() }),
  desviacionesAceptadas: z.array(DesviacionAceptada),
  validador: z.object({ valido: z.boolean(), fallos: z.array(Fallo) }).nullable(),
  motivo: z.string().optional(),
  incidencias: z.array(z.union([Incidencia, z.string()])).optional(),
  revisionCreativa: RevisionCreativa.optional(),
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

const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** QC de entrega del máster: mide con el puerto (cada grupo por separado: un fallo de medida es UNVERIFIED) y evalúa. */
async function qcDelMaster(ruta: string, duracionPlanS: number, etapa: EtapaDeEntrega) {
  const errores: { sonda?: string; sonoridad?: string; inspeccion?: string } = {};
  const sonda = await etapa.verificador.sondear(ruta).then(sondaRegistrable, (e: unknown) => { errores.sonda = mensaje(e); return undefined; });
  const sonoridad = await etapa.verificador.medirSonoridad(ruta).catch((e: unknown) => { errores.sonoridad = mensaje(e); return undefined; });
  const inspeccion: InspeccionDelMaster | undefined = await etapa.inspeccionar(ruta).catch((e: unknown) => { errores.inspeccion = mensaje(e); return undefined; });
  const criterios = evaluarQcDeEntrega({
    ...(sonda ? { sonda } : {}), ...(sonoridad ? { sonoridad } : {}), ...(inspeccion ? { inspeccion } : {}), duracionPlanS, errores,
  });
  return { valido: criterios.every(c => c.estado === 'pasa'), criterios, sonda, sonoridad, inspeccion };
}

const motivoDeCriterio = (c: ResultadoDeCriterio) =>
  `QC de entrega · ${c.criterio}: ${c.estado} (medido ${c.medido === null ? '—' : String(c.medido)}; esperado ${c.esperado})${c.detalle ? ` — ${c.detalle}` : ''}`;

/**
 * Control previo a la aprobación (parada 4): el mismo QC de entrega sobre el archivo del máster, antes de que una persona lo
 * apruebe. Separa lo que falla (FAIL) de lo que no se pudo medir (UNVERIFIED, reintentable).
 */
export async function controlarMasterAntesDeAprobar(ruta: string, duracionPlanS: number, etapa: EtapaDeEntrega) {
  const qc = await qcDelMaster(ruta, duracionPlanS, etapa);
  const fallos = qc.criterios.filter(c => c.estado === 'FAIL').map(motivoDeCriterio);
  const pendientes = qc.criterios.filter(c => c.estado === 'UNVERIFIED').map(motivoDeCriterio);
  return { valido: qc.valido, criterios: qc.criterios, fallos, pendientes };
}

const referenciasDelTimeline = ({ manifest }: PaqueteDeMontaje) => manifest.segments.flatMap(sg =>
  [...new Set([sg.sourceAssetId, sg.layers.fondo, ...(sg.layers.sujeto ? [sg.layers.sujeto.assetRef] : [])])]
    .map(activoId => ({ activoId, segmentId: sg.segmentId })));

const motivoDeCobertura = ({ segmentId, activoId }: { segmentId: string; activoId: string }) =>
  `timeline: el segmento ${segmentId} usa ${activoId}, que no se copia al paquete`;

const esInsertoDocumental = (a: ActivoDeReel) => a.procedencia.tipo === 'fuente_local'
  && a.procedencia.fuente === 'composicion-documental' && a.estado === 'aprobado' && !a.obsoleto;

const correspondeAlInserto = (f: RegistroFotograma, a: ActivoDeReel) =>
  f.fuentesDocumentales !== undefined && f.planoId === a.procedencia.planoId && f.normalizado.sha256 === a.sha256;

/** Reconoce el motivo completo que guardaba la entrega cuando todavía omitía los insertos documentales. */
export async function esBloqueoHistoricoDeInserto({ comanda, produccion, generacion }: ExpedienteDeReel, carpetaReel: string): Promise<boolean> {
  const bloqueo = produccion?.bloqueo;
  const montaje = produccion?.montaje;
  if (!comanda || !montaje || montaje.version !== comanda.versionMaster || !bloqueo || bloqueo.parada !== 'master'
    || bloqueo.peticionId || bloqueo.reanudarEn || bloqueo.reintentable || !bloqueo.motivo.startsWith('No se puede entregar: timeline: el segmento ')) return false;
  const insertos = new Set(comanda.tablero.activos.filter(a => esInsertoDocumental(a)
    && generacion?.fotogramas.some(f => correspondeAlInserto(f, a))).map(a => a.activoId));
  if (!insertos.size) return false;

  const ruta = resolve(carpetaReel, montaje.paquete.ruta);
  if (await shaSiExiste(ruta) !== montaje.paquete.sha256) return false;
  const paquete = await readFile(ruta, 'utf8').then(texto => PaqueteDeMontaje.parse(JSON.parse(texto))).catch(() => undefined);
  if (!paquete) return false;
  const motivos = referenciasDelTimeline(paquete).filter(r => insertos.has(r.activoId)).map(motivoDeCobertura);
  return motivos.length > 0 && bloqueo.motivo === `No se puede entregar: ${motivos.join(' · ')}`;
}

export async function entregarReel(entrada: EntradaDeEntrega, etapa: EtapaDeEntrega, opciones: { ahora?: () => Date } = {}): Promise<ResultadoDeEntrega> {
  const { expediente: exp, carpetaReel } = entrada;
  const motivos: string[] = [];
  const bloquear = (m: string) => { motivos.push(m); };
  const comanda = exp.comanda;
  const prod = exp.produccion;
  if (!comanda || !prod) return { estado: 'bloqueado', motivos: ['el expediente no tiene comanda de reel en producción'], reintentable: false };
  const ruta = (r: string) => resolve(carpetaReel, r);

  // 1. Parada 4 vigente.
  const aprobacion = aprobacionVigente(comanda, 'master', huellasDeParadas(comanda, prod.insumos));
  if (!aprobacion) bloquear('la parada 4 no está vigente');

  // 2. Máster vigente y su registro de montaje.
  const master = comanda.master && !comanda.master.obsoleto ? comanda.master : undefined;
  const versionMaster = comanda.versionMaster;
  const registro: RegistroDeMontaje | undefined = master && exp.montajes?.find(m =>
    m.version === versionMaster && m.master.ruta === master.ruta && m.master.sha256 === master.sha256);
  if (!master) bloquear('no hay máster vigente');
  else if (master.sha256 !== prod.insumos.shaMaster) bloquear(`el máster ${master.ruta} no coincide con la huella de la aprobación de la parada 4`);
  else if (!registro) bloquear(`el máster ${master.ruta} no tiene registro de montaje v${versionMaster} en el expediente`);

  // 3. Paquete de montaje íntegro y puerta del timeline.
  let paquete: PaqueteDeMontaje | undefined;
  if (!prod.montaje) bloquear('no hay paquete de montaje vigente');
  else if (prod.montaje.version !== versionMaster) {
    bloquear(`el montaje v${prod.montaje.version} no corresponde al máster v${versionMaster}`);
  } else if (await shaSiExiste(ruta(prod.montaje.paquete.ruta)) !== prod.montaje.paquete.sha256) {
    bloquear(`el paquete de montaje ${prod.montaje.paquete.ruta} no coincide con su SHA-256 registrado`);
  } else {
    paquete = PaqueteDeMontaje.parse(JSON.parse(await readFile(ruta(prod.montaje.paquete.ruta), 'utf8')));
    // El SHA del fichero verifica la copia JSON. La huella canónica identifica lo que compuso el montador.
    if (registro && registro.paqueteSha256 !== huellaDelPaquete(paquete)) {
      bloquear(`el paquete de montaje ${prod.montaje.paquete.ruta} no coincide con el registro del máster v${registro.version}`);
    }
    const puerta = puertaDelTimeline(comanda.tablero, paquete.manifest);
    motivos.push(...puerta.incidencias.map(i => `${i.segmentId} (${i.activoId}): ${i.motivo}`));
  }
  const vigentes = (tipo: ActivoDeReel['procedencia']['tipo']) => comanda.tablero.activos.filter(a => a.procedencia.tipo === tipo && !a.obsoleto);
  motivos.push(...vigentes('rotulo').filter(a => a.estado !== 'aprobado').map(a => `${a.activoId}: la capa del rótulo no está aprobada`));

  // 4. Informe de críticos íntegro y completo.
  let informe: z.infer<typeof InformeDeCriticos> | undefined;
  const ref = comanda.informeCriticos && !comanda.informeCriticos.obsoleto ? comanda.informeCriticos : undefined;
  if (!ref) bloquear('no hay informe de críticos vigente');
  else if (ref.sha256 !== prod.insumos.huellaInforme) bloquear(`el informe de críticos ${ref.ruta} no coincide con la huella de la aprobación de la parada 4`);
  else if (await shaSiExiste(ruta(ref.ruta)) !== ref.sha256) bloquear(`el informe de críticos ${ref.ruta} no coincide con su SHA-256 registrado`);
  else {
    informe = InformeDeCriticos.parse(JSON.parse(await readFile(ruta(ref.ruta), 'utf8')));
    if ((informe.version !== undefined && informe.version !== versionMaster) ||
      (informe.master && master && (informe.master.sha256 !== master.sha256 || ruta(informe.master.ruta) !== ruta(master.ruta)))) {
      bloquear(`el informe de críticos ${ref.ruta} no corresponde al máster v${versionMaster}`);
    }
    if (!informe.informes.fidelidad) bloquear('falta el VisualReviewReport del crítico de fidelidad');
    if (!informe.informes.editorial) bloquear('falta el VisualReviewReport del crítico editorial');
    const veto = motivoDeVetoCreativo(informe.revisionCreativa);
    if (veto) bloquear(veto);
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

  // 6. Capas RGBA que conservó el montaje (rótulos y gráficos): se copian, nunca se vuelven a dibujar.
  if (registro && paquete) {
    const esperadas = [
      ...paquete.manifest.segments.flatMap(sg => sg.textoAnclado.map(t => `${sg.segmentId}/${t.layerId}`)), ...paquete.manifest.graphics,
    ];
    if (!registro.capas) {
      if (esperadas.length) bloquear(`el montaje v${registro.version} no conservó las capas de rótulo (registro anterior a la entrega): no se vuelven a dibujar`);
    } else {
      for (const ref of esperadas.filter(r => !registro.capas!.some(c => c.ref === r))) bloquear(`falta la capa de rótulo ${ref} en el montaje v${registro.version}`);
      for (const c of registro.capas) {
        if (await shaSiExiste(ruta(c.ruta)) !== c.sha256) bloquear(`la capa de rótulo ${c.ref} no coincide con su SHA-256 del montaje`);
        else copias.push({ origen: ruta(c.ruta), sha256: c.sha256, destino: `rotulos/${basename(c.ruta)}`, tipo: 'rotulo' });
      }
    }
  }

  // 7. Cobertura: cada activo que usa el timeline (fondo, sujeto) se copia al paquete.
  if (paquete) {
    const referencias = referenciasDelTimeline(paquete);
    const usados = new Set(referencias.map(r => r.activoId));
    // El inserto documental es un fotograma compuesto a partir de fuentes locales, sin prompt de Nano.
    for (const a of comanda.tablero.activos.filter(esInsertoDocumental)) {
      if (!usados.has(a.activoId)) continue;
      const esInserto = (f: RegistroFotograma) => correspondeAlInserto(f, a);
      if (!gen?.fotogramas.some(esInserto)) {
        if (gen?.descartados?.fotogramas.some(esInserto)) excluidos.push({ activoId: a.activoId, motivo: 'inserto documental descartado' });
        continue;
      }
      const medio = paquete.activos[a.activoId];
      if (medio?.origen !== 'local' || medio.sha256 !== a.sha256 || ruta(medio.ruta) !== ruta(a.ruta)) {
        bloquear(`${a.activoId}: el inserto documental del montaje no coincide con el tablero`);
        continue;
      }
      if (await shaSiExiste(ruta(a.ruta)) !== a.sha256) {
        bloquear(`${a.activoId}: el original no coincide con su SHA-256 del tablero`);
        continue;
      }
      copias.push({ origen: ruta(a.ruta), sha256: a.sha256, destino: `fotogramas/${nombreDeActivo(a)}`, tipo: 'fotograma', activo: a });
    }
    const copiados = new Set(copias.flatMap(c => (c.activo ? [c.activo.activoId] : [])));
    for (const ref of referencias) {
      if (copiados.has(ref.activoId)) continue;
      const excluido = excluidos.find(x => x.activoId === ref.activoId);
      bloquear(`${motivoDeCobertura(ref)}${excluido ? ` (excluido: ${excluido.motivo})` : ''}`);
    }
  }

  // 8. QC de entrega del máster (skill qc-de-entrega): cada criterio pasa; FAIL o UNVERIFIED impiden la entrega.
  let validacion: Awaited<ReturnType<typeof qcDelMaster>> | undefined;
  const pendientes: string[] = [];
  if (master && paquete && copias.some(c => c.tipo === 'master')) {
    const { fps, durationFrames } = paquete.manifest.format;
    validacion = await qcDelMaster(ruta(master.ruta), durationFrames / fps, etapa);
    for (const c of validacion.criterios.filter(x => x.estado !== 'pasa')) (c.estado === 'UNVERIFIED' ? pendientes : motivos).push(motivoDeCriterio(c));
  }
  if (motivos.length || pendientes.length || !aprobacion || !master || !registro || !paquete || !informe || !validacion?.valido || !ref || !prod.montaje
    || !validacion.sonda || !validacion.sonoridad || !validacion.inspeccion) {
    const todos = [...motivos, ...pendientes];
    return { estado: 'bloqueado', motivos: todos.length ? todos : ['la entrega está incompleta'], reintentable: !motivos.length && pendientes.length > 0 };
  }
  const { sonda, inspeccion } = validacion;
  const sonoridad = { integradoLufs: validacion.sonoridad.integradoLufs!, picoDbtp: validacion.sonoridad.picoDbtp! };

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

    const segundo = Number((sonda.duracionSegundos / 2).toFixed(3));
    await etapa.extraerPortada(join(carpeta, 'master.mp4'), segundo, join(carpeta, 'portada.jpg'));
    await anotar('portada.jpg', 'portada', { modo: 'derivado', de: 'master.mp4', herramienta: etapa.nombre, detalle: `fotograma del máster en ${segundo} s` });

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
      validador: { critica: informe.validador, entrega: { valido: true, criterios: validacion.criterios } },
      ...(informe.revisionCreativa ? { revisionCreativa: informe.revisionCreativa } : {}),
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
      validacion: { valido: true, criterios: validacion.criterios, sonda, sonoridad, inspeccion },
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
