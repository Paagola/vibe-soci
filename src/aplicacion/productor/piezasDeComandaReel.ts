/**
 * Fase 9 · Piezas puras de la comanda del reel: estimación de gasto de la parada 1, entrada de la generación desde el
 * plan y los platos, paquete de montaje desde los brutos aprobados y la mezcla, y entradas del tablero de activos.
 * Sin estado ni E/S salvo leer las medidas de las fotos de los platos.
 */
import { join, resolve } from 'node:path';
import { RAIZ } from '../../config.js';
import { detallesDeTipografiaDeMarca, familiasDelCatalogo } from '../reel/familiasTipograficas.js';
import { rutaDeSonidoSegura } from '../reel/rutasDeSonido.js';
import sharp from 'sharp';
import { MAX_REFERENCIAS_NANO, estimarUsd } from '../../adaptadores/gemini/imagenGemini.js';
import { TARIFA_MAGI_USD_POR_SEGUNDO } from '../../adaptadores/higgsfield/GeneradorVideoMagi.js';
import { motivosDeFaseA, type CosteDeVideo } from '../../dominio/reel/modelosDeVideo.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { Inventario } from '../../dominio/brief.js';
import { huellaDelInventario, normalizarTexto, type ElementoComparable } from '../../dominio/inventario.js';
import type { ComandaDeEntrada, ComandaDeReel } from '../../dominio/reel/comanda.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { PaqueteDeMontaje, BANDA_LIENZO } from '../../dominio/reel/contratos/paqueteMontaje.js';
import type { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import { EFECTO_DE_TRANSICION, framesDe, framesDeLosPlanos, type EncargoDeReel } from '../../dominio/reel/encargo.js';
import { huella } from '../../dominio/reel/huella.js';
import { admiteFoto, pautaDeTomas } from '../../dominio/reel/pautaDeTomas.js';
import type { EstimacionDeGasto } from '../../dominio/reel/produccionDeComanda.js';
import { videosDeMontaje, type RegistroFotograma, type RegistroMagi } from '../../dominio/reel/generacion.js';
import { agruparPlanosMagi, SEGUNDOS_MULTITOMA, type RecorteMagi } from '../../dominio/reel/multitoma.js';
import type { EntradaDeActivo } from '../../dominio/reel/tableroDeActivos.js';
import type { Contrato } from '../../dominio/reel/validadorTecnico.js';
import type { EntradaGeneracionReel } from '../reel/prepararGeneracion.js';
import { identidadDeArchivo } from '../reel/prepararGeneracion.js';

export const MODELO_NANO = 'gemini-3-pro-image';
export const FPS_REEL = 25;
/** Cota alta del prompt de un fotograma para estimar antes de tener el plan (tokens). */
const TOKENS_PROMPT_MAXIMOS = 4000;
const TOKENS_POR_REFERENCIA = 560;
const redondear = (n: number) => Number(n.toFixed(4));
/** Magi 2 (por defecto): 0,08 USD/s, control de 4 s y planos de 4 a 30 s. */
export const COSTE_MAGI: CosteDeVideo = { modelo: 'magi-2', usdPorSegundo: TARIFA_MAGI_USD_POR_SEGUNDO, controlS: 4, minS: 4, maxS: 30, resolucion: '1080p' };
const segundosDe = (c: CosteDeVideo, s: number) => c.fase ? c.fase.frames / c.fase.fps : Math.min(c.maxS, Math.max(c.minS, Math.ceil(s)));

/** Estimación por arriba de un fotograma Nano Banana Pro 2K: la misma fórmula que el adaptador (tarifa de `TARIFAS`). */
export function estimarFotogramaUsd(prompt: string, referencias: number): number {
  return estimarUsd(MODELO_NANO, Math.ceil(prompt.length / 4) + referencias * TOKENS_POR_REFERENCIA, '2K');
}

/**
 * Cota antes del plan: fotogramas Nano, control Magi de 4 s, tanda y tope de modelos.
 * Con cortes rápidos, aplica los mismos límites que valida el plan de dirección.
 */
export function estimarGastoDeComanda(
  analisis: AnalisisDeReferencia, modelosUsd: number, coste: CosteDeVideo = COSTE_MAGI, encargo?: EncargoDeReel,
): EstimacionDeGasto {
  if (encargo) return estimarGastoDelEncargo(encargo, modelosUsd, coste);
  const celdas = analisis.tramos.flatMap(t => t.porBanda.map(banda => ({ tramo: t, banda })));
  const compacta = pautaDeTomas(analisis);
  const nanoPorFotogramaUsd = redondear(estimarUsd(MODELO_NANO, TOKENS_PROMPT_MAXIMOS + MAX_REFERENCIAS_NANO * TOKENS_POR_REFERENCIA, '2K'));
  const enVideo = celdas.filter(({ tramo, banda }) => tramo.medio !== 'foto' && !admiteFoto(banda));
  const fotogramas = compacta ? Math.min(celdas.length, compacta.planos) : celdas.length;
  const segundosTanda = compacta
    ? (coste.fase ? coste.fase.videos * segundosDe(coste, 0) : compacta.videos * compacta.segundosMaximosPorVideo)
    : coste.fase ? coste.fase.videos * segundosDe(coste, 0)
    : enVideo.reduce((s, { tramo }) => s + segundosDe(coste, tramo.tOut - tramo.tIn), 0);
  const geminiImagenesUsd = redondear(fotogramas * nanoPorFotogramaUsd);
  const higgsfieldControlUsd = segundosTanda ? redondear(coste.controlS * coste.usdPorSegundo) : 0;
  const higgsfieldTandaUsd = redondear(segundosTanda * coste.usdPorSegundo);
  const geminiUsd = redondear(geminiImagenesUsd + modelosUsd);
  const higgsfieldUsd = redondear(higgsfieldControlUsd + higgsfieldTandaUsd);
  return {
    fotogramas, nanoPorFotogramaUsd, geminiImagenesUsd, segundosTanda, higgsfieldControlUsd, higgsfieldTandaUsd,
    modelosUsd: redondear(modelosUsd), geminiUsd, higgsfieldUsd, totalUsd: redondear(geminiUsd + higgsfieldUsd),
    tarifas: { modeloNano: MODELO_NANO, magiUsdPorSegundo: coste.usdPorSegundo },
    tipo: 'maximo',
    nota: 'Máximo previsto, no una estimación: sale de la referencia (celdas del análisis, sus segundos en vídeo y el límite de tomas), '
      + 'no de los platos ni del plan, y no se afina después; el gasto real suele quedar por debajo y se registra por fotograma y por vídeo. '
      + 'Con un encargo por planos la estimación sale de los planos pedidos (campo planos).',
  };
}

/** Con encargo, el gasto sale de los planos pedidos y no de las celdas de la referencia: un fotograma por plano y los segundos de cada plano en vídeo. */
function estimarGastoDelEncargo(encargo: EncargoDeReel, modelosUsd: number, coste: CosteDeVideo): EstimacionDeGasto {
  const nanoPorFotogramaUsd = redondear(estimarUsd(MODELO_NANO, TOKENS_PROMPT_MAXIMOS + MAX_REFERENCIAS_NANO * TOKENS_POR_REFERENCIA, '2K'));
  const frames = framesDeLosPlanos(encargo);
  const planos = encargo.planos.map((p, i) => {
    const segundos = p.medio === 'video' ? segundosDe(coste, frames[i]! / FPS_REEL) : 0;
    return { planoId: p.planoId, segundos, usd: redondear(segundos * coste.usdPorSegundo) };
  });
  const segundosTanda = planos.reduce((s, p) => s + p.segundos, 0);
  const geminiImagenesUsd = redondear(encargo.planos.length * nanoPorFotogramaUsd);
  const higgsfieldControlUsd = segundosTanda ? redondear(coste.controlS * coste.usdPorSegundo) : 0;
  const higgsfieldTandaUsd = redondear(segundosTanda * coste.usdPorSegundo);
  const geminiUsd = redondear(geminiImagenesUsd + modelosUsd);
  const higgsfieldUsd = redondear(higgsfieldControlUsd + higgsfieldTandaUsd);
  return {
    fotogramas: encargo.planos.length, nanoPorFotogramaUsd, geminiImagenesUsd, segundosTanda, higgsfieldControlUsd, higgsfieldTandaUsd,
    modelosUsd: redondear(modelosUsd), geminiUsd, higgsfieldUsd, totalUsd: redondear(geminiUsd + higgsfieldUsd),
    tarifas: { modeloNano: MODELO_NANO, magiUsdPorSegundo: coste.usdPorSegundo },
    planos, modelo: coste.modelo, tipo: 'estimado', nota: 'Estimación por los planos del encargo: un fotograma Nano por plano, el control y los segundos de cada plano en vídeo.',
  };
}

/** El Director (real o simulado) trabaja con un inventario confirmado: el de todos los platos de la comanda, sin repetir elementos. */
export function inventarioDeLaComanda(comanda: ComandaDeEntrada): Inventario {
  const sinConfirmar = comanda.platos.filter(p => p.inventario.estado !== 'CONFIRMADO').map(p => p.platoId);
  if (sinConfirmar.length) {
    throw new Error(`El Director creativo necesita los inventarios confirmados; faltan: ${sinConfirmar.join(', ')}.`);
  }
  const vistos = new Set<string>();
  const elementos = comanda.platos.flatMap(p => p.inventario.elementos).filter(e => {
    const clave = normalizarTexto(e.nombre);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
  const { confirmadoEn, confirmadoPor } = comanda.platos[0]!.inventario;
  return Inventario.parse({ estado: 'CONFIRMADO', elementos, huella: huellaDelInventario(elementos), confirmadoEn, confirmadoPor });
}

// --- Activos y planos ---

export const idFotoDelPlato = (platoId: string) => `foto:${platoId}`;
const idReferenciaDelPlato = (platoId: string, i: number) => `ref:${platoId}:${i}`;

/** Activos locales que la comanda pone a disposición del Director y de la generación (foto real y referencias de cada plato). */
export function activosDeLaComanda(comanda: ComandaDeEntrada): Record<string, { ruta: string; etiqueta: string; platoId: string }> {
  const activos: Record<string, { ruta: string; etiqueta: string; platoId: string }> = {};
  for (const plato of comanda.platos) {
    if (plato.foto) activos[idFotoDelPlato(plato.platoId)] = { ruta: plato.foto, etiqueta: `Foto real de ${plato.nombre}`, platoId: plato.platoId };
    plato.referencias.forEach((ruta, i) => {
      activos[idReferenciaDelPlato(plato.platoId, i)] = { ruta, etiqueta: `Referencia ${i + 1} de ${plato.nombre}`, platoId: plato.platoId };
    });
  }
  return activos;
}

type PlanoDelPlan = PlanDeDireccionReel['planos'][number];

/** Plato de un plano: el de su foto real citada en el contrato o, si no, el primero cuyo inventario contiene sus elementos. */
export function platoDelPlano(comanda: ComandaDeEntrada, plano: PlanoDelPlan): ComandaDeEntrada['platos'][number] {
  const activos = activosDeLaComanda(comanda);
  const porActivo = plano.contrato.sourceAssets.map(id => activos[id]?.platoId).find(Boolean);
  const nombres = new Set(plano.elementos.map(normalizarTexto));
  const plato = comanda.platos.find(p => p.platoId === porActivo)
    ?? comanda.platos.find(p => p.inventario.elementos.some(e => nombres.has(normalizarTexto(e.nombre))));
  if (!plato) throw new Error(`El plano ${plano.contrato.shotId} no corresponde a ningún plato de la comanda.`);
  return plato;
}

/** Bandas de la referencia llevadas al lienzo 1080 × 1920. */
function bandasDelLienzo(analisis: AnalisisDeReferencia) {
  const fx = 1080 / analisis.fuente.ancho;
  const fy = 1920 / analisis.fuente.alto;
  return analisis.bandas.map(b => ({ id: b.id, ancho: Math.round(b.ancho * fx), alto: Math.round(b.alto * fy) }));
}

const duracionDelPlano = (plano: PlanoDelPlan) => plano.contrato.duration.targetFrames / plano.contrato.duration.fps;

/** Entrada del Productor de generación desde el plan, los platos (fotos reales e inventarios confirmados) y las bandas. */
/** Rechaza antes de reservar gasto un plan que no cumple la fase A del piloto. */
export function exigirFaseA(plan: PlanDeDireccionReel, coste: CosteDeVideo): void {
  if (!coste.fase) return;
  const motivos = motivosDeFaseA(plan.planos, agruparPlanosMagi(plan.planos, plan.montajeCompacto).length);
  if (motivos.length) throw new ErrorDeUsuario(motivos.join(' '));
}

/** Cada archivo de sonido debe existir y, con realpath, caer bajo la carpeta de datos (relativos: bajo la carpeta del reel). */
export async function exigirRutasDeSonido(rutas: ReadonlyArray<string | undefined>, carpetaDatos: string, reelId: string): Promise<void> {
  const base = resolve(carpetaDatos, 'reels', reelId);
  for (const ruta of rutas) if (ruta) await rutaDeSonidoSegura(ruta, base, [carpetaDatos]);
}

/** Rechaza al crear (400) lo que se descubriría después de pagar: rutas de sonido, tipografía y un encargo que la fase A no admite. */
export async function exigirEncargoAdmisible(
  entrada: ComandaDeEntrada, coste: CosteDeVideo | undefined, carpetaDatos: string, carpetaTipografias = join(RAIZ, 'recursos', 'tipografias'),
): Promise<void> {
  const marca = entrada.encargo?.tipografia;
  if (marca) {
    const motivos = detallesDeTipografiaDeMarca(marca, await familiasDelCatalogo(carpetaTipografias));
    if (motivos.length) throw new ErrorDeUsuario('La comanda del reel no es válida.', motivos);
  }
  await exigirRutasDeSonido([entrada.mezcla.audio?.ruta, ...(entrada.mezcla.pistas ?? []).map(p => p.ruta)], carpetaDatos, entrada.reelId);
  const encargo = entrada.encargo;
  if (!encargo || !coste?.fase) return;
  const frames = framesDeLosPlanos(encargo);
  const planos = encargo.planos.map((p, i) => ({ contrato: { medio: p.medio, duration: { targetFrames: frames[i]!, fps: FPS_REEL } } }));
  const videos = planos.filter(p => p.contrato.medio === 'video').length;
  const motivos = motivosDeFaseA(planos, videos);
  if (motivos.length) throw new ErrorDeUsuario('El encargo no cabe en la fase A del piloto.', motivos.map(m => `encargo.planos: ${m}`));
}

export function entradaDeGeneracion(plan: PlanDeDireccionReel, comanda: ComandaDeEntrada, analisis: AnalisisDeReferencia, coste: CosteDeVideo = COSTE_MAGI): EntradaGeneracionReel {
  exigirFaseA(plan, coste);
  const activos = activosDeLaComanda(comanda);
  const inventario = new Map<string, ElementoComparable>();
  for (const e of comanda.platos.flatMap(p => p.inventario.elementos)) {
    const { origen: _origen, ...comparable } = e;
    if (!inventario.has(normalizarTexto(e.nombre))) inventario.set(normalizarTexto(e.nombre), comparable);
  }
  return {
    ...(coste.modelo !== 'magi-2' ? { perfilVideo: { modelo: coste.modelo, resolucion: coste.resolucion, duracionControlS: coste.controlS } } : {}),
    plan, bandas: plan.montajeCompacto ? analisis.bandas.map(({ id }) => ({ id, ancho: 1080, alto: 1920 })) : bandasDelLienzo(analisis),
    inventario: [...inventario.values()],
    activos: Object.fromEntries(Object.entries(activos).map(([id, { ruta, etiqueta }]) => [id, { ruta, etiqueta }])),
    planos: plan.planos.map(plano => {
      const plato = platoDelPlano(comanda, plano);
      // Encargo por planos con Happy Wan: todos los planos de un plato llevan primero el fotograma ancla del plato (el de su
      // primer plano), así la identidad y la luz son las mismas en cada petición; después, el fotograma propio del plano.
      const ancla = comanda.encargo && coste.modelo === 'happy-wan'
        ? plan.planos.find(p => platoDelPlano(comanda, p).platoId === plato.platoId)!.contrato.shotId : undefined;
      const fotogramas = ancla ? [...new Set([ancla, plano.contrato.shotId])] : undefined;
      if (!plato.foto) throw new Error(`Falta la foto real del plato ${plato.platoId}: la generación la necesita como referencia.`);
      return {
        planoId: plano.contrato.shotId, referenciaReal: idFotoDelPlato(plato.platoId),
        ...(plano.contrato.medio === 'video'
          ? { magi: { modo: coste.modelo === 'happy-wan' ? 'reference-to-video' as const : 'image-to-video' as const, duracion: segundosDe(coste, duracionDelPlano(plano)), audio: false, ...(fotogramas ? { fotogramas } : {}) } } : {}),
      };
    }),
  };
}

/** Gasto Magi de la tanda que falta por cobrar (planos en vídeo sin bruto de tanda ya enviado o conservado). */
export function estimadoTandaPendiente(plan: PlanDeDireccionReel, videos: readonly RegistroMagi[], coste: CosteDeVideo = COSTE_MAGI): number {
  exigirFaseA(plan, coste);
  const enviados = new Set(videosDeMontaje(videos).filter(v => v.estado !== 'cotizado').map(v => v.planoId));
  const segundos = agruparPlanosMagi(plan.planos, plan.montajeCompacto)
    .filter(([primero]) => !enviados.has(primero!.contrato.shotId))
    .reduce((s, grupo) => s + (grupo.length > 1 ? SEGUNDOS_MULTITOMA : segundosDe(coste, duracionDelPlano(grupo[0]!))), 0);
  return redondear(segundos * coste.usdPorSegundo);
}

/** Tramos de sonido del encargo con la pista de la mezcla que les corresponde (`mezcla.pistas` o `mezcla.audio`). */
export function pistasDelEncargo(comanda: Pick<ComandaDeReel, 'mezcla'> & { entrada: Pick<ComandaDeEntrada, 'encargo'> }) {
  const disponibles = new Map([...(comanda.mezcla.pistas ?? []), ...(comanda.mezcla.audio ? [comanda.mezcla.audio] : [])].map(p => [p.pistaId, p]));
  return (comanda.entrada.encargo?.sonido ?? []).flatMap((tramo, indice) => {
    const pista = disponibles.get(tramo.pistaId);
    return pista ? [{ tramo, indice, pista }] : [];
  });
}

/** Transición de entrada de un plano: la de salida del anterior (encargo por planos) o corte. La coincidencia de forma se monta como corte. */
function transicionDeEntrada(t: PlanoDelPlan['transicion']) {
  if (!t) return { id: 'cut', durationFrames: 0 };
  const efecto = EFECTO_DE_TRANSICION[t.tipo];
  return { id: efecto.id, durationFrames: t.duracionFrames };
}

/** Contrato técnico del máster: 1080 × 1920, 25 fps, H.264/AAC y la duración de la referencia ± 1 s. */
export function contratoDelMaster(comanda: ComandaDeEntrada): Contrato {
  // Con encargo, la duración final pedida sustituye a la de la referencia.
  const d = comanda.encargo?.duracionFinalS ?? comanda.referencia.duracionS;
  return { ancho: 1080, alto: 1920, fps: FPS_REEL, duracionMinS: Math.max(0, d - 1), duracionMaxS: d + 1, videoCodec: 'h264', audioCodec: 'aac' };
}

// --- Tablero de activos ---

const corta = (sha: string) => sha.slice(0, 12);
/** Prefijo del `layerId` de un rótulo anclado en el montaje. */
const PREFIJO_ROTULO = 'rotulo-';

/** Foto o referencia de un plato aportada en la comanda (`idEnComanda`: `foto:<plato>` o `ref:<plato>:<i>`). */
export async function entradaDeFuente(platoId: string, ruta: string, idEnComanda: string): Promise<EntradaDeActivo> {
  const { sha256 } = await identidadDeArchivo(ruta);
  const meta = await sharp(ruta).metadata().catch(() => ({ width: undefined, height: undefined }));
  return {
    activoId: `fuente:${idEnComanda}:${corta(sha256)}`, ruta, sha256, medidas: { ancho: meta.width ?? 1, alto: meta.height ?? 1 },
    // Las fotos de los platos las aporta el propio local en su comanda.
    licencia: 'propia del local (aportada en la comanda)',
    procedencia: { tipo: 'fuente_local', fuente: `comanda:${idEnComanda}`, platoId },
  };
}

export const idDeFotograma = (f: RegistroFotograma) => `fotograma:${f.planoId}:${corta(f.normalizado.sha256)}`;
export const idDeBruto = (v: RegistroMagi) => `bruto:${v.clase}:${v.planoId}:${corta(v.bruto!.sha256)}`;

export function entradaDeFotograma(f: RegistroFotograma, platoId: string, fuentes: readonly string[]): EntradaDeActivo {
  const documental = Boolean(f.fuentesDocumentales?.length);
  return {
    activoId: idDeFotograma(f), ruta: f.normalizado.ruta, sha256: f.normalizado.sha256,
    medidas: { ancho: f.normalizado.ancho, alto: f.normalizado.alto },
    licencia: documental ? 'composición para revisión interna a partir de las fotos de la comanda' : 'generado para el local (Nano Banana Pro)',
    procedencia: { tipo: documental ? 'fuente_local' : 'fotograma_nano', fuente: documental ? 'composicion-documental' : `nano:${f.modelo}`, platoId, planoId: f.planoId, derivadoDe: [...fuentes] },
  };
}

export function entradaDeBruto(v: RegistroMagi, platoId: string, fotogramas: readonly RegistroFotograma[]): EntradaDeActivo {
  const origenes = v.parametros.fotogramas.map(e => fotogramas.find(f => f.normalizado.sha256 === e.sha256)).filter((f): f is RegistroFotograma => Boolean(f));
  return {
    activoId: idDeBruto(v), ruta: v.bruto!.ruta, sha256: v.bruto!.sha256, medidas: { duracionS: v.parametros.duracion },
    licencia: 'generado para el local (Magi 2)',
    procedencia: { tipo: 'bruto_magi', fuente: `magi:${v.modelo}`, platoId, planoId: v.planoId, derivadoDe: origenes.map(idDeFotograma) },
  };
}

/**
 * Capa de un rótulo de la mezcla en una versión del máster. Con `compuesta` (la capa PNG que conservó el montaje), su
 * original es ese PNG; sin ella (montajes anteriores), la definición de la capa.
 */
export function entradaDeRotulo(
  rotulo: ComandaDeReel['mezcla']['rotulos'][number], version: number, compuesta?: { ruta: string; sha256: string },
): EntradaDeActivo {
  const caja = rotulo.caja;
  return {
    activoId: `rotulo:${rotulo.rotuloId}:v${version}`, ruta: compuesta?.ruta ?? `mezcla/v${version}/${rotulo.rotuloId}`,
    sha256: compuesta?.sha256 ?? huella(['rotulo', rotulo, version]), medidas: { ancho: caja?.ancho ?? 1080, alto: caja?.alto ?? 1920 },
    licencia: 'texto de la comanda', procedencia: { tipo: 'rotulo', fuente: `mezcla:${rotulo.rotuloId}` },
  };
}

// --- Paquete de montaje ---

export interface BrutoParaMontaje {
  planoId: string; activoId: string; ruta: string; sha256: string; origen: 'magi' | 'nano' | 'local';
  recorte?: Pick<RecorteMagi, 'desde' | 'hasta'>;
}

/**
 * Por qué la pista de la mezcla no puede entrar en el montaje (ruta comercial), o `undefined` si puede. Nunca se da por
 * comercial una pista sin licencia: el uso comercial lo declara la comanda con el vocabulario del catálogo.
 */
export function motivoDeAudioNoComercial(audio: ComandaDeReel['mezcla']['audio']): string | undefined {
  if (!audio) return undefined;
  const faltas = [
    ...(audio.ruta ? [] : ['sin archivo']),
    ...(audio.licencia ? [] : ['sin licencia']),
    ...(audio.usoComercial === 'si' ? [] : [`uso comercial «${audio.usoComercial ?? 'sin indicar'}»`]),
  ];
  return faltas.length ? `La pista ${audio.pistaId} no tiene licencia comercial verificada (${faltas.join(', ')}).` : undefined;
}

export interface PaqueteConstruido {
  paquete: PaqueteDeMontaje;
  /** Rótulos de la mezcla que el plan no sitúa (sin plano que los lleve o sin `TypographySpec` para su banda). */
  sinAnclar: { rotuloId: string; motivo: string; planosPosibles: { planoId: string; tramoId: string; bandaId?: string }[] }[];
}

/**
 * Paquete de montaje desde el plan y los activos aprobados (brutos de la tanda; fotograma si el plano es foto) con la
 * mezcla vigente: el texto de cada rótulo es el de la mezcla, en los planos que el plan dice y con la tipografía del
 * plan (o la que la mezcla nombra en `typographyRef`). Lo que no se puede anclar se devuelve en `sinAnclar`.
 */
export function construirPaquete(o: {
  plan: PlanDeDireccionReel;
  comanda: Pick<ComandaDeReel, 'mezcla'> & { entrada: Pick<ComandaDeEntrada, 'reelId' | 'local' | 'encargo'> };
  analisis: Pick<AnalisisDeReferencia, 'bandas'>;
  activos: readonly BrutoParaMontaje[];
  version: number;
}): PaqueteConstruido {
  const { plan, comanda, analisis } = o;
  const usadas = analisis.bandas.filter(b => plan.planos.some(p => p.bandaId === b.id));
  const conBandas = !plan.montajeCompacto && usadas.length > 1;
  const altoTotal = usadas.reduce((s, b) => s + b.alto, 0);
  let y = 0;
  const bandas = conBandas ? usadas.map((b, i) => {
    const alto = i === usadas.length - 1 ? 1920 - y : Math.round(b.alto / altoTotal * 1920);
    const banda = { bandaId: b.id, y, alto };
    y += alto;
    return banda;
  }) : [];
  const tipografias = Object.fromEntries(plan.rotulos.map(({ id, spec }) => [
    id, !conBandas ? { ...spec, posicionPorBanda: [{ ...spec.posicionPorBanda[0]!, bandaId: BANDA_LIENZO }] } : spec,
  ]));
  const mezclaDe = (id: string) => comanda.mezcla.rotulos.find(r => r.rotuloId === id);
  // Un rótulo que la persona sitúa en un plano (`planoId`) y no tiene tipografía propia hereda la del primer rótulo del plan.
  const herencia = plan.rotulos[0];
  for (const r of comanda.mezcla.rotulos) {
    const ref = r.typographyRef ?? r.rotuloId;
    if (r.planoId && !tipografias[ref] && herencia) tipografias[ref] = tipografias[herencia.id]!;
  }
  // Un rótulo retirado no se ancla ni toma el texto del plan; uno situado no se superpone en silencio con otro en esos fotogramas.
  const retirados = new Set(comanda.mezcla.rotulosRetirados ?? []);
  const textoDe = (id: string) => retirados.has(id) ? undefined : mezclaDe(id)?.texto ?? plan.rotulos.find(r => r.id === id)?.texto;
  const rotulosDelPlano = (plano: PlanoDelPlan) => [...new Set([
    ...plano.contrato.capas.texto, ...plano.rotulosAlPaso,
    ...comanda.mezcla.rotulos.filter(r => r.planoId === plano.contrato.shotId).map(r => r.rotuloId),
  ])].filter(id => !retirados.has(id));
  const conflictos = new Map<string, string>();
  const ids = new Set<string>();
  const segments = plan.planos.flatMap((plano, indice) => {
    const activo = o.activos.find(a => a.planoId === plano.contrato.shotId);
    if (!activo) return [];
    const frames = Math.max(1, Math.round(duracionDelPlano(plano) * FPS_REEL));
    const bandaId = conBandas ? plano.bandaId : undefined;
    const banda = bandaId ?? BANDA_LIENZO;
    let segmentId = `${banda}.${plano.tramoId}`;
    if (ids.has(segmentId)) segmentId = `${segmentId}.${plano.contrato.shotId}`;
    ids.add(segmentId);
    const inicio = plano.inicioFrame;
    const fin = inicio + frames;
    const anclados: { layerId: string; texto: string; typographyRef: string; bandaId: string; frameIn: number; frameOut: number }[] = [];
    for (const id of rotulosDelPlano(plano)) {
      const ref = mezclaDe(id)?.typographyRef ?? id;
      const texto = textoDe(id);
      if (!texto || !tipografias[ref]?.posicionPorBanda.some(p => p.bandaId === banda)) continue;
      const m = mezclaDe(id);
      const frameIn = Math.min(Math.max(m?.frameIn ?? inicio, inicio), fin - 1);
      const frameOut = Math.max(Math.min(m?.frameOut ?? fin, fin), frameIn + 1);
      const ocupante = m?.planoId ? anclados.find(a => a.frameIn < frameOut && frameIn < a.frameOut) : undefined;
      if (ocupante) {
        conflictos.set(id, `el plano ${plano.contrato.shotId} ya lleva el rótulo ${ocupante.layerId.slice(PREFIJO_ROTULO.length)} en esos fotogramas`);
        continue;
      }
      anclados.push({ layerId: `${PREFIJO_ROTULO}${id}`, texto, typographyRef: ref, bandaId: banda, frameIn, frameOut });
    }
    return [{
      segmentId, shotId: plano.contrato.shotId, sourceAssetId: activo.activoId,
      sourceInFrame: activo.recorte?.desde ?? 0, sourceOutFrame: activo.recorte?.hasta ?? frames,
      timelineInFrame: inicio, timelineOutFrame: fin, ...(bandaId ? { bandaId } : {}), speed: 1,
      transitionIn: transicionDeEntrada(plan.planos[indice - 1]?.transicion),
      layers: { fondo: activo.activoId, texto: anclados.map(t => t.layerId), sujeto: null }, textoAnclado: anclados,
      approvalRef: 'parada:control_tanda',
    }];
  });
  // Rótulos ya anclados en cada plano: el bloqueo los marca para que la persona elija un plano libre.
  const ocupantes = (planoId: string) => segments
    .filter(s => s.shotId === planoId).flatMap(s => s.textoAnclado.map(t => t.layerId.slice(PREFIJO_ROTULO.length)));
  const sinAnclar = comanda.mezcla.rotulos
    .filter(r => !segments.some(s => s.textoAnclado.some(t => t.layerId === `${PREFIJO_ROTULO}${r.rotuloId}`)))
    .map(r => {
      const ref = r.typographyRef ?? r.rotuloId;
      const enPlano = plan.planos.some(p => rotulosDelPlano(p).includes(r.rotuloId));
      return {
        rotuloId: r.rotuloId,
        planosPosibles: plan.planos.map(p => {
          const ocupado = ocupantes(p.contrato.shotId);
          return {
            planoId: p.contrato.shotId, tramoId: p.tramoId, ...(conBandas && p.bandaId ? { bandaId: p.bandaId } : {}),
            ...(ocupado.length ? { ocupadoPor: ocupado } : {}),
          };
        }),
        motivo: conflictos.get(r.rotuloId) ?? (!enPlano ? `el plan no sitúa el rótulo ${r.rotuloId} en ningún plano`
          : !tipografias[ref] ? `no hay TypographySpec «${ref}» para el rótulo ${r.rotuloId}`
          : `la tipografía «${ref}» del rótulo ${r.rotuloId} no tiene posición para la banda de su plano`),
      };
    });
  const efectos = Object.fromEntries(comanda.mezcla.efectos.map((e, i) => [`efecto-${i}`, e]));
  const pista = comanda.mezcla.audio;
  // Solo entra una pista con archivo, licencia y uso comercial declarados (motivoDeAudioNoComercial lo comprueba antes).
  const audioUnico = pista && !motivoDeAudioNoComercial(pista) ? {
    [pista.pistaId]: {
      trackId: pista.pistaId, ruta: pista.ruta!, tipo: 'musica' as const, procedencia: `comanda ${comanda.entrada.reelId}`,
      autor: comanda.entrada.local, licencia: pista.licencia!, usoComercial: pista.usoComercial!, inicioFrame: 0, gananciaDb: pista.gananciaDb ?? 0,
    },
  } : {};
  // Sonido por tramos del encargo (SOCI-58): cada tramo es una entrada de la mezcla con su inicio, su fin y su ganancia.
  const audio = comanda.entrada.encargo?.sonido.length ? Object.fromEntries(pistasDelEncargo(comanda).map(({ tramo, indice, pista: p }) => [
    `${tramo.pistaId}-t${indice}`, {
      trackId: `${tramo.pistaId}-t${indice}`, ruta: p.ruta!, tipo: 'ambiente' as const, procedencia: `comanda ${comanda.entrada.reelId}`,
      autor: comanda.entrada.local, licencia: p.licencia!, usoComercial: p.usoComercial!,
      inicioFrame: framesDe(tramo.desdeS), finFrame: framesDe(tramo.hastaS), gananciaDb: tramo.gananciaDb ?? ('gananciaDb' in p ? (p.gananciaDb as number | undefined) : undefined) ?? 0,
    },
  ])) : audioUnico;
  return {
    sinAnclar,
    paquete: PaqueteDeMontaje.parse({
      manifest: {
        timelineId: `${comanda.entrada.reelId}-v${o.version}`,
        format: { width: 1080, height: 1920, fps: FPS_REEL, durationFrames: Math.max(1, ...segments.map(s => s.timelineOutFrame)) },
        segments, audioTracks: Object.keys(audio), graphics: Object.keys(efectos), renderProfile: 'reel-1080x1920-h264',
      },
      activos: Object.fromEntries(o.activos.map(a => [a.activoId, { ruta: a.ruta, sha256: a.sha256, origen: a.origen }])),
      bandas, tipografias, mascaras: {}, efectos, audio, sonoridad: { integradoLufs: -15, picoMaxDbtp: -1.5 },
    }),
  };
}

// --- Plan tras un cambio de plato ---

/**
 * Plan fusionado por plato tras un cambio: los planos de los platos no cambiados se conservan idénticos al plan
 * anterior (contrato, prompts, referencias) y del plan nuevo solo se toman los de `platos`. Devuelve `undefined` si algún
 * plano no se puede atribuir a un plato (entonces se regenera con el plan nuevo entero).
 */
export function fusionarPlanPorPlato(
  anterior: PlanDeDireccionReel, nuevo: PlanDeDireccionReel, comanda: ComandaDeEntrada, platos: ReadonlySet<string>,
): PlanDeDireccionReel | undefined {
  let platoDe: (p: PlanoDelPlan) => string;
  try {
    platoDe = p => platoDelPlano(comanda, p).platoId;
    [...anterior.planos, ...nuevo.planos].forEach(platoDe);
  } catch {
    return undefined;
  }
  const nuevosDe = (platoId: string) => nuevo.planos.filter(p => platoDe(p) === platoId);
  const puestos = new Set<string>();
  const planos = anterior.planos.flatMap(p => {
    const platoId = platoDe(p);
    if (!platos.has(platoId)) return [p];
    if (puestos.has(platoId)) return [];
    puestos.add(platoId);
    return nuevosDe(platoId);
  });
  for (const platoId of platos) if (!puestos.has(platoId)) planos.push(...nuevosDe(platoId));
  const ids = new Set(planos.map(p => p.contrato.shotId));
  const riesgo = ids.has(anterior.riesgo.shotId) ? anterior.riesgo : ids.has(nuevo.riesgo.shotId) ? nuevo.riesgo : undefined;
  if (!riesgo) return undefined;
  return { ...anterior, conceptoId: nuevo.conceptoId, planos, riesgo };
}
