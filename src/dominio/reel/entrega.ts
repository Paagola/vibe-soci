import { z } from 'zod';
import { ViaDeConfirmacion } from '../brief.js';
import { EnteroNoNegativo, EnteroPositivo, Id, ReelId, Sha256, Texto } from './contratos/comun.js';
import { gastoDeGeneracion, gastoMagiUsd, type GeneracionDeReel } from './generacion.js';
import { Fallo } from './validadorTecnico.js';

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
    valido: z.literal(true), fallos: z.array(Fallo).max(0), sonda: Sonda,
    sonoridad: z.strictObject({ integradoLufs: z.number(), picoDbtp: z.number() }),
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
