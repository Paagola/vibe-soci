import { z } from 'zod';
import { normalizarTexto } from '../../dominio/inventario.js';
import type { EncargoDeReel } from '../../dominio/reel/encargo.js';
import {
  EscaletaDeDireccion, FotografiaDeDireccion, type BorradorDeDireccionReel,
} from '../../dominio/reel/contratos/direccion.js';
import { claveDeCelda, type ObligacionesDeDireccion } from './obligacionesDeDireccion.js';

type Plano = EscaletaDeDireccion['planos'][number];
type Celda = ObligacionesDeDireccion['celdas'][number];
export const etiquetaDePlano = (p: Pick<Plano, 'tramoId' | 'bandaId' | 'shotId'>) => `${p.tramoId}/${p.bandaId} · ${p.shotId}`;

export function rotulosDeCelda(celda: Celda, escaleta: Pick<EscaletaDeDireccion, 'rotulos' | 'desviaciones'>) {
  return escaleta.rotulos.filter(r => r.medida !== undefined && (celda.rotulosMedidos.includes(r.medida)
    || (celda.rotulosPorAsignar.includes(r.medida) && r.celdas?.some(c => claveDeCelda(c) === claveDeCelda(celda)))));
}

export function mascarasDeCelda(celda: Celda, escaleta: Pick<EscaletaDeDireccion, 'rotulos' | 'desviaciones'>) {
  return rotulosDeCelda(celda, escaleta).filter(r => [...celda.rotulosAlPaso, ...celda.posiblesRotulosAlPaso].includes(r.medida!) && !escaleta.desviaciones.some(d =>
    d.tipo === 'aparicion_rotulo' && d.medida === r.medida && claveDeCelda(d) === claveDeCelda(celda)));
}

export function esDesviacionDeAparicion(
  { medida }: { medida: number }, celda: Celda | undefined, escaleta: Pick<EscaletaDeDireccion, 'rotulos' | 'desviaciones'>,
) {
  return celda && [...celda.rotulosAlPaso, ...celda.posiblesRotulosAlPaso].includes(medida)
    && rotulosDeCelda(celda, escaleta).some(r => r.medida === medida);
}

export function esquemaDeEscaleta(obligaciones: ObligacionesDeDireccion) {
  return EscaletaDeDireccion.extend({
    planos: EscaletaDeDireccion.shape.planos.describe(
      'Respeta las obligaciones de cada celda o declara la desviación con su destino exacto. '
      + JSON.stringify(obligaciones.celdas)),
    rotulos: EscaletaDeDireccion.shape.rotulos.describe(
      'Usa estos índices medidos, o declara omision_rotulo. ' + JSON.stringify(obligaciones.rotulos)),
  });
}

export function validarEscaleta(escaleta: EscaletaDeDireccion, obligaciones: ObligacionesDeDireccion, encargo?: EncargoDeReel) {
  const { planos, rotulos, desviaciones } = escaleta;
  const celdas = new Map(obligaciones.celdas.map(c => [claveDeCelda(c), c]));
  const cubiertas = new Set(planos.map(claveDeCelda));
  const elementos = new Set(obligaciones.elementos.map(normalizarTexto));
  const ids = new Set<string>();
  const errores: string[] = [];
  const compacta = encargo ? undefined : obligaciones.produccionCompacta;
  const brutos = new Set(planos.filter(p => p.medio === 'video').map(p => p.grupoMagi ? `grupo:${p.grupoMagi}` : `plano:${p.shotId}`));
  if (compacta && (planos.length > compacta.planos || brutos.size > compacta.videos)) {
    errores.push(`Producción compacta: máximo ${compacta.planos} planos y ${compacta.videos} brutos de vídeo.`);
  }
  for (const plano of planos) {
    const celda = celdas.get(claveDeCelda(plano));
    const etiqueta = etiquetaDePlano(plano);
    if (!celda) errores.push(`${etiqueta}.tramoId/bandaId inexistentes.`);
    if (ids.has(plano.shotId)) errores.push(`${etiqueta}.shotId repetido.`);
    ids.add(plano.shotId);
    if (celda?.medio === 'video' && plano.medio !== 'video'
      && !desviaciones.some(d => d.tipo === 'medio' && d.shotId === plano.shotId)) {
      errores.push(`${etiqueta}.medio exige vídeo o una desviación de medio.`);
    }
    for (const nombre of plano.elementos) {
      if (!elementos.has(normalizarTexto(nombre))) errores.push(`${etiqueta}.elementos «${nombre}» fuera del inventario.`);
    }
    for (const id of plano.rotulosNuevos) {
      if (!rotulos.some(r => r.id === id && r.medida === undefined)) {
        errores.push(`${etiqueta}.rotulosNuevos «${id}» no identifica un rótulo nuevo.`);
      }
    }
  }
  if (encargo) {
    const ids = planos.map(p => p.shotId);
    const pedidos = encargo.planos.map(p => p.planoId);
    if (ids.length !== pedidos.length || ids.some((id, i) => id !== pedidos[i])) {
      errores.push(`La escaleta debe traer exactamente los planos del encargo, en este orden: ${pedidos.join(', ')}.`);
    }
    planos.forEach(p => {
      const pedido = encargo.planos.find(x => x.planoId === p.shotId);
      if (pedido && pedido.medio !== p.medio) errores.push(`${p.shotId}.medio: el encargo pide ${pedido.medio === 'video' ? 'vídeo' : 'foto'}.`);
    });
  }
  for (const celda of encargo ? [] : obligaciones.celdas) {
    if (!cubiertas.has(claveDeCelda(celda)) && !desviaciones.some(d =>
      d.tipo === 'omision_tramo' && d.tramoId === celda.tramoId && (d.bandaId === undefined || d.bandaId === celda.bandaId))) {
      errores.push(`${celda.tramoId}/${celda.bandaId} necesita un plano o una desviación omision_tramo.`);
    }
  }
  for (const rotulo of obligaciones.rotulos) {
    const usados = rotulos.filter(r => r.medida === rotulo.medida).length;
    const omitidos = desviaciones.filter(d => d.tipo === 'omision_rotulo' && d.medida === rotulo.medida).length;
    if (usados + omitidos !== 1) errores.push(`rotulos.medida ${rotulo.medida} debe asignarse una vez o declararse omitida.`);
  }
  const tomaDeControl = planos.find(p => p.shotId === escaleta.riesgo.shotId);
  if (!tomaDeControl || (planos.some(p => p.medio === 'video') && tomaDeControl.medio !== 'video')) {
    errores.push(`riesgo.shotId «${escaleta.riesgo.shotId}»: el control de 4 s requiere un plano del guion, en vídeo si lo hay.`);
  }
  const idsRotulo = new Set<string>();
  for (const r of rotulos) {
    if (idsRotulo.has(r.id)) errores.push(`rotulos.${r.id}.id repetido.`);
    idsRotulo.add(r.id);
    const tienePlano = planos.some(p => {
      if (r.medida === undefined) return p.rotulosNuevos.includes(r.id);
      const celda = celdas.get(claveDeCelda(p));
      return celda && rotulosDeCelda(celda, escaleta).includes(r);
    });
    if (!tienePlano) errores.push(`rotulos.${r.id}: requiere una celda visible o una omisión del rótulo medido.`);
    for (const c of r.celdas ?? []) {
      if (r.medida === undefined || !celdas.get(claveDeCelda(c))?.rotulosPorAsignar.includes(r.medida)) {
        errores.push(`rotulos.${r.id}.celdas: ${c.tramoId}/${c.bandaId} no es una celda pendiente de asignación para la medida.`);
      }
    }
    if (r.medida !== undefined && !obligaciones.rotulos[r.medida]) errores.push(`rotulos.${r.id}.medida ${r.medida} no existe.`);
  }
  for (const celda of obligaciones.celdas) {
    if (cubiertas.has(claveDeCelda(celda)) && celda.rotulosPorAsignar.some(medida => rotulos.some(r => r.medida === medida))
      && !rotulosDeCelda(celda, escaleta).length) {
      errores.push(`${celda.tramoId}/${celda.bandaId}.rotulos: asigna un rótulo medido de las celdas candidatas.`);
    }
  }
  for (const [i, d] of desviaciones.entries()) {
    const valida = d.tipo === 'medio' ? ids.has(d.shotId)
      : d.tipo === 'tipografia' ? idsRotulo.has(d.rotuloId)
      : d.tipo === 'omision_rotulo' ? Boolean(obligaciones.rotulos[d.medida]) && !rotulos.some(r => r.medida === d.medida)
      : d.tipo === 'omision_tramo' ? (d.bandaId
        ? celdas.has(claveDeCelda({ tramoId: d.tramoId, bandaId: d.bandaId })) && !cubiertas.has(claveDeCelda({ tramoId: d.tramoId, bandaId: d.bandaId }))
        : obligaciones.celdas.some(c => c.tramoId === d.tramoId) && !planos.some(p => p.tramoId === d.tramoId))
      : d.tipo === 'aparicion_rotulo' ? esDesviacionDeAparicion(d, celdas.get(claveDeCelda(d)), escaleta)
        && cubiertas.has(claveDeCelda(d))
      : obligaciones.celdas.some(c => c.tramoId === d.tramoId && (!d.bandaId || c.bandaId === d.bandaId));
    if (!valida) errores.push(`desviaciones[${i}].${d.tipo}: destino inexistente o contradictorio (${JSON.stringify(d)}).`);
  }
  if (errores.length) throw new Error(errores.join('\n'));
}

export function prepararFotografia(escaleta: EscaletaDeDireccion, obligaciones: ObligacionesDeDireccion) {
  const celdas = new Map(obligaciones.celdas.map(c => [claveDeCelda(c), c]));
  const asignaciones = escaleta.planos.map(p => {
    const celda = celdas.get(claveDeCelda(p))!;
    return {
      shotId: p.shotId, tramoId: p.tramoId, bandaId: p.bandaId,
      texto: [...rotulosDeCelda(celda, escaleta).map(r => r.id), ...p.rotulosNuevos],
      rotulosAlPaso: mascarasDeCelda(celda, escaleta).map(r => r.id),
    };
  });
  const contrato = FotografiaDeDireccion.shape.contratos.element;
  const conMascara = asignaciones.filter(a => a.rotulosAlPaso.length).map(a => a.shotId);
  const esquema = FotografiaDeDireccion.extend({
    contratos: z.array(contrato.extend({
      shotId: contrato.shape.shotId.meta({ enum: asignaciones.map(a => a.shotId) }),
      sourceAssets: z.array(contrato.shape.sourceAssets.element.meta({ enum: obligaciones.activos })).min(1),
    }).meta(conMascara.length ? { allOf: [{
      if: { properties: { shotId: { enum: conMascara } } },
      then: { properties: { capas: { properties: { sujeto: { type: 'object' } } } } },
    }] } : {})).meta({ minItems: asignaciones.length, maxItems: asignaciones.length }).describe(
      'Un contrato por shotId. Los rótulos al paso requieren capas.fondo, capas.sujeto.assetRef y capas.sujeto.mascaraRef.',
    ),
  });
  return { asignaciones, esquema };
}

export function unirDireccion(
  escaleta: EscaletaDeDireccion, fotografia: FotografiaDeDireccion, asignaciones: ReturnType<typeof prepararFotografia>['asignaciones'],
): BorradorDeDireccionReel {
  const contratos = new Map(fotografia.contratos.map(c => [c.shotId, c]));
  const idsEsperados = new Set(escaleta.planos.map(p => p.shotId));
  const errores = fotografia.contratos.flatMap(({ shotId }, i) => {
    if (!idsEsperados.has(shotId)) return [`contratos[${i}].shotId «${shotId}» no existe en la escaleta.`];
    if (fotografia.contratos.findIndex(c => c.shotId === shotId) !== i) return [`contratos[${i}].shotId «${shotId}» está repetido.`];
    return [];
  });
  for (const p of escaleta.planos) {
    if (!contratos.has(p.shotId)) errores.push(`${etiquetaDePlano(p)}.contrato ausente.`);
  }
  if (errores.length) throw new Error(errores.join('\n'));
  const specs = new Map(fotografia.tipografias.map(t => [t.id, t.spec]));
  for (const { id } of fotografia.tipografias) {
    if (!escaleta.rotulos.some(r => r.id === id)) throw new Error(`tipografias.${id}: el rótulo no existe en la escaleta.`);
  }
  if (specs.size !== fotografia.tipografias.length) throw new Error('tipografias.id contiene rótulos repetidos.');
  const planos = escaleta.planos.map(({ shotId, medio, storyFunction, rotulosNuevos: _, ...plano }, i) => {
    const contrato = contratos.get(shotId)!;
    return { ...plano, contrato: { ...contrato, medio, storyFunction, capas: { ...contrato.capas, texto: asignaciones[i]!.texto } } };
  });
  return { ...escaleta, planos, rotulos: escaleta.rotulos.map(r => ({ ...r, spec: specs.get(r.id) })),
    desviaciones: [...escaleta.desviaciones, ...(fotografia.desviacionesTipograficas ?? [])] };

}
