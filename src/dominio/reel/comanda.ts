import { z } from 'zod';
import { ElementoDelInventario, Inventario, ViaDeConfirmacion } from '../brief.js';
import type { QuienEnBitacora, TipoEnBitacora } from '../bitacora.js';
import { cotejarTextos, diferenciaDeInventario, type DiferenciaDeInventario } from '../cotejo.js';
import { huellaDelInventario } from '../inventario.js';
import { CATALOGO_DE_EFECTOS, resolverEfecto, type CatalogoDeEfectos } from './catalogoDeEfectos.js';
import { UsoComercial } from './catalogoDeHerramientas.js';
import { PeticionAlProductor } from './contratos/agentes.js';
import { CajaPx, EnteroNoNegativo, EnteroPositivo, Id, PrivacidadDeReel, ReelId, Sha256, Texto } from './contratos/comun.js';
import { EffectRecipe } from './contratos/montaje.js';
import { EncargoDeReel, incidenciasDelEncargo, PistaDeMezcla, RutaDeSonido } from './encargo.js';
import { DesviacionAceptada } from './criticaComparada.js';
import { huella } from './huella.js';
import { motivoDeVetoCreativo, RevisionCreativa } from './revisionCreativa.js';
import { MENSAJE_HUELLA_OBSOLETA, TableroDeActivos, invalidarPorPlato, type EventoDeTablero } from './tableroDeActivos.js';

// Comanda del reel (Fase 9): paradas humanas, huellas encadenadas por parada e invalidación selectiva.
// Dominio puro: las huellas de archivos y solicitudes las calcula la aplicación y llegan como insumos.

const Iso = z.iso.datetime();

export const ParadaDeComanda = z.enum(['concepto', 'fotogramas', 'control_tanda', 'master']);
export type ParadaDeComanda = z.infer<typeof ParadaDeComanda>;
export const PARADAS_DE_COMANDA = ParadaDeComanda.options;

export const PasoDeComanda = z.enum([
  'analisis', 'direccion', 'parada_concepto', 'generacion', 'parada_fotogramas', 'parada_control_tanda',
  'montaje', 'critica', 'parada_master', 'entrega', 'entregado', 'bloqueado',
]);
export type PasoDeComanda = z.infer<typeof PasoDeComanda>;

// --- Mezcla: lo que cambia sin regenerar (solo entra en la huella del máster) ---

export const RotuloDeMezcla = z.strictObject({
  rotuloId: Id,
  texto: Texto,
  caja: CajaPx.optional(),
  frameIn: EnteroNoNegativo.optional(),
  frameOut: EnteroPositivo.optional(),
  typographyRef: Id.optional(),
  /** Plano (`shotId`) donde se sitúa el rótulo; sin él, solo lo sitúa el plan. */
  planoId: Id.optional(),
});
export const AudioDeMezcla = z.strictObject({
  pistaId: Id,
  ruta: RutaDeSonido.optional(),
  sha256: Sha256.optional(),
  gananciaDb: z.number().min(-60).max(12).optional(),
  /** Licencia de la pista y uso comercial (vocabulario del catálogo): sin `usoComercial: 'si'` y licencia no se monta. */
  licencia: Texto.optional(),
  usoComercial: UsoComercial.optional(),
});
export const Mezcla = z.strictObject({
  rotulos: z.array(RotuloDeMezcla).default([]),
  /** Rótulos del plan que la persona retira (`quitar_rotulo`). Ausente = ninguno: así los expedientes anteriores conservan su huella. */
  rotulosRetirados: z.array(Id).optional(),
  audio: AudioDeMezcla.nullable().default(null),
  /** Varias pistas para el sonido por tramos del encargo (SOCI-58). Opcional y sin valor por defecto: no cambia la huella de lo anterior. */
  pistas: z.array(PistaDeMezcla).optional(),
  efectos: z.array(EffectRecipe).default([]),
}).superRefine(({ rotulos }, ctx) => {
  if (new Set(rotulos.map((r) => r.rotuloId)).size !== rotulos.length) ctx.addIssue({ code: 'custom', path: ['rotulos'], message: 'El rotuloId debe ser único.' });
});
export type Mezcla = z.infer<typeof Mezcla>;

// --- Entrada: la comanda que pide el usuario ---

// Inventario: el esquema `Inventario` de brief.ts, el mismo que consume `EntradaDireccionReel.inventario`;
// sus elementos cumplen `ElementoComparable`, que es lo que recibe la generación y `huellaDelInventario`.
export const Plato = z.strictObject({
  platoId: Id,
  nombre: Texto,
  inventario: Inventario,
  foto: Texto.optional(),
  referencias: z.array(Texto).default([]),
});
export type Plato = z.infer<typeof Plato>;

export const ComandaDeEntrada = z.strictObject({
  reelId: ReelId,
  privacidad: PrivacidadDeReel,
  local: Texto,
  marca: Texto.optional(),
  nota: Texto,
  referencia: z.strictObject({ ruta: Texto, duracionS: z.number().positive() }),
  platos: z.array(Plato).min(1),
  mezcla: Mezcla.prefault({}),
  /** Encargo por planos (SOCI-58): duración final, planos, transiciones, sonido por tramos y tipografía de marca. Opcional. */
  encargo: EncargoDeReel.optional(),
}).superRefine(({ platos, encargo, mezcla }, ctx) => {
  if (new Set(platos.map((p) => p.platoId)).size !== platos.length) ctx.addIssue({ code: 'custom', path: ['platos'], message: 'El platoId debe ser único.' });
  if (encargo) {
    const pistas = [...(mezcla.pistas ?? []).map((p) => p.pistaId), ...(mezcla.audio ? [mezcla.audio.pistaId] : [])];
    for (const { path, message } of incidenciasDelEncargo(encargo, platos.map((p) => p.platoId), pistas)) ctx.addIssue({ code: 'custom', path, message });
  }
});
export type ComandaDeEntrada = z.infer<typeof ComandaDeEntrada>;

// --- Paradas, peticiones y referencias ---

const Decision = { huella: Sha256, persona: Texto, via: ViaDeConfirmacion, fecha: Iso };
const AprobacionDeParada = z.strictObject({ ...Decision, conceptoId: Id.optional() });
export type AprobacionDeParada = z.infer<typeof AprobacionDeParada>;
const RechazoDeParada = z.strictObject({ ...Decision, motivo: Texto });
const EstadoDeParada = z.strictObject({
  huellaMostrada: Sha256.optional(),
  contenido: z.json().optional(),
  aprobacion: AprobacionDeParada.optional(),
  rechazos: z.array(RechazoDeParada).default([]),
});
const Paradas = z.strictObject({
  concepto: EstadoDeParada.prefault({}),
  fotogramas: EstadoDeParada.prefault({}),
  control_tanda: EstadoDeParada.prefault({}),
  master: EstadoDeParada.prefault({}),
});

/** Cola única: `orquestacion.peticionesAlProductor`, `generacion.solicitud` y la petición del bucle de crítica. */
const ResolucionEnCola = z.strictObject({ persona: Texto, via: ViaDeConfirmacion, fecha: Iso, respuesta: Texto.optional() });
const CaducidadEnCola = z.strictObject({ motivo: Texto, fecha: Iso });
export const PeticionEnCola = z.strictObject({
  id: Id,
  origen: z.enum(['orquestacion', 'generacion', 'critica']),
  peticion: PeticionAlProductor,
  estado: z.enum(['pendiente', 'autorizada', 'denegada', 'respondida', 'caducada']).default('pendiente'),
  resolucion: ResolucionEnCola.optional(),
  /** Una petición sin usar deja de valer cuando cambia aquello para lo que se pidió (p. ej. otro máster). */
  caducidad: CaducidadEnCola.optional(),
});

const Obsoleto = z.strictObject({ motivo: Texto, fecha: Iso });
const Referencia = z.strictObject({ ruta: Texto, sha256: Sha256, obsoleto: Obsoleto.optional() });

export const ComandaDeReel = z.strictObject({
  entrada: ComandaDeEntrada,
  paso: PasoDeComanda.default('analisis'),
  paradas: Paradas.prefault({}),
  peticiones: z.array(PeticionEnCola).default([]),
  mezcla: Mezcla,
  tablero: TableroDeActivos.prefault({ activos: [] }),
  versionMaster: EnteroNoNegativo.default(0),
  master: Referencia.optional(),
  desviacionesAceptadas: z.array(DesviacionAceptada).default([]),
  informeCriticos: Referencia.optional(),
  /** Referencia al paquete de entrega (Task 7). */
  entrega: Referencia.optional(),
}).superRefine(({ peticiones }, ctx) => {
  if (new Set(peticiones.map((p) => p.id)).size !== peticiones.length) ctx.addIssue({ code: 'custom', path: ['peticiones'], message: 'El id de petición debe ser única.' });
});
export type ComandaDeReel = z.infer<typeof ComandaDeReel>;

/** Comanda nueva: la mezcla vigente arranca siendo la mezcla inicial de la entrada. */
/** Comanda nueva: la mezcla inicial pasa por el mismo cotejo de rótulos y el mismo catálogo que sus cambios. */
export function crearComanda(entrada: z.input<typeof ComandaDeEntrada>, catalogo: CatalogoDeEfectos = CATALOGO_DE_EFECTOS): ComandaDeReel {
  const e = ComandaDeEntrada.parse(entrada);
  const comanda = ComandaDeReel.parse({ entrada: e, mezcla: e.mezcla });
  for (const r of comanda.mezcla.rotulos) cotejarRotulo(comanda, r);
  for (const efecto of comanda.mezcla.efectos) validarEfecto(efecto, catalogo);
  return comanda;
}

// --- Errores y eventos ---

export type CodigoDeComanda =
  | 'REVISION_OBSOLETA' | 'FUERA_DE_PASO' | 'SIN_VIA' | 'FALTA_CONCEPTO' | 'DATOS_NO_VALIDOS'
  | 'PLATO_DESCONOCIDO' | 'RECLAMO_NO_CONFIRMADO' | 'EFECTO_NO_VALIDO'
  /** Otra escritura tiene el expediente (web: 409 TRABAJO_EN_CURSO). */
  | 'TRABAJO_EN_CURSO'
  /** Un Magi cobrado sigue en vuelo y no se puede descartar. */
  | 'MAGI_EN_CURSO'
  /** Una etapa devolvió algo que no casa con el expediente (plan de otra revisión, corte no montado…). */
  | 'ETAPA_INCOHERENTE';

export const MENSAJE_SIN_VIA = 'CONFIRMACIÓN RECHAZADA: sin vía de usuario.';

export class ErrorDeComanda extends Error {
  constructor(readonly codigo: CodigoDeComanda, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDeComanda';
  }
}

/** Evento para `sesion.registrar`: `tipo` es el evento; `quien` y `registro` son el vocabulario de la bitácora. */
export type EventoDeComanda = {
  tipo: 'parada_mostrada' | 'parada_aprobada' | 'parada_rechazada' | 'inventario_confirmado' | 'peticion_caducada' | 'aprobacion_invalidada' | 'plato_cambiado' | 'inventario_por_confirmar'
    | 'mezcla_cambiada' | 'master_obsoleto' | 'informe_obsoleto' | 'entrega_obsoleta' | 'peticion_encolada' | 'peticion_resuelta'
    | EventoDeTablero['tipo'];
  quien: QuienEnBitacora;
  registro: TipoEnBitacora;
  motivo: string;
  parada?: ParadaDeComanda;
  huella?: string;
  persona?: string;
  via?: ViaDeConfirmacion;
  platoId?: string;
  activoId?: string;
  de?: string;
  a?: string;
  peticionId?: string;
};

function validar<T>(esquema: z.ZodType<T>, dato: unknown, que: string): T {
  const r = esquema.safeParse(dato);
  if (!r.success) throw new ErrorDeComanda('DATOS_NO_VALIDOS', `${que} no válido: ${r.error.issues.map((i) => `${i.path.join('.') || '-'}: ${i.message}`).join('; ')}`);
  return r.data;
}

// --- Huellas encadenadas ---

export const InsumosDeHuellas = z.strictObject({
  analisis: Sha256.nullish(),
  lecturaReferencia: Sha256.optional(),
  huellaDelLote: Sha256.nullish(),
  gastoEstimadoUsd: z.number().nonnegative().nullish(),
  /** Huella de la solicitud `fotogramas` del productor de generación. */
  solicitudFotogramas: Sha256.nullish(),
  shaFotogramas: z.array(Sha256).optional(),
  /** Huella de la solicitud `control` del productor de generación. */
  solicitudControl: Sha256.nullish(),
  estimadoTandaUsd: z.number().nonnegative().nullish(),
  shaBrutos: z.array(Sha256).optional(),
  shaMaster: Sha256.nullish(),
  huellaInforme: Sha256.nullish(),
});
export type InsumosDeHuellas = z.input<typeof InsumosDeHuellas>;
export type HuellasDeParadas = Record<ParadaDeComanda, string>;

const ordenados = (shas: readonly string[] | undefined) => [...(shas ?? [])].sort();

/**
 * Cada huella incluye la de la parada anterior: si caduca una, caducan las descendientes. Cuando la anterior está
 * aprobada y vigente, su huella es la de su aprobación. La mezcla solo entra en la huella del máster.
 */
export function huellasDeParadas(comanda: ComandaDeReel, insumos: InsumosDeHuellas): HuellasDeParadas {
  const i = validar(InsumosDeHuellas, insumos, 'Insumos de huellas');
  const { mezcla: _mezcla, platos, ...resto } = comanda.entrada;
  const platosSinConfirmacion = platos.map(({ inventario, ...p }) => ({ ...p, inventario: huellaDelInventario(inventario.elementos) }));
  const concepto = huella(['concepto', { ...resto, platos: platosSinConfirmacion }, i.analisis ?? null, i.huellaDelLote ?? null,
    i.gastoEstimadoUsd ?? null, ...(i.lecturaReferencia ? [i.lecturaReferencia] : [])]);
  const conceptoId = comanda.paradas.concepto.aprobacion?.huella === concepto ? comanda.paradas.concepto.aprobacion.conceptoId ?? null : null;
  const fotogramas = huella(['fotogramas', concepto, conceptoId, i.solicitudFotogramas ?? null, ordenados(i.shaFotogramas)]);
  const control_tanda = huella(['control_tanda', fotogramas, i.solicitudControl ?? null, i.estimadoTandaUsd ?? null]);
  const master = huella([
    'master', control_tanda, ordenados(i.shaBrutos), comanda.mezcla, i.shaMaster ?? null, i.huellaInforme ?? null, comanda.desviacionesAceptadas,
  ]);
  return { concepto, fotogramas, control_tanda, master };
}

const anteriores = (p: ParadaDeComanda) => PARADAS_DE_COMANDA.slice(0, PARADAS_DE_COMANDA.indexOf(p));
const inventariosConfirmados = (c: ComandaDeReel) => c.entrada.platos.every((p) => p.inventario.estado === 'CONFIRMADO');

/** La aprobación de la parada si vale para la huella vigente y las anteriores siguen vigentes; si no, undefined. */
export function aprobacionVigente(comanda: ComandaDeReel, parada: ParadaDeComanda, huellas: HuellasDeParadas): AprobacionDeParada | undefined {
  const a = comanda.paradas[parada].aprobacion;
  if (!a || a.huella !== huellas[parada]) return undefined;
  if (parada === 'concepto' && !inventariosConfirmados(comanda)) return undefined;
  return anteriores(parada).every((p) => aprobacionVigente(comanda, p, huellas)) ? a : undefined;
}

function exigirAnteriores(comanda: ComandaDeReel, parada: ParadaDeComanda, huellas: HuellasDeParadas) {
  const falta = anteriores(parada).find((p) => !aprobacionVigente(comanda, p, huellas));
  if (falta) throw new ErrorDeComanda('FUERA_DE_PASO', `La parada ${parada} necesita antes la aprobación vigente de ${falta}.`);
  if (aprobacionVigente(comanda, parada, huellas)) throw new ErrorDeComanda('FUERA_DE_PASO', `La parada ${parada} ya está aprobada.`);
  if (parada !== 'master') return;
  // La parada 4 enseña un render concreto: sin máster o informe vigentes no hay nada que aprobar.
  if (!comanda.master || comanda.master.obsoleto) throw new ErrorDeComanda('FUERA_DE_PASO', 'La parada master necesita un máster vigente: falta o está obsoleto.');
  if (!comanda.informeCriticos || comanda.informeCriticos.obsoleto) {
    throw new ErrorDeComanda('FUERA_DE_PASO', 'La parada master necesita un informe de críticos vigente: falta o está obsoleto.');
  }
}

const PASO_DE_PARADA = {
  concepto: 'parada_concepto', fotogramas: 'parada_fotogramas', control_tanda: 'parada_control_tanda', master: 'parada_master',
} as const satisfies Record<ParadaDeComanda, PasoDeComanda>;
const PASO_TRAS_APROBAR = {
  concepto: 'generacion', fotogramas: 'generacion', control_tanda: 'generacion', master: 'entrega',
} as const satisfies Record<ParadaDeComanda, PasoDeComanda>;

export type ResultadoDeComanda = { comanda: ComandaDeReel; eventos: EventoDeComanda[] };

/** El Productor enseña una parada: queda pendiente de decisión humana para la huella mostrada. */
export function mostrarParada(
  comanda: ComandaDeReel, parada: ParadaDeComanda, huellas: HuellasDeParadas, contenido: z.input<typeof EstadoDeParada>['contenido'], fecha: string,
): ResultadoDeComanda {
  Iso.parse(fecha);
  exigirAnteriores(comanda, parada, huellas);
  const estado = { ...comanda.paradas[parada], huellaMostrada: huellas[parada], ...(contenido === undefined ? {} : { contenido }) };
  return {
    comanda: { ...comanda, paso: PASO_DE_PARADA[parada], paradas: { ...comanda.paradas, [parada]: estado } },
    eventos: [{ tipo: 'parada_mostrada', quien: 'productor', registro: 'PARADA', parada, huella: huellas[parada], motivo: `Parada ${parada} a la espera de decisión humana.` }],
  };
}

export type DecisionDeParada = { huella: string; persona: string; via: unknown; fecha: string; conceptoId?: string };

/** Solo una persona aprueba, por una vía humana, la huella vigente que se le mostró, y en orden. */
export function aprobarParada(comanda: ComandaDeReel, parada: ParadaDeComanda, decision: DecisionDeParada, huellas: HuellasDeParadas): ResultadoDeComanda {
  const via = ViaDeConfirmacion.safeParse(decision.via);
  if (!via.success) throw new ErrorDeComanda('SIN_VIA', MENSAJE_SIN_VIA);
  const d = validar(AprobacionDeParada, { ...decision, via: via.data }, 'Aprobación');
  exigirAnteriores(comanda, parada, huellas);
  const { huellaMostrada, contenido } = comanda.paradas[parada];
  if (!huellaMostrada) throw new ErrorDeComanda('FUERA_DE_PASO', `La parada ${parada} no está pendiente: el Productor aún no la ha mostrado.`);
  if (d.huella !== huellas[parada] || huellaMostrada !== huellas[parada]) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  if (parada === 'master') {
    const revision = z.object({ revisionCreativa: RevisionCreativa }).safeParse(contenido);
    const veto = motivoDeVetoCreativo(revision.data?.revisionCreativa);
    if (veto) throw new ErrorDeComanda('FUERA_DE_PASO', `${veto} Pide cambios antes de aprobarlo.`);
  }
  if (parada === 'concepto' && !d.conceptoId) throw new ErrorDeComanda('FALTA_CONCEPTO', 'La aprobación del concepto debe nombrar el concepto elegido.');
  const { conceptoId, ...resto } = d;
  const aprobacion: AprobacionDeParada = parada === 'concepto' ? { ...resto, conceptoId } : resto;
  // Aprobar el concepto confirma los inventarios; la huella del concepto solo mira sus elementos, así que no caduca.
  const entrada = parada !== 'concepto' ? comanda.entrada : {
    ...comanda.entrada,
    platos: comanda.entrada.platos.map((p) => ({
      ...p, inventario: Inventario.parse({ ...p.inventario, estado: 'CONFIRMADO', confirmadoEn: d.fecha, confirmadoPor: { via: d.via } }),
    })),
  };
  const nueva: ComandaDeReel = {
    ...comanda, entrada, paso: PASO_TRAS_APROBAR[parada], paradas: { ...comanda.paradas, [parada]: { ...comanda.paradas[parada], aprobacion } },
  };
  return {
    comanda: { ...nueva, paso: siguientePasoDeComanda(nueva, huellas) },
    eventos: [{
      tipo: 'parada_aprobada', quien: 'usuario', registro: 'CONFIRMACION', parada, huella: d.huella, persona: d.persona, via: d.via,
      motivo: `Parada ${parada} aprobada por ${d.persona} (${d.via})${conceptoId && parada === 'concepto' ? `, concepto ${conceptoId}` : ''}.`,
    }],
  };
}

/**
 * Una persona rechaza, por una vía humana, la huella vigente que se le mostró: el rechazo queda con su motivo y la
 * parada deja de estar pendiente (hay que volver a producirla o cambiar la comanda antes de enseñarla otra vez).
 */
export function rechazarParada(
  comanda: ComandaDeReel, parada: ParadaDeComanda, decision: DecisionDeParada & { motivo: string }, huellas: HuellasDeParadas,
): ResultadoDeComanda {
  const via = ViaDeConfirmacion.safeParse(decision.via);
  if (!via.success) throw new ErrorDeComanda('SIN_VIA', MENSAJE_SIN_VIA);
  const { conceptoId: _conceptoId, ...resto } = decision;
  const d = validar(RechazoDeParada, { ...resto, via: via.data }, 'Rechazo');
  const estado = comanda.paradas[parada];
  if (!estado.huellaMostrada) throw new ErrorDeComanda('FUERA_DE_PASO', `La parada ${parada} no está pendiente: el Productor aún no la ha mostrado.`);
  if (aprobacionVigente(comanda, parada, huellas)) throw new ErrorDeComanda('FUERA_DE_PASO', `La parada ${parada} ya está aprobada.`);
  if (d.huella !== huellas[parada] || estado.huellaMostrada !== huellas[parada]) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  const { huellaMostrada: _mostrada, ...sinMostrar } = estado;
  return {
    comanda: { ...comanda, paradas: { ...comanda.paradas, [parada]: { ...sinMostrar, rechazos: [...estado.rechazos, d] } } },
    eventos: [{
      tipo: 'parada_rechazada', quien: 'usuario', registro: 'DECISION', parada, huella: d.huella, persona: d.persona, via: d.via,
      motivo: `Parada ${parada} rechazada por ${d.persona} (${d.via}): ${d.motivo}`,
    }],
  };
}

/**
 * Primer tiempo de la parada 1: una persona confirma, por una vía humana, los inventarios que se le mostraron. No es
 * la aprobación de la parada: la parada vuelve a enseñarse con los conceptos y el gasto.
 */
export function confirmarInventarios(comanda: ComandaDeReel, decision: Omit<DecisionDeParada, 'conceptoId'>, huellas: HuellasDeParadas): ResultadoDeComanda {
  const via = ViaDeConfirmacion.safeParse(decision.via);
  if (!via.success) throw new ErrorDeComanda('SIN_VIA', MENSAJE_SIN_VIA);
  const d = validar(z.strictObject(Decision), { ...decision, via: via.data }, 'Confirmación de inventario');
  const estado = comanda.paradas.concepto;
  const propuestos = comanda.entrada.platos.filter((p) => p.inventario.estado === 'PROPUESTO');
  if (!estado.huellaMostrada || !propuestos.length) throw new ErrorDeComanda('FUERA_DE_PASO', 'No hay ningún inventario mostrado pendiente de confirmar.');
  if (d.huella !== huellas.concepto || estado.huellaMostrada !== huellas.concepto) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  const { huellaMostrada: _mostrada, ...sinMostrar } = estado;
  return {
    comanda: {
      ...comanda,
      entrada: {
        ...comanda.entrada,
        platos: comanda.entrada.platos.map((p) => (p.inventario.estado === 'CONFIRMADO' ? p : {
          ...p, inventario: Inventario.parse({ ...p.inventario, estado: 'CONFIRMADO', confirmadoEn: d.fecha, confirmadoPor: { via: d.via } }),
        })),
      },
      paradas: { ...comanda.paradas, concepto: sinMostrar },
    },
    eventos: propuestos.map((p) => ({
      tipo: 'inventario_confirmado' as const, quien: 'usuario' as const, registro: 'CONFIRMACION' as const, platoId: p.platoId,
      persona: d.persona, via: d.via, huella: d.huella, motivo: `Inventario de ${p.platoId} confirmado por ${d.persona} (${d.via}).`,
    })),
  };
}

// --- Cola única de peticiones al Productor ---

export type PeticionEnCola = z.infer<typeof PeticionEnCola>;

/** Encola una petición; si ya hay una con el mismo id (reanudación), no hace nada. */
export function encolarPeticion(comanda: ComandaDeReel, entrada: z.input<typeof PeticionEnCola>): ResultadoDeComanda {
  const p = validar(PeticionEnCola, entrada, 'Petición');
  if (comanda.peticiones.some((x) => x.id === p.id)) return { comanda, eventos: [] };
  return {
    comanda: { ...comanda, peticiones: [...comanda.peticiones, { ...p, estado: 'pendiente' }] },
    eventos: [{
      tipo: 'peticion_encolada', quien: 'productor', registro: p.peticion.tipo === 'gasto' ? 'PRESUPUESTO' : 'PARADA', peticionId: p.id,
      motivo: `Petición ${p.peticion.tipo} (${p.origen}) a la espera de decisión humana: ${p.peticion.objetivo}`,
    }],
  };
}

/** Caduca una petición que ya no vale (sin usar): queda en la cola con su motivo. */
export function caducarPeticion(comanda: ComandaDeReel, peticionId: string, motivo: string, fecha: string): ResultadoDeComanda {
  const p = comanda.peticiones.find((x) => x.id === peticionId);
  if (!p || p.estado === 'caducada') return { comanda, eventos: [] };
  const caducidad = validar(CaducidadEnCola, { motivo, fecha }, 'Caducidad');
  return {
    comanda: { ...comanda, peticiones: comanda.peticiones.map((x) => (x.id === peticionId ? { ...x, estado: 'caducada', caducidad } : x)) },
    eventos: [{ tipo: 'peticion_caducada', quien: 'productor', registro: 'DECISION', peticionId, motivo: `Petición ${peticionId} caducada: ${motivo}` }],
  };
}

/** Huella de una petición: la decisión debe citarla, igual que la de una parada. */
export const huellaDePeticion = (p: Pick<PeticionEnCola, 'id' | 'origen' | 'peticion'>): string => huella(['peticion', p.id, p.origen, p.peticion]);

export type ResolucionDePeticion = { huella: string; persona: string; via: unknown; fecha: string; autorizar?: boolean; respuesta?: string };

/**
 * Una persona resuelve una petición pendiente: el gasto se autoriza o se deniega; la aclaración se responde; la
 * revisión creativa admite cualquiera de las dos cosas.
 */
export function resolverPeticion(comanda: ComandaDeReel, peticionId: string, r: ResolucionDePeticion): ResultadoDeComanda {
  const via = ViaDeConfirmacion.safeParse(r.via);
  if (!via.success) throw new ErrorDeComanda('SIN_VIA', MENSAJE_SIN_VIA);
  const p = comanda.peticiones.find((x) => x.id === peticionId);
  if (!p) throw new ErrorDeComanda('FUERA_DE_PASO', `No hay ninguna petición ${peticionId}.`);
  if (p.estado !== 'pendiente') throw new ErrorDeComanda('FUERA_DE_PASO', `La petición ${peticionId} ya está ${p.estado}.`);
  if (r.huella !== huellaDePeticion(p)) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  const respuesta = r.respuesta === undefined ? undefined : validar(Texto, r.respuesta, 'Respuesta');
  let estado: PeticionEnCola['estado'];
  if (p.peticion.tipo === 'aclaracion') {
    if (!respuesta) throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'Una aclaración se resuelve con una respuesta.');
    estado = 'respondida';
  } else if (r.autorizar !== undefined) {
    estado = r.autorizar ? 'autorizada' : 'denegada';
  } else if (p.peticion.tipo === 'revision_creativa' && respuesta) {
    estado = 'respondida';
  } else {
    throw new ErrorDeComanda('DATOS_NO_VALIDOS', `Una petición de ${p.peticion.tipo} se resuelve autorizándola o denegándola.`);
  }
  const resolucion = validar(ResolucionEnCola, {
    persona: r.persona, via: via.data, fecha: r.fecha, ...(respuesta ? { respuesta } : {}),
  }, 'Resolución');
  return {
    comanda: { ...comanda, peticiones: comanda.peticiones.map((x) => (x.id === peticionId ? { ...x, estado, resolucion } : x)) },
    eventos: [{
      tipo: 'peticion_resuelta', quien: 'usuario', registro: 'DECISION', peticionId, persona: resolucion.persona, via: resolucion.via,
      motivo: `Petición ${p.peticion.tipo} ${estado} por ${resolucion.persona} (${resolucion.via})${respuesta ? `: ${respuesta}` : ''}.`,
    }],
  };
}

// --- Invalidación selectiva ---

const ORDEN_DE_PASOS = PasoDeComanda.options;
const retroceder = (paso: PasoDeComanda, destino: PasoDeComanda): PasoDeComanda =>
  paso !== 'bloqueado' && ORDEN_DE_PASOS.indexOf(paso) > ORDEN_DE_PASOS.indexOf(destino) ? destino : paso;

/** Quita la aprobación y la huella mostrada de las paradas dadas (hay que volver a enseñarlas) y marca obsoletos máster, informe y entrega. */
function invalidarDesde(comanda: ComandaDeReel, paradas: readonly ParadaDeComanda[], motivo: string, fecha: string): ResultadoDeComanda {
  const eventos: EventoDeComanda[] = [];
  const nuevasParadas = { ...comanda.paradas };
  for (const p of paradas) {
    const { aprobacion: a, huellaMostrada: _mostrada, ...resto } = comanda.paradas[p];
    nuevasParadas[p] = resto;
    if (!a) continue;
    eventos.push({ tipo: 'aprobacion_invalidada', quien: 'productor', registro: 'DECISION', parada: p, huella: a.huella, persona: a.persona, motivo });
  }
  const marcar = (r: ComandaDeReel['master'], tipo: 'master_obsoleto' | 'informe_obsoleto' | 'entrega_obsoleta') => {
    if (!r || r.obsoleto) return r;
    eventos.push({ tipo, quien: 'productor', registro: 'DECISION', motivo });
    return { ...r, obsoleto: { motivo, fecha } };
  };
  const habiaMaster = Boolean(comanda.master && !comanda.master.obsoleto);
  const master = marcar(comanda.master, 'master_obsoleto');
  const informeCriticos = marcar(comanda.informeCriticos, 'informe_obsoleto');
  const entrega = marcar(comanda.entrega, 'entrega_obsoleta');
  return {
    comanda: {
      ...comanda, paradas: nuevasParadas, versionMaster: comanda.versionMaster + (habiaMaster ? 1 : 0),
      ...(master ? { master } : {}), ...(informeCriticos ? { informeCriticos } : {}), ...(entrega ? { entrega } : {}),
    },
    eventos,
  };
}

export function invalidarPorLectura(comanda: ComandaDeReel, fecha: string): ResultadoDeComanda {
  return invalidarDesde({ ...comanda, paso: 'direccion' }, PARADAS_DE_COMANDA, 'cambió la lectura de la referencia', fecha);
}

export function aplicarCambioDeBrief(comanda: ComandaDeReel, nota: string, fecha: string): ResultadoDeComanda {
  return invalidarDesde({ ...comanda, entrada: { ...comanda.entrada, nota }, paso: 'direccion' },
    PARADAS_DE_COMANDA, 'cambió el brief', fecha);
}

export function invalidarPorEdicionDePlano(comanda: ComandaDeReel, shotId: string, fecha: string): ResultadoDeComanda {
  return invalidarDesde({ ...comanda, paso: 'generacion' }, PARADAS_DE_COMANDA.slice(1), `se editó el plano ${shotId}`, fecha);
}

export const CambioDePlato = z.strictObject({
  nombre: Texto.optional(),
  /** Inventario nuevo del plato: vuelve a PROPUESTO y debe confirmarse en la parada 1. */
  elementos: z.array(ElementoDelInventario).min(1).optional(),
  foto: Texto.optional(),
  referencias: z.array(Texto).optional(),
}).refine((c) => Object.values(c).some((v) => v !== undefined), { message: 'El cambio de plato no cambia nada.' });

export type ResultadoCambioDePlato = ResultadoDeComanda & {
  invalidado: { platoId: string; planos: string[]; activos: string[]; paradas: ParadaDeComanda[] };
  inventario: DiferenciaDeInventario;
};

/** Cambio de plato o de su inventario: invalida sus fotogramas y brutos, el máster y todas las aprobaciones (1-4). */
export function aplicarCambioDePlato(comanda: ComandaDeReel, platoId: string, cambios: z.input<typeof CambioDePlato>, fecha: string): ResultadoCambioDePlato {
  const c = validar(CambioDePlato, cambios, 'Cambio de plato');
  Iso.parse(fecha);
  const plato = comanda.entrada.platos.find((p) => p.platoId === platoId);
  if (!plato) throw new ErrorDeComanda('PLATO_DESCONOCIDO', `Plato desconocido: ${platoId}.`);
  const elementos = c.elementos ?? plato.inventario.elementos;
  const inventario: Inventario = { estado: 'PROPUESTO', elementos, huella: huellaDelInventario(elementos) };
  const diferencia = diferenciaDeInventario(plato.inventario.elementos, elementos);
  const nuevoPlato = Plato.parse({
    ...plato, inventario,
    ...(c.nombre ? { nombre: c.nombre } : {}), ...(c.foto ? { foto: c.foto } : {}), ...(c.referencias ? { referencias: c.referencias } : {}),
  });
  const campos = Object.keys(c).join(', ');
  const motivo = `cambio de ${campos} del plato ${platoId}`;
  const eventos: EventoDeComanda[] = [
    { tipo: 'plato_cambiado', quien: 'usuario', registro: 'DECISION', platoId, motivo },
    {
      tipo: 'inventario_por_confirmar', quien: 'productor', registro: 'COTEJO', platoId,
      motivo: `El inventario de ${platoId} debe volver a confirmarse en la parada concepto${diferencia.anadidos.length ? `; elementos nuevos sin confirmar: ${diferencia.anadidos.join(', ')}` : ''}.`,
    },
  ];
  const tablero = invalidarPorPlato(comanda.tablero, platoId, `cambio de ${campos}`, fecha);
  eventos.push(...tablero.eventos.map((e): EventoDeComanda => ({
    tipo: e.tipo, quien: 'productor', registro: 'DECISION', activoId: e.activoId, platoId, motivo: e.motivo, ...(e.de ? { de: e.de } : {}),
  })));
  const activos = tablero.eventos.map((e) => e.activoId);
  const planos = [...new Set(tablero.tablero.activos.filter((a) => activos.includes(a.activoId) && a.procedencia.planoId).map((a) => a.procedencia.planoId!))];
  const base: ComandaDeReel = {
    ...comanda, tablero: tablero.tablero, paso: retroceder(comanda.paso, 'direccion'),
    entrada: { ...comanda.entrada, platos: comanda.entrada.platos.map((p) => (p.platoId === platoId ? nuevoPlato : p)) },
  };
  const r = invalidarDesde(base, PARADAS_DE_COMANDA, motivo, fecha);
  return {
    comanda: r.comanda, eventos: [...eventos, ...r.eventos],
    invalidado: { platoId, planos, activos, paradas: [...PARADAS_DE_COMANDA] },
    inventario: diferencia,
  };
}

export const CambioDeMezcla = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('rotulo'), rotulo: RotuloDeMezcla }),
  /** Retira un rótulo de la mezcla (p. ej. el que el plan no sitúa en ningún plano). */
  /** Quita un rótulo de la mezcla o, si es del plan, lo retira (`rotulosRetirados`): el máster no lo ancla. */
  z.strictObject({ tipo: z.literal('quitar_rotulo'), rotuloId: Id }),
  z.strictObject({ tipo: z.literal('audio'), audio: AudioDeMezcla.nullable() }),
  /** Sin `indice` se añade; con `indice` se sustituye ese efecto (duración, intensidad o posición). */
  z.strictObject({ tipo: z.literal('efecto'), efecto: EffectRecipe, indice: EnteroNoNegativo.optional() }),
]);
export type CambioDeMezcla = z.input<typeof CambioDeMezcla>;
export type ResultadoCambioDeMezcla = ResultadoDeComanda & { invalidado: { paradas: ParadaDeComanda[] } };

/** Hechos confirmados para cotejar rótulos: la nota, la marca y solo los inventarios ya confirmados. */
function hechosConfirmados(comanda: ComandaDeReel) {
  const { nota, marca, local, platos } = comanda.entrada;
  return { nota, marca: marca ?? local, elementos: platos.filter((p) => p.inventario.estado === 'CONFIRMADO').flatMap((p) => p.inventario.elementos) };
}

function cotejarRotulo(comanda: ComandaDeReel, rotulo: z.infer<typeof RotuloDeMezcla>) {
  const problemas = cotejarTextos([rotulo.texto], hechosConfirmados(comanda));
  if (problemas.length) throw new ErrorDeComanda('RECLAMO_NO_CONFIRMADO', problemas.join(' '));
}

function validarEfecto(efecto: EffectRecipe, catalogo: CatalogoDeEfectos) {
  try {
    resolverEfecto(efecto, catalogo);
  } catch (e) {
    throw new ErrorDeComanda('EFECTO_NO_VALIDO', e instanceof Error ? e.message : String(e));
  }
}

/** La mezcla con su lista de retirados; sin ninguno, la clave no aparece (la huella de los expedientes anteriores no cambia). */
function conRetirados(mezcla: Mezcla, ids: readonly string[]): Mezcla {
  const { rotulosRetirados: _previos, ...resto } = mezcla;
  const unicos = [...new Set(ids)];
  return unicos.length ? { ...resto, rotulosRetirados: unicos } : resto;
}

/** Cambio de rótulo, audio o efecto: solo caduca el máster y su crítica; conserva fotogramas, brutos y paradas 1-3. */
export function aplicarCambioDeMezcla(
  comanda: ComandaDeReel, cambio: CambioDeMezcla, fecha: string, catalogo: CatalogoDeEfectos = CATALOGO_DE_EFECTOS,
  /** Rótulos que el plan vigente sitúa (un `quitar_rotulo` puede retirar uno del plan). */
  rotulosDelPlan: readonly string[] = [],
): ResultadoCambioDeMezcla {
  const c = validar(CambioDeMezcla, cambio, 'Cambio de mezcla');
  Iso.parse(fecha);
  const retirados = comanda.mezcla.rotulosRetirados ?? [];
  let mezcla: Mezcla;
  let detalle: string;
  if (c.tipo === 'quitar_rotulo') {
    const enMezcla = comanda.mezcla.rotulos.some((r) => r.rotuloId === c.rotuloId);
    if (!enMezcla && !rotulosDelPlan.includes(c.rotuloId)) {
      throw new ErrorDeComanda('DATOS_NO_VALIDOS', `No hay rótulo ${c.rotuloId} en la mezcla ni en el plan.`);
    }
    mezcla = conRetirados({
      ...comanda.mezcla, rotulos: comanda.mezcla.rotulos.filter((r) => r.rotuloId !== c.rotuloId),
    }, [...retirados, c.rotuloId]);
    detalle = `rótulo ${c.rotuloId} retirado`;
  } else if (c.tipo === 'rotulo') {
    cotejarRotulo(comanda, c.rotulo);
    const existe = comanda.mezcla.rotulos.some((r) => r.rotuloId === c.rotulo.rotuloId);
    const rotulos = existe ? comanda.mezcla.rotulos.map((r) => (r.rotuloId === c.rotulo.rotuloId ? c.rotulo : r)) : [...comanda.mezcla.rotulos, c.rotulo];
    // Volver a poner un rótulo retirado lo devuelve al máster.
    mezcla = conRetirados({ ...comanda.mezcla, rotulos }, retirados.filter((id) => id !== c.rotulo.rotuloId));
    detalle = `rótulo ${c.rotulo.rotuloId}`;
  } else if (c.tipo === 'audio') {
    mezcla = { ...comanda.mezcla, audio: c.audio };
    detalle = `audio ${c.audio?.pistaId ?? 'sin pista'}`;
  } else {
    validarEfecto(c.efecto, catalogo);
    if (c.indice !== undefined && c.indice >= comanda.mezcla.efectos.length) {
      throw new ErrorDeComanda('DATOS_NO_VALIDOS', `No hay efecto en la posición ${c.indice} de la mezcla.`);
    }
    const efectos = c.indice === undefined ? [...comanda.mezcla.efectos, c.efecto] : comanda.mezcla.efectos.map((e, i) => (i === c.indice ? c.efecto : e));
    mezcla = { ...comanda.mezcla, efectos };
    detalle = `efecto ${c.efecto.effectId}@${c.efecto.version}`;
  }
  mezcla = Mezcla.parse(mezcla);
  if (huella(mezcla) === huella(comanda.mezcla)) return { comanda, eventos: [], invalidado: { paradas: [] } };
  const motivo = `cambio de mezcla: ${detalle}`;
  const base: ComandaDeReel = { ...comanda, mezcla, paso: retroceder(comanda.paso, 'montaje') };
  const r = invalidarDesde(base, ['master'], motivo, fecha);
  return {
    comanda: r.comanda,
    eventos: [{ tipo: 'mezcla_cambiada', quien: 'usuario', registro: 'DECISION', motivo }, ...r.eventos],
    invalidado: { paradas: ['master'] },
  };
}

// --- Siguiente paso ---

/** Paso según las aprobaciones vigentes: permite reanudar desde cualquier parada aprobada. */
export function siguientePasoDeComanda(comanda: ComandaDeReel, huellas: HuellasDeParadas): PasoDeComanda {
  if (comanda.paso === 'bloqueado') return 'bloqueado';
  for (const p of PARADAS_DE_COMANDA) {
    if (aprobacionVigente(comanda, p, huellas)) continue;
    if (comanda.paradas[p].huellaMostrada === huellas[p]) return PASO_DE_PARADA[p];
    if (p === 'concepto') return comanda.paso === 'analisis' ? 'analisis' : 'direccion';
    if (p !== 'master') return 'generacion';
    const vale = (r: ComandaDeReel['master']) => Boolean(r && !r.obsoleto);
    if (!vale(comanda.master)) return comanda.paso === 'generacion' ? 'generacion' : 'montaje';
    return vale(comanda.informeCriticos) ? 'parada_master' : 'critica';
  }
  return comanda.entrega && !comanda.entrega.obsoleto ? 'entregado' : 'entrega';
}
