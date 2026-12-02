import { isDeepStrictEqual } from 'node:util';
import { buscarTipografia, type EntradaBuscador } from '../tipografia/buscarTipografia.js';
import { normalizarTexto } from '../../dominio/inventario.js';
import { pautaDeTomas } from '../../dominio/reel/pautaDeTomas.js';
import { perfilDesdeMarca } from '../../dominio/marca/perfil.js';
import type { BorradorDeDireccionReel, PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { TypographySpec, type TextoMedido } from '../../dominio/reel/contratos/index.js';
import type { EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';

export interface BibliotecaTipograficaReel {
  catalogo: EntradaBuscador['catalogo'] & { listar(): readonly { id: string; archivo: string; familia: string }[] };
  recetas: EntradaBuscador['recetas'];
}

function desdeLaMedida(medida: TextoMedido, bandas: readonly string[]): TypographySpec {
  const { familia, archivo, peso, cuerpoPx } = medida.fuenteCandidata;
  return TypographySpec.parse({
    familia, archivo, peso: peso ?? 400, cuerpoPx, color: medida.color,
    posicionPorBanda: bandas.map(bandaId => ({ bandaId, x: medida.xInicio, lineaDeBase: medida.lineaDeBase })),
    aparicion: medida.apareceAlPasoDe ? { tipo: 'al_paso_de', sujeto: medida.apareceAlPasoDe } : { tipo: 'directa' },
    salida: { tipo: 'corte' },
  });
}

function medidasComparables(spec: TypographySpec) {
  const { peso, ejes, color, posicionPorBanda, ...resto } = spec;
  const { wght, ...otrosEjes } = ejes ?? {};
  return { ...resto, peso: peso ?? wght, otrosEjes, color: color.toUpperCase(),
    posicionPorBanda: [...posicionPorBanda].sort((a, b) => a.bandaId.localeCompare(b.bandaId)) };
}

export function resolverRotulos(
  entrada: EntradaDireccionReel, borrador: BorradorDeDireccionReel, biblioteca: BibliotecaTipograficaReel,
): PlanDeDireccionReel['rotulos'] {
  const { brief, referencia, inventario } = entrada;
  const perfil = brief.perfil ?? perfilDesdeMarca(brief.marca, 'marca.json');
  const tipografias = perfil.constantes.tipografias?.valor ?? [];
  const preferida = tipografias.find(t => t.rol === 'ROTULO') ?? tipografias.find(t => t.rol === 'TEXTOS')
    ?? tipografias.find(t => t.rol === 'TITULOS');
  const fuentes = biblioteca.catalogo.listar();
  const compacta = pautaDeTomas(referencia);
  const tokens = brief.tokens ?? { estilos: {}, colores: {} };
  const estilo = tokens.estilos.rotulo ?? tokens.estilos.secundario;
  const fuenteDeMarca = preferida?.fuente ?? estilo?.fuente ?? fuentes.find(f =>
    preferida && [f.id, f.familia].some(nombre => normalizarTexto(nombre) === normalizarTexto(preferida.descripcion)))?.id;
  const indices = new Set<number>();

  const rotulos = borrador.rotulos.map(rotulo => {
    const tomas = borrador.planos.filter(p => p.contrato.capas.texto.includes(rotulo.id));
    if (!tomas.length) throw new Error(`El rótulo ${rotulo.id} debe figurar en las capas de algún plano.`);
    const bandas = [...new Set(tomas.map(toma => toma.bandaId))];
    const { medida } = rotulo;
    const original = medida === undefined ? undefined : referencia.tipografia[medida];
    if (medida !== undefined && (!original || indices.has(medida))) {
      throw new Error(`Medida tipográfica inexistente o repetida en ${rotulo.id}.`);
    }
    if (medida !== undefined) indices.add(medida);

    const base = original && desdeLaMedida(original, original.bandaId ? [original.bandaId] : bandas);
    const fuenteDisponible = fuentes.find(f => f.id === fuenteDeMarca)
      ?? fuentes.find(f => normalizarTexto(f.familia) === 'montserrat') ?? fuentes[0];
    const propuesta = rotulo.spec ?? base ?? (compacta && fuenteDisponible ? TypographySpec.parse({
      archivo: fuenteDisponible.archivo, familia: fuenteDisponible.familia, peso: 600, cuerpoPx: 54, color: '#FFFFFF',
      posicionPorBanda: bandas.map(bandaId => ({ bandaId, x: 90, lineaDeBase: 1450 })),
      aparicion: { tipo: 'directa' }, salida: { tipo: 'corte' },
    }) : undefined);
    if (!propuesta) {
      // El mensaje vuelve al modelo en la corrección: debe decir exactamente qué añadir y dónde.
      const fuente = fuentes.find(f => f.id === fuenteDeMarca) ?? fuentes[0];
      throw new Error(`El rótulo nuevo ${rotulo.id} requiere una TypographySpec. La referencia no tiene medida para él, así que`
        + ` añade en «tipografias» la entrada { id: "${rotulo.id}", spec } con spec completa: familia y archivo de una fuente`
        + ` del catálogo${fuente ? ` (p. ej. familia "${fuente.familia}", archivo "${fuente.archivo}")` : ''}, peso, cuerpoPx,`
        + ` color HEX, posicionPorBanda con una posición { bandaId, x, lineaDeBase } para cada banda de sus planos`
        + ` (${bandas.join(', ')}), aparicion y salida. Si el rótulo no es necesario, quítalo de la escaleta y de capas.texto.`);
    }
    if (propuesta.peso !== undefined && propuesta.ejes?.wght !== undefined && propuesta.peso !== propuesta.ejes.wght) {
      throw new Error(`La tipografía de ${rotulo.id} declara valores incompatibles de peso y wght.`);
    }
    const posicion = propuesta.posicionPorBanda.map(p => p.bandaId);
    if (posicion.length !== bandas.length || !bandas.every(banda => posicion.includes(banda))) {
      throw new Error(`La tipografía de ${rotulo.id} debe indicar una posición para cada banda de sus planos.`);
    }
    const candidatos = buscarTipografia({
      ...biblioteca, marca: brief.marca, perfil, tokens, rol: 'secundario',
      plato: { texto: brief.nota, elementos: [...inventario.elementos] },
      referencia: original?.fuenteCandidata.familia,
    });
    const familia = normalizarTexto(propuesta.familia);
    const coincidencia = fuentes.find(f => f.archivo === propuesta.archivo && normalizarTexto(f.familia) === familia);
    const recomendadas = candidatos.filter(c => c.apto).map(c => c.fuente?.fuente);
    const sustituta = rotulo.spec ? undefined : fuentes.find(f => f.id === fuenteDeMarca)
      ?? fuentes.find(f => normalizarTexto(f.familia) === familia)
      ?? recomendadas.map(id => fuentes.find(f => f.id === id)).find(f => f !== undefined);
    const fuente = coincidencia ?? (!original && compacta
      ? fuentes.find(f => normalizarTexto(f.familia) === familia) ?? fuenteDisponible
      : sustituta);
    if (!fuente) throw new Error(`Fuente tipográfica fuera del catálogo en ${rotulo.id}.`);
    const spec = { ...propuesta, familia: fuente.familia, archivo: fuente.archivo,
      ...(!coincidencia && !original && compacta ? { ejes: undefined, peso: 600, tratamiento: undefined } : {}) };
    const recomendado = spec.tratamiento && candidatos.find(c => c.apto && c.id === spec.tratamiento?.id);
    const colorDeMarca = estilo?.color.startsWith('@') ? tokens.colores[estilo.color.slice(1)] : estilo?.color;
    const conflictoMarca = (fuenteDeMarca && fuente.id !== fuenteDeMarca)
      || (colorDeMarca && colorDeMarca.toUpperCase() !== spec.color.toUpperCase())
      || (estilo && Object.entries(estilo.ejes).some(([eje, valor]) =>
        valor !== (spec.ejes?.[eje] ?? (eje === 'wght' ? spec.peso : undefined))))
      || (spec.tratamiento && (!recomendado || recomendado.fuente?.fuente !== fuente.id
        || !isDeepStrictEqual(recomendado.receta, spec.tratamiento)));
    const cambioMedida = !base || !isDeepStrictEqual(medidasComparables(base), medidasComparables(spec))
      || Boolean(original?.efectos.length);
    if ((conflictoMarca || cambioMedida) && !borrador.desviaciones.some(d => d.tipo === 'tipografia' && d.rotuloId === rotulo.id)) {
      const origen = conflictoMarca ? 'la marca' : 'TextoMedido';
      throw new Error(`La tipografía de ${rotulo.id} se aparta de ${origen} sin una desviación anotada.`);
    }
    const tomaSinMascara = spec.aparicion.tipo === 'al_paso_de' && !original?.apareceAlPasoDe
      ? tomas.find(toma => !toma.contrato.capas.sujeto?.mascaraRef) : undefined;
    if (tomaSinMascara) {
      const { tramoId, bandaId, contrato } = tomaSinMascara;
      throw new Error(`${tramoId}/${bandaId} · ${contrato.shotId}.capas.sujeto.mascaraRef: el rótulo ${rotulo.id} al paso necesita capas y máscara.`);
    }

    return { ...rotulo, spec,
      ...(original ? { medidaOriginal: original } : {}) };
  });

  referencia.tipografia.forEach((_, medida) => {
    if (!indices.has(medida) && !borrador.desviaciones.some(d => d.tipo === 'omision_rotulo' && d.medida === medida)) {
      throw new Error(`Falta el rótulo medido ${medida} o una desviación que justifique su omisión.`);
    }
  });
  return rotulos;
}
