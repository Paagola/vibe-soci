/**
 * Fase 9 · interfaz · Lo ya decidido de una comanda de reel, para la vista web. La `VistaDeComanda` del Productor solo
 * trae el contenido de la parada pendiente; al aprobar, el lienzo dejaría de poder enseñar el abanico de conceptos, el
 * inventario confirmado o el informe de los críticos. Esta proyección mínima lo saca del expediente (el contenido que se
 * mostró en cada parada aprobada y las fichas confirmadas de la entrada) sin tocar el Productor.
 * También marca la petición de conciliación vigente con lo que concilia (vídeo o fotograma), para ofrecer las
 * resoluciones que admite.
 */
import type { VistaDeComanda } from '../aplicacion/productor/comandaReel.js';
import type { ExpedienteDeReel } from '../dominio/reel/expediente.js';
import { RevisionCreativa } from '../dominio/reel/revisionCreativa.js';

type Json = Record<string, unknown>;
const objeto = (x: unknown): Json | undefined => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Json) : undefined);
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

export interface ConceptoResumido {
  id: string; titular: string; gancho: string; mecanismo: string;
  conserva?: string[]; cambia?: string[]; porQueCambia?: string;
}
export interface DecididoDelReel {
  /** Parada 1 aprobada: el concepto elegido y el lote del que salió. */
  concepto?: { conceptoId?: string; conceptos: ConceptoResumido[]; persona: string; fecha: string };
  /** Inventarios ya confirmados por plato. */
  inventarios: { platoId: string; nombre: string; estado: string; elementos: unknown[] }[];
  /** El gasto estimado que se aprobó con el concepto. */
  gastoAprobado?: Json;
  /** Parada 4 aprobada: el informe de los críticos y las desviaciones aceptadas del máster aprobado. */
  master?: { version?: number; informes: { fidelidad?: unknown; editorial?: unknown }; desviacionesAceptadas: unknown[]; validador?: unknown; revisionCreativa?: RevisionCreativa };
}

export function decididoDelReel(exp: ExpedienteDeReel): DecididoDelReel {
  const comanda = exp.comanda;
  const r: DecididoDelReel = { inventarios: [] };
  if (!comanda) return r;
  for (const p of comanda.entrada.platos) {
    if (p.inventario.estado !== 'CONFIRMADO') continue;
    r.inventarios.push({ platoId: p.platoId, nombre: p.nombre, estado: p.inventario.estado, elementos: p.inventario.elementos });
  }
  const concepto = comanda.paradas.concepto;
  const cc = objeto(concepto.contenido);
  if (concepto.aprobacion && cc) {
    const conceptos = lista(objeto(cc.lote)?.conceptos).map(objeto).filter((c): c is Json => Boolean(c)).map((c) => ({
      id: String(c.id), titular: String(c.titular ?? ''), gancho: String(c.gancho ?? ''), mecanismo: String(c.mecanismo ?? ''),
      ...(Array.isArray(c.conserva) ? { conserva: c.conserva.filter((v): v is string => typeof v === 'string') } : {}),
      ...(Array.isArray(c.cambia) ? { cambia: c.cambia.filter((v): v is string => typeof v === 'string') } : {}),
      ...(typeof c.porQueCambia === 'string' ? { porQueCambia: c.porQueCambia } : {}),
    }));
    r.concepto = {
      ...(concepto.aprobacion.conceptoId ? { conceptoId: concepto.aprobacion.conceptoId } : {}),
      conceptos, persona: concepto.aprobacion.persona, fecha: concepto.aprobacion.fecha,
    };
    const gasto = objeto(cc.gastoEstimado);
    if (gasto) r.gastoAprobado = gasto;
  }
  const master = comanda.paradas.master;
  const cm = objeto(master.contenido);
  if (master.aprobacion && cm) {
    const informes = objeto(cm.informes);
    const version = objeto(cm.master)?.version;
    const revision = RevisionCreativa.safeParse(cm.revisionCreativa);
    r.master = {
      ...(typeof version === 'number' ? { version } : {}),
      informes: { fidelidad: informes?.fidelidad, editorial: informes?.editorial },
      desviacionesAceptadas: lista(cm.desviacionesAceptadas),
      ...(cm.validador ? { validador: cm.validador } : {}),
      ...(revision.success ? { revisionCreativa: revision.data } : {}),
    };
  }
  return r;
}

type Peticion = VistaDeComanda['peticiones'][number];
const PREFIJO_CONCILIACION = 'generacion:conciliacion:';

/** Las peticiones de la vista; la de conciliación vigente lleva `conciliacion.objeto` (`video` admite indicar el
 * trabajo remoto o su ausencia; `foto`, regenerar el fotograma). */
export function proyectarPeticiones(exp: Pick<ExpedienteDeReel, 'generacion'>, peticiones: Peticion[]): (Peticion & { conciliacion?: { objeto: 'video' | 'foto' } })[] {
  const solicitud = exp.generacion?.solicitud;
  const tipo = solicitud?.parada === 'conciliacion' ? solicitud.objeto?.tipo : undefined;
  return peticiones.map((p) => (tipo && p.estado === 'pendiente' && p.id.startsWith(PREFIJO_CONCILIACION) ? { ...p, conciliacion: { objeto: tipo } } : p));
}
