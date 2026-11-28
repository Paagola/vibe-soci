import { cotejarPropuestaFoto, cotejarTextos } from '../../dominio/cotejo.js';
import { normalizarTexto } from '../../dominio/inventario.js';
import { luzSolicitada, pautaDeLuz } from '../../dominio/luzFotografica.js';
import { hechosDelInventarioParaPrompt, textoDeMarca } from '../../dominio/promptFiel.js';
import type { BorradorDeDireccionReel, PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { ShotContract } from '../../dominio/reel/contratos/index.js';
import type { EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';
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
  const salida = movimientoSujeto.salidaCompleta
    ? `El sujeto sale por completo del cuadro${movimientoSujeto.antesDelFrame ? ` antes del fotograma ${movimientoSujeto.antesDelFrame}` : ''}.`
    : 'Conserva al sujeto en cuadro.';
  const movimiento = [...comun, `Comienza en el fotograma de entrada: ${contrato.initialState}.`,
    `Acción: ${contrato.action}. Dirección del sujeto: ${movimientoSujeto.direccion}. Contacto: ${movimientoSujeto.contacto}.`,
    `Movimiento de cámara: ${camera.movement}.`, salida, `Termina en: ${contrato.finalState}.`,
    ...movimientoSujeto.prohibiciones, ...contrato.acceptanceCriteria].join('\n');
  return { fotograma, movimiento };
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

export function compilarDireccion(
  entrada: EntradaDireccionReel, conceptoId: string, borrador: BorradorDeDireccionReel, biblioteca: BibliotecaTipograficaReel,
): PlanDeDireccionReel {
  const { planos, rotulos, riesgo, desviaciones } = borrador;
  const tramos = new Map(entrada.referencia.tramos.map(t => [t.id, t]));
  const idsPlano = idsUnicos(planos.map(p => p.contrato.shotId), 'plano');
  const idsRotulo = idsUnicos(rotulos.map(r => r.id), 'rótulo');
  const video = planos.some(p => p.contrato.medio === 'video');
  const tomaDeControl = planos.find(p => p.contrato.shotId === riesgo.shotId);
  if (!tomaDeControl || (video && tomaDeControl.contrato.medio !== 'video')) {
    throw new Error('El control de 4 s requiere identificar un plano de riesgo del plan, en vídeo si lo hay.');
  }

  const representados = new Set(planos.map(p => p.tramoId));
  for (const tramoId of tramos.keys()) {
    if (!representados.has(tramoId) && !desviaciones.some(d => d.tipo === 'omision_tramo' && d.tramoId === tramoId)) {
      throw new Error(`El tramo ${tramoId} necesita un plano propio o una desviación anotada.`);
    }
  }
  for (const d of desviaciones) {
    const valida = d.tipo === 'medio' ? idsPlano.has(d.shotId)
      : d.tipo === 'tipografia' ? idsRotulo.has(d.rotuloId)
      : d.tipo === 'omision_rotulo' ? Boolean(entrada.referencia.tipografia[d.medida]) && !rotulos.some(r => r.medida === d.medida)
      : d.tipo === 'omision_tramo' ? tramos.has(d.tramoId) && !representados.has(d.tramoId)
      : tramos.get(d.tramoId)?.porBanda.some(b => !d.bandaId || b.bandaId === d.bandaId);
    if (!valida) throw new Error(`Desviación ${d.tipo} con destino inexistente o contradictorio.`);
  }

  const hechosDisponibles = new Map(entrada.inventario.elementos.map(e => [normalizarTexto(e.nombre), e]));
  const activos = new Set([
    ...(entrada.brief.activos ?? []), entrada.referencia.fuente.rutaLocal,
    ...entrada.referencia.tramos.flatMap(t => t.fotogramas.map(f => f.rutaLocal)),
  ]);
  const resultado = planos.map((plano): PlanDeDireccionReel['planos'][number] => {
    const tramo = tramos.get(plano.tramoId);
    const banda = tramo?.porBanda.find(b => b.bandaId === plano.bandaId);
    if (!tramo || !banda) throw new Error(`Tramo o banda inexistente para el plano ${plano.contrato.shotId}.`);
    const { contrato } = plano;
    const zoomSobreFoto = [contrato.initialState, contrato.action, contrato.finalState, contrato.camera.movement]
      .some(describeZoomSobreFoto);
    if ((tramo.medio ?? 'video') === 'video' && (contrato.medio !== 'video' || zoomSobreFoto)
      && !desviaciones.some(d => d.tipo === 'medio' && d.shotId === contrato.shotId)) {
      throw new Error(`El tramo ${tramo.id} procede de vídeo y exige vídeo en ${contrato.shotId} o una desviación de medio anotada.`);
    }
    if (contrato.sourceAssets.some(activo => !activos.has(activo))) {
      throw new Error(`El plano ${contrato.shotId} usa un activo ausente del brief y la referencia.`);
    }
    if (contrato.capas.texto.some(id => !idsRotulo.has(id))) {
      throw new Error(`Las capas del plano ${contrato.shotId} usan un rótulo sin texto cotejado.`);
    }
    cotejarDireccion(entrada, [
      contrato.storyFunction, contrato.subjectIdentity, contrato.initialState, contrato.action, contrato.finalState,
      ...Object.values(contrato.camera), ...contrato.continuity, contrato.textSafeArea, ...contrato.exclusions,
      contrato.movimientoSujeto.contacto, ...contrato.movimientoSujeto.prohibiciones, ...contrato.acceptanceCriteria,
    ], plano.elementos);
    const elementos = [...new Set(plano.elementos.map(normalizarTexto))].map(nombre => hechosDisponibles.get(nombre)!);
    const inventario = hechosDelInventarioParaPrompt(elementos);
    const hechos = `Inventario confirmado para el plano: ${inventario.elementos}. ${inventario.recuento}`;
    const lectura = banda.ficha.lecturaFotografica.luz;
    const modo = luzSolicitada(lectura) ?? (/\bventana\b/i.test(lectura) ? 'NATURAL' : 'ESTUDIO');
    const pauta = pautaDeLuz(modo);
    const completo = ShotContract.parse({ ...contrato, lighting: { source: lectura, mustPreserve: true, modo } });
    return { ...plano, elementos: elementos.map(e => e.nombre), contrato: completo,
      pautaDeLuz: { modo, lectura, pauta }, prompts: construirPrompts(completo, hechos, pauta) };
  });
  cotejarDireccion(entrada, rotulos.map(r => r.texto), []);
  return { reelId: entrada.reelId, revisionHash: entrada.revisionHash, conceptoId,
    planos: resultado.sort((a, b) => a.inicioFrame - b.inicioFrame),
    rotulos: resolverRotulos(entrada, borrador, biblioteca), desviaciones, riesgo: { ...riesgo, duracionSegundos: 4 } };
}
