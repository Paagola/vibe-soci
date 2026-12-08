import { z } from 'zod';
import { ViaDeConfirmacion } from '../brief.js';
import { CambioDePlato, InsumosDeHuellas, ParadaDeComanda, PasoDeComanda } from './comanda.js';
import { EnteroNoNegativo, EnteroPositivo, Id, Sha256, Texto } from './contratos/comun.js';
import { CriterioDeEntrega } from './entrega.js';
import { LecturaDeReferencia } from './lecturaDeReferencia.js';

// Estado de producción de la comanda del reel (Fase 9): lo que las etapas devolvieron y el Productor necesita para
// reanudar sin repetir gasto (análisis, lote, plan, insumos de las huellas, bloqueo y montaje vigente). Los resultados
// de los agentes se guardan como JSON: sus contratos los validan las propias etapas al producirlos.

const Iso = z.iso.datetime();
const Importe = z.number().nonnegative();
const Archivo = z.strictObject({ ruta: Texto, sha256: Sha256 });

/** Gasto estimado que enseña la parada 1: Nano por fotograma, Magi (control + tanda) y modelos, por proveedor. */
export const EstimacionDeGasto = z.strictObject({
  fotogramas: EnteroNoNegativo,
  nanoPorFotogramaUsd: Importe,
  geminiImagenesUsd: Importe,
  segundosTanda: Importe,
  higgsfieldControlUsd: Importe,
  higgsfieldTandaUsd: Importe,
  modelosUsd: Importe,
  geminiUsd: Importe,
  higgsfieldUsd: Importe,
  totalUsd: Importe,
  tarifas: z.strictObject({ modeloNano: Texto, magiUsdPorSegundo: Importe }),
  /** Solo con encargo por planos (SOCI-58): segundos y USD de cada plano en vídeo, el modelo y la nota de cómo se estimó. */
  planos: z.array(z.strictObject({ planoId: Id, segundos: Importe, usd: Importe })).optional(),
  modelo: z.enum(['magi-2', 'happy-wan']).optional(),
  nota: Texto.optional(),
  /** SOCI-60 · `maximo`: cota superior fija que sale de la referencia (la web la etiqueta «Hasta X USD»); `estimado`: sale de los planos del encargo. */
  tipo: z.enum(['maximo', 'estimado']).optional(),
});
export type EstimacionDeGasto = z.infer<typeof EstimacionDeGasto>;

/** SOCI-60 · Motivo estructurado de un bloqueo del control de entrega previo a la parada 4: el criterio que falla (o no se pudo medir) y su texto. */
export const BloqueoDelControl = z.strictObject({
  /** Criterio principal: el primero que falla (FAIL) o, si ninguno falla, el primero sin medir (UNVERIFIED). */
  motivo: CriterioDeEntrega,
  /** Texto de ese criterio (el mismo que aparece en `motivo` del bloqueo). */
  detalle: Texto,
  /** Todos los criterios que no pasan, en el orden del texto del bloqueo. */
  criterios: z.array(z.strictObject({
    criterio: CriterioDeEntrega, estado: z.enum(['FAIL', 'UNVERIFIED']),
    medido: z.union([z.number(), z.string(), z.boolean()]).nullable(), esperado: Texto, detalle: Texto,
  })).min(1),
});
export type BloqueoDelControl = z.infer<typeof BloqueoDelControl>;

export const BloqueoDeComanda = z.strictObject({
  motivo: Texto,
  /** SOCI-60 · Solo si lo causa el control de entrega previo a aprobar el máster; el texto de `motivo` se mantiene. */
  control: BloqueoDelControl.optional(),
  /** Petición de la cola que hay que resolver para seguir (si la hay). */
  peticionId: Id.optional(),
  /** Parada rechazada que lo causa (si lo causa un rechazo). */
  parada: ParadaDeComanda.optional(),
  /** Paso al que vuelve la comanda al resolverse (si estaba en `bloqueado`). */
  reanudarEn: PasoDeComanda.optional(),
  /** El próximo avance vuelve a comprobar el bloqueo antes de continuar. */
  reintentable: z.literal(true).optional(),
  /** Reservas de gasto abiertas que causan el bloqueo: hasta resolverlas (`resolver_reserva`), no se reanuda. */
  reservaIds: z.array(z.string()).optional(),
  /** SOCI-64 · Solo en la vista: lo que continuar volverá a pedir al resolver estas reservas (tope estimado, USD). No se guarda ni entra en huellas. */
  repetirUsd: Importe.optional(),
  /** Rótulos de la mezcla que el máster no pudo anclar y los planos donde se pueden situar (`cambiar_mezcla` con `planoId`) o se retiran (`quitar_rotulo`). */
  rotulosSinAnclar: z.array(z.strictObject({
    rotuloId: Id, motivo: Texto,
    planosPosibles: z.array(z.strictObject({
      planoId: Id, tramoId: Id, bandaId: Id.optional(),
      /** Rótulos que ya llevan ese plano en el máster (la web los marca). */
      ocupadoPor: z.array(Id).optional(),
    })),
  })).optional(),
  fecha: Iso,
});
export type BloqueoDeComanda = z.infer<typeof BloqueoDeComanda>;

export const ProduccionDeReel = z.strictObject({
  /** Huella de la comanda con la que se creó el expediente: crearla otra vez con la misma la reanuda. */
  huellaEntrada: Sha256.optional(),
  analisis: z.strictObject({ huella: Sha256, resultado: z.json() }).optional(),
  lecturaReferencia: z.strictObject({
    lectura: LecturaDeReferencia, huella: Sha256,
    confirmacion: z.strictObject({ huella: Sha256, persona: Texto, via: ViaDeConfirmacion, fecha: Iso }).optional(),
  }).optional(),
  /** Lote de conceptos: se conserva aunque cambie un plato (la elección de concepto sigue valiendo). */
  lote: z.strictObject({ huella: Sha256, lote: z.json() }).optional(),
  /** Motivos de los rechazos del lote: el siguiente lote los recibe. */
  motivosDeRechazo: z.array(Texto).default([]),
  gastoEstimado: EstimacionDeGasto.optional(),
  /** Plan de dirección vigente y la aprobación del concepto de la que sale. */
  plan: z.strictObject({ huella: Sha256, conceptoId: Id, aprobacionConcepto: Sha256, plan: z.json() }).optional(),
  /**
   * Plan anterior a un cambio de plato: al volver a planificar el mismo concepto, los planos de los platos no cambiados
   * se conservan idénticos y solo se toman del plan nuevo los de `platos`.
   */
  replan: z.strictObject({
    anterior: z.json(), conceptoId: Id, platos: z.array(Id).min(1),
    /** Lote del que salió el plan anterior: solo se fusiona con un plan del mismo lote y el mismo concepto. */
    huellaDelLote: Sha256.optional(),
  }).optional(),
  insumos: InsumosDeHuellas.prefault({}),
  bloqueo: BloqueoDeComanda.optional(),
  /** Cambios de plato que esperan a que termine un Magi en curso (no se descarta un envío cobrado). */
  cambiosPendientes: z.array(z.strictObject({
    platoId: Id, cambios: CambioDePlato, persona: Texto, via: ViaDeConfirmacion, fecha: Iso,
  })).default([]),
  /** Conciliación indicada por la persona para la solicitud de conciliación de la generación. */
  conciliacion: z.strictObject({ peticionId: Id, resolucion: z.json(), persona: Texto }).optional(),
  /** Montaje vigente: paquete y versión del máster que se critica. */
  montaje: z.strictObject({ version: EnteroPositivo, paquete: Archivo }).optional(),
  /** Petición `gasto` de Argon que paró la crítica y el máster para el que se pidió: solo esa autoriza a Argon. */
  argonPendiente: z.strictObject({ peticionId: Id, version: EnteroPositivo }).optional(),
  /** Peticiones `gasto` de Argon ya consumidas por una crítica: cada autorización vale una sola vez. */
  peticionesUsadas: z.array(Id).default([]),
  /** Gasto en modelos registrado en la bitácora (router), para la vista sin abrir sesión. */
  gastoModelosUsd: Importe.default(0),
});
export type ProduccionDeReel = z.infer<typeof ProduccionDeReel>;
