import type { ViaDeConfirmacion } from '../../dominio/brief.js';
import { ErrorDeComanda, caducarPeticion, invalidarPorLectura, mostrarParada } from '../../dominio/reel/comanda.js';
import { huella } from '../../dominio/reel/huella.js';
import { elegirRasgos, leerReferencia, EleccionDeLectura, type LecturaDeReferencia } from '../../dominio/reel/lecturaDeReferencia.js';
import { MENSAJE_HUELLA_OBSOLETA } from '../../dominio/reel/tableroDeActivos.js';
import { analisisDe, aplicar, corta, huellasDe, magiEnCurso, type Estado } from './estadoDeComandaReel.js';

export type DecisionDeLectura = EleccionDeLectura & { tipo: 'editar_lectura' | 'confirmar_lectura'; revision: string };

function editable(e: Estado): boolean {
  return e.comanda.paso !== 'bloqueado' && !e.prod.cambiosPendientes.length
    && !e.comanda.entrada.platos.some(p => p.inventario.estado === 'PROPUESTO')
    && !magiEnCurso(e.exp.generacion).length && e.exp.generacion?.solicitud?.parada !== 'conciliacion';
}

export function vistaDeLectura(e: Estado) {
  const actual = e.prod.lecturaReferencia;
  if (!actual) return undefined;
  return { lectura: actual.lectura, huella: actual.huella, confirmada: actual.confirmacion?.huella === actual.huella, editable: editable(e) };
}

export function lecturaConfirmada(e: Estado): LecturaDeReferencia | undefined {
  const actual = e.prod.lecturaReferencia;
  return actual && actual.confirmacion?.huella === actual.huella ? actual.lectura : undefined;
}

function mostrarLectura(e: Estado, fecha: string): void {
  aplicar(e, mostrarParada(e.comanda, 'concepto', huellasDe(e), { fase: 'lectura' }, fecha));
}

/** Los expedientes con lote anterior a R1 conservan sus aprobaciones. */
export function mostrarLecturaSiPendiente(e: Estado, fecha: string): boolean {
  if (!e.prod.lecturaReferencia) {
    if (e.prod.lote) return false;
    const lectura = leerReferencia(analisisDe(e.prod));
    const revision = huella(['lectura-referencia', e.prod.analisis?.huella, lectura]);
    e.prod = { ...e.prod, lecturaReferencia: { lectura, huella: revision }, insumos: { ...e.prod.insumos, lecturaReferencia: revision } };
  }
  if (lecturaConfirmada(e)) return false;
  mostrarLectura(e, fecha);
  return true;
}

export function decidirLectura(e: Estado, d: DecisionDeLectura & { persona: string; via: ViaDeConfirmacion; fecha: string }): void {
  const actual = e.prod.lecturaReferencia;
  if (!actual || !editable(e)) throw new ErrorDeComanda('FUERA_DE_PASO', 'La lectura de la referencia no se puede revisar ahora.');
  if (d.revision !== actual.huella) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  if (d.tipo === 'confirmar_lectura' && (lecturaConfirmada(e) || e.comanda.paradas.concepto.huellaMostrada !== huellasDe(e).concepto)) {
    throw new ErrorDeComanda('FUERA_DE_PASO', 'No hay una lectura pendiente de confirmar.');
  }
  const eleccion = EleccionDeLectura.safeParse({ conservarIds: d.conservarIds, gustoManager: d.gustoManager });
  if (!eleccion.success) throw new ErrorDeComanda('DATOS_NO_VALIDOS', eleccion.error.issues[0]?.message ?? 'La selección de rasgos no es válida.');
  const conocida = new Set([...actual.lectura.mecanismos, ...actual.lectura.recursos].map(r => r.id));
  if (eleccion.data.conservarIds.some(id => !conocida.has(id))) throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'La selección contiene un rasgo ajeno a la lectura.');
  const lectura = elegirRasgos(actual.lectura, eleccion.data);
  if (d.tipo === 'editar_lectura' && lectura.gustoManager === actual.lectura.gustoManager
    && huella(lectura.conservarIds) === huella(actual.lectura.conservarIds)) return;
  const revision = huella(lectura) === huella(actual.lectura) ? actual.huella : huella([actual.huella, lectura]);
  const { persona, via, fecha } = d;
  if (d.tipo === 'editar_lectura') {
    const lote = e.prod.lote && `lote:${corta(e.prod.lote.huella)}:`;
    const argon = e.prod.argonPendiente?.peticionId;
    const motivo = 'cambió la lectura de la referencia';
    for (const p of e.comanda.peticiones) {
      const gastoDeGeneracion = p.origen === 'generacion' && p.id.startsWith('gasto:') && p.estado === 'pendiente';
      if ((lote && p.id.startsWith(lote)) || gastoDeGeneracion || (p.id === argon && !e.prod.peticionesUsadas.includes(p.id))) {
        aplicar(e, caducarPeticion(e.comanda, p.id, motivo, fecha));
      }
    }
    aplicar(e, invalidarPorLectura(e.comanda, fecha));
    e.prod = { ...e.prod, lote: undefined, plan: undefined, replan: undefined, montaje: undefined,
      gastoEstimado: undefined, argonPendiente: undefined, bloqueo: undefined,
      insumos: { analisis: e.prod.insumos.analisis, lecturaReferencia: revision },
      lecturaReferencia: { lectura, huella: revision },
    };
    mostrarLectura(e, fecha);
  } else {
    const { huellaMostrada: _mostrada, ...parada } = e.comanda.paradas.concepto;
    e.comanda = { ...e.comanda, paso: 'direccion', paradas: { ...e.comanda.paradas, concepto: parada } };
    e.prod = { ...e.prod, insumos: { ...e.prod.insumos, lecturaReferencia: revision },
      lecturaReferencia: { lectura, huella: revision, confirmacion: { huella: revision, persona, via, fecha } },
    };
  }
  e.eventos.push({ tipo: d.tipo === 'editar_lectura' ? 'lectura_editada' : 'lectura_confirmada', quien: 'usuario',
    registro: d.tipo === 'editar_lectura' ? 'DECISION' : 'CONFIRMACION', huella: revision, persona, via,
    motivo: `Lectura de la referencia ${d.tipo === 'editar_lectura' ? 'editada' : 'confirmada'} por ${persona}.`,
  } as { tipo: string });
}
