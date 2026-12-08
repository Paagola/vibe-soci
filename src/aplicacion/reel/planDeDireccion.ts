import { cotejarPropuestaFoto, cotejarTextos } from '../../dominio/cotejo.js';
import { normalizarTexto } from '../../dominio/inventario.js';
import { luzSolicitada, pautaDeLuz } from '../../dominio/luzFotografica.js';
import { hechosDelInventarioParaPrompt, textoDeMarca } from '../../dominio/promptFiel.js';
import type { BorradorDeDireccionReel, PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { camaraDelContrato, FPS_ENCARGO, framesDe, transicionNormalizada, type EncargoDeReel } from '../../dominio/reel/encargo.js';
import { motivosDeFaseA } from '../../dominio/reel/modelosDeVideo.js';
import { agruparPlanosMagi } from '../../dominio/reel/multitoma.js';
import { ShotContract } from '../../dominio/reel/contratos/index.js';
import type { EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';
import { esDesviacionDeAparicion, etiquetaDePlano, mascarasDeCelda, rotulosDeCelda } from './escaletaDeDireccion.js';
import { claveDeCelda, precompilarDireccion } from './obligacionesDeDireccion.js';
import { compilarPromptMagi } from './promptMagi.js';
import { resolverRotulos, type BibliotecaTipograficaReel } from './tipografiaDeReel.js';

export function cotejarDireccion(entrada: EntradaDireccionReel, textos: readonly string[], nombres: readonly string[]): void {
  const { inventario, brief } = entrada;
  const problemas = [
    ...cotejarPropuestaFoto(inventario, brief.nota, { elementos: inventario.elementos, tomas: nombres }),
    ...cotejarTextos([...textos, ...nombres], { nota: brief.nota, elementos: inventario.elementos, marca: textoDeMarca(brief.marca) }),
  ];
  if (problemas.length) throw new Error(problemas.join('\n'));
}

function construirPrompts(contrato: ShotContract, hechos: string, pauta: string): PlanDeDireccionReel['planos'][number]['prompts'] {
  const { camera, movimientoSujeto, continuity, exclusions, textSafeArea } = contrato;
  const comun = [hechos, pauta, `Encuadre: ${camera.size}. Ángulo: ${camera.angle}.`,
    `Deja espacio para componer los rótulos después: ${textSafeArea}. Conserva la imagen limpia, sin texto incrustado.`,
    ...continuity, ...exclusions.map(regla => `Exclusión: ${regla}`)];
  const fotograma = [...comun, `Estado inicial: ${contrato.initialState}.`].join('\n');
  if (contrato.medio === 'foto') return { fotograma };
  if (contrato.magiEnIngles) return { fotograma, movimiento: compilarPromptMagi(contrato) };
  const salida = movimientoSujeto.salidaCompleta
    ? `El sujeto sale por completo del cuadro${movimientoSujeto.antesDelFrame ? ` antes del fotograma ${movimientoSujeto.antesDelFrame}` : ''}.`
    : 'Conserva al sujeto en cuadro.';
  const movimiento = [...comun, `Comienza en el fotograma de entrada: ${contrato.initialState}.`,
    `Acción: ${contrato.action}. Dirección del sujeto: ${movimientoSujeto.direccion}. Contacto: ${movimientoSujeto.contacto}.`,
    `Movimiento de cámara: ${camera.movement}.`, salida, `Termina en: ${contrato.finalState}.`,
    ...movimientoSujeto.prohibiciones, ...contrato.acceptanceCriteria].join('\n');
  return { fotograma, movimiento };
}

export function promptsDelPlanoEditado(plano: PlanDeDireccionReel['planos'][number], inventario: EntradaDireccionReel['inventario']) {
  const nombres = new Set(plano.elementos.map(normalizarTexto));
  const hechos = hechosDelInventarioParaPrompt(inventario.elementos.filter(e => nombres.has(normalizarTexto(e.nombre))));
  return construirPrompts(plano.contrato, `Inventario confirmado para el plano: ${hechos.elementos}. ${hechos.recuento}`, plano.pautaDeLuz.pauta);
}

function idsUnicos(ids: string[], tipo: string): Set<string> {
  const unicos = new Set(ids);
  if (unicos.size !== ids.length) throw new Error(`Hay identificadores de ${tipo} repetidos.`);
  return unicos;
}

function describeZoomSobreFoto(texto: string): boolean {
  const afirmaciones = normalizarTexto(texto).replace(
    /\b(?:sin|evita(?:r)?|prohibid[oa])\s+(?:hacer\s+|usar\s+)?(?:zoom|acercamiento)\b/g, '',
  );
  const zoom = '\\b(?:zoom|acercamiento)\\b';
  const foto = '\\b(?:foto(?:grafia)?|imagen fija)\\b';
  return new RegExp(`${zoom}[^.;,]{0,30}${foto}|${foto}[^.;,]{0,30}${zoom}`).test(afirmaciones);
}

/** Ajusta solo los insertos fijos. Conserva el orden de escaleta y la duración de los gestos en vídeo. */
export function encadenarTomasCompactas(planos: BorradorDeDireccionReel['planos'], duracionS: number) {
  const fps = 25;
  const total = Math.round(duracionS * fps);
  const videos = planos.filter(p => p.contrato.medio === 'video');
  const fotos = planos.filter(p => p.contrato.medio === 'foto');
  const disponible = total - videos.reduce((suma, p) => suma + p.contrato.duration.targetFrames, 0);
  if (!fotos.length ? disponible !== 0 : disponible < fotos.length) {
    throw new Error(`La escaleta necesita una foto para completar el montaje o más espacio para el vídeo: ${disponible} frames disponibles para ${fotos.length} insertos.`);
  }
  const pesoTotal = fotos.reduce((suma, p) => suma + p.contrato.duration.targetFrames, 0);
  const extras = disponible - fotos.length;
  let inicioFrame = 0;
  let pesoAcumulado = 0;
  let extraAnterior = 0;
  return planos.map(plano => {
    const { contrato } = plano;
    let targetFrames = contrato.duration.targetFrames;
    if (contrato.medio === 'foto') {
      pesoAcumulado += targetFrames;
      const extra = Math.round(pesoAcumulado * extras / pesoTotal);
      targetFrames = 1 + extra - extraAnterior;
      extraAnterior = extra;
    }
    const resultado = { ...plano, inicioFrame, contrato: { ...contrato, duration: { fps, targetFrames } } };
    inicioFrame += targetFrames;
    return resultado;
  });
}

/** La tipografía de marca del encargo sustituye la fuente de todos los rótulos y conserva su cuerpo, posición, aparición y salida. */
export function aplicarTipografiaDeMarca<R extends { spec: PlanDeDireccionReel['rotulos'][number]['spec'] }>(
  rotulos: readonly R[], tipografia: EncargoDeReel['tipografia'],
): R[] {
  if (!tipografia) return [...rotulos];
  return rotulos.map(r => ({
    ...r,
    spec: { ...r.spec, familia: tipografia.familia, archivo: tipografia.archivo,
      ...(tipografia.peso !== undefined ? { peso: tipografia.peso } : {}), ...(tipografia.color ? { color: tipografia.color } : {}) },
  }));
}

/**
 * Con encargo (SOCI-58) el código es dueño de la línea de tiempo: el Director aporta el contenido de cada plano (acción,
 * estados, prompts) y aquí se fijan los fotogramas, la cámara, las fuentes y la transición pedidos. Un plan que no trae
 * exactamente los planos pedidos, o con otro medio, se devuelve al Director con el motivo.
 */
export function aplicarEncargo<T extends BorradorDeDireccionReel['planos'][number]>(
  planos: readonly T[], encargo: EncargoDeReel, activos: readonly string[],
): Array<T & { transicion?: ReturnType<typeof transicionNormalizada> }> {
  const errores: string[] = [];
  const porId = new Map(planos.map(p => [p.contrato.shotId, p]));
  const pedidos = new Set(encargo.planos.map(p => p.planoId));
  for (const p of planos) {
    if (!pedidos.has(p.contrato.shotId)) errores.push(`El plano ${p.contrato.shotId} no está en el encargo: usa como shotId el planoId pedido.`);
  }
  if (planos.length !== porId.size) errores.push('Hay planos con el mismo shotId.');
  let inicioFrame = 0;
  const resultado = encargo.planos.map((pedido, i) => {
    const plano = porId.get(pedido.planoId);
    if (!plano) {
      errores.push(`Falta el plano ${pedido.planoId} del encargo (shotId igual al planoId).`);
      return undefined;
    }
    if (plano.contrato.medio !== pedido.medio) {
      errores.push(`${pedido.planoId}.medio: el encargo pide ${pedido.medio === 'video' ? 'vídeo' : 'foto'}.`);
    }
    const sourceAssets = activos.filter(a => a === `foto:${pedido.platoId}` || a.startsWith(`ref:${pedido.platoId}:`));
    if (!sourceAssets.length) errores.push(`${pedido.planoId}.platoId: el plato ${pedido.platoId} no tiene foto en la comanda.`);
    // El último plano absorbe el redondeo: la suma exacta es la duración final pedida (el control de entrega es de 12 a 15 s).
    const ultimo = i === encargo.planos.length - 1;
    const targetFrames = ultimo ? framesDe(encargo.duracionFinalS) - inicioFrame : framesDe(pedido.duracionS);
    const siguiente = i < encargo.planos.length - 1;
    const transicion = siguiente ? transicionNormalizada(pedido.transicionSalida) : undefined;
    const { contrato } = plano;
    const nuevo = {
      ...plano, inicioFrame,
      contrato: { ...contrato, duration: { targetFrames, fps: FPS_ENCARGO }, camera: camaraDelContrato(pedido.camara), sourceAssets, subjectIdentity: pedido.platoId },
      ...(transicion ? { transicion } : {}),
    };
    inicioFrame += targetFrames;
    return nuevo;
  });
  if (errores.length) throw new Error(errores.join('\n'));
  return resultado as Array<T & { transicion?: ReturnType<typeof transicionNormalizada> }>;
}

export function compilarDireccion(
  entrada: EntradaDireccionReel, conceptoId: string, borrador: BorradorDeDireccionReel, biblioteca: BibliotecaTipograficaReel,
  obligaciones = precompilarDireccion(entrada),
): PlanDeDireccionReel {
  const { rotulos, riesgo, desviaciones } = borrador;
  const { encargo } = entrada;
  // Con encargo, los planos los fija el encargo y el montaje es de lienzo único: no rigen los máximos de la producción compacta.
  const compacta = encargo ? undefined : obligaciones.produccionCompacta;
  const planos = encargo ? aplicarEncargo(borrador.planos, encargo, entrada.brief.activos ?? [])
    : compacta ? encadenarTomasCompactas(borrador.planos, entrada.referencia.fuente.duracion) : borrador.planos;
  const brutos = agruparPlanosMagi(planos, Boolean(compacta) || Boolean(encargo));
  const tramos = new Map(entrada.referencia.tramos.map(t => [t.id, t]));
  const idsPlano = idsUnicos(planos.map(p => p.contrato.shotId), 'plano');
  const idsRotulo = idsUnicos(rotulos.map(r => r.id), 'rótulo');
  const video = planos.some(p => p.contrato.medio === 'video');
  const tomaDeControl = planos.find(p => p.contrato.shotId === riesgo.shotId);
  if (!tomaDeControl || (video && tomaDeControl.contrato.medio !== 'video')) {
    throw new Error('El control de 4 s requiere identificar un plano de riesgo del plan, en vídeo si lo hay.');
  }

  const representados = new Set(planos.map(claveDeCelda));
  const celdas = new Map(obligaciones.celdas.map(c => [claveDeCelda(c), c]));
  if (compacta) {
    const videos = planos.filter(p => p.contrato.medio === 'video');
    if (planos.length > compacta.planos || brutos.length > compacta.videos
      || videos.some(({ contrato: { duration } }) => duration.targetFrames / duration.fps > compacta.segundosMaximosPorVideo)) {
      throw new Error(`Producción compacta: máximo ${compacta.planos} planos, ${compacta.videos} brutos de vídeo y ${compacta.segundosMaximosPorVideo} s montados por bruto.`);
    }
  }
  if (entrada.faseA) {
    const motivos = motivosDeFaseA(planos, brutos.length);
    if (motivos.length) throw new Error(motivos.join(' '));
  }
  for (const celda of encargo ? [] : celdas.values()) {
    if (!representados.has(claveDeCelda(celda)) && !desviaciones.some(d =>
      d.tipo === 'omision_tramo' && d.tramoId === celda.tramoId && (d.bandaId === undefined || d.bandaId === celda.bandaId))) {
      throw new Error(`${celda.tramoId}/${celda.bandaId} necesita un plano o una desviación anotada.`);
    }
  }
  for (const d of desviaciones) {
    const valida = d.tipo === 'medio' ? idsPlano.has(d.shotId)
      : d.tipo === 'tipografia' ? idsRotulo.has(d.rotuloId)
      : d.tipo === 'omision_rotulo' ? Boolean(entrada.referencia.tipografia[d.medida]) && !rotulos.some(r => r.medida === d.medida)
      : d.tipo === 'omision_tramo' ? tramos.has(d.tramoId) && (d.bandaId
        ? celdas.has(claveDeCelda({ tramoId: d.tramoId, bandaId: d.bandaId })) && !representados.has(claveDeCelda({ tramoId: d.tramoId, bandaId: d.bandaId }))
        : !planos.some(p => p.tramoId === d.tramoId))
      : d.tipo === 'aparicion_rotulo' ? esDesviacionDeAparicion(d, celdas.get(claveDeCelda(d)), borrador) && representados.has(claveDeCelda(d))
      : tramos.get(d.tramoId)?.porBanda.some(b => !d.bandaId || b.bandaId === d.bandaId);
    if (!valida) throw new Error(`Desviación ${d.tipo} con destino inexistente o contradictorio.`);
  }

  const hechosDisponibles = new Map(entrada.inventario.elementos.map(e => [normalizarTexto(e.nombre), e]));
  const activos = new Set(obligaciones.activos);
  const errores: string[] = [];
  for (const p of planos) {
    const { contrato } = p;
    const etiqueta = etiquetaDePlano({ ...p, shotId: contrato.shotId });
    const celda = celdas.get(claveDeCelda(p));
    if (!celda) {
      errores.push(`${etiqueta}.tramoId/bandaId inexistentes.`);
      continue;
    }
    contrato.sourceAssets.forEach((activo, i) => {
      if (!activos.has(activo)) errores.push(`${etiqueta}.sourceAssets[${i}]: «${activo}» es un activo ausente del brief y la referencia.`);
    });
    for (const rotulo of rotulosDeCelda(celda, borrador)) {
      if (!contrato.capas.texto.includes(rotulo.id)) errores.push(`${etiqueta}.capas.texto: falta el rótulo medido ${rotulo.id}.`);
    }
    for (const rotulo of mascarasDeCelda(celda, borrador)) {
      if (!contrato.capas.sujeto?.mascaraRef) {
        errores.push(`${etiqueta}.capas.sujeto.mascaraRef: el rótulo ${rotulo.id} al paso necesita capas y máscara.`);
      }
    }
  }
  if (errores.length) throw new Error(errores.join('\n'));
  cotejarDireccion(entrada, rotulos.map(r => r.texto), []);
  if (encargo?.tipografia) {
    const { familia, archivo } = encargo.tipografia;
    if (!biblioteca.catalogo.listar().some(f => f.familia === familia && f.archivo === archivo)) {
      throw new Error(`La tipografía de marca ${familia} (${archivo}) no está en el catálogo tipográfico.`);
    }
  }
  const rotulosCompilados = aplicarTipografiaDeMarca(resolverRotulos(entrada, borrador, biblioteca), encargo?.tipografia);
  const aparicionesNuevas = new Set(rotulosCompilados
    .filter(r => r.spec.aparicion.tipo === 'al_paso_de' && !r.medidaOriginal?.apareceAlPasoDe)
    .map(r => r.id));
  const resultado = planos.map((plano): PlanDeDireccionReel['planos'][number] => {
    const tramo = tramos.get(plano.tramoId);
    const banda = tramo?.porBanda.find(b => b.bandaId === plano.bandaId);
    if (!tramo || !banda) throw new Error(`Tramo o banda inexistente para el plano ${plano.contrato.shotId}.`);
    const { contrato } = plano;
    const zoomSobreFoto = [contrato.initialState, contrato.action, contrato.finalState, contrato.camera.movement]
      .some(describeZoomSobreFoto);
    if (celdas.get(claveDeCelda(plano))?.medio === 'video' && (contrato.medio !== 'video' || zoomSobreFoto)
      && !desviaciones.some(d => d.tipo === 'medio' && d.shotId === contrato.shotId)) {
      throw new Error(`El tramo ${tramo.id} procede de vídeo y exige vídeo en ${contrato.shotId} o una desviación de medio anotada.`);
    }
    if (contrato.capas.texto.some(id => !idsRotulo.has(id))) {
      throw new Error(`Las capas del plano ${contrato.shotId} usan un rótulo sin texto cotejado.`);
    }
    cotejarDireccion(entrada, [
      contrato.storyFunction, contrato.subjectIdentity, contrato.initialState, contrato.action, contrato.finalState,
      ...(encargo ? [] : Object.values(contrato.camera)), ...contrato.continuity, contrato.textSafeArea, ...contrato.exclusions,
      contrato.movimientoSujeto.contacto, ...contrato.movimientoSujeto.prohibiciones, ...contrato.acceptanceCriteria,
      ...Object.values(contrato.magiEnIngles ?? {}).flat(),
    ], plano.elementos);
    const elementos = [...new Set(plano.elementos.map(normalizarTexto))].map(nombre => hechosDisponibles.get(nombre)!);
    const inventario = hechosDelInventarioParaPrompt(elementos);
    const hechos = `Inventario confirmado para el plano: ${inventario.elementos}. ${inventario.recuento}`;
    const lectura = banda.ficha.lecturaFotografica.luz;
    const modo = luzSolicitada(lectura) ?? (/\bventana\b/i.test(lectura) ? 'NATURAL' : 'ESTUDIO');
    const pauta = pautaDeLuz(modo);
    const completo = ShotContract.parse({ ...contrato, lighting: { source: lectura, mustPreserve: true, modo } });
    const alPasoMedidos = mascarasDeCelda(celdas.get(claveDeCelda(plano))!, borrador).map(r => r.id);
    const rotulosAlPaso = contrato.capas.texto.filter(id => alPasoMedidos.includes(id) || aparicionesNuevas.has(id));
    return { ...plano, rotulosAlPaso, elementos: elementos.map(e => e.nombre), contrato: completo,
      pautaDeLuz: { modo, lectura, pauta }, prompts: construirPrompts(completo, hechos, pauta) };
  });
  return { reelId: entrada.reelId, revisionHash: entrada.revisionHash, conceptoId, ...(compacta || encargo ? { montajeCompacto: true } : {}),
    planos: resultado.sort((a, b) => a.inicioFrame - b.inicioFrame),
    rotulos: rotulosCompilados, desviaciones, riesgo: { ...riesgo, duracionSegundos: 4 } };
}
