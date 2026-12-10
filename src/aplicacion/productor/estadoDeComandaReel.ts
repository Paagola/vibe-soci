/**
 * Fase 9 · Estado de la comanda del reel dentro de una sesión de escritura y utilidades puras del Productor:
 * lectura validada del expediente, huellas, tablero de activos, cola de peticiones y bloqueos.
 */
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { ExpedienteOcupado } from '../../puertos/AlmacenExpedientesReel.js';
import { resolve } from 'node:path';
import { z } from 'zod';
import {
  ComandaDeReel, ErrorDeComanda, PeticionEnCola, encolarPeticion, huellasDeParadas, type AprobacionDeParada,
  type EventoDeComanda, type HuellasDeParadas, type ResultadoDeComanda,
} from '../../dominio/reel/comanda.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import { ExpedienteDeReel } from '../../dominio/reel/expediente.js';
import { type GeneracionDeReel, type RegistroMagi } from '../../dominio/reel/generacion.js';
import { huella } from '../../dominio/reel/huella.js';
import { ProduccionDeReel, type BloqueoDeComanda } from '../../dominio/reel/produccionDeComanda.js';
import {
  aprobarActivo, invalidarActivos, registrarActivo, type ActivoDeReel, type EntradaDeActivo, type EventoDeTablero,
} from '../../dominio/reel/tableroDeActivos.js';
import type { LoteDeConceptosReel } from '../../puertos/DirectorCreativo.js';
import type { ResultadoDelAnalista } from '../reel/analistaDeReferencias.js';
import { identidadDeArchivo } from '../reel/prepararGeneracion.js';
import { platoDelPlano } from './piezasDeComandaReel.js';

export const EN_CURSO = new Set<RegistroMagi['estado']>(['enviando', 'remoto', 'descargable']);
export const magiEnCurso = (gen?: GeneracionDeReel) => gen?.videos.filter(v => EN_CURSO.has(v.estado)) ?? [];

/** Magi en vuelo de los planos de un plato (o de planos que el plan vigente no sitúa): no se pueden descartar. */
export function magiEnCursoDelPlato(e: Pick<Estado, 'exp' | 'comanda' | 'prod'>, platoId: string): RegistroMagi[] {
  const plan = planDe(e.prod);
  return magiEnCurso(e.exp.generacion).filter(v => {
    const plano = plan?.planos.find(p => p.contrato.shotId === v.planoId);
    return !plano || platoDelPlano(e.comanda.entrada, plano).platoId === platoId;
  });
}
export type Json = z.infer<ReturnType<typeof z.json>>;
/** Copia JSON pura (sin `undefined`) para los campos `z.json()` del expediente. */
export const comoJson = (valor: unknown): Json => JSON.parse(JSON.stringify(valor ?? null)) as Json;
export const corta = (h: string) => h.slice(0, 12);
export const MARGEN_USD = 1e-9;
export const redondear = (n: number) => Number(n.toFixed(4));

export type Estado = { exp: ExpedienteDeReel; comanda: ComandaDeReel; prod: ProduccionDeReel; eventos: Array<{ tipo: string }> };
export type Resultado = 'sigue' | 'para';

export function leerEstado(exp: ExpedienteDeReel): Estado {
  if (!exp.comanda) throw new ErrorDeComanda('FUERA_DE_PASO', `El expediente ${exp.reelId} no tiene comanda de reel.`);
  if (exp.comanda.entrada.reelId !== exp.reelId) {
    throw new ErrorDeComanda('DATOS_NO_VALIDOS', `La comanda es del reel ${exp.comanda.entrada.reelId}, no de ${exp.reelId}.`);
  }
  return { exp, comanda: exp.comanda, prod: exp.produccion ?? ProduccionDeReel.parse({}), eventos: [] };
}

export const huellasDe = (e: Pick<Estado, 'comanda' | 'prod'>): HuellasDeParadas => huellasDeParadas(e.comanda, e.prod.insumos);

export function aplicar(e: Estado, r: ResultadoDeComanda): void {
  e.comanda = r.comanda;
  e.eventos.push(...r.eventos);
}

export const deTablero = (eventos: readonly EventoDeTablero[], quien: 'productor' | 'usuario'): EventoDeComanda[] =>
  eventos.map(ev => ({ tipo: ev.tipo, quien, registro: 'DECISION', activoId: ev.activoId, motivo: ev.motivo, ...(ev.de ? { de: ev.de } : {}), ...(ev.a ? { a: ev.a } : {}) }));

export function registrarEnTablero(e: Estado, entrada: EntradaDeActivo, fecha: string): void {
  if (e.comanda.tablero.activos.some(a => a.activoId === entrada.activoId || a.sha256 === entrada.sha256)) return;
  const r = registrarActivo(e.comanda.tablero, entrada, fecha);
  e.comanda = { ...e.comanda, tablero: r.tablero };
  e.eventos.push(...deTablero(r.eventos, 'productor'));
}

/** Aprueba en el tablero los activos que la persona acaba de ver en una parada, con la huella de esa aprobación. */
export function aprobarEnTablero(e: Estado, ids: readonly string[], a: AprobacionDeParada, huellaVigente: string): void {
  for (const id of ids) {
    const activo = e.comanda.tablero.activos.find(x => x.activoId === id);
    if (!activo || activo.obsoleto || activo.estado === 'bloqueado' || activo.estado === 'rechazado') continue;
    const r = aprobarActivo(e.comanda.tablero, id, { persona: a.persona, via: a.via, huella: a.huella, huellaVigente, fecha: a.fecha });
    e.comanda = { ...e.comanda, tablero: r.tablero };
    e.eventos.push(...deTablero(r.eventos, 'usuario'));
  }
}

/**
 * Regla 6 en un reinicio selectivo: los fotogramas y brutos que la generación descartó (también de platos sin cambio,
 * cuando se regenera el plan entero) quedan obsoletos en el tablero, con motivo y evento. Devuelve si cambió algo.
 */
export function obsoletarDescartados(e: Estado, fecha: string): boolean {
  const gen = e.exp.generacion;
  if (!gen?.descartados) return false;
  const shas = (g: Pick<GeneracionDeReel, 'fotogramas' | 'videos'>) => [...g.fotogramas.map(f => f.normalizado.sha256), ...g.videos.flatMap(v => (v.bruto ? [v.bruto.sha256] : []))];
  const vigentes = new Set(shas(gen));
  const descartados = new Set(shas(gen.descartados).filter(sha => !vigentes.has(sha)));
  const ids = e.comanda.tablero.activos
    .filter(a => !a.obsoleto && descartados.has(a.sha256)
      && (a.procedencia.tipo === 'fotograma_nano' || a.procedencia.tipo === 'bruto_magi' || a.procedencia.fuente === 'composicion-documental'))
    .map(a => a.activoId);
  if (!ids.length) return false;
  const r = invalidarActivos(e.comanda.tablero, ids, 'descartado por un reinicio de la generación: ya no es de la versión vigente', fecha);
  e.comanda = { ...e.comanda, tablero: r.tablero };
  e.eventos.push(...deTablero(r.eventos, 'productor'));
  return true;
}

export const vigentesDeTipo = (c: ComandaDeReel, tipo: ActivoDeReel['procedencia']['tipo']) =>
  c.tablero.activos.filter(a => a.procedencia.tipo === tipo && !a.obsoleto);

export function obsoletarRotulosRetirados(e: Estado, fecha: string): void {
  const retirados = new Set((e.comanda.mezcla.rotulosRetirados ?? []).map(id => `mezcla:${id}`));
  if (!retirados.size) return;
  const ids = vigentesDeTipo(e.comanda, 'rotulo')
    .filter(a => a.procedencia.fuente !== undefined && retirados.has(a.procedencia.fuente))
    .map(a => a.activoId);
  if (!ids.length) return;
  const r = invalidarActivos(e.comanda.tablero, ids, 'rótulo retirado de la mezcla', fecha);
  e.comanda = { ...e.comanda, tablero: r.tablero };
  e.eventos.push(...deTablero(r.eventos, 'productor'));
}

export function encolar(e: Estado, peticion: z.input<typeof PeticionEnCola>): PeticionEnCola {
  aplicar(e, encolarPeticion(e.comanda, peticion));
  return e.comanda.peticiones.find(p => p.id === peticion.id)!;
}

export function bloquear(e: Estado, bloqueo: Omit<BloqueoDeComanda, 'fecha'>, fecha: string): void {
  e.prod = { ...e.prod, bloqueo: { ...bloqueo, fecha } };
  e.eventos.push({ tipo: 'comanda_bloqueada', quien: 'productor', registro: 'PARADA', motivo: bloqueo.motivo, peticionId: bloqueo.peticionId } as { tipo: string });
}

export function desbloquearSiResuelta(e: Estado, peticionId: string): void {
  const b = e.prod.bloqueo;
  if (!b || b.peticionId !== peticionId) return;
  if (b.reanudarEn && e.comanda.paso === 'bloqueado') e.comanda = { ...e.comanda, paso: b.reanudarEn };
  e.prod = { ...e.prod, bloqueo: undefined };
}

export function analisisDe(prod: ProduccionDeReel): AnalisisDeReferencia {
  if (!prod.analisis) throw new ErrorDeComanda('FUERA_DE_PASO', 'La comanda aún no tiene análisis de la referencia.');
  return AnalisisDeReferencia.parse((prod.analisis.resultado as unknown as ResultadoDelAnalista).analisis);
}
// El lote y el plan los produjo y validó la etapa de dirección; aquí solo se recuperan del expediente.
export const loteDe = (prod: ProduccionDeReel) => prod.lote?.lote as unknown as LoteDeConceptosReel | undefined;
export const planDe = (prod: ProduccionDeReel) => prod.plan?.plan as unknown as PlanDeDireccionReel | undefined;

export async function existe(ruta: string): Promise<boolean> {
  return stat(ruta).then(() => true, () => false);
}

/** Escribe un JSON nuevo (nunca sobrescribe) y devuelve su ruta y SHA-256. */
export async function escribirNuevo(ruta: string, datos: unknown): Promise<{ ruta: string; sha256: string }> {
  await mkdir(resolve(ruta, '..'), { recursive: true });
  if (!(await existe(ruta))) await writeFile(ruta, `${JSON.stringify(datos, null, 2)}\n`, { flag: 'wx' });
  return identidadDeArchivo(ruta);
}

/** Traduce «expediente ocupado» (otra sesión de escritura) a `ErrorDeComanda('TRABAJO_EN_CURSO')` para la web y la CLI. */
export async function enExclusiva<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ExpedienteOcupado) throw new ErrorDeComanda('TRABAJO_EN_CURSO', error.message);
    throw error;
  }
}
