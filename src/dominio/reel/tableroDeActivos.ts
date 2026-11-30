import { z } from 'zod';
import { ViaDeConfirmacion } from '../brief.js';
import { Id, Sha256, Texto } from './contratos/comun.js';
import type { TimelineManifest } from './contratos/montaje.js';

// Tablero de activos del reel (skill `tablero-de-activos`, reglas 1-8). Dominio puro:
// el SHA-256 lo calcula la aplicación; aquí solo se valida el formato y se compara.

const Iso = z.iso.datetime();
export const TipoDeProcedencia = z.enum(['fuente_local', 'fotograma_nano', 'bruto_magi', 'rotulo']);
export const EstadoDeActivo = z.enum(['recomendado', 'alterno', 'aprobado', 'rechazado', 'bloqueado']);
export type EstadoDeActivo = z.infer<typeof EstadoDeActivo>;
export const AlertaDeActivo = z.enum(['marca_de_agua', 'fuente_ambigua', 'fuente_enganosa', 'baja_calidad']);

// `fuente` es opcional en el contrato guardado para poder dejar constancia de un activo
// bloqueado por procedencia incompleta; `procedenciaCompleta` decide si vale.
const Procedencia = z.strictObject({
  tipo: TipoDeProcedencia,
  fuente: Texto.optional(),
  platoId: Id.optional(),
  planoId: Id.optional(),
  derivadoDe: z.array(Id).optional(),
});

const Medidas = z.union([
  z.strictObject({ ancho: z.int().positive(), alto: z.int().positive() }),
  z.strictObject({ duracionS: z.number().positive() }),
]);

export const ActivoDeReel = z.strictObject({
  activoId: Id,
  procedencia: Procedencia,
  ruta: Texto,
  sha256: Sha256,
  fecha: Iso,
  medidas: Medidas,
  licencia: Texto.nullable(),
  estado: EstadoDeActivo,
  aprobacion: z.strictObject({ persona: Texto, fecha: Iso, huella: Sha256, via: ViaDeConfirmacion }).optional(),
  obsoleto: z.strictObject({ motivo: Texto, fecha: Iso }).optional(),
  relleno: z.literal(true).optional(),
  alertas: z.array(AlertaDeActivo).optional(),
  motivoDeBloqueo: Texto.optional(),
});
export type ActivoDeReel = z.infer<typeof ActivoDeReel>;

export const TableroDeActivos = z.strictObject({ activos: z.array(ActivoDeReel) }).superRefine(({ activos }, ctx) => {
  const ids = new Set<string>();
  const shas = new Set<string>();
  for (const [i, a] of activos.entries()) {
    if (ids.has(a.activoId)) ctx.addIssue({ code: 'custom', path: ['activos', i, 'activoId'], message: 'El activoId debe ser único.' });
    if (shas.has(a.sha256)) ctx.addIssue({ code: 'custom', path: ['activos', i, 'sha256'], message: 'Un mismo original no puede tener dos activos.' });
    ids.add(a.activoId);
    shas.add(a.sha256);
  }
});
export type TableroDeActivos = z.infer<typeof TableroDeActivos>;

export const EntradaDeActivo = ActivoDeReel
  .omit({ estado: true, fecha: true, aprobacion: true, obsoleto: true, motivoDeBloqueo: true })
  .extend({ licencia: Texto.nullable().default(null), alterno: z.boolean().optional() });
export type EntradaDeActivo = z.input<typeof EntradaDeActivo>;

export type EventoDeTablero = {
  tipo: 'activo_registrado' | 'activo_estado' | 'activo_invalidado';
  activoId: string;
  de?: string;
  a?: string;
  motivo: string;
  quien: string;
};
export type ResultadoDeTablero = { tablero: TableroDeActivos; eventos: EventoDeTablero[] };

export const MENSAJE_HUELLA_OBSOLETA = 'La comanda ha cambiado. Revisa la versión vigente antes de decidir.';

export class ErrorDeTablero extends Error {
  constructor(readonly status: 'needs_correction' | 'blocked', mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDeTablero';
  }
}

const QUIEN_SISTEMA = 'productor';

export function procedenciaCompleta(p: ActivoDeReel['procedencia']): boolean {
  if (!p.fuente) return false;
  if (p.tipo === 'fotograma_nano' || p.tipo === 'bruto_magi') return Boolean(p.platoId);
  return true;
}

function motivosDeBloqueo(a: Pick<ActivoDeReel, 'procedencia' | 'licencia' | 'alertas'>): string[] {
  const m: string[] = [];
  if (!procedenciaCompleta(a.procedencia)) m.push('procedencia incompleta');
  if (a.licencia === null) m.push('licencia no verificada');
  for (const alerta of a.alertas ?? []) m.push(`alerta: ${alerta}`);
  return m;
}

function buscar(t: TableroDeActivos, activoId: string): ActivoDeReel {
  const a = t.activos.find((x) => x.activoId === activoId);
  if (!a) throw new ErrorDeTablero('needs_correction', `Activo desconocido: ${activoId}.`);
  return a;
}

function reemplazar(t: TableroDeActivos, nuevo: ActivoDeReel): TableroDeActivos {
  return { activos: t.activos.map((a) => (a.activoId === nuevo.activoId ? nuevo : a)) };
}

// Regla 1-2 y 5.
export function registrarActivo(tablero: TableroDeActivos, entrada: EntradaDeActivo, fecha: string): ResultadoDeTablero {
  const { alterno, ...datos } = EntradaDeActivo.parse(entrada);
  const motivos = motivosDeBloqueo(datos);
  const estado: EstadoDeActivo = motivos.length > 0 ? 'bloqueado' : alterno ? 'alterno' : 'recomendado';
  const activo = ActivoDeReel.parse({
    ...datos, fecha, estado, ...(motivos.length > 0 ? { motivoDeBloqueo: motivos.join('; ') } : {}),
  });
  const siguiente = TableroDeActivos.safeParse({ activos: [...tablero.activos, activo] });
  if (!siguiente.success) {
    throw new ErrorDeTablero('needs_correction', siguiente.error.issues.map((i) => i.message).join(' '));
  }
  return {
    tablero: siguiente.data,
    eventos: [{ tipo: 'activo_registrado', activoId: activo.activoId, a: estado, motivo: motivos.length > 0 ? `bloqueado: ${motivos.join('; ')}` : 'registrado', quien: QUIEN_SISTEMA }],
  };
}

// Regla 4: solo una persona aprueba; la aprobación vale para la huella vigente (regla 7).
export function aprobarActivo(
  tablero: TableroDeActivos,
  activoId: string,
  datos: { persona: string; via: string; huella: string; huellaVigente: string; fecha: string },
): ResultadoDeTablero {
  const persona = Texto.safeParse(datos.persona);
  if (!persona.success) throw new ErrorDeTablero('needs_correction', 'La aprobación necesita el nombre de una persona.');
  const via = ViaDeConfirmacion.safeParse(datos.via);
  if (!via.success) throw new ErrorDeTablero('needs_correction', 'La aprobación solo la registra una persona, por la web o la terminal.');
  if (datos.huella !== datos.huellaVigente) throw new ErrorDeTablero('needs_correction', MENSAJE_HUELLA_OBSOLETA);
  const activo = buscar(tablero, activoId);
  if (activo.obsoleto) throw new ErrorDeTablero('blocked', `El activo ${activoId} está obsoleto: regenera y registra el sustituto antes de aprobar.`);
  if (activo.estado === 'bloqueado' || activo.estado === 'rechazado') {
    throw new ErrorDeTablero('blocked', `El activo ${activoId} está ${activo.estado} y no puede aprobarse.`);
  }
  const huella = Sha256.parse(datos.huella);
  const aprobado: ActivoDeReel = {
    ...activo, estado: 'aprobado',
    aprobacion: { persona: persona.data, fecha: Iso.parse(datos.fecha), huella, via: via.data },
  };
  return {
    tablero: reemplazar(tablero, aprobado),
    eventos: [{ tipo: 'activo_estado', activoId, de: activo.estado, a: 'aprobado', motivo: `aprobado por ${persona.data} (${via.data})`, quien: persona.data }],
  };
}

export function rechazarActivo(tablero: TableroDeActivos, activoId: string, motivo: string, quien: string, fecha: string): ResultadoDeTablero {
  const razon = Texto.safeParse(motivo);
  const autor = Texto.safeParse(quien);
  if (!razon.success || !autor.success) throw new ErrorDeTablero('needs_correction', 'El rechazo necesita motivo y autor.');
  Iso.parse(fecha);
  const activo = buscar(tablero, activoId);
  const { aprobacion: _anterior, ...resto } = activo;
  return {
    tablero: reemplazar(tablero, { ...resto, estado: 'rechazado' }),
    eventos: [{ tipo: 'activo_estado', activoId, de: activo.estado, a: 'rechazado', motivo: razon.data, quien: autor.data }],
  };
}

// Regla 5: nunca en silencio. El sustituto entra como recomendado (o bloqueado) sin aprobación
// y el sustituido queda obsoleto con motivo.
export function sustituirActivo(
  tablero: TableroDeActivos,
  activoId: string,
  sustituto: EntradaDeActivo,
  motivo: string,
  quien: string,
  fecha: string,
): ResultadoDeTablero {
  const razon = Texto.safeParse(motivo);
  const autor = Texto.safeParse(quien);
  if (!razon.success || !autor.success) throw new ErrorDeTablero('needs_correction', 'Sustituir un activo exige motivo y autor.');
  const viejo = buscar(tablero, activoId);
  if (sustituto.activoId === activoId) throw new ErrorDeTablero('needs_correction', 'El sustituto necesita un activoId distinto.');
  const marcado = reemplazar(tablero, { ...viejo, obsoleto: { motivo: `sustituido por ${sustituto.activoId}: ${razon.data}`, fecha: Iso.parse(fecha) } });
  const nuevo = registrarActivo(marcado, sustituto, fecha);
  return {
    tablero: nuevo.tablero,
    eventos: [
      { tipo: 'activo_invalidado', activoId, de: viejo.estado, motivo: `sustituido por ${sustituto.activoId}: ${razon.data}`, quien: autor.data },
      ...nuevo.eventos.map((e) => ({ ...e, quien: autor.data })),
    ],
  };
}

// Regla 6: cambio de plato invalida sus fotogramas Nano, sus brutos Magi y lo derivado de ellos.
export function invalidarPorPlato(tablero: TableroDeActivos, platoId: string, motivo: string, fecha: string): ResultadoDeTablero {
  const invalidables = (a: ActivoDeReel) => a.procedencia.tipo === 'fotograma_nano' || a.procedencia.tipo === 'bruto_magi';
  const semilla = tablero.activos.filter((a) => invalidables(a) && a.procedencia.platoId === platoId).map((a) => a.activoId);
  return invalidar(tablero, semilla, `plato ${platoId}: ${Texto.parse(motivo)}`, fecha, true);
}

/**
 * Regla 6 en un reinicio selectivo de la generación: los fotogramas y brutos que la generación descartó dejan de valer.
 * Solo esos: lo que la generación conservó (p. ej. un control derivado de un fotograma regenerado) lo decide ella.
 */
export function invalidarActivos(tablero: TableroDeActivos, activoIds: readonly string[], motivo: string, fecha: string): ResultadoDeTablero {
  for (const id of activoIds) buscar(tablero, id);
  return invalidar(tablero, activoIds, Texto.parse(motivo), fecha, false);
}

function invalidar(tablero: TableroDeActivos, semilla: readonly string[], razon: string, fecha: string, conDerivados: boolean): ResultadoDeTablero {
  const iso = Iso.parse(fecha);
  const invalidables = (a: ActivoDeReel) => a.procedencia.tipo === 'fotograma_nano' || a.procedencia.tipo === 'bruto_magi';
  const afectados = new Set(semilla);
  for (let cambio = conDerivados; cambio;) {
    cambio = false;
    for (const a of tablero.activos) {
      if (invalidables(a) && !afectados.has(a.activoId) && (a.procedencia.derivadoDe ?? []).some((d) => afectados.has(d))) {
        afectados.add(a.activoId);
        cambio = true;
      }
    }
  }
  const eventos: EventoDeTablero[] = [];
  const activos = tablero.activos.map((a) => {
    if (!afectados.has(a.activoId) || a.obsoleto) return a;
    eventos.push({ tipo: 'activo_invalidado', activoId: a.activoId, de: a.estado, motivo: razon, quien: QUIEN_SISTEMA });
    return { ...a, obsoleto: { motivo: razon, fecha: iso } };
  });
  return { tablero: { activos }, eventos };
}

export type IncidenciaDeTimeline = { segmentId: string; activoId: string; motivo: string };

// Reglas 3-4 y «comprobación antes de entregar».
export function puertaDelTimeline(tablero: TableroDeActivos, manifiesto: TimelineManifest): { ok: boolean; incidencias: IncidenciaDeTimeline[] } {
  const incidencias: IncidenciaDeTimeline[] = [];
  for (const s of manifiesto.segments) {
    const a = tablero.activos.find((x) => x.activoId === s.sourceAssetId);
    const mal = (motivo: string) => incidencias.push({ segmentId: s.segmentId, activoId: s.sourceAssetId, motivo });
    if (!a) mal('el activo no está en el tablero');
    else if (a.obsoleto) mal(`el activo está obsoleto: ${a.obsoleto.motivo}`);
    else if (a.estado !== 'aprobado') mal(`el activo está ${a.estado}, no aprobado`);
    else if (!a.aprobacion?.persona || !a.aprobacion.fecha) mal('el activo aprobado no tiene persona y fecha');
  }
  return { ok: incidencias.length === 0, incidencias };
}

// Regla 2: el original no ha cambiado respecto al SHA-256 registrado.
export function verificarIntegridad(activo: ActivoDeReel, sha256Medido: string): { ok: boolean; motivo?: string } {
  if (!Sha256.safeParse(sha256Medido).success) return { ok: false, motivo: 'SHA-256 medido con formato inválido' };
  return sha256Medido === activo.sha256 ? { ok: true } : { ok: false, motivo: 'el original ha cambiado respecto al SHA-256 registrado' };
}
