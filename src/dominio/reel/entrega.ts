import { z } from 'zod';
import { ViaDeConfirmacion } from '../brief.js';
import { EnteroNoNegativo, EnteroPositivo, Id, ReelId, Sha256, Texto } from './contratos/comun.js';
import { gastoDeGeneracion, gastoMagiUsd, type GeneracionDeReel } from './generacion.js';

/**
 * Fase 9 · Paquete de entrega del reel y registro de gasto separado por proveedor. Contratos estables: la CLI
 * (`npm run reel`) y la web (`GET /api/reels/:id/entrega`) leen `entrega.json` con `PaqueteDeEntrega`.
 */

const Importe = z.number().nonnegative();
const Iso = z.iso.datetime();
const redondear = (n: number) => Number(n.toFixed(4));

/** Una llamada a un modelo de Gemini anotada por el router en la bitácora del expediente (`llamada_modelo`). */
export const LlamadaDeModeloRegistrada = z.strictObject({ agente: Texto, taskId: Texto.optional(), modelo: Texto, usd: Importe });
export type LlamadaDeModeloRegistrada = z.infer<typeof LlamadaDeModeloRegistrada>;

/**
 * Gasto del reel por proveedor. Gemini: fotogramas Nano Banana Pro (`RegistroFotograma.costeUsd`) y llamadas a modelos
 * de los agentes (bitácora). Higgsfield: cada envío Magi 2 (`RegistroMagi.gasto`; neto = debitado o, si no, estimado,
 * menos reembolsado; lo solo cotizado no cuenta). Lo descartado en reinicios selectivos se informa marcado.
 */
export const RegistroDeGastoReel = z.strictObject({
  gemini: z.strictObject({
    imagenes: z.array(z.strictObject({ planoId: Id, modelo: Texto, usd: Importe, descartado: z.boolean() })),
    modelos: z.array(LlamadaDeModeloRegistrada),
    totalUsd: Importe,
  }),
  higgsfield: z.strictObject({
    magi: z.array(z.strictObject({
      clave: Sha256, planoId: Id, clase: z.enum(['control', 'tanda']), estado: Texto,
      estimadoUsd: Importe, debitadoUsd: Importe.optional(), reembolsadoUsd: Importe.optional(), netoUsd: z.number(), descartado: z.boolean(),
    })),
    totalUsd: Importe,
  }),
  totalUsd: Importe,
});
export type RegistroDeGastoReel = z.infer<typeof RegistroDeGastoReel>;

type Generacion = Pick<GeneracionDeReel, 'fotogramas' | 'videos' | 'descartados'>;

/** Registro de gasto desde la generación del expediente (vigente y descartada) y las llamadas a modelos de la bitácora. */
export function registroDeGastoReel(generacion: Generacion | undefined, llamadas: readonly LlamadaDeModeloRegistrada[]): RegistroDeGastoReel {
  const gen: Generacion = generacion ?? { fotogramas: [], videos: [] };
  const fotogramas = [
    ...gen.fotogramas.map(f => ({ f, descartado: false })), ...(gen.descartados?.fotogramas ?? []).map(f => ({ f, descartado: true })),
  ];
  const videos = [
    ...gen.videos.map(v => ({ v, descartado: false })), ...(gen.descartados?.videos ?? []).map(v => ({ v, descartado: true })),
  ].filter(({ v }) => v.estado !== 'cotizado');
  const modelos = llamadas.map(l => LlamadaDeModeloRegistrada.parse(l));
  const totales = gastoDeGeneracion(gen);
  const modelosUsd = redondear(modelos.reduce((s, l) => s + l.usd, 0));
  const geminiUsd = redondear(totales.geminiUsd + modelosUsd);
  return RegistroDeGastoReel.parse({
    gemini: {
      imagenes: fotogramas.map(({ f, descartado }) => ({ planoId: f.planoId, modelo: f.modelo, usd: f.costeUsd, descartado })),
      modelos, totalUsd: geminiUsd,
    },
    higgsfield: {
      magi: videos.map(({ v, descartado }) => ({
        clave: v.clave, planoId: v.planoId, clase: v.clase, estado: v.estado, estimadoUsd: v.gasto.estimadoUsd,
        ...(v.gasto.debitadoUsd !== undefined ? { debitadoUsd: v.gasto.debitadoUsd } : {}),
        ...(v.gasto.reembolsadoUsd !== undefined ? { reembolsadoUsd: v.gasto.reembolsadoUsd } : {}),
        netoUsd: redondear(gastoMagiUsd([v])), descartado,
      })),
      totalUsd: totales.higgsfieldUsd,
    },
    totalUsd: redondear(geminiUsd + totales.higgsfieldUsd),
  });
}

export const TipoDeArchivoDeEntrega = z.enum([
  'master', 'portada', 'editable', 'fotograma', 'bruto', 'rotulo', 'timeline', 'prompts', 'efectos', 'criticos', 'gasto',
]);

/** De dónde sale cada archivo: copia verificada de un original, derivado con una herramienta, o escrito desde el expediente. */
export const ProcedenciaDeArchivo = z.discriminatedUnion('modo', [
  z.strictObject({
    modo: z.literal('copia'), origen: Texto, sha256Origen: Sha256,
    activoId: Id.optional(), platoId: Id.optional(), planoId: Id.optional(),
  }),
  z.strictObject({ modo: z.literal('derivado'), de: Texto, herramienta: Texto, detalle: Texto }),
  z.strictObject({ modo: z.literal('expediente'), campos: z.array(Texto).min(1) }),
]);

export const ArchivoDeEntrega = z.strictObject({
  /** Relativa a la carpeta de la versión (`datos/reels/<reelId>/entrega/v<N>/`). */
  ruta: Texto,
  sha256: Sha256,
  bytes: EnteroNoNegativo,
  tipo: TipoDeArchivoDeEntrega,
  procedencia: ProcedenciaDeArchivo,
});
export type ArchivoDeEntrega = z.infer<typeof ArchivoDeEntrega>;

const Sonda = z.strictObject({
  ancho: EnteroPositivo, alto: EnteroPositivo, fps: z.number().positive(), fotogramas: EnteroPositivo,
  duracionSegundos: z.number().positive(), codecVideo: Texto, codecAudio: Texto.nullable(),
});
type Sonda = z.infer<typeof Sonda>;

/** Lo que el QC de entrega mide del contenedor además de la sonda: formato de píxel, audio, faststart, fps real y tamaño. */
export const InspeccionDelMaster = z.strictObject({
  pixFmt: Texto.nullable(),
  frecuenciaAudioHz: z.number().positive().nullable(),
  /** El átomo `moov` va antes que `mdat`; null si no se encontró ninguno de los dos. */
  faststart: z.boolean().nullable(),
  /** `r_frame_rate`: con la media (`avg_frame_rate`), 25 fps constantes. */
  fpsReal: z.number().positive().nullable(),
  bytes: EnteroNoNegativo,
});
export type InspeccionDelMaster = z.infer<typeof InspeccionDelMaster>;

// --- QC de entrega (skill `productor/qc-de-entrega`) ---

export const CriterioDeEntrega = z.enum([
  'dimensiones', 'fps', 'codec_video', 'pix_fmt', 'codec_audio', 'frecuencia_audio', 'faststart', 'duracion', 'duracion_plan',
  'lufs', 'dbtp', 'tamano',
]);
export type CriterioDeEntrega = z.infer<typeof CriterioDeEntrega>;
/** Regla 1-2 de la skill: cada criterio pasa o es FAIL; lo que no se pudo medir es UNVERIFIED (nunca «pasa»). */
export const EstadoDeCriterio = z.enum(['pasa', 'FAIL', 'UNVERIFIED']);
export const ResultadoDeCriterio = z.strictObject({
  criterio: CriterioDeEntrega,
  estado: EstadoDeCriterio,
  medido: z.union([z.number(), z.string(), z.boolean()]).nullable(),
  esperado: Texto,
  detalle: Texto.optional(),
});
export type ResultadoDeCriterio = z.infer<typeof ResultadoDeCriterio>;

/** Perfil de entrega del reel (skill qc-de-entrega). */
export const PERFIL_DE_ENTREGA = {
  ancho: 1080, alto: 1920, fps: 25, toleranciaFps: 0.01, codecVideo: 'h264', pixFmt: 'yuv420p', codecAudio: 'aac', frecuenciaAudioHz: 48_000,
  duracionMinS: 12, duracionMaxS: 15, toleranciaPlanS: 1, lufsMin: -16, lufsMax: -14, picoMaxDbtp: -1, bytesMax: 4 * 1024 ** 3,
} as const;

export interface MedidasDeEntrega {
  sonda?: Sonda;
  sonoridad?: { integradoLufs: number | null; picoDbtp: number | null };
  inspeccion?: InspeccionDelMaster;
  /** Duración del plan de montaje (TimelineManifest): el máster debe quedar a ±1 s. */
  duracionPlanS: number;
  /** Por qué no se pudo medir cada grupo (sus criterios son UNVERIFIED). */
  errores?: { sonda?: string; sonoridad?: string; inspeccion?: string };
}

/** Evalúa cada criterio del perfil de entrega con lo medido. Pura: la medición la hace el puerto. */
export function evaluarQcDeEntrega(m: MedidasDeEntrega): ResultadoDeCriterio[] {
  const P = PERFIL_DE_ENTREGA;
  const sinMedir = (criterio: CriterioDeEntrega, esperado: string, error?: string): ResultadoDeCriterio =>
    ({ criterio, estado: 'UNVERIFIED', medido: null, esperado, detalle: `no se pudo medir: ${error ?? 'sin medida'}` });
  const criterio = (criterio: CriterioDeEntrega, esperado: string, medido: ResultadoDeCriterio['medido'], pasa: boolean, detalle?: string): ResultadoDeCriterio =>
    ({ criterio, estado: pasa ? 'pasa' : 'FAIL', medido, esperado, ...(detalle && !pasa ? { detalle } : {}) });
  const cercano = (a: number, b: number, t: number) => Math.abs(a - b) <= t;
  const { sonda, sonoridad, inspeccion, errores = {} } = m;
  const r: ResultadoDeCriterio[] = [];
  const esperado = {
    dimensiones: `${P.ancho}x${P.alto}`, fps: `${P.fps} fps constantes (media y real)`, codec_video: 'h264', pix_fmt: P.pixFmt, codec_audio: 'aac',
    frecuencia_audio: `${P.frecuenciaAudioHz} Hz`, faststart: 'moov antes que mdat', duracion: `${P.duracionMinS}–${P.duracionMaxS} s`,
    duracion_plan: `${m.duracionPlanS.toFixed(2)} ± ${P.toleranciaPlanS} s`, lufs: `${P.lufsMin}…${P.lufsMax} LUFS`, dbtp: `≤ ${P.picoMaxDbtp} dBTP`,
    tamano: '≤ 4 GB',
  } satisfies Record<CriterioDeEntrega, string>;
  if (sonda) {
    r.push(criterio('dimensiones', esperado.dimensiones, `${sonda.ancho}x${sonda.alto}`, sonda.ancho === P.ancho && sonda.alto === P.alto));
  } else r.push(sinMedir('dimensiones', esperado.dimensiones, errores.sonda));
  if (sonda && inspeccion?.fpsReal != null) {
    r.push(criterio('fps', esperado.fps, sonda.fps, cercano(sonda.fps, P.fps, P.toleranciaFps) && cercano(inspeccion.fpsReal, sonda.fps, P.toleranciaFps),
      `media ${sonda.fps} fps y real ${inspeccion.fpsReal} fps`));
  } else r.push(sinMedir('fps', esperado.fps, errores.sonda ?? errores.inspeccion ?? 'sin fps real'));
  if (sonda) r.push(criterio('codec_video', esperado.codec_video, sonda.codecVideo, sonda.codecVideo.toLowerCase() === P.codecVideo));
  else r.push(sinMedir('codec_video', esperado.codec_video, errores.sonda));
  if (inspeccion) r.push(criterio('pix_fmt', esperado.pix_fmt, inspeccion.pixFmt, inspeccion.pixFmt === P.pixFmt));
  else r.push(sinMedir('pix_fmt', esperado.pix_fmt, errores.inspeccion));
  if (sonda) r.push(criterio('codec_audio', esperado.codec_audio, sonda.codecAudio, sonda.codecAudio?.toLowerCase() === P.codecAudio, 'sin pista AAC'));
  else r.push(sinMedir('codec_audio', esperado.codec_audio, errores.sonda));
  if (inspeccion) r.push(criterio('frecuencia_audio', esperado.frecuencia_audio, inspeccion.frecuenciaAudioHz, inspeccion.frecuenciaAudioHz === P.frecuenciaAudioHz));
  else r.push(sinMedir('frecuencia_audio', esperado.frecuencia_audio, errores.inspeccion));
  if (inspeccion && inspeccion.faststart !== null) r.push(criterio('faststart', esperado.faststart, inspeccion.faststart, inspeccion.faststart));
  else r.push(sinMedir('faststart', esperado.faststart, errores.inspeccion ?? 'no se encontraron los átomos moov y mdat'));
  if (sonda) {
    const d = Number(sonda.duracionSegundos.toFixed(3));
    r.push(criterio('duracion', esperado.duracion, d, d >= P.duracionMinS && d <= P.duracionMaxS));
    r.push(criterio('duracion_plan', esperado.duracion_plan, d, cercano(d, m.duracionPlanS, P.toleranciaPlanS)));
  } else r.push(sinMedir('duracion', esperado.duracion, errores.sonda), sinMedir('duracion_plan', esperado.duracion_plan, errores.sonda));
  if (sonoridad) {
    const { integradoLufs: i, picoDbtp: tp } = sonoridad;
    // §12.1: audio mudo (loudnorm da -inf) es FAIL, no una medida pendiente.
    r.push(criterio('lufs', esperado.lufs, i, i !== null && i >= P.lufsMin && i <= P.lufsMax, i === null ? 'audio mudo o sin medida de LUFS integrados' : undefined));
    r.push(criterio('dbtp', esperado.dbtp, tp, tp !== null && tp <= P.picoMaxDbtp, tp === null ? 'sin pico real medido (dBTP)' : undefined));
  } else r.push(sinMedir('lufs', esperado.lufs, errores.sonoridad), sinMedir('dbtp', esperado.dbtp, errores.sonoridad));
  if (inspeccion) r.push(criterio('tamano', esperado.tamano, inspeccion.bytes, inspeccion.bytes <= P.bytesMax));
  else r.push(sinMedir('tamano', esperado.tamano, errores.inspeccion));
  return r;
}

/** Manifiesto `entrega.json`: cada archivo con su ruta, SHA-256 y procedencia, enlazado al expediente. */
export const PaqueteDeEntrega = z.strictObject({
  reelId: ReelId,
  version: EnteroPositivo,
  fecha: Iso,
  expediente: z.strictObject({
    revisionHash: Sha256,
    versionMaster: EnteroPositivo,
    master: z.strictObject({ ruta: Texto, sha256: Sha256 }),
    paqueteMontaje: z.strictObject({ ruta: Texto, sha256: Sha256 }),
    informeCriticos: z.strictObject({ ruta: Texto, sha256: Sha256 }),
    /** Aprobación vigente de la parada 4 con la que se entrega. */
    aprobacionMaster: z.strictObject({ persona: Texto, via: ViaDeConfirmacion, fecha: Iso, huella: Sha256 }),
  }),
  /** Validador técnico del máster medido al entregar (1080×1920, 25 fps, H.264/AAC, −16…−14 LUFS, ≤ −1 dBTP). */
  validacion: z.strictObject({
    valido: z.literal(true),
    /** Cada criterio del perfil de entrega, medido; para entregar, todos pasan. */
    criterios: z.array(ResultadoDeCriterio.extend({ estado: z.literal('pasa') })).length(CriterioDeEntrega.options.length),
    sonda: Sonda,
    sonoridad: z.strictObject({ integradoLufs: z.number(), picoDbtp: z.number() }),
    inspeccion: InspeccionDelMaster,
  }),
  editable: z.discriminatedUnion('estado', [
    z.strictObject({ estado: z.literal('editable'), motor: z.literal('tesseract'), ruta: Texto }),
    z.strictObject({ estado: z.literal('sin_editable'), motivo: Texto }),
  ]),
  gasto: z.strictObject({ geminiUsd: Importe, higgsfieldUsd: Importe, totalUsd: Importe }),
  archivos: z.array(ArchivoDeEntrega).min(1),
  /** Activos aprobados en el tablero que no entran: los descartó un reinicio de la generación (no son de esta versión). */
  excluidos: z.array(z.strictObject({ activoId: Id, motivo: Texto })),
}).superRefine(({ archivos }, ctx) => {
  const rutas = new Set<string>();
  for (const [i, a] of archivos.entries()) {
    if (rutas.has(a.ruta)) ctx.addIssue({ code: 'custom', path: ['archivos', i, 'ruta'], message: 'Cada archivo del paquete tiene una ruta única.' });
    rutas.add(a.ruta);
  }
  for (const tipo of ['master', 'portada', 'timeline', 'prompts', 'efectos', 'criticos', 'gasto'] as const) {
    if (!archivos.some(a => a.tipo === tipo)) ctx.addIssue({ code: 'custom', path: ['archivos'], message: `Falta el archivo de tipo ${tipo}.` });
  }
});
export type PaqueteDeEntrega = z.infer<typeof PaqueteDeEntrega>;
