import { z } from 'zod';
import { ViaDeConfirmacion } from '../brief.js';
import { RevisionAutomatica } from '../comprobacionSalida.js';
import { PeticionAlProductor } from './contratos/agentes.js';
import { Id, Sha256, Texto } from './contratos/comun.js';
import { MODELOS_DE_VIDEO, RESOLUCIONES_DE_VIDEO } from './modelosDeVideo.js';
import { MAX_TOMAS_MULTITOMA } from './multitoma.js';

const Importe = z.number().nonnegative();
/** Paradas humanas de la Fase 6: fotogramas generados, control de 4 s del plano de mayor riesgo y gasto de la tanda. */
export const ParadaGeneracion = z.enum(['fotogramas', 'control', 'tanda']);
export type ParadaGeneracion = z.infer<typeof ParadaGeneracion>;

const Evidencia = z.object({ ruta: Texto, sha256: Sha256 });
const TrabajoRemoto = z.object({ requestId: Texto, urlEstado: z.url() });

/** Qué hay que conciliar cuando una respuesta se perdió y no hay evidencia suficiente para decidir sin cobrar dos veces. */
const ObjetoConciliacion = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('video'), clave: Sha256 }),
  z.object({ tipo: z.literal('foto'), planoId: Id }),
]);

const SolicitudGeneracion = z.object({
  parada: ParadaGeneracion.or(z.literal('conciliacion')),
  huella: Sha256,
  /** La misma unión tipada de Fase 5: revision_creativa (fotogramas, control), gasto (tanda), aclaracion (conciliación). */
  peticion: PeticionAlProductor,
  objeto: ObjetoConciliacion.optional(),
});
export type SolicitudGeneracion = z.infer<typeof SolicitudGeneracion>;

const RegistroFotograma = z.object({
  planoId: Id,
  original: Evidencia,
  normalizado: Evidencia.extend({ ancho: z.int().positive(), alto: z.int().positive() }),
  modelo: Texto,
  costeUsd: Importe,
  revision: RevisionAutomatica,
  /** Prompt efectivo enviado a Nano Banana Pro (paquete de entrega). Opcional para expedientes anteriores. */
  prompt: Texto.optional(),
  fuentesDocumentales: z.array(Evidencia).min(1).optional(),
  /** Huella de lo que produjo el fotograma (contrato, prompt, referencias, foto real, elementos y banda): decide si se conserva al cambiar el plan. */
  huellaEntrada: Sha256.optional(),
});
export type RegistroFotograma = z.infer<typeof RegistroFotograma>;

const MuestraRevisada = Evidencia.extend({ t: z.number().nonnegative().optional(), revision: RevisionAutomatica });
const RevisionBruto = z.object({
  direccion: z.object({ aprobada: z.boolean(), motivo: Texto }),
  muestras: z.object({ inicio: MuestraRevisada, contacto: MuestraRevisada, salida: MuestraRevisada }).optional(),
});
const RecorteMagi = z.object({
  planoId: Id, desde: z.int().nonnegative(), hasta: z.int().positive(),
  revision: RevisionAutomatica.optional(),
}).refine(r => r.hasta > r.desde);

export const RegistroMagi = z.object({
  /** Clave de idempotencia: encargo, revisión, activos aprobados y parámetros. */
  clave: Sha256,
  planoId: Id,
  clase: z.enum(['control', 'tanda']),
  cuentaId: Texto,
  modelo: Texto,
  parametros: z.object({
    modelo: z.enum(MODELOS_DE_VIDEO).optional(),
    modo: z.enum(['image-to-video', 'reference-to-video']), aspecto: z.enum(['9:16', '16:9']), resolucion: z.enum(RESOLUCIONES_DE_VIDEO),
    duracion: z.int().min(2).max(45), audio: z.boolean(), prompt: Texto, fotogramas: z.array(Evidencia.extend({ etiqueta: Texto })).min(1),
  }),
  estado: z.enum(['cotizado', 'enviando', 'remoto', 'descargable', 'verificado', 'rechazado', 'fallido']),
  /** Importes por separado: lo cotizado antes de enviar, lo que el proveedor debita y lo que reembolsa. */
  gasto: z.object({ estimadoUsd: Importe, debitadoUsd: Importe.optional(), reembolsadoUsd: Importe.optional() }),
  trabajo: TrabajoRemoto.optional(),
  urlVideo: z.url().optional(),
  bruto: Evidencia.optional(),
  /** Tramos útiles de un único archivo normalizado a 25 fps. */
  recortes: z.array(RecorteMagi).min(2).max(MAX_TOMAS_MULTITOMA).optional(),
  revision: RevisionBruto.optional(),
  motivo: Texto.optional(),
});
export type RegistroMagi = z.infer<typeof RegistroMagi>;

export function magiSinAcceso(v: RegistroMagi): boolean {
  return v.estado === 'fallido' && !v.trabajo && v.gasto.debitadoUsd === 0
    && Boolean(v.motivo?.startsWith('Envío rechazado sin cargo:') && v.motivo.includes('HTTP 403')
      && v.motivo.includes('model_unavailable'));
}

export const GeneracionDeReel = z.object({
  revisionHash: Sha256,
  huellaPlan: Sha256,
  estado: z.enum(['en_proceso', 'completo', 'bloqueado']),
  fotogramas: z.array(RegistroFotograma),
  /** Fotograma enviado a Gemini sin respuesta guardada: puede haber cobrado, no se regenera sin conciliar. */
  fotoEnCurso: Id.optional(),
  videos: z.array(RegistroMagi),
  solicitud: SolicitudGeneracion.optional(),
  /** `via` es obligatoria en las aprobaciones nuevas; opcional solo para leer expedientes anteriores. */
  aprobaciones: z.array(z.object({
    parada: ParadaGeneracion, huella: Sha256, persona: Texto, fecha: z.iso.datetime(), via: ViaDeConfirmacion.optional(),
    /** Parada de tanda: el gasto nuevo que la persona aprobó (con él se compara una tanda posterior). */
    estimadoUsd: Importe.optional(),
  })),
  /**
   * Historial de lo descartado en un reinicio selectivo, con su gasto: lo cobrado sigue contando en el registro de
   * gasto del paquete de entrega. Opcional para expedientes anteriores.
   */
  descartados: z.object({ fotogramas: z.array(RegistroFotograma), videos: z.array(RegistroMagi) }).optional(),
  motivo: Texto.optional(),
});
export type GeneracionDeReel = z.infer<typeof GeneracionDeReel>;

/** Un control que valida el mismo bruto multitoma sirve también para el montaje. No se factura dos veces. */
export function videosDeMontaje(videos: readonly RegistroMagi[]): RegistroMagi[] {
  return videos.filter(v => v.clase === 'tanda' || (v.estado === 'verificado' && v.recortes?.length));
}

/** Gasto de vídeo de un expediente: lo debitado si el proveedor lo informa (si no, lo cotizado), menos lo reembolsado. */
export function gastoMagiUsd(videos: readonly RegistroMagi[]): number {
  return videos.reduce((total, video) => {
    if (video.estado === 'cotizado') return total;
    return total + (video.gasto.debitadoUsd ?? video.gasto.estimadoUsd) - (video.gasto.reembolsadoUsd ?? 0);
  }, 0);
}

/**
 * Gasto total cobrado por la generación, separado por proveedor: fotogramas Nano (Gemini) y vídeos Magi (Higgsfield),
 * vigentes y descartados en reinicios selectivos.
 */
export function gastoDeGeneracion(gen: Pick<GeneracionDeReel, 'fotogramas' | 'videos' | 'descartados'>): { geminiUsd: number; higgsfieldUsd: number } {
  const fotogramas = [...gen.fotogramas, ...(gen.descartados?.fotogramas ?? [])];
  const redondear = (n: number) => Number(n.toFixed(4));
  return {
    geminiUsd: redondear(fotogramas.reduce((total, f) => total + f.costeUsd, 0)),
    higgsfieldUsd: redondear(gastoMagiUsd([...gen.videos, ...(gen.descartados?.videos ?? [])])),
  };
}
