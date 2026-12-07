import { aplicarCambioDeBrief, caducarPeticion, ErrorDeComanda } from '../../dominio/reel/comanda.js';
import { Texto } from '../../dominio/reel/contratos/comun.js';
import { MENSAJE_HUELLA_OBSOLETA } from '../../dominio/reel/tableroDeActivos.js';
import { aplicar, huellasDe, magiEnCurso, type Estado } from './estadoDeComandaReel.js';

export function editarBrief(e: Estado, d: { revision: string; nota: string; persona: string; via: string; fecha: string }) {
  const bloqueo = e.prod.bloqueo?.peticionId;
  if (!e.prod.analisis || e.prod.cambiosPendientes.length || magiEnCurso(e.exp.generacion).length
    || e.exp.generacion?.solicitud?.parada === 'conciliacion'
    || (bloqueo && !bloqueo.startsWith('direccion:') && !bloqueo.startsWith('lote:') && !bloqueo.startsWith('gasto:'))) {
    throw new ErrorDeComanda('FUERA_DE_PASO', 'Resuelve primero la tarea pendiente y conserva la referencia analizada.');
  }
  if (d.revision !== huellasDe(e).concepto) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
  const nota = Texto.safeParse(d.nota);
  if (!nota.success) throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'El brief está vacío.');
  if (nota.data === e.comanda.entrada.nota) return;
  const motivo = 'cambió el brief';
  for (const p of e.comanda.peticiones) {
    if (p.estado === 'pendiente' && ['lote:', 'direccion:', 'gasto:', 'argon:'].some(prefijo => p.id.startsWith(prefijo))) {
      aplicar(e, caducarPeticion(e.comanda, p.id, motivo, d.fecha));
    }
  }
  aplicar(e, aplicarCambioDeBrief(e.comanda, nota.data, d.fecha));
  e.prod = {
    ...e.prod, lote: undefined, plan: undefined, replan: undefined, montaje: undefined, bloqueo: undefined,
    gastoEstimado: undefined, argonPendiente: undefined,
    insumos: { analisis: e.prod.insumos.analisis, lecturaReferencia: e.prod.insumos.lecturaReferencia },
  };
  const evento = { tipo: 'brief_editado', quien: 'usuario', registro: 'DECISION', persona: d.persona, via: d.via, motivo };
  e.eventos.push(evento);
}
