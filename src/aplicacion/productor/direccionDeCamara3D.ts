type Punto3D = [number, number, number];
type Tomas = [Punto3D, Punto3D, Punto3D];

// Las posiciones son desplazamientos respecto al motivo, en metros. Y negativa conserva el lado del eje.
const movimientos = {
  acercamiento: {
    posiciones: [[0.58, -1.65, 0.80], [0.42, -1.35, 0.58], [0.30, -1.10, 0.41]],
    objetivo: 'Acércate para mostrar el detalle y mantén el motivo centrado al cerrar.',
  },
  apertura: {
    posiciones: [[0.32, -1.13, 0.43], [0.47, -1.45, 0.62], [0.60, -1.85, 0.78]],
    objetivo: 'Empieza cerca del motivo y retrocede para revelar la barra y su contexto.',
  },
  arco: {
    posiciones: [[0.87, -1.35, 0.66], [0.37, -1.55, 0.66], [-0.17, -1.59, 0.66]],
    objetivo: 'Rodea el motivo con un arco corto a distancia similar para mostrar su volumen.',
  },
  lateral: {
    posiciones: [[-0.65, -1.45, 0.60], [0, -1.45, 0.60], [0.65, -1.45, 0.60]],
    objetivo: 'Desplaza la cámara en paralelo a la barra para crear paralaje y mantén el motivo encuadrado.',
  },
  seguimiento: {
    posiciones: [[0.65, -1.56, 0.64], [0.62, -1.47, 0.56], [0.60, -1.38, 0.50]],
    objetivo: 'Acompaña el recorrido del plato y acércate cuando termine el desplazamiento.',
  },
  fijo: {
    posiciones: [[0.55, -1.75, 0.96], [0.55, -1.75, 0.96], [0.55, -1.75, 0.96]],
    objetivo: 'Mantén un encuadre fijo. Deja espacio para que la acción ocurra dentro del plano.',
  },
} satisfies Record<string, { posiciones: Tomas; objetivo: string }>;

type Movimiento = keyof typeof movimientos;

function elegirMovimiento(idea: string, desplazaPlato: boolean): Movimiento {
  if (/\b(fij[oa]|estatic[oa]|inmovil)\b|sin (mover (la )?camara|movimiento de camara)/.test(idea)) return 'fijo';
  if (/\b(lateral|paralaje)\b|en paralelo/.test(idea)) return 'lateral';
  if (/\b(arco|orbita|orbital|volumen)\b|rode[ae]/.test(idea)) return 'arco';
  if (/\b(retroced\w*|alej\w*|revel\w*|contexto)\b|abre (el )?plano/.test(idea)) return 'apertura';
  return desplazaPlato ? 'seguimiento' : 'acercamiento';
}

export function dirigirToma3D(texto: string) {
  const idea = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const motivo = /\b(platos?|emplat\w*|bandejas?)\b/.test(idea) ? 'plato' : 'vaso';
  const desplazaPlato = motivo === 'plato' && /\b(desliz\w*|desplaz\w*|coloc\w*|entr\w*|segu\w*|sigu\w*|acompan\w*)\b/.test(idea);
  const desdeDerecha = /desde la derecha|por la derecha|de derecha a izquierda/.test(idea);
  const sentido = desdeDerecha ? 1 : -1;
  const movimiento = elegirMovimiento(idea, desplazaPlato);
  const cenital = /\bcenital\b|directamente desde arriba|desde arriba/.test(idea);
  const picado = !cenital && /\bpicad[oa]\b|angulo alto/.test(idea);
  const bajo = !cenital && !picado && /\bcontrapicad[oa]\b|a ras|angulo bajo/.test(idea);
  const angulo = cenital ? 'cenital' : picado ? 'picado' : bajo ? 'bajo' : 'tres cuartos';
  const ritmo = /\b(rapido|rapida|agil)\b/.test(idea) ? 'ágil' : /\b(lent[oa]|pausad[oa])\b/.test(idea) ? 'pausado' : 'suave';
  const tiempos = ritmo === 'ágil' ? [0, 0.3, 0.72] : ritmo === 'pausado' ? [0, 0.58, 0.95] : [0, 0.48, 0.85];
  const opcion = movimientos[movimiento];
  const alturaMotivo = motivo === 'plato' ? 0.12 : 0.17;
  const pasos = opcion.posiciones.map(([x, y, z], indice) => {
    const avance = desplazaPlato ? sentido * (indice === 0 ? 0.38 : indice === 1 ? 0.16 : 0) : 0;
    const centro = movimiento === 'fijo' ? 0 : avance;
    const camara: Punto3D = cenital ? [centro + x * 0.25, y * 0.04, alturaMotivo + 0.8 - y * 0.45]
      : [centro + x, y, alturaMotivo + (picado ? z + 0.52 : bajo ? 0.13 : z)];
    const mira: Punto3D = [centro, 0, alturaMotivo];
    const desplazamiento: Punto3D = [avance, 0, 0];
    return { fraccion: tiempos[indice]!, camara, mira, desplazamiento };
  });
  return {
    motivo, movimiento, angulo, ritmo, pasos,
    restricciones: {
      camara: `En 9:16, ángulo ${angulo} y ritmo ${ritmo}. ${opcion.objetivo} Sostén el encuadre al final.`,
      posicion: desplazaPlato ? `El plato se desplaza desde la ${desdeDerecha ? 'derecha' : 'izquierda'} hasta el centro de la barra.`
        : `Mantén el ${motivo} quieto en el centro de la barra.`,
      continuidad: desplazaPlato ? 'Mantén el mismo lado del eje y el plato en contacto con la barra.'
        : 'Mantén el mismo lado del eje y conserva la posición del objeto durante el plano.',
    },
  };
}
