import { z } from 'zod';
import { Sha256, Texto } from '../dominio/reel/contratos/comun.js';
import { LIMITES_DE_VIDEO, MODELOS_DE_VIDEO, RESOLUCIONES_DE_VIDEO, type ModeloDeVideo, type ResolucionDeVideo } from '../dominio/reel/modelosDeVideo.js';

export const MODOS_MAGI = ['image-to-video', 'reference-to-video'] as const;
export { LIMITES_DE_VIDEO, MODELOS_DE_VIDEO, RESOLUCIONES_DE_VIDEO, type ModeloDeVideo, type ResolucionDeVideo } from '../dominio/reel/modelosDeVideo.js';

/** Lo que un generador declara para que el Productor construya sus peticiones (si falta, Magi 2 a 1080p). */
export interface PerfilDeVideo {
  modelo: Exclude<ModeloDeVideo, 'magi-2'>;
  resolucion: ResolucionDeVideo;
  /** Duración del clip de control cuando difiere de la de Magi (4 s). */
  duracionControlS?: number;
}
/** image-to-video: fotograma inicial y, opcionalmente, final. reference-to-video: hasta 10 referencias ordenadas. */
const MAX_FOTOGRAMAS = { 'image-to-video': 2, 'reference-to-video': 10 } as const;

const FotogramaAprobado = z.strictObject({ ruta: Texto, sha256: Sha256, etiqueta: Texto });

/** Contrato que el Productor valida antes de cotizar o enviar una generación Magi 2. */
export const PeticionVideo = z.strictObject({
  /** Sin él es Magi 2 (así no cambian las claves de idempotencia de los expedientes anteriores). */
  modelo: z.enum(MODELOS_DE_VIDEO).optional(),
  modo: z.enum(MODOS_MAGI),
  aspecto: z.enum(['9:16', '16:9']),
  resolucion: z.enum(RESOLUCIONES_DE_VIDEO),
  duracion: z.int().min(2).max(45),
  /** Decisión explícita: no hay valor por defecto. */
  audio: z.boolean(),
  prompt: Texto.max(15_000),
  fotogramas: z.array(FotogramaAprobado).min(1),
  /** Importe que la persona aprobó; el adaptador no envía si la cotización remota lo supera. */
  estimadoMaximoUsd: z.number().nonnegative().optional(),
}).superRefine((peticion, ctx) => {
  const limites = LIMITES_DE_VIDEO[peticion.modelo ?? 'magi-2'];
  if (!(limites.resoluciones as readonly string[]).includes(peticion.resolucion)) {
    ctx.addIssue({ code: 'custom', path: ['resolucion'], message: `${peticion.modelo ?? 'magi-2'} admite ${limites.resoluciones.join(', ')}.` });
  }
  if (peticion.duracion < limites.minS || peticion.duracion > limites.maxS) {
    ctx.addIssue({ code: 'custom', path: ['duracion'], message: `${peticion.modelo ?? 'magi-2'} admite de ${limites.minS} a ${limites.maxS} s.` });
  }
  if (peticion.modelo === 'happy-wan' && peticion.modo !== 'reference-to-video') {
    ctx.addIssue({ code: 'custom', path: ['modo'], message: 'Happy Wan solo se usa en reference-to-video: no hay fotograma inicial.' });
  }
  const maximo = MAX_FOTOGRAMAS[peticion.modo];
  if (peticion.fotogramas.length > maximo) {
    ctx.addIssue({ code: 'custom', path: ['fotogramas'], message: `${peticion.modo} admite como máximo ${maximo} fotogramas.` });
  }
});
export type PeticionVideo = z.infer<typeof PeticionVideo>;

/** Lo que se guarda en el expediente nada más enviar, antes de consultar. */
export interface TrabajoVideo {
  requestId: string;
  urlEstado: string;
}

export type EstadoVideo =
  | { estado: 'pendiente' }
  | { estado: 'completado'; urlVideo: string; debitadoUsd?: number }
  | { estado: 'fallido'; motivo: string; debitadoUsd?: number; reembolsadoUsd?: number };

/**
 * El proveedor rechazó el envío de forma definitiva (validación, saldo, cotización por encima de lo aprobado):
 * no existe trabajo remoto ni cargo. Cualquier otro error de `enviar` deja el resultado en duda.
 */
export class EnvioRechazado extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvioRechazado';
  }
}

/** Vídeo Magi 2 por HTTP. El adaptador no reintenta envíos: la cola, la idempotencia y la conciliación son del Productor. */
export interface GeneradorVideo {
  /** Cuenta del proveedor: la cola admite una generación activa por cuenta. */
  readonly cuentaId: string;
  /** Si el generador no es Magi 2, cómo construir sus peticiones (modelo, resolución y control). */
  readonly perfil?: PerfilDeVideo;
  estimar(peticion: PeticionVideo): Promise<number>;
  /** Un único intento con la clave de idempotencia del Productor. */
  enviar(peticion: PeticionVideo, clave: string): Promise<TrabajoVideo>;
  /** Solo si el proveedor permite localizar un trabajo por su clave sin crear otro. */
  recuperar?(clave: string): Promise<TrabajoVideo | undefined>;
  consultar(trabajo: TrabajoVideo): Promise<EstadoVideo>;
  descargar(urlVideo: string): Promise<Buffer>;
}
