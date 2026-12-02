import { normalizarTexto } from '../../dominio/inventario.js';
import { admiteFoto, pautaDeTomas } from '../../dominio/reel/pautaDeTomas.js';
import type { EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';

interface CoordenadaDeCelda {
  tramoId: string;
  bandaId: string;
}

export function claveDeCelda({ tramoId, bandaId }: CoordenadaDeCelda) {
  return JSON.stringify([tramoId, bandaId]);
}

export function precompilarDireccion({ referencia, brief, inventario }: EntradaDireccionReel) {
  const { fps } = referencia.fuente;
  const tramos = referencia.tramos;
  const celdas = tramos.flatMap(tramo => tramo.porBanda.map(banda => ({
    tramoId: tramo.id, bandaId: banda.bandaId, medio: tramo.medio === 'foto' || admiteFoto(banda) ? 'foto' as const : 'video' as const,
    inicioReferenciaFrame: Math.round(tramo.tIn * fps),
    duracionReferenciaFrames: Math.round(tramo.tOut * fps) - Math.round(tramo.tIn * fps),
    estadoTexto: banda.queHaceElTexto.estado,
  })));
  // Un período de visibilidad termina al salir el rótulo, quedar ausente o aparecer otro.
  const periodos: Array<CoordenadaDeCelda[]> = [];
  for (const { id: bandaId } of referencia.bandas) {
    let actual: CoordenadaDeCelda[] | undefined;
    for (const { tramoId, estadoTexto } of celdas.filter(c => c.bandaId === bandaId)) {
      if (estadoTexto === 'ausente') { actual = undefined; continue; }
      if (!actual || estadoTexto === 'aparece') {
        actual = [];
        periodos.push(actual);
      }
      actual.push({ tramoId, bandaId });
      if (estadoTexto === 'sale') actual = undefined;
    }
  }
  const candidatas = referencia.tipografia.map((medida, indice) => {
    const ancla = medida.tMedicion === undefined ? undefined : tramos.find(t => t.tIn <= medida.tMedicion! && medida.tMedicion! < t.tOut);
    const texto = normalizarTexto(medida.texto);
    const literales = periodos.filter(periodo => periodo.some(c => {
      const ficha = tramos.find(t => t.id === c.tramoId)?.porBanda.find(b => b.bandaId === c.bandaId);
      return texto && normalizarTexto(ficha?.queHaceElTexto.como ?? '').includes(texto);
    }));
    const posibles = periodos.filter(periodo => !medida.bandaId || periodo[0]?.bandaId === medida.bandaId);
    const anclados = posibles.filter(periodo => periodo.some(c => c.tramoId === ancla?.id));
    const conNombre = (anclados.length ? anclados : posibles).filter(periodo => literales.includes(periodo));
    const elegibles = conNombre.length ? conNombre : anclados.length ? anclados : posibles;
    return { medida: indice, texto: medida.texto, apareceAlPasoDe: medida.apareceAlPasoDe,
      candidataUnica: elegibles.length === 1, elegibles: elegibles.flat() };
  });
  const coincidenciasPorCelda = new Map<string, number>();
  for (const r of candidatas.filter(r => r.candidataUnica)) {
    for (const celda of r.elegibles) {
      const clave = claveDeCelda(celda);
      coincidenciasPorCelda.set(clave, (coincidenciasPorCelda.get(clave) ?? 0) + 1);
    }
  }
  const rotulos = candidatas.map(({ candidataUnica, elegibles, ...rotulo }) => ({
    ...rotulo,
    celdasObligatorias: candidataUnica ? elegibles.filter(c => coincidenciasPorCelda.get(claveDeCelda(c)) === 1) : [],
    celdasCandidatas: elegibles,
  }));
  return {
    produccionCompacta: pautaDeTomas(referencia),
    celdas: celdas.map(celda => {
      const asignados = rotulos.filter(r => r.celdasObligatorias.some(c => claveDeCelda(c) === claveDeCelda(celda)));
      const posibles = rotulos.filter(r => !asignados.includes(r) && r.celdasCandidatas.some(c => claveDeCelda(c) === claveDeCelda(celda)));
      return { ...celda,
        rotulosMedidos: asignados.map(r => r.medida),
        rotulosAlPaso: celda.estadoTexto === 'aparece' ? asignados.filter(r => r.apareceAlPasoDe).map(r => r.medida) : [],
        rotulosPorAsignar: posibles.map(r => r.medida),
        posiblesRotulosAlPaso: celda.estadoTexto === 'aparece' ? posibles.filter(r => r.apareceAlPasoDe).map(r => r.medida) : [],
      };
    }),
    rotulos,
    activos: [...new Set([
      ...(brief.activos ?? []), referencia.fuente.rutaLocal,
      ...tramos.flatMap(t => t.fotogramas.map(f => f.rutaLocal)),
    ])],
    elementos: inventario.elementos.map(e => e.nombre),
  };
}

export type ObligacionesDeDireccion = ReturnType<typeof precompilarDireccion>;
